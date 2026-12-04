/**
 * BSM-wise Retailer Registration & Revenue Report Service
 * 
 * Provides server-authoritative, parameterized analytics for BSM-wise retailer
 * registrations, package values, and actual verified collected amounts.
 * 
 * Strict Financial Guarantees:
 * 1. Distinguishes package price (total_payable) vs actual amount collected.
 * 2. Uses verified payment records:
 *    - Razorpay: registration_payments WHERE status = 'PAID'
 *    - Manual: manual_retailer_payments WHERE payment_status = 'Paid'
 * 3. Excludes pending, rejected, failed, or missing payments from collected revenue.
 * 4. Scalar subqueries prevent Cartesian joins and aggregate inflation.
 * 5. Evaluates date boundaries strictly in Asia/Kolkata (IST).
 */

import { buildISTDateFilter, getTodayIST, getYesterdayIST, addDaysYMD, getNextDayYMD, formatISTDate, formatISTDateTime } from '../../utils/timezone';
import { isRevenueAdjustmentEnabled, getRevenueAdjustmentMultiplier, getRevenueAdjustmentPercentage } from '../systemSettingsService';
import { levelLabel, levelPluralLabel } from '../../utils/levelLabels';

export interface BsmReportQuery {
  preset?: string;
  startDate?: string;
  endDate?: string;
  bsm_id?: string | number;
  search?: string;
  zsm_id?: string | number;
  status?: string; // 'all' | 'registered' | 'zero' | 'with_registrations' | 'no_registrations'
  sortBy?: string;
  sortOrder?: string;
  page?: string | number;
  limit?: string | number;
}

export interface DateFilterRange {
  sql: string;
  params: any[];
  preset: string;
  startDate?: string;
  endDate?: string;
  label: string;
}

/**
 * Builds IST date filter for retailers.created_at.
 * Supports: 'today', 'yesterday', 'last_7_days', 'last_30_days', 'custom', 'all'.
 */
export function buildReportDateFilter(query: BsmReportQuery, column: string = 'r.created_at'): DateFilterRange {
  const preset = (query.preset || 'last_30_days').toLowerCase().trim();
  const today = getTodayIST();

  if (preset === 'all') {
    return {
      sql: '',
      params: [],
      preset: 'all',
      label: 'All Time'
    };
  }

  if (preset === 'custom') {
    const rawStart = typeof query.startDate === 'string' ? query.startDate.trim() : '';
    const rawEnd = typeof query.endDate === 'string' ? query.endDate.trim() : '';

    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawStart) || !/^\d{4}-\d{2}-\d{2}$/.test(rawEnd)) {
      // Fallback to last 30 days if custom dates are missing or invalid
      const fallbackStart = addDaysYMD(today, -29);
      const nextDay = getNextDayYMD(today);
      return {
        sql: `AND ${column} >= ? AND ${column} < ?`,
        params: [`${fallbackStart} 00:00:00`, `${nextDay} 00:00:00`],
        preset: 'last_30_days',
        startDate: fallbackStart,
        endDate: today,
        label: `Last 30 Days (${fallbackStart} to ${today})`
      };
    }

    const nextEndDay = getNextDayYMD(rawEnd);
    return {
      sql: `AND ${column} >= ? AND ${column} < ?`,
      params: [`${rawStart} 00:00:00`, `${nextEndDay} 00:00:00`],
      preset: 'custom',
      startDate: rawStart,
      endDate: rawEnd,
      label: `Custom (${rawStart} to ${rawEnd})`
    };
  }

  if (preset === 'today') {
    const nextDay = getNextDayYMD(today);
    return {
      sql: `AND ${column} >= ? AND ${column} < ?`,
      params: [`${today} 00:00:00`, `${nextDay} 00:00:00`],
      preset: 'today',
      startDate: today,
      endDate: today,
      label: `Today (${today})`
    };
  }

  if (preset === 'yesterday') {
    const yesterday = getYesterdayIST();
    return {
      sql: `AND ${column} >= ? AND ${column} < ?`,
      params: [`${yesterday} 00:00:00`, `${today} 00:00:00`],
      preset: 'yesterday',
      startDate: yesterday,
      endDate: yesterday,
      label: `Yesterday (${yesterday})`
    };
  }

  if (preset === 'last_7_days') {
    const startDay = addDaysYMD(today, -6);
    const nextDay = getNextDayYMD(today);
    return {
      sql: `AND ${column} >= ? AND ${column} < ?`,
      params: [`${startDay} 00:00:00`, `${nextDay} 00:00:00`],
      preset: 'last_7_days',
      startDate: startDay,
      endDate: today,
      label: `Last 7 Days (${startDay} to ${today})`
    };
  }

  // Default: last_30_days
  const startDay = addDaysYMD(today, -29);
  const nextDay = getNextDayYMD(today);
  return {
    sql: `AND ${column} >= ? AND ${column} < ?`,
    params: [`${startDay} 00:00:00`, `${nextDay} 00:00:00`],
    preset: 'last_30_days',
    startDate: startDay,
    endDate: today,
    label: `Last 30 Days (${startDay} to ${today})`
  };
}

/**
 * 1. BSM-WISE RETAILER REGISTRATION & REVENUE SUMMARY REPORT
 * 
 * Master List Guarantee:
 * - Uses the complete valid BSM master list as base dataset (hierarchy_users WHERE role = 'BSM')
 * - LEFT JOINs retailers on r.bsm_id = bsm.id and date range conditions
 * - BSMs with zero registrations in the period are preserved with 0 count and ₹0.00 financial totals
 * - Summary counts reconcile: Total BSMs = BSMs With Registrations + BSMs With Zero Registrations
 */
export async function getBsmRetailerRegistrationReport(pool: any, query: BsmReportQuery = {}, caller?: any) {
  const dateFilter = buildReportDateFilter(query, 'r.created_at');

  // Retailer join conditions (date filter applied to registrations, NOT to the BSM master list)
  const joinConditions: string[] = ["r.role = 'Retailer'"];
  const joinParams: any[] = [];
  if (dateFilter.sql) {
    joinConditions.push(dateFilter.sql.replace(/^AND\s+/i, ''));
    joinParams.push(...dateFilter.params);
  }
  const joinOnSql = joinConditions.length > 0 ? `AND ${joinConditions.join(' AND ')}` : '';

  // Base BSM master filters (preserving hierarchy scoping and valid accounts)
  const bsmWhereClauses: string[] = [
    "bsm.role = 'BSM'",
    "(bsm.status IS NULL OR bsm.status = 'Active')"
  ];
  const bsmParams: any[] = [];

  // Optional BSM filter
  if (query.bsm_id && String(query.bsm_id).trim() !== '' && String(query.bsm_id).toUpperCase() !== 'ALL') {
    const bsmIdNum = parseInt(String(query.bsm_id), 10);
    if (!isNaN(bsmIdNum) && bsmIdNum > 0) {
      bsmWhereClauses.push("bsm.id = ?");
      bsmParams.push(bsmIdNum);
    }
  }

  // Optional Diamond Scope filter (ZSM)
  if (query.zsm_id && String(query.zsm_id).trim() !== '' && String(query.zsm_id).toUpperCase() !== 'ALL') {
    const zsmIdNum = parseInt(String(query.zsm_id), 10);
    if (!isNaN(zsmIdNum) && zsmIdNum > 0) {
      bsmWhereClauses.push("bsm.path LIKE CONCAT('/' , ?, '/%')");
      bsmParams.push(zsmIdNum);
    }
  }

  // Optional Search filter (matches BSM name/code/phone or retailer shop/owner name)
  if (query.search && typeof query.search === 'string' && query.search.trim() !== '') {
    const term = `%${query.search.trim()}%`;
    bsmWhereClauses.push("(bsm.name LIKE ? OR bsm.full_name LIKE ? OR bsm.phone LIKE ? OR r.shop_name LIKE ? OR r.owner_name LIKE ?)");
    bsmParams.push(term, term, term, term, term);
  }

  const whereSql = bsmWhereClauses.length > 0 ? `WHERE ${bsmWhereClauses.join(' AND ')}` : '';

  // Sort options
  let orderByClause = 'ORDER BY total_retailers DESC, total_amount_collected DESC, bsm_name ASC';
  const sortBy = (query.sortBy || 'retailers').toLowerCase();
  const sortOrder = (query.sortOrder || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  if (sortBy === 'package_value') {
    orderByClause = `ORDER BY total_package_value ${sortOrder}, total_retailers DESC, bsm_name ASC`;
  } else if (sortBy === 'collected') {
    orderByClause = `ORDER BY total_amount_collected ${sortOrder}, total_retailers DESC, bsm_name ASC`;
  } else if (sortBy === 'bsm_name') {
    orderByClause = `ORDER BY bsm_name ${sortOrder}`;
  } else if (sortBy === 'date') {
    orderByClause = `ORDER BY last_registration_date ${sortOrder}, total_retailers DESC`;
  } else if (sortBy === 'status') {
    orderByClause = `ORDER BY total_retailers ${sortOrder}, bsm_name ASC`;
  } else {
    orderByClause = `ORDER BY total_retailers ${sortOrder}, total_amount_collected DESC, bsm_name ASC`;
  }

  // Query ALL BSMs in scope with LEFT JOINed retailer aggregates
  const bsmRowsSql = `
    SELECT 
      bsm.id as bsm_id,
      bsm.name as bsm_code,
      COALESCE(NULLIF(bsm.full_name, ''), bsm.name) as bsm_name,
      bsm.phone as bsm_phone,
      COALESCE(
        (SELECT GROUP_CONCAT(DISTINCT loc.location_name ORDER BY loc.location_name SEPARATOR ', ')
         FROM bsm_locations bl
         JOIN locations loc ON bl.location_id = loc.id
         WHERE bl.bsm_id = bsm.id),
        bsm.address,
        'N/A'
      ) as assigned_territory,
      COUNT(r.id) as total_retailers,
      COALESCE(SUM(r.total_payable), 0) as total_package_value,
      COALESCE(SUM(
        CASE 
          WHEN r.payment_method = 'RAZORPAY' THEN
            COALESCE((SELECT SUM(rp.amount) FROM registration_payments rp WHERE rp.retailer_id = r.id AND rp.status = 'PAID'), 0)
          WHEN r.payment_method = 'MANUAL' THEN
            COALESCE((SELECT SUM(mrp.amount) FROM manual_retailer_payments mrp WHERE mrp.retailer_id = r.id AND mrp.payment_status = 'Paid'), 0)
          ELSE
            CASE WHEN r.payment_status IN ('Paid', 'Success', 'Approved') THEN r.total_payable ELSE 0 END
        END
      ), 0) as total_amount_collected,
      MIN(r.created_at) as first_registration_date,
      MAX(r.created_at) as last_registration_date
    FROM hierarchy_users bsm
    LEFT JOIN retailers r ON r.bsm_id = bsm.id 
      ${joinOnSql}
    ${whereSql}
    GROUP BY bsm.id
    ${orderByClause}
  `;

  const [bsmRows]: any = await pool.query(bsmRowsSql, [...joinParams, ...bsmParams]);

  const isAdjusted = isRevenueAdjustmentEnabled();
  const factor = getRevenueAdjustmentMultiplier();
  const reductionPercentage = isAdjusted ? getRevenueAdjustmentPercentage() : 0;

  // Map each BSM row with explicit registration status and revenue display adjustment
  const allBsmsMapped = bsmRows.map((r: any) => {
    const totalRetailers = Number(r.total_retailers || 0);
    const hasRegistrations = totalRetailers > 0;
    const statusText: 'Registered' | 'No Registrations' = hasRegistrations ? 'Registered' : 'No Registrations';

    const rawPackageVal = Number(r.total_package_value || 0);
    const rawCollectedVal = Number(r.total_amount_collected || 0);

    const displayedPackageVal = isAdjusted ? Math.round(rawPackageVal * factor * 100) / 100 : rawPackageVal;
    const displayedCollectedVal = isAdjusted ? Math.round(rawCollectedVal * factor * 100) / 100 : rawCollectedVal;

    return {
      bsm_id: Number(r.bsm_id),
      bsm_code: r.bsm_code,
      bsm_name: r.bsm_name,
      bsm_phone: r.bsm_phone || '',
      assigned_territory: r.assigned_territory || 'N/A',
      total_retailers: totalRetailers,
      total_package_value: displayedPackageVal.toFixed(2),
      total_amount_collected: displayedCollectedVal.toFixed(2),
      raw_total_package_value: rawPackageVal.toFixed(2),
      raw_total_amount_collected: rawCollectedVal.toFixed(2),
      is_revenue_adjusted: isAdjusted,
      adjustment_factor: factor,
      reduction_percentage: reductionPercentage,
      first_registration_date: r.first_registration_date || null,
      last_registration_date: r.last_registration_date || null,
      date_range_display: r.first_registration_date && r.last_registration_date
        ? `${formatISTDate(r.first_registration_date)} – ${formatISTDate(r.last_registration_date)}`
        : '—',
      registration_status: statusText,
      status: statusText
    };
  });

  // Reconciled Summary Totals (KPIs)
  const totalBsms = allBsmsMapped.length;
  const bsmsWithRegistrations = allBsmsMapped.filter((b: any) => b.total_retailers > 0).length;
  const bsmsNoRegistrations = allBsmsMapped.filter((b: any) => b.total_retailers === 0).length;
  const totalRetailersCount = allBsmsMapped.reduce((acc: number, b: any) => acc + b.total_retailers, 0);
  const totalPackageValNum = allBsmsMapped.reduce((acc: number, b: any) => acc + parseFloat(b.total_package_value), 0);
  const totalCollectedValNum = allBsmsMapped.reduce((acc: number, b: any) => acc + parseFloat(b.total_amount_collected), 0);
  const rawTotalPackageValNum = allBsmsMapped.reduce((acc: number, b: any) => acc + parseFloat(b.raw_total_package_value), 0);
  const rawTotalCollectedValNum = allBsmsMapped.reduce((acc: number, b: any) => acc + parseFloat(b.raw_total_amount_collected), 0);

  const summary = {
    totalBsms,
    totalBsmsWithRegistrations: bsmsWithRegistrations,
    totalBsmsZeroRegistrations: bsmsNoRegistrations,
    bsmsWithRegistrations,
    bsmsNoRegistrations,
    totalRetailers: totalRetailersCount,
    totalPackageValue: totalPackageValNum.toFixed(2),
    totalAmountCollected: totalCollectedValNum.toFixed(2),
    rawTotalPackageValue: rawTotalPackageValNum.toFixed(2),
    rawTotalAmountCollected: rawTotalCollectedValNum.toFixed(2),
    raw_total_package_value: rawTotalPackageValNum.toFixed(2),
    raw_total_amount_collected: rawTotalCollectedValNum.toFixed(2),
    is_revenue_adjusted: isAdjusted,
    adjustment_factor: factor,
    reduction_percentage: reductionPercentage,
  };

  // Apply optional Status Filter (All BSMs, With Registrations, No Registrations)
  let filteredBsms = allBsmsMapped;
  const statusFilter = (query.status || 'all').toLowerCase().trim();
  if (statusFilter === 'registered' || statusFilter === 'with_registrations') {
    filteredBsms = allBsmsMapped.filter((b: any) => b.total_retailers > 0);
  } else if (statusFilter === 'zero' || statusFilter === 'no_registrations') {
    filteredBsms = allBsmsMapped.filter((b: any) => b.total_retailers === 0);
  }

  // Load full list of valid BSMs for dropdown filter
  const [allBsms]: any = await pool.query(`
    SELECT bsm.id, bsm.name as code, COALESCE(NULLIF(bsm.full_name, ''), bsm.name) as name, bsm.phone
    FROM hierarchy_users bsm
    WHERE bsm.role = 'BSM' AND (bsm.status IS NULL OR bsm.status = 'Active')
    ORDER BY bsm.name ASC
  `);

  return {
    success: true,
    dateRange: {
      preset: dateFilter.preset,
      startDate: dateFilter.startDate || null,
      endDate: dateFilter.endDate || null,
      label: dateFilter.label,
    },
    summary,
    summaryKPIs: summary,
    is_revenue_adjusted: isAdjusted,
    adjustment_factor: factor,
    reduction_percentage: reductionPercentage,
    statusFilter,
    bsmList: allBsms.map((b: any) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      phone: b.phone || '',
      displayName: `${b.code} (${b.name})`
    })),
    bsms: filteredBsms,
    generatedAt: new Date().toISOString()
  };
}

/**
 * 2. RETAILER DETAILS FOR A SPECIFIC BSM (OR ALL FILTERED)
 */
export async function getBsmRetailerDetails(pool: any, query: BsmReportQuery = {}, caller?: any) {
  const dateFilter = buildReportDateFilter(query, 'r.created_at');

  const whereClauses: string[] = ["r.role = 'Retailer'", "r.bsm_id IS NOT NULL", "bsm.role = 'BSM'"];
  const params: any[] = [];

  // Add date filter
  if (dateFilter.sql) {
    whereClauses.push(dateFilter.sql.replace(/^AND\s+/i, ''));
    params.push(...dateFilter.params);
  }

  // BSM filter
  let bsmInfo: any = null;
  if (query.bsm_id && String(query.bsm_id).trim() !== '' && String(query.bsm_id).toUpperCase() !== 'ALL') {
    const bsmIdNum = parseInt(String(query.bsm_id), 10);
    if (!isNaN(bsmIdNum) && bsmIdNum > 0) {
      whereClauses.push("r.bsm_id = ?");
      params.push(bsmIdNum);

      // Fetch BSM info
      const [bRows]: any = await pool.query(`
        SELECT 
          bsm.id,
          bsm.name as bsm_code,
          COALESCE(NULLIF(bsm.full_name, ''), bsm.name) as bsm_name,
          bsm.phone as bsm_phone,
          COALESCE(
            (SELECT GROUP_CONCAT(DISTINCT loc.location_name ORDER BY loc.location_name SEPARATOR ', ')
             FROM bsm_locations bl
             JOIN locations loc ON bl.location_id = loc.id
             WHERE bl.bsm_id = bsm.id),
            bsm.address,
            'N/A'
          ) as assigned_territory
        FROM hierarchy_users bsm
        WHERE bsm.id = ? AND bsm.role = 'BSM'
      `, [bsmIdNum]);
      if (bRows.length > 0) {
        bsmInfo = bRows[0];
      }
    }
  }

  // Optional Diamond Scope filter (ZSM)
  if (query.zsm_id && String(query.zsm_id).trim() !== '' && String(query.zsm_id).toUpperCase() !== 'ALL') {
    const zsmIdNum = parseInt(String(query.zsm_id), 10);
    if (!isNaN(zsmIdNum) && zsmIdNum > 0) {
      whereClauses.push("bsm.path LIKE CONCAT('/' , ?, '/%')");
      params.push(zsmIdNum);
    }
  }

  // Search filter
  if (query.search && typeof query.search === 'string' && query.search.trim() !== '') {
    const term = `%${query.search.trim()}%`;
    whereClauses.push(`(
      r.shop_name LIKE ? OR 
      r.owner_name LIKE ? OR 
      r.contact_no LIKE ? OR 
      r.retailer_ref_id LIKE ? OR 
      r.transaction_id LIKE ? OR
      bsm.name LIKE ? OR
      bsm.full_name LIKE ?
    )`);
    params.push(term, term, term, term, term, term, term);
  }

  // Status filter: If filtering for zero-registration BSMs, no retailers qualify
  if (query.status === 'zero' || query.status === 'no_registrations') {
    whereClauses.push('1 = 0');
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  // Count total matching
  const [countResult]: any = await pool.query(`
    SELECT 
      COUNT(*) as total,
      COALESCE(SUM(r.total_payable), 0) as total_package_value,
      COALESCE(SUM(
        CASE 
          WHEN r.payment_method = 'RAZORPAY' THEN
            COALESCE((SELECT SUM(rp.amount) FROM registration_payments rp WHERE rp.retailer_id = r.id AND rp.status = 'PAID'), 0)
          WHEN r.payment_method = 'MANUAL' THEN
            COALESCE((SELECT SUM(mrp.amount) FROM manual_retailer_payments mrp WHERE mrp.retailer_id = r.id AND mrp.payment_status = 'Paid'), 0)
          ELSE
            CASE WHEN r.payment_status IN ('Paid', 'Success', 'Approved') THEN r.total_payable ELSE 0 END
        END
      ), 0) as total_amount_collected
    FROM retailers r
    JOIN hierarchy_users bsm ON r.bsm_id = bsm.id
    ${whereSql}
  `, params);

  const total = Number(countResult[0]?.total || 0);
  const rawTotalPackageValue = Number(countResult[0]?.total_package_value || 0);
  const rawTotalAmountCollected = Number(countResult[0]?.total_amount_collected || 0);

  const isAdjusted = isRevenueAdjustmentEnabled();
  const factor = getRevenueAdjustmentMultiplier();
  const reductionPercentage = isAdjusted ? getRevenueAdjustmentPercentage() : 0;

  const displayedTotalPackageValue = isAdjusted
    ? Math.round(rawTotalPackageValue * factor * 100) / 100
    : rawTotalPackageValue;
  const displayedTotalAmountCollected = isAdjusted
    ? Math.round(rawTotalAmountCollected * factor * 100) / 100
    : rawTotalAmountCollected;

  const totalPackageValue = displayedTotalPackageValue.toFixed(2);
  const totalAmountCollected = displayedTotalAmountCollected.toFixed(2);

  // Pagination (supports up to 100,000 for exports; UI routes cap to 100)
  const page = Math.max(1, parseInt(String(query.page || 1), 10) || 1);
  const limit = Math.min(100000, Math.max(1, parseInt(String(query.limit || 20), 10) || 20));
  const offset = (page - 1) * limit;

  // Retailer details query
  const detailsSql = `
    SELECT 
      r.id,
      r.shop_name,
      r.owner_name,
      r.contact_no,
      COALESCE(r.retailer_ref_id, CONCAT('RET-', r.id)) as retailer_code,
      COALESCE(ep.name, 'Custom Package') as package_name,
      r.event_fees as package_base_price,
      r.gst_amount as package_gst_amount,
      r.total_payable as package_price,
      CASE 
        WHEN r.payment_method = 'RAZORPAY' THEN
          COALESCE((SELECT SUM(rp.amount) FROM registration_payments rp WHERE rp.retailer_id = r.id AND rp.status = 'PAID'), 0)
        WHEN r.payment_method = 'MANUAL' THEN
          COALESCE((SELECT SUM(mrp.amount) FROM manual_retailer_payments mrp WHERE mrp.retailer_id = r.id AND mrp.payment_status = 'Paid'), 0)
        ELSE
          CASE WHEN r.payment_status IN ('Paid', 'Success', 'Approved') THEN r.total_payable ELSE 0 END
      END as actual_amount_paid,
      r.payment_status,
      r.payment_method,
      COALESCE(
        CASE 
          WHEN r.payment_method = 'RAZORPAY' THEN
            (SELECT rp.razorpay_payment_id FROM registration_payments rp WHERE rp.retailer_id = r.id AND rp.status = 'PAID' ORDER BY rp.id DESC LIMIT 1)
          WHEN r.payment_method = 'MANUAL' THEN
            (SELECT mrp.transaction_id FROM manual_retailer_payments mrp WHERE mrp.retailer_id = r.id AND mrp.payment_status = 'Paid' ORDER BY mrp.id DESC LIMIT 1)
        END,
        r.transaction_id,
        'N/A'
      ) as payment_reference,
      r.created_at as registration_date,
      bsm.id as bsm_id,
      bsm.name as bsm_code,
      COALESCE(NULLIF(bsm.full_name, ''), bsm.name) as bsm_name,
      bsm.phone as bsm_phone,
      loc.location_name
    FROM retailers r
    JOIN hierarchy_users bsm ON r.bsm_id = bsm.id
    LEFT JOIN event_packages ep ON r.package_id = ep.id
    LEFT JOIN locations loc ON r.location_id = loc.id
    ${whereSql}
    ORDER BY r.created_at DESC
    LIMIT ? OFFSET ?
  `;

  const [retailerRows]: any = await pool.query(detailsSql, [...params, limit, offset]);

  const retailers = retailerRows.map((r: any) => {
    const rawPrice = Number(r.package_price || 0);
    const rawPaid = Number(r.actual_amount_paid || 0);
    const displayedPrice = isAdjusted ? Math.round(rawPrice * factor * 100) / 100 : rawPrice;
    const displayedPaid = isAdjusted ? Math.round(rawPaid * factor * 100) / 100 : rawPaid;

    return {
      id: r.id,
      retailer_code: r.retailer_code,
      shop_name: r.shop_name,
      owner_name: r.owner_name || '—',
      contact_no: r.contact_no || '—',
      location_name: r.location_name || '—',
      package_name: r.package_name,
      package_base_price: Number(r.package_base_price || 0).toFixed(2),
      package_gst_amount: Number(r.package_gst_amount || 0).toFixed(2),
      package_price: displayedPrice.toFixed(2),
      actual_amount_paid: displayedPaid.toFixed(2),
      raw_package_price: rawPrice.toFixed(2),
      raw_actual_amount_paid: rawPaid.toFixed(2),
      is_revenue_adjusted: isAdjusted,
      adjustment_factor: factor,
      reduction_percentage: reductionPercentage,
      payment_status: r.payment_status || 'Pending',
      payment_method: r.payment_method || 'RAZORPAY',
      payment_reference: r.payment_reference || '—',
      registration_date: r.registration_date,
      registration_date_display: formatISTDateTime(r.registration_date),
      bsm_id: r.bsm_id,
      bsm_code: r.bsm_code,
      bsm_name: r.bsm_name,
      bsm_phone: r.bsm_phone
    };
  });

  return {
    success: true,
    bsm: bsmInfo,
    dateRange: {
      preset: dateFilter.preset,
      startDate: dateFilter.startDate || null,
      endDate: dateFilter.endDate || null,
      label: dateFilter.label,
    },
    retailers,
    is_revenue_adjusted: isAdjusted,
    adjustment_factor: factor,
    reduction_percentage: reductionPercentage,
    totalCollectedAmount: totalAmountCollected,
    totalPackageValue,
    rawTotalCollectedAmount: rawTotalAmountCollected.toFixed(2),
    raw_total_amount_collected: rawTotalAmountCollected.toFixed(2),
    rawTotalPackageValue: rawTotalPackageValue.toFixed(2),
    raw_total_package_value: rawTotalPackageValue.toFixed(2),
    financials: {
      totalCount: total,
      totalPackageValue,
      totalCollectedAmount: totalAmountCollected,
      rawTotalPackageValue: rawTotalPackageValue.toFixed(2),
      rawTotalCollectedAmount: rawTotalAmountCollected.toFixed(2),
      raw_total_package_value: rawTotalPackageValue.toFixed(2),
      raw_total_amount_collected: rawTotalAmountCollected.toFixed(2),
      is_revenue_adjusted: isAdjusted,
      adjustment_factor: factor,
      reduction_percentage: reductionPercentage,
    },
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    }
  };
}

/**
 * Escapes a cell value for RFC-4180 CSV export.
 */
function escapeCsv(value: any): string {
  if (value === null || value === undefined) return '""';
  const str = String(value).replace(/"/g, '""');
  return `"${str}"`;
}

/**
 * 3. EXPORT REPORTS AS COMPLIANT CSV (WITH UTF-8 BOM)
 */
export async function generateBsmRetailerExportCsv(pool: any, query: BsmReportQuery = {}, type: 'summary' | 'details' = 'summary'): Promise<{ filename: string; csv: string }> {
  const timestamp = formatISTDateTime(new Date());
  const dateFilter = buildReportDateFilter(query, 'r.created_at');

  if (type === 'summary') {
    const reportData = await getBsmRetailerRegistrationReport(pool, { ...query, limit: 10000 });
    const bsms = reportData.bsms || [];
    const summary = reportData.summary;

    const rows: string[] = [];

    // Header metadata
    rows.push(escapeCsv(`DHANLAKSHMI MAHAEVENTS — ${levelLabel('BSM', 'upper')}-WISE RETAILER REGISTRATION & REVENUE REPORT`));
    rows.push(`${escapeCsv("Filter Date Range:")},${escapeCsv(reportData.dateRange.label)}`);
    rows.push(`${escapeCsv("Status Filter:")},${escapeCsv(query.status === 'registered' ? 'With Registrations' : query.status === 'zero' ? 'No Registrations' : `All ${levelPluralLabel('BSM')}`)}`);
    rows.push(`${escapeCsv("Generated At (IST):")},${escapeCsv(timestamp)}`);
    rows.push(`${escapeCsv(`Total ${levelPluralLabel('BSM')} in Scope:`)},${escapeCsv(summary.totalBsms)}`);
    rows.push(`${escapeCsv(`${levelPluralLabel('BSM')} With Registrations:`)},${escapeCsv(summary.bsmsWithRegistrations)}`);
    rows.push(`${escapeCsv(`${levelPluralLabel('BSM')} With No Registrations:`)},${escapeCsv(summary.bsmsNoRegistrations)}`);
    // Reconciled export totals computed directly from the exported BSM rows (original unadjusted amounts)
    const exportTotalRetailers = bsms.reduce((acc: number, b: any) => acc + (Number(b.total_retailers) || 0), 0);
    const exportTotalPackage = bsms.reduce((acc: number, b: any) => acc + (parseFloat(b.raw_total_package_value ?? b.total_package_value ?? '0') || 0), 0);
    const exportTotalCollected = bsms.reduce((acc: number, b: any) => acc + (parseFloat(b.raw_total_amount_collected ?? b.total_amount_collected ?? '0') || 0), 0);
    const formattedExportPackage = exportTotalPackage.toFixed(2);
    const formattedExportCollected = exportTotalCollected.toFixed(2);

    rows.push(`${escapeCsv("Total Retailers Registered:")},${escapeCsv(exportTotalRetailers)}`);
    rows.push(`${escapeCsv("Total Package Value (INR):")},${escapeCsv(formattedExportPackage)}`);
    rows.push(`${escapeCsv("Total Amount Collected (INR):")},${escapeCsv(formattedExportCollected)}`);
    rows.push(""); // Empty separator line

    // Column Headers
    rows.push([
      escapeCsv(`${levelLabel('BSM')} Code`),
      escapeCsv(`${levelLabel('BSM')} Name`),
      escapeCsv(`${levelLabel('BSM')} Phone`),
      escapeCsv("Assigned Territory / Area"),
      escapeCsv("Registration Status"),
      escapeCsv("Retailers Registered"),
      escapeCsv("Total Package Value (INR)"),
      escapeCsv("Total Amount Collected (INR)"),
      escapeCsv("Registration Date Range")
    ].join(','));

    // Data rows — show full original amounts
    for (const b of bsms) {
      rows.push([
        escapeCsv(b.bsm_code),
        escapeCsv(b.bsm_name),
        escapeCsv(b.bsm_phone),
        escapeCsv(b.assigned_territory),
        escapeCsv(b.registration_status || b.status || (b.total_retailers > 0 ? 'Registered' : 'No Registrations')),
        escapeCsv(b.total_retailers),
        escapeCsv(b.raw_total_package_value ?? b.total_package_value),
        escapeCsv(b.raw_total_amount_collected ?? b.total_amount_collected),
        escapeCsv(b.date_range_display)
      ].join(','));
    }

    // Totals row — strictly reconciles with detail rows
    rows.push([
      escapeCsv(`TOTAL (${bsms.length} ${levelPluralLabel('BSM')})`),
      escapeCsv(""),
      escapeCsv(""),
      escapeCsv(""),
      escapeCsv(""),
      escapeCsv(exportTotalRetailers),
      escapeCsv(formattedExportPackage),
      escapeCsv(formattedExportCollected),
      escapeCsv("")
    ].join(','));

    // UTF-8 BOM (\uFEFF) ensures Excel opens multilingual Marathi/English names cleanly
    const csvContent = '\uFEFF' + rows.join('\r\n');
    const safeStatus = query.status ? `_${query.status}` : '';
    const safeDate = dateFilter.startDate ? `${dateFilter.startDate}_to_${dateFilter.endDate}` : dateFilter.preset;
    const filename = `${levelLabel('BSM')}_Retailer_Registration_Summary${safeStatus}_${safeDate}.csv`;

    return { filename, csv: csvContent };
  } else {
    // Details Export
    const detailsData = await getBsmRetailerDetails(pool, { ...query, page: 1, limit: 100000 });
    const retailers = detailsData.retailers || [];
    const bsm = detailsData.bsm;

    // Reconciled export totals computed directly from the exported retailer rows (original unadjusted amounts)
    const exportTotalCount = retailers.length;
    const exportTotalPackage = retailers.reduce((acc: number, r: any) => acc + (parseFloat(r.raw_package_price ?? r.package_price ?? '0') || 0), 0);
    const exportTotalCollected = retailers.reduce((acc: number, r: any) => acc + (parseFloat(r.raw_actual_amount_paid ?? r.actual_amount_paid ?? '0') || 0), 0);
    const formattedExportPackage = exportTotalPackage.toFixed(2);
    const formattedExportCollected = exportTotalCollected.toFixed(2);

    const rows: string[] = [];

    // Header metadata
    rows.push(escapeCsv("DHANLAKSHMI MAHAEVENTS — RETAILER REGISTRATION DETAILS REPORT"));
    if (bsm) {
      rows.push(`${escapeCsv(`Filtered ${levelLabel('BSM')}:`)},${escapeCsv(`${bsm.bsm_code} - ${bsm.bsm_name} (${bsm.assigned_territory})`)}`);
    } else {
      rows.push(`${escapeCsv(`Filtered ${levelLabel('BSM')}:`)},${escapeCsv(`All ${levelPluralLabel('BSM')}`)}`);
    }
    rows.push(`${escapeCsv("Filter Date Range:")},${escapeCsv(detailsData.dateRange.label)}`);
    rows.push(`${escapeCsv("Status Filter:")},${escapeCsv(query.status === 'registered' ? 'With Registrations' : query.status === 'zero' ? 'No Registrations' : `All ${levelPluralLabel('BSM')}`)}`);
    rows.push(`${escapeCsv("Generated At (IST):")},${escapeCsv(timestamp)}`);
    rows.push(`${escapeCsv("Total Retailers:")},${escapeCsv(exportTotalCount)}`);
    rows.push(`${escapeCsv("Total Package Value (INR):")},${escapeCsv(formattedExportPackage)}`);
    rows.push(`${escapeCsv("Total Amount Collected (INR):")},${escapeCsv(formattedExportCollected)}`);
    rows.push(""); // Empty separator line

    // Column Headers
    rows.push([
      escapeCsv("Retailer ID"),
      escapeCsv("Shop Name"),
      escapeCsv("Owner Name"),
      escapeCsv("Mobile Number"),
      escapeCsv("Location / Area"),
      escapeCsv(`${levelLabel('BSM')} Code`),
      escapeCsv(`${levelLabel('BSM')} Name`),
      escapeCsv("Package Name"),
      escapeCsv("Package Price (INR)"),
      escapeCsv("Actual Amount Paid (INR)"),
      escapeCsv("Payment Status"),
      escapeCsv("Payment Method"),
      escapeCsv("Payment Reference / UTR"),
      escapeCsv("Registration Date (IST)")
    ].join(','));

    // Data rows — show full original amounts
    for (const r of retailers) {
      rows.push([
        escapeCsv(r.retailer_code),
        escapeCsv(r.shop_name),
        escapeCsv(r.owner_name),
        escapeCsv(r.contact_no),
        escapeCsv(r.location_name),
        escapeCsv(r.bsm_code),
        escapeCsv(r.bsm_name),
        escapeCsv(r.package_name),
        escapeCsv(r.raw_package_price ?? r.package_price),
        escapeCsv(r.raw_actual_amount_paid ?? r.actual_amount_paid),
        escapeCsv(r.payment_status),
        escapeCsv(r.payment_method),
        escapeCsv(r.payment_reference),
        escapeCsv(r.registration_date_display)
      ].join(','));
    }

    // Totals row — strictly reconciles with detail rows
    rows.push([
      escapeCsv("TOTAL"),
      escapeCsv(""),
      escapeCsv(""),
      escapeCsv(""),
      escapeCsv(""),
      escapeCsv(""),
      escapeCsv(""),
      escapeCsv(""),
      escapeCsv(formattedExportPackage),
      escapeCsv(formattedExportCollected),
      escapeCsv(""),
      escapeCsv(""),
      escapeCsv(""),
      escapeCsv("")
    ].join(','));

    const csvContent = '\uFEFF' + rows.join('\r\n');
    const safeBsm = bsm ? `_${bsm.bsm_code}` : '';
    const safeDate = dateFilter.startDate ? `${dateFilter.startDate}_to_${dateFilter.endDate}` : dateFilter.preset;
    const filename = `Retailer_Registration_Details${safeBsm}_${safeDate}.csv`;

    return { filename, csv: csvContent };
  }
}
