import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import HierarchyCouponDistributionView from '../../src/components/hierarchy/coupons/HierarchyCouponDistributionView';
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
  console.log('--- STARTING HIERARCHY COUPON DISTRIBUTION DATE FILTER TEST SUITE ---');

  global.fetch = async (url: any) => {
    return {
      ok: true,
      json: async () => ({
        success: true,
        data: {
          locations: [
            {
              location_id: 1,
              location_name: 'Solapur',
              total_coupons: 1000,
              assigned_coupons: 250,
              unassigned_coupons: 750,
              assignment_rate: 25.0
            }
          ],
          summary: {
            total_coupons: 1000,
            assigned_coupons: 250,
            unassigned_coupons: 750,
            total_locations: 1
          }
        }
      })
    } as any;
  };

  try {
    // -------------------------------------------------------------
    // TEST 1: Default Level 1 Rendering (All Dates)
    // -------------------------------------------------------------
    console.log('\n[TEST 1] Testing Default Load (All Dates)...');
    const htmlDefault = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/hierarchy/coupons']}>
        <HierarchyCouponDistributionView />
      </MemoryRouter>
    );

    // Verify Date Filter dropdown exists with exact ID
    if (!htmlDefault.includes('id="coupon-dist-date-filter"')) {
      throw new Error('Markup missing id="coupon-dist-date-filter"');
    }
    console.log('  [PASS] Date Filter dropdown found with id="coupon-dist-date-filter"');

    // Verify All Dates is selected by default
    if (!htmlDefault.includes('value="all" selected') && !htmlDefault.includes('selected="" value="all"')) {
      throw new Error('"All Dates" must be selected by default!');
    }
    console.log('  [PASS] "All Dates" is selected by default');

    // Verify Custom Date Input is NOT rendered
    if (htmlDefault.includes('id="coupon-dist-custom-date-input"')) {
      throw new Error('Custom date input should NOT be rendered when All Dates is active!');
    }
    console.log('  [PASS] Custom date input is hidden when All Dates is active');

    // Verify Notice banner is NOT rendered for All Dates
    if (htmlDefault.includes('id="coupon-dist-banner-clear-date-btn"')) {
      throw new Error('Banner should NOT be rendered when All Dates is active!');
    }
    console.log('  [PASS] Active filter notice banner is hidden for All Dates');

    // Verify Excel export button exists
    if (!htmlDefault.includes('id="coupon-dist-export-excel-btn"')) {
      throw new Error('Excel export button missing id="coupon-dist-export-excel-btn"');
    }
    console.log('  [PASS] Excel export button rendered');

    // -------------------------------------------------------------
    // TEST 2: Custom Date Filter Active in URL Query
    // -------------------------------------------------------------
    console.log('\n[TEST 2] Testing Custom Date Filter Selection in URL (?date_filter=custom&date=2026-10-22)...');
    const htmlCustom = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/hierarchy/coupons?date_filter=custom&date=2026-10-22']}>
        <HierarchyCouponDistributionView />
      </MemoryRouter>
    );

    // Verify Custom Date is selected
    if (!htmlCustom.includes('value="custom" selected') && !htmlCustom.includes('selected="" value="custom"')) {
      throw new Error('Custom Date option must be selected in dropdown!');
    }
    console.log('  [PASS] "Custom Date" option is selected');

    // Verify Custom Date input rendered with value
    if (!htmlCustom.includes('id="coupon-dist-custom-date-input"')) {
      throw new Error('Custom date input id="coupon-dist-custom-date-input" must be rendered!');
    }
    if (!htmlCustom.includes('value="2026-10-22"')) {
      throw new Error('Custom date input must have value="2026-10-22"');
    }
    console.log('  [PASS] Custom date input rendered with value="2026-10-22"');

    // Verify Notice banner rendered with formatted date and Clear button
    if (!htmlCustom.includes('22 Oct 2026') || !htmlCustom.includes('id="coupon-dist-banner-clear-date-btn"')) {
      throw new Error('Notice banner must be rendered with formatted date "22 Oct 2026" and clear button');
    }
    console.log('  [PASS] Notice banner displayed with "22 Oct 2026" and clear button');

    // -------------------------------------------------------------
    // TEST 3: Yesterday Filter in URL
    // -------------------------------------------------------------
    console.log('\n[TEST 3] Testing Yesterday Filter in URL (?date_filter=yesterday)...');
    const htmlYesterday = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/hierarchy/coupons?date_filter=yesterday']}>
        <HierarchyCouponDistributionView />
      </MemoryRouter>
    );

    if (!htmlYesterday.includes('value="yesterday" selected') && !htmlYesterday.includes('selected="" value="yesterday"')) {
      throw new Error('Yesterday option must be selected!');
    }
    if (htmlYesterday.includes('id="coupon-dist-custom-date-input"')) {
      throw new Error('Custom date input must NOT be rendered when Yesterday is selected!');
    }
    if (!htmlYesterday.includes('Yesterday</strong>')) {
      throw new Error('Notice banner must show "Yesterday"');
    }
    console.log('  [PASS] Yesterday filter: custom date hidden, notice banner displays "Yesterday"');

    // -------------------------------------------------------------
    // TEST 4: Today Filter in URL
    // -------------------------------------------------------------
    console.log('\n[TEST 4] Testing Today Filter in URL (?date_filter=today)...');
    const htmlToday = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/hierarchy/coupons?date_filter=today']}>
        <HierarchyCouponDistributionView />
      </MemoryRouter>
    );

    if (!htmlToday.includes('value="today" selected') && !htmlToday.includes('selected="" value="today"')) {
      throw new Error('Today option must be selected!');
    }
    if (htmlToday.includes('id="coupon-dist-custom-date-input"')) {
      throw new Error('Custom date input must NOT be rendered when Today is selected!');
    }
    if (!htmlToday.includes('Today</strong>')) {
      throw new Error('Notice banner must show "Today"');
    }
    console.log('  [PASS] Today filter: custom date hidden, notice banner displays "Today"');

    // -------------------------------------------------------------
    // TEST 5: Custom Date Range in URL (?date_filter=custom_range&start_date=2026-09-01&end_date=2026-10-01)
    // -------------------------------------------------------------
    console.log('\n[TEST 5] Testing Custom Date Range in URL (2026-09-01 to 2026-10-01)...');
    const htmlCustomRange = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/hierarchy/coupons?date_filter=custom_range&start_date=2026-09-01&end_date=2026-10-01']}>
        <HierarchyCouponDistributionView />
      </MemoryRouter>
    );

    // Verify Custom Date Range is selected
    if (!htmlCustomRange.includes('value="custom_range" selected') && !htmlCustomRange.includes('selected="" value="custom_range"')) {
      throw new Error('Custom Date Range option must be selected in dropdown!');
    }
    console.log('  [PASS] "Custom Date Range" option is selected');

    // Verify both From Date and To Date inputs are rendered
    if (!htmlCustomRange.includes('id="coupon-dist-from-date-input"') || !htmlCustomRange.includes('id="coupon-dist-to-date-input"')) {
      throw new Error('Both id="coupon-dist-from-date-input" and id="coupon-dist-to-date-input" must be rendered!');
    }
    if (!htmlCustomRange.includes('value="2026-09-01"') || !htmlCustomRange.includes('value="2026-10-01"')) {
      throw new Error('From input must have value="2026-09-01" and To input must have value="2026-10-01"');
    }
    console.log('  [PASS] Both inputs rendered with value="2026-09-01" and value="2026-10-01"');

    // Verify Notice banner displays formatted range
    const expectedRangeLabel = `${formatISTDate('2026-09-01')} to ${formatISTDate('2026-10-01')}`;
    if (!htmlCustomRange.includes(expectedRangeLabel)) {
      throw new Error(`Notice banner must display formatted date range "${expectedRangeLabel}"`);
    }
    console.log(`  [PASS] Notice banner displays formatted range "${expectedRangeLabel}"`);

    // -------------------------------------------------------------
    // TEST 6: Same-Day Custom Date Range in URL (?date_filter=custom_range&start_date=2026-10-01&end_date=2026-10-01)
    // -------------------------------------------------------------
    console.log('\n[TEST 6] Testing Same-Day Custom Date Range in URL (2026-10-01 to 2026-10-01)...');
    const htmlSameDay = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/hierarchy/coupons?date_filter=custom_range&start_date=2026-10-01&end_date=2026-10-01']}>
        <HierarchyCouponDistributionView />
      </MemoryRouter>
    );

    // Verify banner formats same-day range cleanly as a single day
    if (!htmlSameDay.includes('01 Oct 2026</strong>')) {
      throw new Error('Same-day range should cleanly format banner as "01 Oct 2026"');
    }
    console.log('  [PASS] Same-day range properly formats as single day "01 Oct 2026" in notice banner');

    console.log('\n======================================================');
    console.log('ALL 6 COUPON DISTRIBUTION TESTS PASSED WITH 100% SUCCESS!');
    console.log('======================================================');
  } finally {
    global.fetch = originalFetch;
  }
}

runTests().catch((err) => {
  console.error('[TEST FAILURE]:', err);
  process.exit(1);
});
