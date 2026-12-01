import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';

console.log('=================================================================');
console.log('  HIERARCHY DASHBOARD UI IMPROVEMENT VERIFICATION SUITE          ');
console.log('=================================================================\n');

const dashboardPath = path.resolve('src/pages/hierarchy/HierarchyDashboardPage.tsx');
const dashboardCode = fs.readFileSync(dashboardPath, 'utf-8');

let passedTests = 0;
let failedTests = 0;

function runTest(description: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✓ [PASS] ${description}`);
    passedTests++;
  } catch (err: any) {
    console.error(`  ✗ [FAIL] ${description}`);
    console.error(`         ${err.message}`);
    failedTests++;
  }
}

// -----------------------------------------------------------------------------
// 1. RECENT ACTIVITY COMPLETE REMOVAL
// -----------------------------------------------------------------------------
console.log('--- 1. RECENT ACTIVITY COMPLETE REMOVAL ---');

runTest('Recent Activity card, heading, and activity list are completely removed', () => {
  assert.ok(!dashboardCode.includes('Recent Activity'), 'Recent Activity heading must not be present');
  assert.ok(!dashboardCode.includes('recentActivities'), 'recentActivities state must not be present');
  assert.ok(!dashboardCode.includes('loadingActivities'), 'loadingActivities state must not be present');
  assert.ok(!dashboardCode.includes('UnifiedActivityItem'), 'UnifiedActivityItem interface must not be present');
  assert.ok(!dashboardCode.includes('formatRelativeTime'), 'formatRelativeTime helper must not be present');
  assert.ok(!dashboardCode.includes('Real-time territory stream'), 'Recent activity stream footer must not be present');
});

runTest('Unnecessary Recent Activity API requests are safely removed from dashboard', () => {
  // getHierarchyCouponReports was used exclusively by Recent Activity in the dashboard
  assert.ok(
    !dashboardCode.includes('getHierarchyCouponReports'),
    'getHierarchyCouponReports must not be imported or called in HierarchyDashboardPage'
  );
});

// -----------------------------------------------------------------------------
// 2. TWO-COLUMN OPERATIONAL LAYOUT (CHART ~67%, QUICK ACTIONS ~33%)
// -----------------------------------------------------------------------------
console.log('\n--- 2. TWO-COLUMN OPERATIONAL LAYOUT ---');

runTest('Middle operational section is structured as a two-column 12-column grid', () => {
  assert.ok(
    dashboardCode.includes('grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch'),
    'Operational section must use 12-column grid with items-stretch'
  );
});

runTest('Territory Coupon Activity chart occupies approximately 67% (lg:col-span-8)', () => {
  assert.ok(
    dashboardCode.includes('lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col justify-between'),
    'Chart card must occupy 8 of 12 columns (~66.7% width) on lg screens'
  );
});

runTest('Quick Actions panel occupies approximately 33% (lg:col-span-4)', () => {
  assert.ok(
    dashboardCode.includes('lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col justify-between'),
    'Quick Actions card must occupy 4 of 12 columns (~33.3% width) on lg screens'
  );
});

// -----------------------------------------------------------------------------
// 3. CHART SIZING, LABELS, TOOLTIPS & NAVIGATION
// -----------------------------------------------------------------------------
console.log('\n--- 3. CHART SIZING, LABELS, TOOLTIPS & NAVIGATION ---');

runTest('Chart container has balanced responsive sizing (h-64 sm:h-72)', () => {
  assert.ok(
    dashboardCode.includes('h-64 sm:h-72 w-full'),
    'Chart container must use balanced height h-64 sm:h-72'
  );
});

runTest('Chart incorporates CartesianGrid, XAxis, YAxis with localized number formatting, and Tooltip', () => {
  assert.ok(dashboardCode.includes('<CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />'), 'Grid line styling');
  assert.ok(dashboardCode.includes("dataKey=\"name\""), 'XAxis dataKey');
  assert.ok(dashboardCode.includes("Number(val).toLocaleString('en-IN')"), 'YAxis formatted in Indian number system');
  assert.ok(dashboardCode.includes("name=\"Coupons Issued\""), 'Bar name');
  assert.ok(dashboardCode.includes("radius={[6, 6, 0, 0]}"), 'Bar rounded top corners');
  assert.ok(dashboardCode.includes("maxBarSize={44}"), 'Bar max size constraint');
});

runTest('Chart preserves functional View Full Details navigation', () => {
  assert.ok(
    dashboardCode.includes('<span>View Full Details</span>'),
    'Chart must have "View Full Details" link text'
  );
  assert.ok(
    dashboardCode.includes("to={isBsm ? '/hierarchy/shops' : '/hierarchy/reports'}"),
    'View Full Details must link to /hierarchy/shops for BSM and /hierarchy/reports for territory managers'
  );
});

// -----------------------------------------------------------------------------
// 4. QUICK ACTIONS NAVIGATION & ROLE INTEGRITY
// -----------------------------------------------------------------------------
console.log('\n--- 4. QUICK ACTIONS NAVIGATION & ROLE INTEGRITY ---');

runTest('Action 1: Issue Coupons navigates to /hierarchy/coupons/distribution', () => {
  assert.ok(
    dashboardCode.includes("navigate('/hierarchy/coupons/distribution')"),
    'Issue Coupons must navigate to /hierarchy/coupons/distribution'
  );
  assert.ok(dashboardCode.includes('Issue Coupons'), 'Button must display "Issue Coupons"');
});

runTest('Action 2: View Customers navigates to /hierarchy/customers', () => {
  assert.ok(
    dashboardCode.includes("navigate('/hierarchy/customers')"),
    'View Customers must navigate to /hierarchy/customers'
  );
  assert.ok(dashboardCode.includes('View Customers'), 'Button must display "View Customers"');
});

runTest('Action 3: Territory Shops / My Shops navigates to /hierarchy/shops', () => {
  assert.ok(
    dashboardCode.includes("navigate('/hierarchy/shops')"),
    'Territory Shops must navigate to /hierarchy/shops'
  );
  assert.ok(
    dashboardCode.includes("{isBsm ? 'My Shops' : 'Territory Shops'}"),
    'Button must display "My Shops" for BSM and "Territory Shops" for ZSM/RSM/ASM'
  );
});

runTest('Action 4: View Reports is rendered only for non-BSM users', () => {
  assert.ok(
    dashboardCode.includes("{!isBsm && (") && dashboardCode.includes("navigate('/hierarchy/reports')"),
    'View Reports quick action must be hidden for BSM (Silver) and visible for non-BSM'
  );
  assert.ok(dashboardCode.includes('View Reports'), 'Button must display "View Reports"');
});

runTest('BSM Dedicated Action: Register Shop modal trigger is present for BSM only', () => {
  assert.ok(
    dashboardCode.includes('{isBsm && (') && dashboardCode.includes('setIsRegisterModalOpen(true)'),
    'Register Shop quick action button must be scoped conditionally to BSM'
  );
});

runTest('Action count indicator shows 4 Actions for both BSM and non-BSM', () => {
  assert.ok(
    dashboardCode.includes("4 Actions"),
    'Footer must display "4 Actions" (BSM has Issue Coupons, Register Shop, Customers, Shops; Non-BSM has Issue Coupons, Customers, Shops, Reports)'
  );
});

// -----------------------------------------------------------------------------
// 5. BSM EXCLUSION OF REPORTS & ANALYTICS
// -----------------------------------------------------------------------------
console.log('\n--- 5. BSM EXCLUSION OF REPORTS & ANALYTICS ---');

runTest('HierarchyDashboardLayout excludes Reports & Analytics for BSM (Silver) only', () => {
  const layoutPath = path.resolve('src/components/hierarchy/dashboard/HierarchyDashboardLayout.tsx');
  const layoutCode = fs.readFileSync(layoutPath, 'utf-8');
  assert.ok(
    layoutCode.includes('...(!isBsm') && layoutCode.includes("name: 'Reports & Analytics'"),
    'Reports & Analytics menu option in sidebar must be conditionally excluded when isBsm is true'
  );
});

runTest('HierarchyDashboardPage hides Reports & Analytics summary card for BSM', () => {
  assert.ok(
    dashboardCode.includes("{!isBsm && (") && dashboardCode.includes("Reports & Analytics Summary Card"),
    'Reports & Analytics summary card at dashboard bottom must be hidden for BSM users'
  );
});

runTest('HierarchyScopedReportsPage redirects BSM users to /hierarchy/dashboard', () => {
  const reportsPagePath = path.resolve('src/pages/hierarchy/HierarchyScopedReportsPage.tsx');
  const reportsPageCode = fs.readFileSync(reportsPagePath, 'utf-8');
  assert.ok(
    reportsPageCode.includes("res.data.user.role === 'BSM'") &&
    reportsPageCode.includes("navigate('/hierarchy/dashboard', { replace: true })"),
    'HierarchyScopedReportsPage must redirect BSM users to /hierarchy/dashboard'
  );
});

// -----------------------------------------------------------------------------
// 5. ROLE-SPECIFIC DATA INTEGRITY (ZSM, RSM, ASM, BSM)
// -----------------------------------------------------------------------------
console.log('\n--- 5. ROLE-SPECIFIC DATA INTEGRITY ---');

runTest('Subordinate performance fetching for ZSM, RSM, and ASM', () => {
  assert.ok(
    dashboardCode.includes("currentUser.role === 'ZSM' ? 'RSM' : (currentUser.role === 'RSM' ? 'ASM' : (currentUser.role === 'ASM' ? 'BSM' : undefined))"),
    'Subordinate role mapping must correctly traverse ZSM -> RSM -> ASM -> BSM'
  );
});

runTest('BSM performance properly maps assigned retail shops to chart and table', () => {
  assert.ok(
    dashboardCode.includes("else if (currentUser.role === 'BSM')"),
    'BSM branch must fetch BSM scoped shops'
  );
  assert.ok(
    dashboardCode.includes("getHierarchyShopReports({ limit: 8, sortBy: 'id', sortOrder: 'DESC' })"),
    'BSM must query assigned shops for coupon activity'
  );
  assert.ok(
    dashboardCode.includes("setPerformanceRole('SHOP')"),
    'BSM performance role must be set to SHOP'
  );
});

console.log('\n=================================================================');
console.log(`TEST SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`);
console.log('=================================================================\n');

if (failedTests > 0) {
  process.exit(1);
}
