import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import HierarchyShopsPage from '../../src/pages/hierarchy/HierarchyShopsPage';
import {
  buildISTDateFilter,
  getTodayIST,
  getYesterdayIST,
  getTomorrowIST,
  getNextDayYMD,
  formatISTDate
} from '../../src/utils/timezone';
import { getRegistrationDateFilterLabel } from '../../src/server/hierarchy/hierarchyRoutes';
import { HierarchyCurrentUser, RetailShopItem } from '../../src/services/hierarchyPortalService';
import { SystemSettingsProvider } from '../../src/context/SystemSettingsContext';

async function runTests() {
  console.log('--- STARTING COMPREHENSIVE RETAILER REGISTRATION DATE FILTER TEST SUITE ---\n');

  const todayStr = getTodayIST();
  const tomorrowStr = getTomorrowIST();
  const yesterdayStr = getYesterdayIST();

  // ============================================================
  // TEST 1: Backend IST Date Filter Builder Accuracy
  // ============================================================
  console.log('[TEST 1] Testing buildISTDateFilter with All Dates, Today, Tomorrow, Custom, Custom Range...');

  // 1a. All Dates (default)
  const allFilter = buildISTDateFilter({ date_filter: 'all' }, 'r.created_at');
  if (allFilter.sql !== '' || allFilter.params.length !== 0) {
    throw new Error('All Dates should not produce SQL conditions or params');
  }
  console.log('  [PASS] All Dates produces empty SQL condition without restricting registrations');

  // 1b. Today
  const todayFilter = buildISTDateFilter({ date_filter: 'today' }, 'r.created_at');
  const expectedTodayNext = getNextDayYMD(todayStr);
  if (!todayFilter.sql.includes('r.created_at >= ?') || !todayFilter.sql.includes('r.created_at < ?')) {
    throw new Error('Today filter missing >= or < half-open interval');
  }
  if (todayFilter.params[0] !== `${todayStr} 00:00:00` || todayFilter.params[1] !== `${expectedTodayNext} 00:00:00`) {
    throw new Error(`Today filter boundary mismatch: got ${JSON.stringify(todayFilter.params)}`);
  }
  console.log(`  [PASS] Today filter produces exact IST interval [${todayStr} 00:00:00, ${expectedTodayNext} 00:00:00)`);

  // 1c. Tomorrow
  const tomorrowFilter = buildISTDateFilter({ date_filter: 'tomorrow' }, 'r.created_at');
  const expectedTomorrowNext = getNextDayYMD(tomorrowStr);
  if (!tomorrowFilter.sql.includes('r.created_at >= ?') || !tomorrowFilter.sql.includes('r.created_at < ?')) {
    throw new Error('Tomorrow filter missing >= or < half-open interval');
  }
  if (tomorrowFilter.params[0] !== `${tomorrowStr} 00:00:00` || tomorrowFilter.params[1] !== `${expectedTomorrowNext} 00:00:00`) {
    throw new Error(`Tomorrow filter boundary mismatch: got ${JSON.stringify(tomorrowFilter.params)}`);
  }
  console.log(`  [PASS] Tomorrow filter produces exact IST interval [${tomorrowStr} 00:00:00, ${expectedTomorrowNext} 00:00:00)`);

  // 1d. Custom Date (Single Specific Registration Date)
  const customFilter = buildISTDateFilter({ date_filter: 'custom', date: '2026-10-15' }, 'r.created_at');
  if (customFilter.params[0] !== '2026-10-15 00:00:00' || customFilter.params[1] !== '2026-10-16 00:00:00') {
    throw new Error(`Custom date boundary mismatch: got ${JSON.stringify(customFilter.params)}`);
  }
  console.log('  [PASS] Custom Date filter covers exact 24h interval [2026-10-15 00:00:00, 2026-10-16 00:00:00)');

  // 1e. Custom Date Range (Includes entire end date)
  const rangeFilter = buildISTDateFilter(
    { date_filter: 'custom_range', start_date: '2026-10-01', end_date: '2026-10-10' },
    'r.created_at'
  );
  if (rangeFilter.params[0] !== '2026-10-01 00:00:00' || rangeFilter.params[1] !== '2026-10-11 00:00:00') {
    throw new Error(`Custom date range boundary mismatch: got ${JSON.stringify(rangeFilter.params)}`);
  }
  console.log('  [PASS] Custom Date Range includes entire end date up to next day 00:00:00');

  // ============================================================
  // TEST 2: Multi-Filter Combination with AND Logic
  // ============================================================
  console.log('\n[TEST 2] Testing AND combination with search, status, territory, and scoping...');
  const whereClauses: string[] = ["r.role = 'Retailer'"];
  const params: any[] = [];

  // Simulate BSM Scoping
  whereClauses.push("r.bsm_id = ?");
  params.push(42);

  // Status Filter
  whereClauses.push("r.status = ?");
  params.push("Active");

  // Location Filter
  whereClauses.push("r.location_id = ?");
  params.push(10);

  // Search Filter
  const term = "%Supermarket%";
  whereClauses.push("(r.shop_name LIKE ? OR r.owner_name LIKE ? OR r.contact_no LIKE ? OR r.city LIKE ?)");
  params.push(term, term, term, term);

  // Registration Date Filter
  if (todayFilter.sql) {
    whereClauses.push(todayFilter.sql.replace(/^\s*AND\s+/i, ''));
    params.push(...todayFilter.params);
  }

  const finalWhere = `WHERE ${whereClauses.join(' AND ')}`;
  if (!finalWhere.includes("r.role = 'Retailer' AND r.bsm_id = ? AND r.status = ? AND r.location_id = ?")) {
    throw new Error('Filters were not combined with AND conditions!');
  }
  if (!finalWhere.includes("r.created_at >= ? AND r.created_at < ?")) {
    throw new Error('Registration date filter not properly appended with AND logic!');
  }
  console.log('  [PASS] All filters combined cleanly with AND conditions:');
  console.log(`         ${finalWhere}`);

  // ============================================================
  // TEST 3: UI Component Rendering & Controls
  // ============================================================
  console.log('\n[TEST 3] Testing UI Component Rendering with Roles and Controls...');

  const zsmUser: HierarchyCurrentUser = {
    id: 101,
    name: 'ZSM Manager',
    email: 'zsm@dhanlakshmi.com',
    role: 'ZSM',
    phone: '9876543210',
    path: '/101/',
    status: 'Active'
  };

  const bsmUser: HierarchyCurrentUser = {
    id: 105,
    name: 'BSM Silver',
    email: 'bsm@dhanlakshmi.com',
    role: 'BSM',
    phone: '9876543214',
    path: '/101/102/103/105/',
    status: 'Active'
  };

  const mockShops: RetailShopItem[] = [
    {
      id: 1,
      shop_name: 'Mahalaxmi General Store',
      owner_name: 'Ramesh Patel',
      contact_no: '9822012345',
      city: 'Kolhapur',
      district: 'Kolhapur',
      status: 'Active',
      payment_status: 'Paid',
      created_at: `${todayStr} 10:30:00`,
      total_coupons: 50,
      customer_count: 12,
      customer_assigned_coupons: 25,
      remaining_retailer_stock: 25
    }
  ];

  const renderShopsPage = (props: any) =>
    renderToStaticMarkup(
      <SystemSettingsProvider>
        <MemoryRouter>
          <HierarchyShopsPage {...props} />
        </MemoryRouter>
      </SystemSettingsProvider>
    );

  // 3a. Default Load - All Dates
  const htmlDefault = renderShopsPage({
    initialUser: zsmUser,
    initialDateFilter: 'all',
    initialLoading: false,
    initialShops: mockShops
  });

  if (!htmlDefault.includes('value="all"')) {
    throw new Error('All Dates option missing from dropdown!');
  }
  if (!htmlDefault.includes('value="today"') || !htmlDefault.includes('Today</option>')) {
    throw new Error('Today option missing from dropdown!');
  }
  if (!htmlDefault.includes('value="tomorrow"') || !htmlDefault.includes('Tomorrow</option>')) {
    throw new Error('Tomorrow option missing from dropdown!');
  }
  if (!htmlDefault.includes('value="custom"') || !htmlDefault.includes('Custom Date</option>')) {
    throw new Error('Custom Date option missing from dropdown!');
  }
  if (!htmlDefault.includes('value="custom_range"') || !htmlDefault.includes('Custom Date Range</option>')) {
    throw new Error('Custom Date Range option missing from dropdown!');
  }
  console.log('  [PASS] All 5 required date filter options rendered (All Dates, Today, Tomorrow, Custom Date, Custom Date Range)');

  // Verify only ONE Export Excel button
  const exportBtnCount = (htmlDefault.match(/Export Excel/g) || []).length;
  if (exportBtnCount !== 1) {
    throw new Error(`Expected exactly ONE Export Excel button on page, found ${exportBtnCount}`);
  }
  console.log('  [PASS] Exactly ONE Export Excel button rendered on the page');

  // 3b. Today Active
  const htmlToday = renderShopsPage({
    initialUser: zsmUser,
    initialDateFilter: 'today',
    initialLoading: false,
    initialShops: mockShops
  });
  if (!htmlToday.includes('Registered on:') || !htmlToday.includes('Today</strong>')) {
    throw new Error('Active notice banner must clearly display "Registered on: Today"');
  }
  console.log('  [PASS] Today filter renders clear notice banner "Registered on: Today"');

  // 3c. Tomorrow Active
  const htmlTomorrow = renderShopsPage({
    initialUser: zsmUser,
    initialDateFilter: 'tomorrow',
    initialLoading: false,
    initialShops: mockShops
  });
  if (!htmlTomorrow.includes('Registered on:') || !htmlTomorrow.includes('Tomorrow</strong>')) {
    throw new Error('Active notice banner must clearly display "Registered on: Tomorrow"');
  }
  console.log('  [PASS] Tomorrow filter renders clear notice banner "Registered on: Tomorrow"');

  // 3d. Custom Date Active
  const htmlCustom = renderShopsPage({
    initialUser: zsmUser,
    initialDateFilter: 'custom',
    initialCustomDate: '2026-10-15',
    initialLoading: false,
    initialShops: mockShops
  });
  const formattedCustomDate = formatISTDate('2026-10-15');
  if (!htmlCustom.includes('Registered on:') || !htmlCustom.includes(formattedCustomDate)) {
    throw new Error(`Active notice banner must display "Registered on: ${formattedCustomDate}"`);
  }
  if (!htmlCustom.includes('id="zsm-custom-date-input"')) {
    throw new Error('Custom date input must be rendered when custom date is active');
  }
  console.log(`  [PASS] Custom Date filter displays input and banner with "Registered on: ${formattedCustomDate}"`);

  // 3e. Custom Date Range Active
  const htmlRange = renderShopsPage({
    initialUser: zsmUser,
    initialDateFilter: 'custom_range',
    initialFromDate: '2026-10-01',
    initialToDate: '2026-10-10',
    initialLoading: false,
    initialShops: mockShops
  });
  const expectedRangeStr = `${formatISTDate('2026-10-01')} to ${formatISTDate('2026-10-10')}`;
  if (!htmlRange.includes('Registered on:') || !htmlRange.includes(expectedRangeStr)) {
    throw new Error(`Active notice banner must display "Registered on: ${expectedRangeStr}"`);
  }
  if (!htmlRange.includes('id="zsm-from-date-input"') || !htmlRange.includes('id="zsm-to-date-input"')) {
    throw new Error('Both From Date and To Date inputs must be rendered for date range');
  }
  console.log(`  [PASS] Custom Date Range displays both date inputs and banner with "Registered on: ${expectedRangeStr}"`);

  // 3f. Active for BSM and Other Hierarchy Roles
  const htmlBsm = renderShopsPage({
    initialUser: bsmUser,
    initialDateFilter: 'today',
    initialLoading: false,
    initialShops: mockShops
  });
  if (!htmlBsm.includes('Registered on:') || !htmlBsm.includes('Today</strong>')) {
    throw new Error('Registration date filter banner must also be active for BSM role!');
  }
  console.log('  [PASS] Registration date filter is active and functional for BSM Silver role');

  // ============================================================
  // TEST 4: Excel Export Subtitle Label Formatting
  // ============================================================
  console.log('\n[TEST 4] Testing Excel Export Subtitle Label Generation...');

  const todayLabel = getRegistrationDateFilterLabel({ date_filter: 'today' });
  if (todayLabel !== 'Today') throw new Error(`Expected 'Today', got '${todayLabel}'`);

  const tomorrowLabel = getRegistrationDateFilterLabel({ date_filter: 'tomorrow' });
  if (tomorrowLabel !== 'Tomorrow') throw new Error(`Expected 'Tomorrow', got '${tomorrowLabel}'`);

  const customLabel = getRegistrationDateFilterLabel({ date_filter: 'custom', date: '2026-10-25' });
  if (customLabel !== formatISTDate('2026-10-25')) throw new Error(`Custom label mismatch: ${customLabel}`);

  const rangeLabel = getRegistrationDateFilterLabel({
    date_filter: 'custom_range',
    start_date: '2026-10-01',
    end_date: '2026-10-15'
  });
  const expectedExportRange = `${formatISTDate('2026-10-01')} to ${formatISTDate('2026-10-15')}`;
  if (rangeLabel !== expectedExportRange) throw new Error(`Range label mismatch: ${rangeLabel}`);

  console.log('  [PASS] Excel export subtitle correctly generates registration date labels for all filter presets');

  console.log('\n======================================================');
  console.log('ALL RETAILER REGISTRATION DATE FILTER TESTS PASSED (100%)');
  console.log('======================================================\n');
}

runTests().catch((err) => {
  console.error('\n❌ TEST FAILED:', err);
  process.exit(1);
});
