import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import HierarchyShopsPage from '../../src/pages/hierarchy/HierarchyShopsPage';
import { formatISTDate } from '../../src/utils/timezone';

// Mock localStorage and window for Node environment
if (typeof global.localStorage === 'undefined') {
  const store = new Map<string, string>();
  (global as any).localStorage = {
    getItem: (k: string) => store.get(k) || null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  };
}

if (typeof global.window === 'undefined') {
  (global as any).window = {};
}
(global as any).window.matchMedia = () => ({
  matches: false,
  addListener: () => {},
  removeListener: () => {},
});

const originalFetch = global.fetch;

async function runTests() {
  console.log('--- STARTING COMPREHENSIVE ZSM DATE FILTER UI TEST SUITE ---');

  const zsmUser = {
    id: 472,
    name: 'Diamond Manager',
    phone: '9876543210',
    role: 'ZSM' as const,
    status: 'Active' as const,
    locations: [{ id: 1, location_name: 'Solapur' }]
  };

  global.fetch = async (url: any) => {
    return {
      ok: true,
      json: async () => ({
        success: true,
        data: {
          shops: [],
          pagination: { total: 0, page: 1, limit: 10, totalPages: 0 },
          summary: {
            total_shops: 0,
            total_coupons: 0,
            total_customer_assigned: 0,
            total_remaining_stock: 0,
            total_customers: 0
          }
        }
      })
    } as any;
  };

  try {
    // ============================================================
    // TEST 1: Default Page Load (All Dates)
    // ============================================================
    console.log('\n[TEST 1] Testing Default Page Load (All Dates)...');
    const mockShops = [
      {
        id: 452,
        shop_name: 'Balaji Mobile shopee',
        owner_name: 'Balaji Owner',
        contact_no: '9876543210',
        retailer_ref_id: 'RET-452',
        location_name: 'Solapur',
        city: 'Solapur',
        district: 'Solapur',
        status: 'Active',
        payment_status: 'Paid',
        total_coupons: 500,
        customer_count: 50,
        customer_assigned_coupons: 486,
        remaining_retailer_stock: 0,
        created_at: '2026-10-01'
      }
    ];

    const htmlDefault = renderToStaticMarkup(
      <MemoryRouter>
        <HierarchyShopsPage initialUser={zsmUser} initialLoading={false} initialShops={mockShops} />
      </MemoryRouter>
    );

    // Verify responsive grid & flex form container layout without rigid nowrap overflow
    if (!htmlDefault.includes('grid grid-cols-2') || !htmlDefault.includes('lg:flex-row lg:items-center') || !htmlDefault.includes('lg:flex-wrap')) {
      throw new Error('Markup missing responsive layout classes "grid grid-cols-2 ... lg:flex-row lg:items-center lg:flex-wrap"');
    }
    if (htmlDefault.includes('xl:flex-nowrap')) {
      throw new Error('Markup must NOT contain "xl:flex-nowrap" as it forces desktop overflow!');
    }
    console.log('  [PASS] Responsive form container layout verified (mobile 2-col grid + desktop flex-wrap without overflow)');

    // Verify Date Filter dropdown exists with exact ID
    if (!htmlDefault.includes('id="zsm-assigned-coupons-date-filter"')) {
      throw new Error('Markup missing id="zsm-assigned-coupons-date-filter"');
    }
    console.log('  [PASS] ZSM Date Filter dropdown found with id="zsm-assigned-coupons-date-filter"');

    // Verify All Dates is selected by default
    if (!htmlDefault.includes('value="all" selected') && !htmlDefault.includes('selected="" value="all"')) {
      throw new Error('All Dates option must be selected by default!');
    }
    console.log('  [PASS] "All Dates" is selected by default');

    // Verify Custom Date Input is NOT in DOM
    if (htmlDefault.includes('id="zsm-custom-date-input"')) {
      throw new Error('Custom date input should NOT be rendered when All Dates is default!');
    }
    console.log('  [PASS] Custom date picker is NOT rendered on default page load');

    // Verify Active Filter Banner is NOT in DOM
    if (htmlDefault.includes('id="zsm-clear-date-filter-btn"')) {
      throw new Error('Active filter banner should NOT be rendered for All Dates!');
    }
    console.log('  [PASS] Active filter notice banner is NOT rendered for All Dates');

    // Verify Table Head for Customer Coupons displays default title
    if (!htmlDefault.includes('Assigned to Customer</th>') && !htmlDefault.includes('>Assigned to Customer<')) {
      throw new Error('Table head should show default "Assigned to Customer" title');
    }
    console.log('  [PASS] Table head shows default "Assigned to Customer"');

    // ============================================================
    // TEST 2: Custom Date Filter Active
    // ============================================================
    console.log('\n[TEST 2] Testing Custom Date Filter Selection (2026-10-22)...');
    const htmlCustom = renderToStaticMarkup(
      <MemoryRouter>
        <HierarchyShopsPage
          initialUser={zsmUser}
          initialDateFilter="custom"
          initialCustomDate="2026-10-22"
          initialLoading={false}
          initialShops={mockShops}
        />
      </MemoryRouter>
    );

    // Verify Custom Date option is selected
    if (!htmlCustom.includes('value="custom" selected') && !htmlCustom.includes('selected="" value="custom"')) {
      throw new Error('Custom Date option must be selected in dropdown!');
    }
    console.log('  [PASS] "Custom Date" option is selected');

    // Verify compact Date Picker is rendered beside dropdown with value="2026-10-22"
    if (!htmlCustom.includes('id="zsm-custom-date-input"')) {
      throw new Error('Custom date input id="zsm-custom-date-input" MUST be rendered when custom date is selected!');
    }
    if (!htmlCustom.includes('value="2026-10-22"')) {
      throw new Error('Custom date input must have value="2026-10-22"');
    }
    if (!htmlCustom.includes('lg:w-[130px]')) {
      throw new Error('Custom date input must have compact width class lg:w-[130px]');
    }
    console.log('  [PASS] Compact custom date picker rendered beside dropdown with value="2026-10-22"');

    // Verify Active Filter Banner is rendered with formatted date and Clear Date Filter button
    if (!htmlCustom.includes('Registered on:') || !htmlCustom.includes('22 Oct 2026')) {
      throw new Error('Notice banner must display formatted date "22 Oct 2026"');
    }
    if (!htmlCustom.includes('id="zsm-clear-date-filter-btn"')) {
      throw new Error('Notice banner must contain "Clear Date Filter" button with id="zsm-clear-date-filter-btn"');
    }
    console.log('  [PASS] Active filter banner displayed with formatted date "22 Oct 2026" and Clear button');

    // Verify Table Head displays Assigned to Customer
    if (!htmlCustom.includes('Assigned to Customer')) {
      throw new Error('Table head must display "Assigned to Customer"');
    }
    console.log('  [PASS] Table head consistently displays "Assigned to Customer"');

    // ============================================================
    // TEST 3: Yesterday Filter Active
    // ============================================================
    console.log('\n[TEST 3] Testing Yesterday Filter Selection...');
    const htmlYesterday = renderToStaticMarkup(
      <MemoryRouter>
        <HierarchyShopsPage
          initialUser={zsmUser}
          initialDateFilter="yesterday"
          initialLoading={false}
          initialShops={mockShops}
        />
      </MemoryRouter>
    );

    // Verify Yesterday option is selected
    if (!htmlYesterday.includes('value="yesterday" selected') && !htmlYesterday.includes('selected="" value="yesterday"')) {
      throw new Error('Yesterday option must be selected in dropdown!');
    }
    // Verify Custom Date Input is NOT rendered
    if (htmlYesterday.includes('id="zsm-custom-date-input"')) {
      throw new Error('Custom date picker must NOT be rendered when Yesterday is selected!');
    }
    // Verify Banner shows Yesterday
    if (!htmlYesterday.includes('Yesterday</strong>')) {
      throw new Error('Banner must display "Yesterday"');
    }
    // Verify Table Head displays Assigned to Customer
    if (!htmlYesterday.includes('Assigned to Customer')) {
      throw new Error('Table head must display "Assigned to Customer"');
    }
    console.log('  [PASS] Yesterday filter: custom date picker hidden, banner reflects "Yesterday"');

    // ============================================================
    // TEST 4: Today Filter Active
    // ============================================================
    console.log('\n[TEST 4] Testing Today Filter Selection...');
    const htmlToday = renderToStaticMarkup(
      <MemoryRouter>
        <HierarchyShopsPage
          initialUser={zsmUser}
          initialDateFilter="today"
          initialLoading={false}
          initialShops={mockShops}
        />
      </MemoryRouter>
    );

    // Verify Today option is selected
    if (!htmlToday.includes('value="today" selected') && !htmlToday.includes('selected="" value="today"')) {
      throw new Error('Today option must be selected in dropdown!');
    }
    // Verify Custom Date Input is NOT rendered
    if (htmlToday.includes('id="zsm-custom-date-input"')) {
      throw new Error('Custom date picker must NOT be rendered when Today is selected!');
    }
    // Verify Banner shows Today
    if (!htmlToday.includes('Today</strong>')) {
      throw new Error('Banner must display "Today"');
    }
    // Verify Table Head displays Assigned to Customer
    if (!htmlToday.includes('Assigned to Customer')) {
      throw new Error('Table head must display "Assigned to Customer"');
    }
    console.log('  [PASS] Today filter: custom date picker hidden, banner reflects "Today"');

    // ============================================================
    // TEST 5: Custom Date Range Active (1 Sep 2026 - 1 Oct 2026)
    // ============================================================
    console.log('\n[TEST 5] Testing Custom Date Range Selection (2026-09-01 to 2026-10-01)...');
    const htmlCustomRange = renderToStaticMarkup(
      <MemoryRouter>
        <HierarchyShopsPage
          initialUser={zsmUser}
          initialDateFilter="custom_range"
          initialFromDate="2026-09-01"
          initialToDate="2026-10-01"
          initialLoading={false}
          initialShops={mockShops}
        />
      </MemoryRouter>
    );

    // Verify Custom Date Range option is selected
    if (!htmlCustomRange.includes('value="custom_range" selected') && !htmlCustomRange.includes('selected="" value="custom_range"')) {
      throw new Error('Custom Date Range option must be selected in dropdown!');
    }
    console.log('  [PASS] "Custom Date Range" option is selected');

    // Verify both From and To inputs are rendered
    if (!htmlCustomRange.includes('id="zsm-from-date-input"') || !htmlCustomRange.includes('id="zsm-to-date-input"')) {
      throw new Error('Both id="zsm-from-date-input" and id="zsm-to-date-input" must be rendered!');
    }
    if (!htmlCustomRange.includes('value="2026-09-01"') || !htmlCustomRange.includes('value="2026-10-01"')) {
      throw new Error('From input must have value="2026-09-01" and To input must have value="2026-10-01"');
    }
    console.log('  [PASS] Both date inputs rendered with correct values (2026-09-01 and 2026-10-01)');

    // Verify Active Filter Banner is rendered with formatted date range
    const expectedRangeLabel = `${formatISTDate('2026-09-01')} to ${formatISTDate('2026-10-01')}`;
    if (!htmlCustomRange.includes(expectedRangeLabel)) {
      throw new Error(`Notice banner must display formatted date range "${expectedRangeLabel}"`);
    }
    if (!htmlCustomRange.includes('id="zsm-clear-date-filter-btn"')) {
      throw new Error('Notice banner must contain "Clear Date Filter" button with id="zsm-clear-date-filter-btn"');
    }
    console.log(`  [PASS] Active filter banner displayed with formatted range "${expectedRangeLabel}"`);

    // ============================================================
    // TEST 6: Same-Day Custom Date Range Active (1 Oct 2026 to 1 Oct 2026)
    // ============================================================
    console.log('\n[TEST 6] Testing Same-Day Custom Date Range (2026-10-01 to 2026-10-01)...');
    const htmlSameDay = renderToStaticMarkup(
      <MemoryRouter>
        <HierarchyShopsPage
          initialUser={zsmUser}
          initialDateFilter="custom_range"
          initialFromDate="2026-10-01"
          initialToDate="2026-10-01"
          initialLoading={false}
          initialShops={mockShops}
        />
      </MemoryRouter>
    );

    // Verify banner formats same-day range cleanly as a single day
    if (!htmlSameDay.includes('01 Oct 2026</strong>')) {
      throw new Error('Same-day range should cleanly format banner as "01 Oct 2026"');
    }
    console.log('  [PASS] Same-day range properly formats as single day "01 Oct 2026"');

    console.log('\n======================================================');
    console.log('ALL 6 ZSM DATE FILTER TEST SCENARIOS PASSED WITH 100% SUCCESS!');
    console.log('======================================================');
  } finally {
    global.fetch = originalFetch;
  }
}

runTests().catch((err) => {
  console.error('[TEST FAILURE]:', err);
  process.exit(1);
});
