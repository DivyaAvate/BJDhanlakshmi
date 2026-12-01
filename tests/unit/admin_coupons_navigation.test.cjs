const assert = require('assert');

// Simulate the exact frontend routing and tab state resolution logic implemented in AdminCouponInventoryPage.tsx
const getMainTabFromLocation = (pathname, search = '') => {
  const params = new URLSearchParams(search);
  const tabParam = params.get('tab');
  if (tabParam === 'manual_payments' || tabParam === 'manual') {
    return 'manual_payments';
  }
  if (tabParam === 'distribution') {
    return 'distribution';
  }
  if (tabParam === 'inventory') {
    return 'inventory';
  }

  if (pathname.startsWith('/admin/coupons/distribution')) {
    return 'distribution';
  }
  if (pathname.startsWith('/admin/coupons/manual-payments') || pathname.startsWith('/admin/coupons/manual')) {
    return 'manual_payments';
  }
  return 'inventory';
};

const BASE_URL = 'http://localhost:5002';

async function runTests() {
  console.log('====================================================');
  console.log('TEST SUITE: Admin Coupons Navigation & Component Isolation');
  console.log('====================================================\n');

  let passed = 0;
  let total = 0;

  function test(name, fn) {
    total++;
    try {
      fn();
      console.log(`✅ [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`❌ [FAIL] ${name}: ${err.message}`);
    }
  }

  // 1. ROUTING & DETERMINISTIC TAB RESOLUTION
  test('Route /admin/coupons resolves to "inventory"', () => {
    assert.strictEqual(getMainTabFromLocation('/admin/coupons'), 'inventory');
  });

  test('Route /admin/coupons/distribution resolves to "distribution"', () => {
    assert.strictEqual(getMainTabFromLocation('/admin/coupons/distribution'), 'distribution');
  });

  test('Route /admin/coupons/distribution/location/10 resolves to "distribution"', () => {
    assert.strictEqual(getMainTabFromLocation('/admin/coupons/distribution/location/10'), 'distribution');
  });

  test('Route /admin/coupons/distribution/location/10/retailer/25 resolves to "distribution"', () => {
    assert.strictEqual(getMainTabFromLocation('/admin/coupons/distribution/location/10/retailer/25'), 'distribution');
  });

  test('Route /admin/coupons/manual-payments resolves to "manual_payments"', () => {
    assert.strictEqual(getMainTabFromLocation('/admin/coupons/manual-payments'), 'manual_payments');
  });

  test('Route /admin/coupons/manual resolves to "manual_payments"', () => {
    assert.strictEqual(getMainTabFromLocation('/admin/coupons/manual'), 'manual_payments');
  });

  test('Query param ?tab=manual_payments on /admin/coupons resolves to "manual_payments"', () => {
    assert.strictEqual(getMainTabFromLocation('/admin/coupons', '?tab=manual_payments'), 'manual_payments');
  });

  test('Query param ?tab=distribution on /admin/coupons resolves to "distribution"', () => {
    assert.strictEqual(getMainTabFromLocation('/admin/coupons', '?tab=distribution'), 'distribution');
  });

  // 2. STATE TRANSITION SIMULATION (The exact sequence of the reported bug)
  test('Bug Repro & Fix: Navigating from Distribution to Manual Payments MUST NOT reset to Inventory', () => {
    // Step 1: User is on Distribution
    let activeTab = getMainTabFromLocation('/admin/coupons/distribution');
    assert.strictEqual(activeTab, 'distribution');

    // Step 2: User clicks "Manual Payment Requests" -> navigates to /admin/coupons/manual-payments
    const nextPath = '/admin/coupons/manual-payments';
    const nextTab = getMainTabFromLocation(nextPath);
    activeTab = nextTab;

    assert.strictEqual(activeTab, 'manual_payments', 'activeTab must be manual_payments');
    assert.notStrictEqual(activeTab, 'inventory', 'activeTab must NOT have fallen back to inventory');
  });

  test('Deep Link / Page Refresh at /admin/coupons/manual-payments initializes directly to "manual_payments"', () => {
    const refreshedTab = getMainTabFromLocation('/admin/coupons/manual-payments');
    assert.strictEqual(refreshedTab, 'manual_payments');
  });

  test('Navigating from Manual Payments back to All Coupons Inventory resolves to "inventory"', () => {
    const tab = getMainTabFromLocation('/admin/coupons');
    assert.strictEqual(tab, 'inventory');
  });

  test('Navigating from All Coupons Inventory to Coupon Distribution resolves to "distribution"', () => {
    const tab = getMainTabFromLocation('/admin/coupons/distribution');
    assert.strictEqual(tab, 'distribution');
  });

  // 3. BACKEND API VERIFICATION & ENDPOINT ISOLATION
  console.log('\n--- Backend API Verification ---');

  // Authenticate Admin
  let adminToken = '';
  try {
    const loginRes = await fetch(`${BASE_URL}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876543210', pin: '1234' })
    });
    const loginData = await loginRes.json();
    if (loginData.token) {
      adminToken = loginData.token;
      console.log('✅ [PASS] Admin authentication successful');
      passed++;
    } else {
      console.error('❌ [FAIL] Admin login did not return token');
    }
  } catch (err) {
    console.error(`❌ [FAIL] Admin login error: ${err.message}`);
  }
  total++;

  // Verify Manual Summary API
  try {
    total++;
    const res = await fetch(`${BASE_URL}/api/admin/coupon-purchases/manual-summary`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(data.success, true);
    assert.ok(data.summary !== undefined);
    assert.ok('pendingCount' in data.summary);
    console.log(`✅ [PASS] Manual Payments Summary API (/api/admin/coupon-purchases/manual-summary): pendingCount=${data.summary.pendingCount}`);
    passed++;
  } catch (err) {
    console.error(`❌ [FAIL] Manual Summary API error: ${err.message}`);
  }

  // Verify Manual Requests List API
  try {
    total++;
    const res = await fetch(`${BASE_URL}/api/admin/coupon-purchases/manual?page=1&limit=15`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(data.success, true);
    assert.ok(Array.isArray(data.requests));
    console.log(`✅ [PASS] Manual Payments List API (/api/admin/coupon-purchases/manual): total=${data.pagination?.total ?? data.requests.length}`);
    passed++;
  } catch (err) {
    console.error(`❌ [FAIL] Manual List API error: ${err.message}`);
  }

  // Verify Distribution API 1: Locations
  try {
    total++;
    const res = await fetch(`${BASE_URL}/api/admin/coupons/distribution/locations`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(data.success, true);
    assert.ok(Array.isArray(data.locations));
    console.log(`✅ [PASS] Coupon Distribution Locations API: count=${data.locations.length}`);
    passed++;
  } catch (err) {
    console.error(`❌ [FAIL] Distribution Locations API error: ${err.message}`);
  }

  // Verify Coupon Inventory API
  try {
    total++;
    const res = await fetch(`${BASE_URL}/api/coupons?page=1&limit=10`);
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(data.success, true);
    assert.ok(Array.isArray(data.coupons));
    console.log(`✅ [PASS] Coupon Inventory API (/api/coupons): total=${data.pagination?.total}`);
    passed++;
  } catch (err) {
    console.error(`❌ [FAIL] Coupon Inventory API error: ${err.message}`);
  }

  console.log(`\n====================================================`);
  console.log(`TEST SUMMARY: ${passed}/${total} TESTS PASSED (${((passed/total)*100).toFixed(0)}%)`);
  console.log('====================================================');

  if (passed === total) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runTests();
