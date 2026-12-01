const path = require('path');
const baseDir = 'c:/Users/Hp/Downloads/NewDhanLakshmi';
const mysql = require(path.join(baseDir, 'node_modules/mysql2/promise'));
const dotenv = require(path.join(baseDir, 'node_modules/dotenv'));
dotenv.config({ path: path.join(baseDir, '.env') });

const BASE_URL = 'http://127.0.0.1:5002';
const dbUrl = (process.env.DATABASE_URL || 'mysql://root:admin@127.0.0.1:3306/dhanlakshmi_local_test').replace('@localhost:', '@127.0.0.1:');

let passCount = 0;
let failCount = 0;

function assert(testName, condition, details = '') {
  if (condition) {
    console.log(`[PASS] ${testName}`);
    if (details) console.log(`       ${details}`);
    passCount++;
  } else {
    console.error(`[FAIL] ${testName}`);
    if (details) console.error(`       ${details}`);
    failCount++;
  }
}

async function runSecurityTests() {
  console.log('================================================================');
  console.log('RETAILER DASHBOARD — DEACTIVATION & SECURITY TEST SUITE');
  console.log('================================================================\n');

  const conn = await mysql.createConnection(dbUrl);

  try {
    // 1. Setup Test Retailer: Pick or create a test retailer
    // Let's use Retailer ID 85 (or create test retailer if not present)
    const [existing] = await conn.query('SELECT * FROM retailers WHERE id = 85');
    if (existing.length === 0) {
      throw new Error('Retailer ID 85 not found for test');
    }
    const testRetailer = existing[0];
    const testMobile = testRetailer.contact_no;
    const testPin = testRetailer.pin;
    console.log(`Target Test Retailer: ID=${testRetailer.id}, Shop="${testRetailer.shop_name}", Mobile=${testMobile}, Status=${testRetailer.status}`);

    // Ensure test retailer starts as Active & Paid
    await conn.query("UPDATE retailers SET status = 'Active', payment_status = 'Paid' WHERE id = ?", [testRetailer.id]);

    // Another Active Retailer for comparison
    const [otherActive] = await conn.query("SELECT * FROM retailers WHERE id = 86");
    const otherRetailer = otherActive[0];
    await conn.query("UPDATE retailers SET status = 'Active', payment_status = 'Paid' WHERE id = ?", [otherRetailer.id]);

    // -------------------------------------------------------------------------
    // TEST 1: Active retailer login
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 1: Active Retailer Login ---');
    const loginRes1 = await fetch(`${BASE_URL}/api/retailer/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: testMobile, pin: testPin })
    });
    const loginData1 = await loginRes1.json();
    assert(
      'Test 1: Active retailer login should succeed',
      loginRes1.status === 200 && loginData1.success === true && !!loginData1.token,
      `Status: ${loginRes1.status}, Token received: ${!!loginData1.token}`
    );

    const activeToken = loginData1.token;

    // Verify active retailer can call protected API with this token
    const purchaseInfoRes1 = await fetch(`${BASE_URL}/api/retailer/coupon-purchase-info`, {
      headers: { 'Authorization': `Bearer ${activeToken}` }
    });
    assert(
      'Test 1b: Active retailer can access protected /api/retailer/coupon-purchase-info',
      purchaseInfoRes1.status === 200,
      `Status: ${purchaseInfoRes1.status}`
    );

    // Record pre-deactivation coupon/data count
    const [preCoupons] = await conn.query('SELECT COUNT(*) AS cnt FROM coupons WHERE retailer_id = ?', [testRetailer.id]);
    const preCouponCount = preCoupons[0].cnt;

    // -------------------------------------------------------------------------
    // TEST 2: Deactivate retailer through Admin flow
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 2: Deactivate Retailer through Admin Flow ---');
    // Admin calls PUT /api/retailers/:id/status with { status: 'Revoked' }
    const deactivateRes = await fetch(`${BASE_URL}/api/retailers/${testRetailer.id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Revoked' })
    });
    const deactivateData = await deactivateRes.json();
    assert(
      'Test 2: Deactivate retailer via Admin endpoint succeeds',
      deactivateRes.status === 200 && deactivateData.success === true,
      `Status: ${deactivateRes.status}, Response: ${JSON.stringify(deactivateData)}`
    );

    // Verify database record status changed
    const [afterDeact] = await conn.query('SELECT status FROM retailers WHERE id = ?', [testRetailer.id]);
    assert(
      'Test 2b: Database retailer status is now "Revoked"',
      afterDeact[0].status === 'Revoked',
      `DB Status: ${afterDeact[0].status}`
    );

    // -------------------------------------------------------------------------
    // TEST 3: Try logging in again with the same retailer credentials
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 3: Deactivated Retailer Login Attempt ---');
    const loginRes3 = await fetch(`${BASE_URL}/api/retailer/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: testMobile, pin: testPin })
    });
    const loginData3 = await loginRes3.json();
    assert(
      'Test 3: Deactivated retailer login is REJECTED with 403',
      loginRes3.status === 403 && loginData3.success === false,
      `Status: ${loginRes3.status}, Message: "${loginData3.message}"`
    );
    assert(
      'Test 3b: Deactivated login returns user-facing message',
      loginData3.message === 'Your retailer account has been deactivated. Please contact the administrator.',
      `Message: "${loginData3.message}"`
    );

    // -------------------------------------------------------------------------
    // TEST 4: Call retailer login API directly with deactivated credentials
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 4: Direct Login API Call Bypass Attempt ---');
    const directRes = await fetch(`${BASE_URL}/api/retailer/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'curl/7.88.1' // Direct non-browser call
      },
      body: JSON.stringify({ mobile: testMobile, pin: testPin })
    });
    const directData = await directRes.json();
    assert(
      'Test 4: Direct API call cannot bypass deactivation (403)',
      directRes.status === 403 && !directData.token,
      `Status: ${directRes.status}, Token received: ${!!directData.token}`
    );

    // -------------------------------------------------------------------------
    // TEST 5: Use existing valid retailer JWT after deactivation on protected APIs
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 5: Previously Issued Token Used Post-Deactivation ---');
    const protectedPurchaseRes = await fetch(`${BASE_URL}/api/retailer/coupon-purchase-info`, {
      headers: { 'Authorization': `Bearer ${activeToken}` }
    });
    const protectedPurchaseData = await protectedPurchaseRes.json();
    assert(
      'Test 5: Protected API /api/retailer/coupon-purchase-info rejects deactivated retailer token (403)',
      protectedPurchaseRes.status === 403,
      `Status: ${protectedPurchaseRes.status}, Message: "${protectedPurchaseData.message || protectedPurchaseData.error}"`
    );

    const protectedSaleRes = await fetch(`${BASE_URL}/api/retailer/customer-sale`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${activeToken}`
      },
      body: JSON.stringify({
        retailer_id: testRetailer.id,
        name: 'Test Customer',
        mobile: '9876543210'
      })
    });
    const protectedSaleData = await protectedSaleRes.json();
    assert(
      'Test 5b: Protected API /api/retailer/customer-sale rejects deactivated retailer (403)',
      protectedSaleRes.status === 403,
      `Status: ${protectedSaleRes.status}, Message: "${protectedSaleData.message || protectedSaleData.error}"`
    );

    // -------------------------------------------------------------------------
    // TEST 6: Another ACTIVE retailer login
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 6: Another Active Retailer Login ---');
    const loginRes6 = await fetch(`${BASE_URL}/api/retailer/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: otherRetailer.contact_no, pin: otherRetailer.pin })
    });
    const loginData6 = await loginRes6.json();
    assert(
      'Test 6: Another active retailer login succeeds without interference',
      loginRes6.status === 200 && loginData6.success === true,
      `Status: ${loginRes6.status}, Shop: "${loginData6.retailer?.shop_name}"`
    );

    // -------------------------------------------------------------------------
    // TEST 7: Admin login
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 7: Admin Login ---');
    const adminLoginRes = await fetch(`${BASE_URL}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876543210', pin: '1234' })
    });
    const adminLoginData = await adminLoginRes.json();
    assert(
      'Test 7: Admin login succeeds',
      adminLoginRes.status === 200 && adminLoginData.success === true && !!adminLoginData.token,
      `Status: ${adminLoginRes.status}, Admin: "${adminLoginData.admin?.name}"`
    );
    const adminToken = adminLoginData.token;

    // -------------------------------------------------------------------------
    // TEST 8: Admin can still see the deactivated retailer
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 8: Admin Retailers List Visibility ---');
    const retailersListRes = await fetch(`${BASE_URL}/api/retailers`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const retailersList = await retailersListRes.json();
    const foundInList = retailersList.find(r => r.id === testRetailer.id);
    assert(
      'Test 8: Admin can still view deactivated retailer in list',
      retailersListRes.status === 200 && !!foundInList,
      `Found retailer ID ${testRetailer.id}: "${foundInList?.shop_name}", status=${foundInList?.status}`
    );

    // -------------------------------------------------------------------------
    // TEST 9: Historical retailer data remains intact
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 9: Historical Retailer Data Intact ---');
    const [afterCoupons] = await conn.query('SELECT COUNT(*) AS cnt FROM coupons WHERE retailer_id = ?', [testRetailer.id]);
    const afterCouponCount = afterCoupons[0].cnt;
    const [afterDetails] = await conn.query('SELECT * FROM retailers WHERE id = ?', [testRetailer.id]);
    assert(
      'Test 9: Historical data intact (record exists, columns unchanged, coupons preserved)',
      afterDetails.length === 1 &&
      afterDetails[0].shop_name === testRetailer.shop_name &&
      afterDetails[0].contact_no === testRetailer.contact_no &&
      afterCouponCount === preCouponCount,
      `Shop Name: "${afterDetails[0].shop_name}", Mobile: "${afterDetails[0].contact_no}", Coupons: ${afterCouponCount}`
    );

    // -------------------------------------------------------------------------
    // REACTIVATION TEST: Admin Reactivates Retailer -> Retailer can login again
    // -------------------------------------------------------------------------
    console.log('\n--- BONUS / MANDATORY: Reactivation Test ---');
    const reactivateRes = await fetch(`${BASE_URL}/api/retailers/${testRetailer.id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Active' })
    });
    const reactivateData = await reactivateRes.json();
    assert(
      'Reactivation 1: Admin can reactivate retailer to "Active"',
      reactivateRes.status === 200 && reactivateData.success === true,
      `Status: ${reactivateRes.status}`
    );

    const reLoginRes = await fetch(`${BASE_URL}/api/retailer/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: testMobile, pin: testPin })
    });
    const reLoginData = await reLoginRes.json();
    assert(
      'Reactivation 2: Reactivated retailer can login again successfully',
      reLoginRes.status === 200 && reLoginData.success === true && !!reLoginData.token,
      `Status: ${reLoginRes.status}, Token received: ${!!reLoginData.token}`
    );

    console.log('\n================================================================');
    console.log(`TOTAL TESTS: ${passCount + failCount} | PASSED: ${passCount} | FAILED: ${failCount}`);
    console.log('================================================================');

    if (failCount > 0) {
      process.exit(1);
    } else {
      console.log('ALL 9 SECURITY AND DEACTIVATION TESTS PASSED!');
    }

  } finally {
    await conn.end();
  }
}

runSecurityTests().catch(err => {
  console.error('Test execution fatal error:', err);
  process.exit(1);
});
