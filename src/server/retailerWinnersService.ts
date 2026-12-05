import ExcelJS from 'exceljs';
import type { Pool } from 'mysql2/promise';
import { formatISTDateTime, getTodayIST } from '../utils/timezone';
import { levelLabel } from '../utils/levelLabels';
import { buildRetailerSearchClause, normalizeRetailerSearch } from './retailerSearch';

export interface RetailerWinnerRecord {
  id: number;
  customer_id: number;
  customer_name: string;
  customer_mobile: string;
  loan_number: string;
  coupon_id: string;
  coupon_code: string;
  serial_no: string | null;
  prize_id: number;
  prize_name: string;
  prize_image: string | null;
  prize_tier: number;
  draw_level: 'BSM' | 'ASM' | 'RSM' | 'ZSM';
  location_id: number | null;
  location_name: string;
  batch_id: string;
  declared_at: string;
  declared_at_ist: string;
}

export interface RetailerPrizeCount {
  prize_id: number;
  prize_name: string;
  prize_image: string | null;
  prize_tier: number;
  count: number;
}

export interface RetailerWinnersResult {
  retailer_id: number;
  shop_name: string | null;
  winners: RetailerWinnerRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  summary: {
    total_winners: number;
    filtered_total: number;
    prize_counts: RetailerPrizeCount[];
  };
}

const DECLARED_BASE_FROM_WHERE = `
  FROM winners w
  JOIN draw_batches db
    ON db.batch_id = w.batch_id
   AND db.status = 'COMPLETED'
  JOIN prizes p ON p.id = w.prize_id
  JOIN customers c ON c.id = w.customer_id
  JOIN coupons cou ON cou.id = w.coupon_id
  JOIN retailers r ON r.id = w.retailer_id
  LEFT JOIN customer_coupons cc ON cc.coupon_id = w.coupon_id
  LEFT JOIN locations loc_snap ON loc_snap.id = w.location_id
  LEFT JOIN locations loc_ret ON loc_ret.id = r.location_id
 WHERE w.retailer_id = ?
   AND cou.retailer_id = ?
   AND w.announced = 1
   AND NOT EXISTS (
     SELECT 1
       FROM winners_reverted wr
      WHERE wr.id = w.id
         OR (wr.coupon_id = w.coupon_id AND wr.batch_id = w.batch_id)
   )
`;

function buildDeclaredFilter(retailerId: number, searchRaw?: string): { whereSql: string; params: any[] } {
  // Escaped, parameterised LIKE; too-short input returns the normal list (see retailerSearch.ts)
  const search = buildRetailerSearchClause(normalizeRetailerSearch(searchRaw), {
    text: [
      'c.name',
      "COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''), NULLIF(TRIM(c.loan_number), ''), '')",
      'w.coupon_id',
      "COALESCE(cou.serial_no, '')",
    ],
    mobile: ['c.mobile'],
  });
  return {
    whereSql: `${DECLARED_BASE_FROM_WHERE}${search.sql}`,
    params: [retailerId, retailerId, ...search.params],
  };
}

function mapWinnerRow(row: any): RetailerWinnerRecord {
  const declaredRaw = row.declared_at || row.won_at;
  return {
    id: Number(row.id),
    customer_id: Number(row.customer_id),
    customer_name: String(row.customer_name || ''),
    customer_mobile: String(row.customer_mobile || ''),
    loan_number: String(row.loan_number || ''),
    coupon_id: String(row.coupon_id || ''),
    coupon_code: String(row.coupon_id || ''),
    serial_no: row.serial_no ? String(row.serial_no) : null,
    prize_id: Number(row.prize_id),
    prize_name: String(row.prize_name || 'Prize'),
    prize_image: row.prize_image ? String(row.prize_image) : null,
    prize_tier: Number(row.prize_tier || 1),
    draw_level: row.draw_level,
    location_id: row.location_id !== null && row.location_id !== undefined ? Number(row.location_id) : null,
    location_name: String(row.location_name || ''),
    batch_id: String(row.batch_id || ''),
    declared_at: declaredRaw ? new Date(declaredRaw).toISOString() : '',
    declared_at_ist: declaredRaw ? formatISTDateTime(declaredRaw) : '',
  };
}

const WINNER_SELECT_COLUMNS = `
  SELECT
    w.id,
    w.customer_id,
    c.name AS customer_name,
    c.mobile AS customer_mobile,
    COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''), NULLIF(TRIM(c.loan_number), ''), '') AS loan_number,
    w.coupon_id,
    cou.serial_no,
    w.prize_id,
    p.name AS prize_name,
    p.image_url AS prize_image,
    p.tier AS prize_tier,
    db.draw_level,
    COALESCE(w.location_id, r.location_id) AS location_id,
    COALESCE(NULLIF(TRIM(loc_snap.location_name), ''), NULLIF(TRIM(loc_ret.location_name), ''), db.scope_name, '') AS location_name,
    w.batch_id,
    COALESCE(db.completed_at, w.won_at) AS declared_at,
    w.won_at
`;

/**
 * Fetches declared lucky-draw winners strictly scoped to an authenticated retailer ID.
 * Excludes unannounced, IN_PROGRESS, REVERTED batches, and rows in winners_reverted.
 * Returns full customer mobile numbers because these are the retailer's own customers.
 */
export async function getRetailerDeclaredWinners(
  pool: Pool,
  options: {
    retailerId: number;
    shopName?: string | null;
    page?: number | string;
    limit?: number | string;
    search?: string;
  }
): Promise<RetailerWinnersResult> {
  const retailerId = Number(options.retailerId);
  const page = Math.max(1, parseInt(String(options.page || '1'), 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(String(options.limit || '25'), 10) || 25));
  const offset = (page - 1) * limit;

  const { whereSql: allWhere, params: allParams } = buildDeclaredFilter(retailerId);
  const { whereSql: filteredWhere, params: filteredParams } = buildDeclaredFilter(retailerId, options.search);

  const [
    [prizeSummaryRows],
    [[filteredCountRow]],
    [winnerRows],
  ]: any = await Promise.all([
    pool.query(
      `SELECT p.id AS prize_id, p.name AS prize_name, p.image_url AS prize_image, p.tier AS prize_tier, COUNT(w.id) AS count
       ${allWhere}
       GROUP BY p.id, p.name, p.image_url, p.tier
       ORDER BY count DESC, p.tier ASC, p.id ASC`,
      allParams
    ),
    pool.query(`SELECT COUNT(*) AS total ${filteredWhere}`, filteredParams),
    pool.query(
      `${WINNER_SELECT_COLUMNS}
       ${filteredWhere}
       ORDER BY COALESCE(db.completed_at, w.won_at) DESC, w.id DESC
       LIMIT ? OFFSET ?`,
      [...filteredParams, limit, offset]
    ),
  ]);

  const prizeCounts: RetailerPrizeCount[] = (prizeSummaryRows || []).map((row: any) => ({
    prize_id: Number(row.prize_id),
    prize_name: String(row.prize_name || 'Prize'),
    prize_image: row.prize_image ? String(row.prize_image) : null,
    prize_tier: Number(row.prize_tier || 1),
    count: Number(row.count || 0),
  }));

  const totalShopWinners = prizeCounts.reduce((acc, item) => acc + item.count, 0);
  const filteredTotal = Number(filteredCountRow?.total || 0);
  const totalPages = filteredTotal > 0 ? Math.ceil(filteredTotal / limit) : 1;

  return {
    retailer_id: retailerId,
    shop_name: options.shopName || null,
    winners: (winnerRows || []).map(mapWinnerRow),
    pagination: {
      page,
      limit,
      total: filteredTotal,
      total_pages: totalPages,
    },
    summary: {
      total_winners: totalShopWinners,
      filtered_total: filteredTotal,
      prize_counts: prizeCounts,
    },
  };
}

/**
 * Generates an Excel (.xlsx) workbook of all declared winners matching the authenticated
 * retailer's ID and optional search filter.
 */
export async function exportRetailerWinnersWorkbook(
  pool: Pool,
  options: {
    retailerId: number;
    shopName?: string | null;
    search?: string;
  }
): Promise<{ buffer: Buffer; filename: string; count: number }> {
  const retailerId = Number(options.retailerId);
  const { whereSql, params } = buildDeclaredFilter(retailerId, options.search);

  const [rows]: any = await pool.query(
    `${WINNER_SELECT_COLUMNS}
     ${whereSql}
     ORDER BY COALESCE(db.completed_at, w.won_at) DESC, w.id DESC`,
    params
  );

  const winners: RetailerWinnerRecord[] = (rows || []).map(mapWinnerRow);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'B.J. Dhanlakshmi Mahaevents';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Shop Winners');
  sheet.addRow([
    options.shopName ? `Declared Winners — ${options.shopName}` : `Declared Winners — Retailer #${retailerId}`,
  ]);
  sheet.getRow(1).font = { bold: true, size: 13 };
  sheet.addRow([`Generated (IST): ${formatISTDateTime(new Date())} | Total Winners: ${winners.length}`]);
  sheet.addRow([]);

  const headerRow = sheet.addRow([
    '#',
    'Customer Name',
    'Mobile Number',
    'Loan No',
    'Coupon Code',
    'Prize',
    'Draw Level',
    'Location',
    'Batch ID',
    'Declared Date (IST)',
  ]);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B1F3A' } };
  });

  winners.forEach((w, idx) => {
    sheet.addRow([
      idx + 1,
      w.customer_name,
      w.customer_mobile,
      w.loan_number,
      w.coupon_code,
      w.prize_name,
      levelLabel(w.draw_level),
      w.location_name,
      w.batch_id,
      w.declared_at_ist,
    ]);
  });

  sheet.columns.forEach((col, i) => {
    const widths = [6, 26, 15, 16, 15, 22, 12, 18, 28, 22];
    col.width = widths[i] || 18;
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const filename = `retailer_winners_${retailerId}_${getTodayIST()}.xlsx`;

  return { buffer, filename, count: winners.length };
}
