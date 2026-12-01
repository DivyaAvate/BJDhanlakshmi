import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import assert from 'assert';

import HierarchyShopsPage from '../../src/pages/hierarchy/HierarchyShopsPage';
import HierarchyShopCustomersPage from '../../src/pages/hierarchy/HierarchyShopCustomersPage';
import {
  buildISTDateFilter,
  getTodayIST,
  getYesterdayIST,
  getNextDayYMD,
  formatISTDate,
} from '../../src/utils/timezone';
import {
  parseZsmAssignedCouponsDateFilter,
} from '../../src/server/hierarchy/hierarchyRoutes';
import {
  HierarchyCurrentUser,
  RetailShopItem,
  CustomerItem,
} from '../../src/services/hierarchyPortalService';
import { SystemSettingsProvider } from '../../src/context/SystemSettingsContext';

async function runTestSuite() {
  console.log('=================================================================');
  console.log('   RETAILER CUSTOMER DETAILS & TERRITORY SHOPS TEST SUITE        ');
  console.log('=================================================================\n');

  let passed = 0;
  let failed = 0;

  const test = (desc: string, fn: () => void) => {
    try {
      fn();
      console.log(`  ✓ [PASS] ${desc}`);
      passed++;
    } catch (err: any) {
      console.error(`  ✗ [FAIL] ${desc}`);
      console.error(`    ${err.message}`);
      failed++;
    }
  };

  const todayStr = getTodayIST();
  const yesterdayStr = getYesterdayIST();

  const zsmUser: HierarchyCurrentUser = {
    id: 101,
    name: 'ZSM Solapur',
    email: 'zsm@dhanlakshmi.com',
    role: 'ZSM',
    phone: '9876543210',
    path: '/101/',
    status: 'Active',
    locations: [{ id: 1, location_name: 'Solapur' }]
  };

  const mockShops: RetailShopItem[] = [
    {
      id: 42,
      shop_name: 'Shree Ganesh Jewellers',
      owner_name: 'Ramesh Patel',
      contact_no: '9822012345',
      phone: '9822012345',
      city: 'Solapur',
      district: 'Solapur',
      state: 'Maharashtra',
      category: 'Jewellery',
      status: 'Active',
      payment_status: 'Paid',
      bsm_id: 10,
      location_name: 'Solapur Central',
      created_at: `${todayStr} 10:30:00`,
      total_coupons: 50,
      customer_count: 3,
      customer_assigned_coupons: 12,
      remaining_retailer_stock: 38
    },
    {
      id: 43,
      shop_name: 'Laxmi Electronics',
      owner_name: 'Vijay Verma',
      contact_no: '9822099999',
      phone: '9822099999',
      city: 'Pandharpur',
      district: 'Solapur',
      state: 'Maharashtra',
      category: 'Electronics',
      status: 'Active',
      payment_status: 'Paid',
      bsm_id: 10,
      location_name: 'Pandharpur Market',
      created_at: `${yesterdayStr} 11:00:00`,
      total_coupons: 100,
      customer_count: 8,
      customer_assigned_coupons: 30,
      remaining_retailer_stock: 70
    }
  ];

  const mockCustomers: CustomerItem[] = [
    {
      id: 501,
      name: 'Anil Deshmukh',
      mobile: '9890112233',
      created_at: `${todayStr} 09:00:00`,
      total_coupons: 4,
      loan_number: 'LN-2026-001',
      loan_numbers: 'LN-2026-001, LN-2026-002',
      shop_names: 'Shree Ganesh Jewellers',
      latest_assigned_at: `${todayStr} 11:30:00`,
      is_disqualified: false
    },
    {
      id: 502,
      name: 'Pooja Kulkarni',
      mobile: '9890223344',
      created_at: `${yesterdayStr} 14:00:00`,
      total_coupons: 2,
      loan_number: 'LN-2026-003',
      loan_numbers: 'LN-2026-003',
      shop_names: 'Shree Ganesh Jewellers',
      latest_assigned_at: `${yesterdayStr} 16:45:00`,
      is_disqualified: false
    }
  ];

  // -------------------------------------------------------------
  // Test 1: Territory Retail Shops Table - Shop Code removed & CUSTOMERS / ACTIONS added
  // -------------------------------------------------------------
  test('1. Territory Retail Shops Table: Shop Code column is completely removed and CUSTOMERS / ACTIONS is present', () => {
    const html = renderToStaticMarkup(
      <SystemSettingsProvider>
        <MemoryRouter initialEntries={['/hierarchy/shops']}>
          <HierarchyShopsPage
            initialUser={zsmUser}
            initialLoading={false}
            initialShops={mockShops}
          />
        </MemoryRouter>
      </SystemSettingsProvider>
    );

    // Assert Shop Code header does not exist
    assert(!html.includes('>Shop Code<'), 'Shop Code header must not be present');
    // Assert CUSTOMERS / ACTIONS header exists
    assert(html.includes('CUSTOMERS / ACTIONS'), 'CUSTOMERS / ACTIONS header must be present');
    // Assert existing Customers count column is preserved
    assert(html.includes('>Customers<'), 'Existing Customers count column must be preserved');
  });

  // -------------------------------------------------------------
  // Test 2: View Customers button for each retailer
  // -------------------------------------------------------------
  test('2. Territory Retail Shops Table: Professional "View Customers" button exists for each retailer', () => {
    const html = renderToStaticMarkup(
      <SystemSettingsProvider>
        <MemoryRouter initialEntries={['/hierarchy/shops']}>
          <HierarchyShopsPage
            initialUser={zsmUser}
            initialLoading={false}
            initialShops={mockShops}
          />
        </MemoryRouter>
      </SystemSettingsProvider>
    );

    assert(html.includes('View Customers'), 'View Customers button must be rendered in table');
    assert(html.includes('title="View customers for Shree Ganesh Jewellers"'), 'Tooltip for Shree Ganesh Jewellers must be present');
    assert(html.includes('title="View customers for Laxmi Electronics"'), 'Tooltip for Laxmi Electronics must be present');
    // Verify Customers count column is also intact
    assert(html.includes('3</span>'), 'Customer count 3 for shop 1 must be displayed');
    assert(html.includes('8</span>'), 'Customer count 8 for shop 2 must be displayed');
  });

  // -------------------------------------------------------------
  // Test 3: Dedicated Retailer Customer Listing Page Layout & Retailer details
  // -------------------------------------------------------------
  test('3. Dedicated Customer Listing Page: Shows Retailer Name, Owner, Territory, and Total Customers', () => {
    const selectedShop = mockShops[0];
    const html = renderToStaticMarkup(
      <SystemSettingsProvider>
        <MemoryRouter initialEntries={[`/hierarchy/shops/${selectedShop.id}/customers`]}>
          <HierarchyShopCustomersPage
            initialUser={zsmUser}
            initialShop={selectedShop}
            initialCustomers={mockCustomers}
            initialPagination={{ total: 2, page: 1, limit: 10, totalPages: 1 }}
            initialLoading={false}
          />
        </MemoryRouter>
      </SystemSettingsProvider>
    );

    assert(html.includes('Shree Ganesh Jewellers'), 'Retailer / Shop name must be displayed');
    assert(html.includes('Ramesh Patel'), 'Shop owner name must be displayed');
    assert(html.includes('Solapur Central'), 'Territory / Location must be displayed');
    assert(html.includes('Total Customers'), 'Total Customers label must be displayed');
    assert(html.includes('>2<'), 'Total Customers count (2) must be displayed');
  });

  // -------------------------------------------------------------
  // Test 4: Back Button with clear Left-Arrow and label
  // -------------------------------------------------------------
  test('4. Dedicated Customer Listing Page: Back button has left arrow and label "Back to Territory Retail Shops"', () => {
    const selectedShop = mockShops[0];
    const html = renderToStaticMarkup(
      <SystemSettingsProvider>
        <MemoryRouter initialEntries={[`/hierarchy/shops/${selectedShop.id}/customers`]}>
          <HierarchyShopCustomersPage
            initialUser={zsmUser}
            initialShop={selectedShop}
            initialCustomers={mockCustomers}
            initialLoading={false}
          />
        </MemoryRouter>
      </SystemSettingsProvider>
    );

    assert(html.includes('id="back-to-territory-shops-btn"'), 'Back button must have id="back-to-territory-shops-btn"');
    assert(html.includes('Back to Territory Retail Shops'), 'Back button must be labeled "Back to Territory Retail Shops"');
  });

  // -------------------------------------------------------------
  // Test 5: Customer Table details
  // -------------------------------------------------------------
  test('5. Customer records table: Shows Customer Name, ID (#), Mobile, Assigned Coupons, Latest Assignment Date, Loan Number, Status', () => {
    const selectedShop = mockShops[0];
    const html = renderToStaticMarkup(
      <SystemSettingsProvider>
        <MemoryRouter initialEntries={[`/hierarchy/shops/${selectedShop.id}/customers`]}>
          <HierarchyShopCustomersPage
            initialUser={zsmUser}
            initialShop={selectedShop}
            initialCustomers={mockCustomers}
            initialLoading={false}
          />
        </MemoryRouter>
      </SystemSettingsProvider>
    );

    // Customer 1
    assert(html.includes('Anil Deshmukh'), 'Customer Name Anil Deshmukh must be displayed');
    assert(html.includes('#501'), 'Customer ID #501 must be displayed');
    assert(html.includes('9890112233'), 'Customer Mobile 9890112233 must be displayed');
    assert(html.includes('4 Coupons'), 'Assigned coupons count (4 Coupons) must be displayed');
    assert(html.includes('LN-2026-001, LN-2026-002'), 'Aggregated Loan Numbers must be displayed');
    assert(html.includes('Active'), 'Active status must be displayed');

    // Customer 2
    assert(html.includes('Pooja Kulkarni'), 'Customer Name Pooja Kulkarni must be displayed');
    assert(html.includes('#502'), 'Customer ID #502 must be displayed');
    assert(html.includes('2 Coupons'), 'Assigned coupons count (2 Coupons) must be displayed');
  });

  // -------------------------------------------------------------
  // Test 6: Exactly ONE Export Excel button on customer page
  // -------------------------------------------------------------
  test('6. Excel Export: Exactly ONE Export Excel button is rendered on the retailer customer page', () => {
    const selectedShop = mockShops[0];
    const html = renderToStaticMarkup(
      <SystemSettingsProvider>
        <MemoryRouter initialEntries={[`/hierarchy/shops/${selectedShop.id}/customers`]}>
          <HierarchyShopCustomersPage
            initialUser={zsmUser}
            initialShop={selectedShop}
            initialCustomers={mockCustomers}
            initialLoading={false}
          />
        </MemoryRouter>
      </SystemSettingsProvider>
    );

    const matches = html.match(/Export Excel/g) || [];
    assert.strictEqual(matches.length, 1, `Expected exactly 1 Export Excel button on page, found ${matches.length}`);
    assert(html.includes('id="retailer-customers-export-excel-btn"'), 'Export Excel button must have id="retailer-customers-export-excel-btn"');
  });

  // -------------------------------------------------------------
  // Test 7: Date Filter Presets and parseZsmAssignedCouponsDateFilter
  // -------------------------------------------------------------
  test('7. Customer Date Filter: Presets (all, today, yesterday, custom, custom_range) work in IST on customer_coupons.assigned_at', () => {
    // 1. All Dates
    const allRes = parseZsmAssignedCouponsDateFilter({ date_filter: 'all' });
    assert.strictEqual(allRes.hasFilter, false, 'All Dates must have hasFilter = false');

    // 2. Today in IST
    const todayRes = parseZsmAssignedCouponsDateFilter({ date_filter: 'today' });
    assert.strictEqual(todayRes.hasFilter, true);
    assert.strictEqual(todayRes.startStr, `${todayStr} 00:00:00`);
    const nextDayToday = getNextDayYMD(todayStr);
    assert.strictEqual(todayRes.nextStr, `${nextDayToday} 00:00:00`);

    // 3. Yesterday in IST
    const yestRes = parseZsmAssignedCouponsDateFilter({ date_filter: 'yesterday' });
    assert.strictEqual(yestRes.hasFilter, true);
    assert.strictEqual(yestRes.startStr, `${yesterdayStr} 00:00:00`);
    assert.strictEqual(yestRes.nextStr, `${todayStr} 00:00:00`);

    // 4. Custom Date
    const customRes = parseZsmAssignedCouponsDateFilter({ date_filter: 'custom', date: '2026-10-15' });
    assert.strictEqual(customRes.hasFilter, true);
    assert.strictEqual(customRes.startStr, '2026-10-15 00:00:00');
    assert.strictEqual(customRes.nextStr, '2026-10-16 00:00:00');

    // 5. Custom Date Range
    const rangeRes = parseZsmAssignedCouponsDateFilter({
      date_filter: 'custom_range',
      start_date: '2026-10-10',
      end_date: '2026-10-20'
    });
    assert.strictEqual(rangeRes.hasFilter, true);
    assert.strictEqual(rangeRes.startStr, '2026-10-10 00:00:00');
    assert.strictEqual(rangeRes.nextStr, '2026-10-21 00:00:00'); // Inclusive of boundary date
  });

  // -------------------------------------------------------------
  // Test 8: Multiple coupons assigned to one customer do not duplicate rows
  // -------------------------------------------------------------
  test('8. Customer Uniqueness: Multiple coupons assigned to same customer are counted without row duplication', () => {
    // In our mock data, Customer 501 has 4 coupons and multiple loan numbers
    const cust501 = mockCustomers.find(c => c.id === 501)!;
    assert.strictEqual(cust501.total_coupons, 4, 'Total coupons should be aggregated to 4');
    assert.strictEqual(cust501.loan_numbers, 'LN-2026-001, LN-2026-002', 'Loan numbers should be concatenated');

    // Renders exactly one row for customer 501
    const html = renderToStaticMarkup(
      <SystemSettingsProvider>
        <MemoryRouter initialEntries={[`/hierarchy/shops/42/customers`]}>
          <HierarchyShopCustomersPage
            initialUser={zsmUser}
            initialShop={mockShops[0]}
            initialCustomers={mockCustomers}
            initialLoading={false}
          />
        </MemoryRouter>
      </SystemSettingsProvider>
    );

    const matches = html.match(/#501/g) || [];
    assert.strictEqual(matches.length, 1, 'Customer #501 must appear in exactly one row');
  });

  // -------------------------------------------------------------
  // Test 9: Active Assignment Filter notice banner
  // -------------------------------------------------------------
  test('9. Active Filter Notice: Displays date notice banner when filtering by today/custom date', () => {
    const html = renderToStaticMarkup(
      <SystemSettingsProvider>
        <MemoryRouter initialEntries={[`/hierarchy/shops/42/customers`]}>
          <HierarchyShopCustomersPage
            initialUser={zsmUser}
            initialShop={mockShops[0]}
            initialCustomers={mockCustomers}
            initialDateFilter="today"
            initialLoading={false}
          />
        </MemoryRouter>
      </SystemSettingsProvider>
    );

    assert(html.includes('Active Assignment Filter:'), 'Active Assignment Filter banner must be shown');
    assert(html.includes('Clear Date Filter'), 'Clear Date Filter button must be shown');
  });

  // -------------------------------------------------------------
  // Test 10: Empty State when no customers match
  // -------------------------------------------------------------
  test('10. Empty State: Displays clean empty state when retailer has no customers', () => {
    const html = renderToStaticMarkup(
      <SystemSettingsProvider>
        <MemoryRouter initialEntries={[`/hierarchy/shops/42/customers`]}>
          <HierarchyShopCustomersPage
            initialUser={zsmUser}
            initialShop={mockShops[0]}
            initialCustomers={[]}
            initialLoading={false}
          />
        </MemoryRouter>
      </SystemSettingsProvider>
    );

    assert(html.includes('No Customers Found'), 'No Customers Found empty state title must be displayed');
    assert(html.includes('No customers have been assigned coupons by Shree Ganesh Jewellers yet.'), 'Retailer name should be mentioned in empty state description');
  });

  console.log(`\n=================================================================`);
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log(`=================================================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
