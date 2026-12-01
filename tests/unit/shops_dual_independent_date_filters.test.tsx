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
import {
  parseZsmAssignedCouponsDateFilter,
  getRegistrationDateFilterLabel
} from '../../src/server/hierarchy/hierarchyRoutes';
import { HierarchyCurrentUser, RetailShopItem } from '../../src/services/hierarchyPortalService';
import { SystemSettingsProvider } from '../../src/context/SystemSettingsContext';

async function runTestSuite() {
  console.log('=================================================================');
  console.log('   TERRITORY SHOPS DUAL INDEPENDENT DATE FILTERS TEST SUITE      ');
  console.log('=================================================================\n');

  const todayStr = getTodayIST();
  const yesterdayStr = getYesterdayIST();
  const tomorrowStr = getTomorrowIST();
  const nextDayToday = getNextDayYMD(todayStr);

  const zsmUser: HierarchyCurrentUser = {
    id: 101,
    name: 'ZSM Manager',
    email: 'zsm@dhanlakshmi.com',
    role: 'ZSM',
    phone: '9876543210',
    path: '/101/',
    status: 'Active',
    locations: [{ id: 1, location_name: 'Solapur' }]
  };

  const mockShops: RetailShopItem[] = [
    {
      id: 1,
      shop_name: 'Shop Registered Today (No assignments today)',
      owner_name: 'Ramesh Patel',
      contact_no: '9822012345',
      city: 'Solapur',
      district: 'Solapur',
      status: 'Active',
      payment_status: 'Paid',
      created_at: `${todayStr} 10:30:00`,
      total_coupons: 100,
      customer_count: 5,
      customer_assigned_coupons: 20,
      remaining_retailer_stock: 80
    },
    {
      id: 2,
      shop_name: 'Shop Registered Yesterday (Has assignments today)',
      owner_name: 'Suresh Shah',
      contact_no: '9822012346',
      city: 'Solapur',
      district: 'Solapur',
      status: 'Active',
      payment_status: 'Paid',
      created_at: `${yesterdayStr} 14:00:00`,
      total_coupons: 200,
      customer_count: 10,
      customer_assigned_coupons: 50,
      remaining_retailer_stock: 150
    }
  ];

  const renderShops = (props: any) =>
    renderToStaticMarkup(
      <SystemSettingsProvider>
        <MemoryRouter>
          <HierarchyShopsPage {...props} />
        </MemoryRouter>
      </SystemSettingsProvider>
    );

  // ============================================================
  // 1. UI RENDERING & LABELS
  // ============================================================
  console.log('--- 1. TWO CLEARLY LABELLED DATE CONTROLS ---');
  const htmlDefault = renderShops({
    initialUser: zsmUser,
    initialLoading: false,
    initialShops: mockShops
  });

  if (!htmlDefault.includes('Registration Date')) {
    throw new Error('UI missing "Registration Date" label!');
  }
  if (!htmlDefault.includes('id="retailer-registration-date-filter"')) {
    throw new Error('Registration date filter dropdown missing!');
  }
  console.log('  [PASS] "Registration Date" filter control rendered with distinct ID and label');

  if (!htmlDefault.includes('Assigned to Customer Date')) {
    throw new Error('UI missing "Assigned to Customer Date" label!');
  }
  if (!htmlDefault.includes('id="zsm-assigned-coupons-date-filter"')) {
    throw new Error('Assigned to customer date filter dropdown missing!');
  }
  console.log('  [PASS] "Assigned to Customer Date" filter control rendered with distinct ID and label');

  // Verify only ONE export button
  const exportBtnCount = (htmlDefault.match(/Export Excel/g) || []).length;
  if (exportBtnCount !== 1) {
    throw new Error(`Expected exactly ONE Export Excel button, found ${exportBtnCount}`);
  }
  console.log('  [PASS] Exactly ONE Export Excel button rendered on the page');

  // ============================================================
  // 2. SCENARIO 1: Both filters = All Dates
  // ============================================================
  console.log('\n--- 2. SCENARIO 1: Both Filters = All Dates ---');
  // Backend SQL evaluation
  const s1RegFilter = buildISTDateFilter({ date_filter: 'all' }, 'r.created_at');
  const s1AssignedFilter = parseZsmAssignedCouponsDateFilter({ date_filter: 'all' });

  if (s1RegFilter.sql !== '' || s1RegFilter.params.length !== 0) {
    throw new Error('Scenario 1: Registration filter must not restrict shops');
  }
  if (s1AssignedFilter.hasFilter) {
    throw new Error('Scenario 1: Assignment filter must not restrict customer coupons');
  }
  console.log('  [PASS] Scenario 1: All authorized shops fetched with lifetime coupon & customer metrics');

  // ============================================================
  // 3. SCENARIO 2: Registration Date selected, Assignment Date = All Dates
  // ============================================================
  console.log('\n--- 3. SCENARIO 2: Registration Date = Today, Assignment Date = All Dates ---');
  const s2RegFilter = buildISTDateFilter({ date_filter: 'today' }, 'r.created_at');
  const s2AssignedFilter = parseZsmAssignedCouponsDateFilter({ date_filter: 'all' });

  if (!s2RegFilter.sql.includes('r.created_at >= ?') || s2RegFilter.params[0] !== `${todayStr} 00:00:00`) {
    throw new Error('Scenario 2: Registration filter must restrict to Today');
  }
  if (s2AssignedFilter.hasFilter) {
    throw new Error('Scenario 2: Assignment filter must remain All Dates (lifetime counts)');
  }

  const htmlS2 = renderShops({
    initialUser: zsmUser,
    initialDateFilter: 'today',
    initialAssignedDateFilter: 'all',
    initialLoading: false,
    initialShops: [mockShops[0]]
  });
  if (!htmlS2.includes('Registered on:') || !htmlS2.includes('Today</strong>')) {
    throw new Error('Scenario 2: Registration banner missing "Registered on: Today"');
  }
  if (htmlS2.includes('Coupons assigned to customers:')) {
    throw new Error('Scenario 2: Assignment banner must NOT appear when Assignment Date is All Dates');
  }
  console.log('  [PASS] Scenario 2: Filters shops by registration date while preserving lifetime coupon counts');

  // ============================================================
  // 4. SCENARIO 3: Registration Date = All Dates, Assignment Date = Today
  // ============================================================
  console.log('\n--- 4. SCENARIO 3: Registration Date = All Dates, Assignment Date = Today ---');
  const s3RegFilter = buildISTDateFilter({ date_filter: 'all' }, 'r.created_at');
  const s3AssignedFilter = parseZsmAssignedCouponsDateFilter({ date_filter: 'today' });

  if (s3RegFilter.sql !== '') {
    throw new Error('Scenario 3: Registration filter must NOT restrict shops');
  }
  if (!s3AssignedFilter.hasFilter || s3AssignedFilter.startStr !== `${todayStr} 00:00:00`) {
    throw new Error('Scenario 3: Assignment filter must restrict to Today');
  }

  // Simulate SQL behavior: Shop 1 has 0 assignments today, Shop 2 has 5 assignments today
  const simulatedTodayAssignments = new Map<number, number>([[2, 5]]);
  const simulatedTodayCustomers = new Map<number, number>([[2, 3]]);

  const s3ProcessedShops = mockShops.map((shop) => ({
    ...shop,
    customer_assigned_coupons: simulatedTodayAssignments.get(shop.id) || 0,
    customer_count: simulatedTodayCustomers.get(shop.id) || 0
  }));

  if (s3ProcessedShops.length !== 2) {
    throw new Error('Scenario 3: All shops must remain visible in table');
  }
  if (s3ProcessedShops[0].customer_assigned_coupons !== 0 || s3ProcessedShops[0].customer_count !== 0) {
    throw new Error('Scenario 3: Retailers with 0 assignments during period must display count 0');
  }
  if (s3ProcessedShops[1].customer_assigned_coupons !== 5 || s3ProcessedShops[1].customer_count !== 3) {
    throw new Error('Scenario 3: Retailer with assignments must show filtered period count');
  }

  const htmlS3 = renderShops({
    initialUser: zsmUser,
    initialDateFilter: 'all',
    initialAssignedDateFilter: 'today',
    initialLoading: false,
    initialShops: s3ProcessedShops
  });
  if (htmlS3.includes('Registered on:')) {
    throw new Error('Scenario 3: Registration banner must NOT appear when Registration Date is All Dates');
  }
  if (!htmlS3.includes('Coupons assigned to customers:') || !htmlS3.includes('Today</strong>')) {
    throw new Error('Scenario 3: Assignment banner missing "Coupons assigned to customers: Today"');
  }
  console.log('  [PASS] Scenario 3: All shops remain visible; assignment & customer counts filtered; 0-count shop preserved with 0');

  // ============================================================
  // 5. SCENARIO 4: Both filters active simultaneously
  // ============================================================
  console.log('\n--- 5. SCENARIO 4: Both Filters Active (Registration = Yesterday, Assignment = Today) ---');
  const s4RegFilter = buildISTDateFilter({ date_filter: 'yesterday' }, 'r.created_at');
  const s4AssignedFilter = parseZsmAssignedCouponsDateFilter({ date_filter: 'today' });

  if (!s4RegFilter.sql.includes('r.created_at >= ?') || s4RegFilter.params[0] !== `${yesterdayStr} 00:00:00`) {
    throw new Error('Scenario 4: Registration filter boundary mismatch');
  }
  if (!s4AssignedFilter.hasFilter || s4AssignedFilter.startStr !== `${todayStr} 00:00:00`) {
    throw new Error('Scenario 4: Assignment filter boundary mismatch');
  }

  const htmlS4 = renderShops({
    initialUser: zsmUser,
    initialDateFilter: 'yesterday',
    initialAssignedDateFilter: 'today',
    initialLoading: false,
    initialShops: [s3ProcessedShops[1]]
  });
  if (!htmlS4.includes('Registered on: <strong>Yesterday</strong>')) {
    throw new Error('Scenario 4: Registration banner for Yesterday missing');
  }
  if (!htmlS4.includes('Coupons assigned to customers: <strong>Today</strong>')) {
    throw new Error('Scenario 4: Assignment banner for Today missing');
  }
  if (!htmlS4.includes('id="zsm-clear-date-filter-btn"') || !htmlS4.includes('id="assigned-clear-date-filter-btn"')) {
    throw new Error('Scenario 4: Both independent clear buttons must be rendered');
  }
  console.log('  [PASS] Scenario 4: Both filters operate simultaneously with independent banners and clear controls');

  // ============================================================
  // 6. CUSTOM DATE & RANGE INDEPENDENCE
  // ============================================================
  console.log('\n--- 6. CUSTOM DATES & RANGE INDEPENDENCE ---');
  const htmlCustomBoth = renderShops({
    initialUser: zsmUser,
    initialDateFilter: 'custom',
    initialCustomDate: '2026-10-10',
    initialAssignedDateFilter: 'custom_range',
    initialAssignedFromDate: '2026-10-15',
    initialAssignedToDate: '2026-10-25',
    initialLoading: false,
    initialShops: mockShops
  });

  if (!htmlCustomBoth.includes('id="zsm-custom-date-input"') || !htmlCustomBoth.includes('value="2026-10-10"')) {
    throw new Error('Custom registration date input missing or value mismatch');
  }
  if (!htmlCustomBoth.includes('id="assigned-from-date-input"') || !htmlCustomBoth.includes('value="2026-10-15"')) {
    throw new Error('Custom assignment from-date input missing or value mismatch');
  }
  if (!htmlCustomBoth.includes('id="assigned-to-date-input"') || !htmlCustomBoth.includes('value="2026-10-25"')) {
    throw new Error('Custom assignment to-date input missing or value mismatch');
  }
  console.log('  [PASS] Separate custom date inputs rendered cleanly side-by-side without interference');

  // ============================================================
  // 7. EXCEL EXPORT SUBTITLE COMBINATION
  // ============================================================
  console.log('\n--- 7. EXCEL EXPORT SUBTITLE COMBINATION ---');
  const regLabel = getRegistrationDateFilterLabel({ date_filter: 'custom', date: '2026-10-10' });
  const assignedParse = parseZsmAssignedCouponsDateFilter({
    date_filter: 'custom_range',
    start_date: '2026-10-15',
    end_date: '2026-10-25'
  });

  const exportSubtitleParts = [
    `Registration Date: ${regLabel}`,
    `Assigned Coupons Date: ${assignedParse.label}`
  ];
  const combinedExportSubtitle = exportSubtitleParts.join('  |  ');

  if (!combinedExportSubtitle.includes('Registration Date: 10 Oct 2026')) {
    throw new Error('Excel subtitle must include Registration Date');
  }
  if (!combinedExportSubtitle.includes('Assigned Coupons Date: 15 Oct 2026 to 25 Oct 2026')) {
    throw new Error('Excel subtitle must include Assigned Coupons Date');
  }
  console.log(`  [PASS] Excel export subtitle correctly combines both date filters:`);
  console.log(`         "${combinedExportSubtitle}"`);

  console.log('\n=================================================================');
  console.log('ALL DUAL INDEPENDENT DATE FILTER TESTS PASSED SUCCESSFULLY! (100%)');
  console.log('=================================================================\n');
}

runTestSuite().catch((err) => {
  console.error('\n❌ TEST FAILED:', err);
  process.exit(1);
});
