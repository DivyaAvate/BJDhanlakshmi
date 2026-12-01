import React from 'react';
import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';

console.log('=================================================================');
console.log('   ZSM DASHBOARD CLICKABLE CARDS & ROUTING VERIFICATION SUITE    ');
console.log('=================================================================\n');

const dashboardPath = path.resolve('src/pages/hierarchy/HierarchyDashboardPage.tsx');
const dashboardCode = fs.readFileSync(dashboardPath, 'utf-8');

const shopsPagePath = path.resolve('src/pages/hierarchy/HierarchyShopsPage.tsx');
const shopsPageCode = fs.readFileSync(shopsPagePath, 'utf-8');

const allCouponsViewPath = path.resolve('src/components/hierarchy/coupons/HierarchyAllCouponsView.tsx');
const allCouponsViewCode = fs.readFileSync(allCouponsViewPath, 'utf-8');

const couponsPagePath = path.resolve('src/pages/hierarchy/HierarchyCouponsPage.tsx');
const couponsPageCode = fs.readFileSync(couponsPagePath, 'utf-8');

let passedTests = 0;
let failedTests = 0;

function runTest(description: string, fn: () => void) {
  try {
    fn();
    console.log(`  [PASS] ${description}`);
    passedTests++;
  } catch (err: any) {
    console.error(`  [FAIL] ${description}`);
    console.error(`         ${err.message}`);
    failedTests++;
  }
}

// -----------------------------------------------------------------------------
// 1. SUMMARY KPI CARDS NAVIGATION
// -----------------------------------------------------------------------------
console.log('--- 1. SUMMARY KPI CARDS NAVIGATION ---');

runTest('Card 1: Territory Shops navigates to /hierarchy/shops', () => {
  assert.ok(
    dashboardCode.includes("navigate('/hierarchy/shops')"),
    'Dashboard should navigate to /hierarchy/shops on Territory Shops card click'
  );
  assert.ok(
    dashboardCode.includes("isBsm ? 'My Shops' : 'Territory Shops'"),
    'Dashboard should display My Shops or Territory Shops'
  );
});

runTest('Card 2: Total Customers navigates to /hierarchy/customers', () => {
  assert.ok(
    dashboardCode.includes("navigate('/hierarchy/customers')"),
    'Dashboard should navigate to /hierarchy/customers on Total Customers card click'
  );
});

runTest('Card 3: Total Coupons navigates to /hierarchy/coupons/all', () => {
  assert.ok(
    dashboardCode.includes("navigate('/hierarchy/coupons/all')"),
    'Dashboard should navigate to /hierarchy/coupons/all on Total Coupons card click'
  );
});

runTest('Card 4: Assigned to Customer navigates to /hierarchy/coupons/all?status=Assigned', () => {
  assert.ok(
    dashboardCode.includes("navigate('/hierarchy/coupons/all?status=Assigned')"),
    'Dashboard should navigate to /hierarchy/coupons/all?status=Assigned on Assigned to Customer card click'
  );
});

runTest('Card 5: Available Stock navigates to /hierarchy/coupons/inventory?status=Generated', () => {
  assert.ok(
    dashboardCode.includes("navigate('/hierarchy/coupons/inventory?status=Generated')"),
    'Dashboard should navigate to /hierarchy/coupons/inventory?status=Generated on Available Stock card click'
  );
});

runTest('Card 6: Downline Team navigates to /hierarchy/team (or /hierarchy/shops for BSM)', () => {
  assert.ok(
    dashboardCode.includes("navigate(isBsm ? '/hierarchy/shops' : '/hierarchy/team')"),
    'Dashboard should navigate conditionally to /hierarchy/team or /hierarchy/shops'
  );
});

runTest('All 6 Summary Cards have role="button", tabIndex={0}, and cursor-pointer', () => {
  const buttonRoles = (dashboardCode.match(/role="button"/g) || []).length;
  assert.ok(buttonRoles >= 6, `Expected at least 6 role="button" elements, found ${buttonRoles}`);
  assert.ok(dashboardCode.includes('cursor-pointer'), 'Summary cards must have cursor-pointer');
  assert.ok(dashboardCode.includes('hover:shadow-md'), 'Summary cards must have hover elevation state');
});

// -----------------------------------------------------------------------------
// 2. TERRITORY LOCATION CHIPS INTERACTIVITY
// -----------------------------------------------------------------------------
console.log('\n--- 2. TERRITORY LOCATION CHIPS INTERACTIVITY ---');

runTest('Territory location chips are clickable buttons that navigate to /hierarchy/shops?territory=', () => {
  assert.ok(
    dashboardCode.includes("navigate(`/hierarchy/shops?territory=${loc.id}`)"),
    'Location chips must navigate to /hierarchy/shops?territory=${loc.id}'
  );
});

runTest('HierarchyShopsPage reads URL query parameters (territory, location_id, search, status)', () => {
  assert.ok(
    shopsPageCode.includes("searchParams.get('territory')") ||
    shopsPageCode.includes("params.get('territory')"),
    'HierarchyShopsPage must read territory search parameter'
  );
  assert.ok(
    shopsPageCode.includes('location_id: locationId'),
    'HierarchyShopsPage must pass locationId filter into getHierarchyShops'
  );
});

runTest('HierarchyShopsPage has location.search synchronization for browser navigation', () => {
  assert.ok(
    shopsPageCode.includes('useEffect(() => {') && shopsPageCode.includes('location.search'),
    'HierarchyShopsPage must sync filter state when URL search params change'
  );
});

// -----------------------------------------------------------------------------
// 3. QUICK ACTIONS NAVIGATION
// -----------------------------------------------------------------------------
console.log('\n--- 3. QUICK ACTIONS NAVIGATION ---');

runTest('Issue Coupons navigates directly to /hierarchy/coupons/distribution', () => {
  assert.ok(
    dashboardCode.includes("navigate('/hierarchy/coupons/distribution')"),
    'Issue Coupons must navigate to /hierarchy/coupons/distribution'
  );
});

runTest('View Customers navigates to /hierarchy/customers', () => {
  assert.ok(
    dashboardCode.includes("navigate('/hierarchy/customers')"),
    'Quick Action View Customers must navigate to /hierarchy/customers'
  );
});

runTest('My Shops / Territory Shops navigates to /hierarchy/shops', () => {
  assert.ok(
    dashboardCode.includes("navigate('/hierarchy/shops')"),
    'Quick Action My Shops must navigate to /hierarchy/shops'
  );
});

runTest('View Reports navigates to /hierarchy/reports', () => {
  assert.ok(
    dashboardCode.includes("navigate('/hierarchy/reports')"),
    'Quick Action View Reports must navigate to /hierarchy/reports'
  );
});

// -----------------------------------------------------------------------------
// 4. RECENT ACTIVITY COMPLETE REMOVAL & TWO-COLUMN OPERATIONAL LAYOUT
// -----------------------------------------------------------------------------
console.log('\n--- 4. RECENT ACTIVITY REMOVAL & TWO-COLUMN OPERATIONAL LAYOUT ---');

runTest('Recent Activity panel, heading, and state are completely removed', () => {
  assert.ok(
    !dashboardCode.includes('Recent Activity'),
    'Recent Activity panel and heading must be completely removed from HierarchyDashboardPage'
  );
  assert.ok(
    !dashboardCode.includes('UnifiedActivityItem'),
    'UnifiedActivityItem interface must be completely removed'
  );
  assert.ok(
    !dashboardCode.includes('recentActivities'),
    'recentActivities state must be completely removed'
  );
  assert.ok(
    !dashboardCode.includes('loadingActivities'),
    'loadingActivities state must be completely removed'
  );
});

runTest('Operational middle grid uses a balanced two-column layout (Chart ~67%, Quick Actions ~33%)', () => {
  assert.ok(
    dashboardCode.includes('lg:col-span-8'),
    'Territory Coupon Activity chart must occupy ~67% width (lg:col-span-8)'
  );
  assert.ok(
    dashboardCode.includes('lg:col-span-4'),
    'Quick Actions must occupy ~33% width (lg:col-span-4)'
  );
});

runTest('Chart card contains functional View Full Details link', () => {
  assert.ok(
    dashboardCode.includes('View Full Details'),
    'Chart card must preserve View Full Details link'
  );
  assert.ok(
    dashboardCode.includes("isBsm ? '/hierarchy/shops' : '/hierarchy/reports'"),
    'View Full Details must navigate to /hierarchy/shops for BSM and /hierarchy/reports for territory managers'
  );
});

// -----------------------------------------------------------------------------
// 5. OTHER DASHBOARD SECTIONS (PERFORMANCE ROWS & BOTTOM CARDS)
// -----------------------------------------------------------------------------
console.log('\n--- 5. OTHER DASHBOARD SECTIONS ---');

runTest('Performance table rows are clickable and search for shop name', () => {
  assert.ok(
    dashboardCode.includes("navigate(`/hierarchy/shops?search=${encodeURIComponent(shop.name)}`)"),
    'Performance table rows must navigate to shop search in Territory Retail Shops'
  );
});

runTest('Territory Customers summary card is clickable and navigates to /hierarchy/customers', () => {
  assert.ok(
    dashboardCode.includes("navigate('/hierarchy/customers')") &&
    dashboardCode.includes('Territory Customers'),
    'Territory Customers card must navigate to /hierarchy/customers'
  );
});

runTest('Reports & Analytics summary card is clickable and navigates to /hierarchy/reports', () => {
  assert.ok(
    dashboardCode.includes("navigate('/hierarchy/reports')") &&
    dashboardCode.includes('Reports & Analytics'),
    'Reports card must navigate to /hierarchy/reports'
  );
});

runTest('Nested buttons call e.stopPropagation() to prevent duplicate triggers', () => {
  const stopPropCount = (dashboardCode.match(/e\.stopPropagation\(\)/g) || []).length;
  assert.ok(stopPropCount >= 2, `Expected at least 2 e.stopPropagation() calls, found ${stopPropCount}`);
});

// -----------------------------------------------------------------------------
// 6. TARGET PAGE QUERY PARAMETER ACCEPTANCE
// -----------------------------------------------------------------------------
console.log('\n--- 6. TARGET PAGE QUERY PARAMETER ACCEPTANCE ---');

runTest('HierarchyAllCouponsView accepts URL status parameter (e.g. status=Assigned)', () => {
  assert.ok(
    allCouponsViewCode.includes("urlParams.get('status')") ||
    allCouponsViewCode.includes("searchParams.get('status')"),
    'HierarchyAllCouponsView must accept URL status query parameter'
  );
});

runTest('HierarchyCouponsPage accepts URL status parameter for inventory tab (e.g. status=Generated)', () => {
  assert.ok(
    couponsPageCode.includes("searchParams.get('status')"),
    'HierarchyCouponsPage must accept URL status query parameter'
  );
});

console.log('\n=================================================================');
console.log(`TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED`);
console.log('=================================================================\n');

if (failedTests > 0) {
  process.exit(1);
}
