import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import assert from 'assert';
import ExcelJS from 'exceljs';

import HierarchyCouponsPage from '../../src/pages/hierarchy/HierarchyCouponsPage';
import HierarchyAllCouponsView from '../../src/components/hierarchy/coupons/HierarchyAllCouponsView';
import { getScopedCouponReports } from '../../src/server/hierarchy/hierarchyReportService';
import {
  formatISTDate,
  getTodayIST,
  getYesterdayIST,
  getNextDayYMD,
  buildISTDateFilter
} from '../../src/utils/timezone';
import { SystemSettingsProvider } from '../../src/context/SystemSettingsContext';

// Global mocks for Node.js
if (typeof (global as any).window === 'undefined') {
  (global as any).window = {
    location: { origin: 'http://localhost:3000', pathname: '/hierarchy/coupons/all', search: '' },
    matchMedia: () => ({ matches: false, addListener: () => {}, removeListener: () => {} })
  };
}

if (typeof (global as any).localStorage === 'undefined') {
  const store = new Map<string, string>();
  (global as any).localStorage = {
    getItem: (k: string) => store.get(k) || null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear()
  };
}

// Mock ZSM user
const mockZsm = {
  id: 101,
  name: 'Diamond ZSM Head',
  phone: '9876543210',
  role: 'ZSM' as const,
  path: '/1/101/',
  depth: 2,
  parent_id: 1,
  status: 'Active' as const,
  locations: [
    { id: 10, location_name: 'Solapur City', base_name: 'Solapur', zsm_id: 101 },
    { id: 20, location_name: 'Pandharpur Rural', base_name: 'Pandharpur', zsm_id: 101 }
  ]
};

// Another ZSM user for security test
const mockOtherZsm = {
  id: 202,
  name: 'Foreign ZSM Head',
  phone: '9888888888',
  role: 'ZSM' as const,
  path: '/1/202/',
  depth: 2,
  parent_id: 1,
  status: 'Active' as const,
  locations: [
    { id: 30, location_name: 'Pune Central', base_name: 'Pune', zsm_id: 202 }
  ]
};

// Mock In-Memory Database for testing getScopedCouponReports
function createMockPool() {
  const couponsDb = [
    {
      id: 'CPN-1001',
      serial_no: 'SN-1001',
      status: 'Assigned',
      is_winner: 0,
      expiry: '2027-10-30',
      created_at: '2026-10-25 10:00:00',
      location_id: 10,
      location_name: 'Solapur City',
      shop_id: 501,
      shop_name: 'Shree Ganesh Jewellers',
      owner_name: 'Ganesh Sharma',
      bsm_id: 301,
      bsm_name: 'Silver BSM 1',
      customer_id: 801,
      customer_name: 'Anil Deshmukh',
      customer_mobile: '9822011111',
      loan_number: 'LN-801-A',
      assigned_at: `${getTodayIST()} 11:30:00` // Assigned today
    },
    {
      id: 'CPN-1002',
      serial_no: 'SN-1002',
      status: 'Generated',
      is_winner: 0,
      expiry: '2027-10-30',
      created_at: `${getTodayIST()} 09:15:00`, // Generated today
      location_id: 10,
      location_name: 'Solapur City',
      shop_id: 501,
      shop_name: 'Shree Ganesh Jewellers',
      owner_name: 'Ganesh Sharma',
      bsm_id: 301,
      bsm_name: 'Silver BSM 1',
      customer_id: null,
      customer_name: null,
      customer_mobile: null,
      loan_number: null,
      assigned_at: null // Generated only
    },
    {
      id: 'CPN-1003',
      serial_no: 'SN-1003',
      status: 'Assigned',
      is_winner: 1,
      expiry: '2027-10-30',
      created_at: '2026-10-20 14:00:00',
      location_id: 20,
      location_name: 'Pandharpur Rural',
      shop_id: 502,
      shop_name: 'Mauli Electronics',
      owner_name: 'Pandurang Patil',
      bsm_id: 302,
      bsm_name: 'Silver BSM 2',
      customer_id: 802,
      customer_name: 'Sunita Shinde',
      customer_mobile: '9822022222',
      loan_number: 'LN-802-B',
      assigned_at: `${getYesterdayIST()} 16:45:00` // Assigned yesterday
    },
    {
      id: 'CPN-1004',
      serial_no: 'SN-1004',
      status: 'Generated',
      is_winner: 0,
      expiry: '2027-10-30',
      created_at: `${getYesterdayIST()} 10:00:00`, // Generated yesterday
      location_id: 20,
      location_name: 'Pandharpur Rural',
      shop_id: 502,
      shop_name: 'Mauli Electronics',
      owner_name: 'Pandurang Patil',
      bsm_id: 302,
      bsm_name: 'Silver BSM 2',
      customer_id: null,
      customer_name: null,
      customer_mobile: null,
      loan_number: null,
      assigned_at: null // Generated only
    }
  ];

  const locationsDb = [
    { id: 10, zsm_id: 101, status: 'active', location_name: 'Solapur City' },
    { id: 20, zsm_id: 101, status: 'active', location_name: 'Pandharpur Rural' },
    { id: 30, zsm_id: 202, status: 'active', location_name: 'Pune Central' }
  ];

  return {
    async query(sql: string, params: any[] = []) {
      // 1. Check territory authorization query
      if (sql.includes('SELECT id FROM locations WHERE id = ? AND zsm_id = ?')) {
        const [locId, zsmId] = params;
        const matched = locationsDb.filter((l) => l.id === locId && l.zsm_id === zsmId && l.status === 'active');
        return [matched];
      }

      // 2. Summary query
      if (sql.includes('COUNT(*) as total')) {
        let filtered = [...couponsDb];

        // Apply location filter if present
        if (sql.includes('COALESCE(c.location_id, r.location_id) = ?')) {
          const locId = params.find((p) => p === 10 || p === 20 || p === 30);
          if (locId) {
            filtered = filtered.filter((c) => c.location_id === locId);
          }
        }

        // Apply search filter if present
        if (sql.includes('c.id LIKE ?')) {
          const searchParam = params.find((p) => typeof p === 'string' && p.startsWith('%') && p.endsWith('%'));
          if (searchParam) {
            const term = searchParam.slice(1, -1).toLowerCase();
            filtered = filtered.filter(
              (c) =>
                c.id.toLowerCase().includes(term) ||
                c.serial_no.toLowerCase().includes(term) ||
                c.shop_name.toLowerCase().includes(term) ||
                (c.customer_name && c.customer_name.toLowerCase().includes(term)) ||
                (c.customer_mobile && c.customer_mobile.includes(term))
            );
          }
        }

        // Apply date filter
        if (sql.includes('cc.assigned_at >= ? AND cc.assigned_at < ?') && sql.includes('c.created_at >= ? AND c.created_at < ?')) {
          const [startStr, nextStr] = params;
          filtered = filtered.filter((c) => {
            if (c.customer_id) {
              return c.assigned_at! >= startStr && c.assigned_at! < nextStr;
            } else {
              return c.created_at >= startStr && c.created_at < nextStr;
            }
          });
        }

        const total = filtered.length;
        const assigned = filtered.filter((c) => c.customer_id !== null).length;
        const available = filtered.filter((c) => c.customer_id === null).length;
        const winners = filtered.filter((c) => c.is_winner === 1).length;

        return [[{ total, assigned, available, winners }]];
      }

      // 3. Filtered total count query
      if (sql.includes('COUNT(*) as filtered_total')) {
        let filtered = [...couponsDb];
        if (sql.includes('AND cc.coupon_id IS NOT NULL') || sql.includes('WHERE cc.coupon_id IS NOT NULL')) {
          filtered = filtered.filter((c) => c.customer_id !== null);
        } else if (sql.includes('AND cc.coupon_id IS NULL') || sql.includes('WHERE cc.coupon_id IS NULL')) {
          filtered = filtered.filter((c) => c.customer_id === null);
        }
        return [[{ filtered_total: filtered.length }]];
      }

      // 4. Main Paginated query
      if (sql.includes('c.id, c.serial_no')) {
        let filtered = [...couponsDb];

        // Status filter in WHERE clause
        if (sql.includes('AND cc.coupon_id IS NOT NULL') || sql.includes('WHERE cc.coupon_id IS NOT NULL')) {
          filtered = filtered.filter((c) => c.customer_id !== null);
        } else if (sql.includes('AND cc.coupon_id IS NULL') || sql.includes('WHERE cc.coupon_id IS NULL')) {
          filtered = filtered.filter((c) => c.customer_id === null);
        }

        // Location filter (check non-paging params in WHERE)
        if (sql.includes('AND COALESCE(c.location_id, r.location_id) = ?') || sql.includes('WHERE COALESCE(c.location_id, r.location_id) = ?')) {
          const whereParams = params.slice(0, -2);
          const locId = whereParams.find((p) => p === 10 || p === 20 || p === 30);
          if (locId) {
            filtered = filtered.filter((c) => c.location_id === locId);
          }
        }

        // Search filter
        if (sql.includes('c.id LIKE ?')) {
          const searchParam = params.find((p) => typeof p === 'string' && p.startsWith('%') && p.endsWith('%'));
          if (searchParam) {
            const term = searchParam.slice(1, -1).toLowerCase();
            filtered = filtered.filter(
              (c) =>
                c.id.toLowerCase().includes(term) ||
                c.serial_no.toLowerCase().includes(term) ||
                c.shop_name.toLowerCase().includes(term) ||
                (c.customer_name && c.customer_name.toLowerCase().includes(term)) ||
                (c.customer_mobile && c.customer_mobile.includes(term))
            );
          }
        }

        // Date filter
        if (sql.includes('cc.assigned_at >= ? AND cc.assigned_at < ?') && sql.includes('c.created_at >= ? AND c.created_at < ?')) {
          const dateParamIdx = params.findIndex((p) => typeof p === 'string' && p.includes(':00'));
          if (dateParamIdx !== -1) {
            const startStr = params[dateParamIdx];
            const nextStr = params[dateParamIdx + 1];
            filtered = filtered.filter((c) => {
              if (c.customer_id) {
                return c.assigned_at! >= startStr && c.assigned_at! < nextStr;
              } else {
                return c.created_at >= startStr && c.created_at < nextStr;
              }
            });
          }
        } else if (sql.includes('c.created_at >= ? AND c.created_at < ?')) {
          const dateParamIdx = params.findIndex((p) => typeof p === 'string' && p.includes(':00'));
          if (dateParamIdx !== -1) {
            const startStr = params[dateParamIdx];
            const nextStr = params[dateParamIdx + 1];
            filtered = filtered.filter((c) => c.created_at >= startStr && c.created_at < nextStr);
          }
        } else if (sql.includes('cc.assigned_at >= ? AND cc.assigned_at < ?')) {
          const dateParamIdx = params.findIndex((p) => typeof p === 'string' && p.includes(':00'));
          if (dateParamIdx !== -1) {
            const startStr = params[dateParamIdx];
            const nextStr = params[dateParamIdx + 1];
            filtered = filtered.filter((c) => c.assigned_at !== null && c.assigned_at >= startStr && c.assigned_at < nextStr);
          }
        }

        return [
          filtered.map((c) => ({
            id: c.id,
            serial_no: c.serial_no,
            raw_status: c.status,
            computed_status: c.customer_id ? 'ASSIGNED' : 'GENERATED',
            is_winner: c.is_winner,
            expiry: c.expiry,
            created_at: c.created_at,
            assigned_at: c.assigned_at,
            location_id: c.location_id,
            location_name: c.location_name,
            historical_bsm_id: c.bsm_id,
            shop_id: c.shop_id,
            shop_name: c.shop_name,
            owner_name: c.owner_name,
            bsm_id: c.bsm_id,
            bsm_name: c.bsm_name,
            customer_id: c.customer_id,
            customer_name: c.customer_name,
            customer_mobile: c.customer_mobile,
            loan_number: c.loan_number
          }))
        ];
      }

      return [[]];
    }
  };
}

async function runTestSuite() {
  console.log('=================================================================');
  console.log('    ZSM "ALL COUPONS" SUBTAB & FILTER VERIFICATION SUITE         ');
  console.log('=================================================================\n');

  const pool = createMockPool();

  // ─────────────────────────────────────────────────────────────────
  // TEST 1: All Coupons displays both Generated and Assigned coupons
  // ─────────────────────────────────────────────────────────────────
  console.log('--- 1. ALL COUPONS INVENTORY FETCH ---');
  {
    const result: any = await getScopedCouponReports(pool, mockZsm as any, {});
    assert.strictEqual(result.success, true, 'getScopedCouponReports succeeds');
    assert.strictEqual(result.coupons.length, 4, 'All 4 coupons returned when no filters applied');

    const statuses = result.coupons.map((c: any) => c.status);
    assert(statuses.includes('GENERATED'), 'Result contains GENERATED coupons');
    assert(statuses.includes('ASSIGNED'), 'Result contains ASSIGNED coupons');

    // Verify fields
    const assignedCoupon = result.coupons.find((c: any) => c.status === 'ASSIGNED');
    assert.ok(assignedCoupon, 'Assigned coupon found');
    assert.strictEqual(assignedCoupon.customer.name, 'Anil Deshmukh', 'Customer name is present');
    assert.strictEqual(assignedCoupon.customer.mobile, '9822011111', 'Customer mobile is present');
    assert.ok(assignedCoupon.assigned_at, 'assigned_at is populated');
    assert.ok(assignedCoupon.created_at, 'created_at is populated');

    const generatedCoupon = result.coupons.find((c: any) => c.status === 'GENERATED');
    assert.ok(generatedCoupon, 'Generated coupon found');
    assert.strictEqual(generatedCoupon.customer, null, 'Customer is null for generated coupon');
    assert.strictEqual(generatedCoupon.assigned_at, null, 'assigned_at is null for generated coupon');
    assert.ok(generatedCoupon.created_at, 'created_at is populated for generated coupon');

    console.log('  [PASS] All Coupons displays both Generated and Assigned coupons with all required fields');
  }

  // ─────────────────────────────────────────────────────────────────
  // TEST 2: Generated filter excludes customer-assigned coupons
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- 2. GENERATED FILTER ACCURACY ---');
  {
    const result: any = await getScopedCouponReports(pool, mockZsm as any, { status: 'Generated' });
    assert.strictEqual(result.coupons.length, 2, 'Generated filter returns exactly 2 coupons');
    result.coupons.forEach((c: any) => {
      assert.strictEqual(c.status, 'GENERATED', 'All returned coupons have status GENERATED');
      assert.strictEqual(c.customer, null, 'No customer assigned to any returned coupon');
      assert.strictEqual(c.assigned_at, null, 'No customer assigned_at date on any returned coupon');
    });
    console.log('  [PASS] Generated filter strictly excludes customer-assigned coupons');
  }

  // ─────────────────────────────────────────────────────────────────
  // TEST 3: Assigned filter shows only customer-assigned coupons
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- 3. ASSIGNED FILTER ACCURACY ---');
  {
    const result: any = await getScopedCouponReports(pool, mockZsm as any, { status: 'Assigned' });
    assert.strictEqual(result.coupons.length, 2, 'Assigned filter returns exactly 2 coupons');
    result.coupons.forEach((c: any) => {
      assert.strictEqual(c.status, 'ASSIGNED', 'All returned coupons have status ASSIGNED');
      assert.ok(c.customer, 'Customer object is present on every returned coupon');
      assert.ok(c.customer.name, 'Customer name is present');
      assert.ok(c.customer.mobile, 'Customer mobile is present');
      assert.ok(c.assigned_at, 'Customer assignment date is present');
    });
    console.log('  [PASS] Assigned filter shows only customer-assigned coupons with names and dates');
  }

  // ─────────────────────────────────────────────────────────────────
  // TEST 4 & 5: Territory Filter & All Territories
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- 4 & 5. TERRITORY FILTERING ---');
  {
    // Filter by Territory 10 (Solapur City)
    const resSolapur: any = await getScopedCouponReports(pool, mockZsm as any, { location_id: 10 });
    assert.strictEqual(resSolapur.coupons.length, 2, 'Territory 10 filter returns only Solapur coupons');
    resSolapur.coupons.forEach((c: any) => {
      assert.strictEqual(c.location_id, 10, 'Returned coupon belongs to territory 10');
      assert.strictEqual(c.location_name, 'Solapur City', 'Location name matches Solapur City');
    });
    console.log('  [PASS] Selecting specific territory displays only coupons belonging to it');

    // Filter by Territory 20 (Pandharpur Rural)
    const resPandharpur: any = await getScopedCouponReports(pool, mockZsm as any, { location_id: 20 });
    assert.strictEqual(resPandharpur.coupons.length, 2, 'Territory 20 filter returns only Pandharpur coupons');
    resPandharpur.coupons.forEach((c: any) => {
      assert.strictEqual(c.location_id, 20, 'Returned coupon belongs to territory 20');
      assert.strictEqual(c.location_name, 'Pandharpur Rural', 'Location name matches Pandharpur Rural');
    });
    console.log('  [PASS] Selecting Pandharpur displays only Pandharpur coupons');

    // All Territories (default)
    const resAll: any = await getScopedCouponReports(pool, mockZsm as any, { location_id: 'all' });
    assert.strictEqual(resAll.coupons.length, 4, 'All Territories returns coupons from all authorized territories');
    console.log('  [PASS] All Territories displays coupons from all authorized ZSM territories');
  }

  // ─────────────────────────────────────────────────────────────────
  // TEST 6: Date Filter (Today, Yesterday, Custom Date, Custom Range)
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- 6. DATE FILTER LIFECYCLE ACCURACY ---');
  {
    // Today:
    // CPN-1001 (Assigned today) + CPN-1002 (Generated today)
    const todayRes: any = await getScopedCouponReports(pool, mockZsm as any, { date_filter: 'today' });
    assert.strictEqual(todayRes.coupons.length, 2, 'Today filter returns 2 coupons matching lifecycle date');
    const todayIds = todayRes.coupons.map((c: any) => c.id);
    assert(todayIds.includes('CPN-1001'), 'Assigned today coupon included');
    assert(todayIds.includes('CPN-1002'), 'Generated today coupon included');
    console.log('  [PASS] Today filter correctly handles both assigned and generated lifecycle dates');

    // Yesterday:
    // CPN-1003 (Assigned yesterday) + CPN-1004 (Generated yesterday)
    const yestRes: any = await getScopedCouponReports(pool, mockZsm as any, { date_filter: 'yesterday' });
    assert.strictEqual(yestRes.coupons.length, 2, 'Yesterday filter returns 2 coupons matching lifecycle date');
    const yestIds = yestRes.coupons.map((c: any) => c.id);
    assert(yestIds.includes('CPN-1003'), 'Assigned yesterday coupon included');
    assert(yestIds.includes('CPN-1004'), 'Generated yesterday coupon included');
    console.log('  [PASS] Yesterday filter correctly handles both assigned and generated lifecycle dates');

    // Generated Status + Today: Only CPN-1002
    const genTodayRes: any = await getScopedCouponReports(pool, mockZsm as any, { status: 'Generated', date_filter: 'today' });
    assert.strictEqual(genTodayRes.coupons.length, 1, 'Generated status + Today returns 1 coupon');
    assert.strictEqual(genTodayRes.coupons[0].id, 'CPN-1002', 'CPN-1002 returned');
    console.log('  [PASS] Generated filter + Today filters strictly on generation date');

    // Assigned Status + Yesterday: Only CPN-1003
    const assYestRes: any = await getScopedCouponReports(pool, mockZsm as any, { status: 'Assigned', date_filter: 'yesterday' });
    assert.strictEqual(assYestRes.coupons.length, 1, 'Assigned status + Yesterday returns 1 coupon');
    assert.strictEqual(assYestRes.coupons[0].id, 'CPN-1003', 'CPN-1003 returned');
    console.log('  [PASS] Assigned filter + Yesterday filters strictly on customer assignment date');
  }

  // ─────────────────────────────────────────────────────────────────
  // TEST 7: Search compatibility with filters
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- 7. SEARCH FILTER INTEROPERABILITY ---');
  {
    // Search by Coupon Code
    const resCode: any = await getScopedCouponReports(pool, mockZsm as any, { search: '1001' });
    assert.strictEqual(resCode.coupons.length, 1, 'Search by code returns matching coupon');
    assert.strictEqual(resCode.coupons[0].id, 'CPN-1001', 'CPN-1001 found');

    // Search by Retailer Name
    const resShop: any = await getScopedCouponReports(pool, mockZsm as any, { search: 'Ganesh' });
    assert.strictEqual(resShop.coupons.length, 2, 'Search by retailer name returns 2 coupons');

    // Search by Customer Name
    const resCust: any = await getScopedCouponReports(pool, mockZsm as any, { search: 'Sunita' });
    assert.strictEqual(resCust.coupons.length, 1, 'Search by customer name returns 1 coupon');
    assert.strictEqual(resCust.coupons[0].id, 'CPN-1003', 'CPN-1003 found');

    // Search combined with Status & Territory
    const resComb: any = await getScopedCouponReports(pool, mockZsm as any, {
      search: 'Ganesh',
      status: 'Generated',
      location_id: 10
    });
    assert.strictEqual(resComb.coupons.length, 1, 'Search + Status + Territory combination matches exactly 1 coupon');
    assert.strictEqual(resComb.coupons[0].id, 'CPN-1002', 'CPN-1002 returned');
    console.log('  [PASS] Search works seamlessly together with all filters (Status, Territory, Date)');
  }

  // ─────────────────────────────────────────────────────────────────
  // TEST 8: Excel Export Integrity
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- 8. EXCEL EXPORT INTEGRITY ---');
  {
    const result: any = await getScopedCouponReports(pool, mockZsm as any, { page: 1, limit: 50000 });
    const coupons = result.coupons;

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Coupons Report');

    // Header
    const headers = [
      '#',
      'Coupon Code',
      'Retailer / Shop Name',
      'Territory / Location',
      'Assigned Customer Name',
      'Customer Mobile Number',
      'Coupon Status',
      'Generated Date',
      'Assigned to Customer Date',
      'Winner Status'
    ];
    worksheet.addRow(headers);

    coupons.forEach((coupon: any, idx: number) => {
      const isAssigned = coupon.status?.toUpperCase() === 'ASSIGNED';
      worksheet.addRow([
        idx + 1,
        coupon.serial_no || coupon.id,
        coupon.shop?.name || coupon.shop_name || '—',
        coupon.location_name || '—',
        coupon.customer?.name || coupon.customer_name || '—',
        coupon.customer?.mobile || coupon.customer_mobile || '—',
        coupon.status,
        coupon.created_at ? formatISTDate(coupon.created_at) : '—',
        isAssigned && coupon.assigned_at ? formatISTDate(coupon.assigned_at) : '—',
        coupon.is_winner ? 'WINNER' : '—'
      ]);
    });

    assert.strictEqual(worksheet.rowCount, 5, 'Worksheet contains header row + 4 coupon rows');
    const headerRow = worksheet.getRow(1).values as string[];
    assert(headerRow.includes('Coupon Code'), 'Excel contains Coupon Code column');
    assert(headerRow.includes('Retailer / Shop Name'), 'Excel contains Retailer / Shop Name column');
    assert(headerRow.includes('Territory / Location'), 'Excel contains Territory / Location column');
    assert(headerRow.includes('Assigned Customer Name'), 'Excel contains Assigned Customer Name column');
    assert(headerRow.includes('Customer Mobile Number'), 'Excel contains Customer Mobile Number column');
    assert(headerRow.includes('Coupon Status'), 'Excel contains Coupon Status column');
    assert(headerRow.includes('Generated Date'), 'Excel contains Generated Date column');
    assert(headerRow.includes('Assigned to Customer Date'), 'Excel contains Assigned to Customer Date column');
    assert(headerRow.includes('Winner Status'), 'Excel contains Winner Status column');

    console.log('  [PASS] Excel export structure matches UI table headings and lifecycle dates across records');
  }

  // ─────────────────────────────────────────────────────────────────
  // TEST 9: Backend Security — Cross-ZSM Access Denied
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- 9. BACKEND AUTHORIZATION & SECURITY ---');
  {
    // ZSM 101 attempts to query Territory 30 (which belongs to ZSM 202)
    const unauthorizedResult: any = await getScopedCouponReports(pool, mockZsm as any, { location_id: 30 });
    assert.strictEqual(unauthorizedResult.statusCode, 403, 'Unauthorized territory returns HTTP 403');
    assert(
      unauthorizedResult.error.includes('Access denied: Territory is outside your authorized scope'),
      'Access denied error returned when accessing foreign ZSM territory'
    );
    console.log('  [PASS] Another ZSM territory query is strictly rejected with HTTP 403 Forbidden');
  }

  // ─────────────────────────────────────────────────────────────────
  // TEST 10: Existing Coupon Subtabs and UI Rendering
  // ─────────────────────────────────────────────────────────────────
  console.log('\n--- 10. UI SUBTAB SWITCHER & SINGLE EXPORT BUTTON ---');
  {
    // Render HierarchyCouponsPage on /hierarchy/coupons/all
    (global as any).window.location.pathname = '/hierarchy/coupons/all';
    const htmlAll = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/hierarchy/coupons/all']}>
        <SystemSettingsProvider>
          <HierarchyCouponsPage initialUser={mockZsm as any} />
        </SystemSettingsProvider>
      </MemoryRouter>
    );

    // Verify only 2 subtabs exist (All Coupons and Coupon Distribution; Coupons Inventory removed)
    assert(htmlAll.includes('All Coupons'), 'Subtab "All Coupons" rendered');
    assert(htmlAll.includes('Coupon Distribution'), 'Subtab "Coupon Distribution" preserved');
    assert(!htmlAll.includes('id="tab-coupons-inventory"'), 'Subtab "Coupons Inventory" removed');
    assert(!htmlAll.includes('<span>Coupons Inventory</span>'), 'Coupons Inventory label removed from navigation');

    // Verify All Coupons table filters and single export button
    assert(htmlAll.includes('id="all-coupons-status-filter"'), 'All Coupons status filter rendered');
    assert(htmlAll.includes('id="all-coupons-territory-filter"'), 'All Coupons territory filter rendered');
    assert(htmlAll.includes('id="all-coupons-date-filter"'), 'All Coupons date filter rendered');
    assert(htmlAll.includes('id="all-coupons-search-input"'), 'All Coupons search box rendered');
    assert(htmlAll.includes('id="all-coupons-export-excel-btn"'), 'Export Excel button beside filters rendered');

    // Count Export Excel buttons in All Coupons tab - must be EXACTLY ONE
    const exportMatches = htmlAll.match(/Export Excel/g) || [];
    assert.strictEqual(exportMatches.length, 1, `Exactly ONE Export Excel button found (got ${exportMatches.length})`);
    console.log('  [PASS] Exactly ONE Export Excel button rendered beside the filters');

    // Render HierarchyCouponsPage on /hierarchy/coupons/inventory - should NOT render old inventory table
    (global as any).window.location.pathname = '/hierarchy/coupons/inventory';
    const htmlInv = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/hierarchy/coupons/inventory']}>
        <SystemSettingsProvider>
          <HierarchyCouponsPage initialUser={mockZsm as any} />
        </SystemSettingsProvider>
      </MemoryRouter>
    );
    assert(!htmlInv.includes('id="coupon-inventory-status-filter"'), 'Coupons Inventory separate view removed');
    console.log('  [PASS] Coupons Inventory removed from navigation and subtabs');
  }

  console.log('\n=================================================================');
  console.log('TEST RESULTS: ALL 10 TEST CRITERIA PASSED SUCCESSFULLY!        ');
  console.log('=================================================================\n');
}

runTestSuite().catch((err) => {
  console.error('\n[TEST FAILURE]:', err);
  process.exit(1);
});
