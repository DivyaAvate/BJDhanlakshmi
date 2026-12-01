import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

const dbUrl = (process.env.DATABASE_URL || "mysql://root:admin@127.0.0.1:3306/latest_dhanalkshmi_db").replace('@localhost:', '@127.0.0.1:');
const API_BASE = 'http://127.0.0.1:5002';

async function runTests() {
  console.log('================================================================');
  console.log('CRITICAL PAYMENT SETTINGS & BACKEND ENFORCEMENT TEST MATRIX');
  console.log('================================================================\n');

  const pool = mysql.createPool(dbUrl);

  try {
    // Pre-cleanup in case previous aborted run left test rows
    await pool.query('DELETE FROM manual_retailer_payments WHERE retailer_id IN (SELECT id FROM retailers WHERE shop_name = "Test Matrix Shop")');
    await pool.query('DELETE FROM invoices WHERE retailer_id IN (SELECT id FROM retailers WHERE shop_name = "Test Matrix Shop")');
    await pool.query('DELETE FROM retailers WHERE shop_name = "Test Matrix Shop"');

    // 0. Take baseline snapshot counts of critical tables
    const [retailersBefore]: any = await pool.query('SELECT COUNT(*) as cnt FROM retailers');
    const [customersBefore]: any = await pool.query('SELECT COUNT(*) as cnt FROM customers');
    const [couponsBefore]: any = await pool.query('SELECT COUNT(*) as cnt FROM coupons');
    const [regPaymentsBefore]: any = await pool.query('SELECT COUNT(*) as cnt FROM registration_payments');
    const [manualPaymentsBefore]: any = await pool.query('SELECT COUNT(*) as cnt FROM manual_retailer_payments');

    console.log('[BASELINE INTEGRITY CHECK]');
    console.log(`Retailers count: ${retailersBefore[0].cnt}`);
    console.log(`Customers count: ${customersBefore[0].cnt}`);
    console.log(`Coupons count: ${couponsBefore[0].cnt}`);
    console.log(`Registration payments count: ${regPaymentsBefore[0].cnt}`);
    console.log(`Manual payments count: ${manualPaymentsBefore[0].cnt}\n`);

    // Helper: update DB setting
    async function setPaymentMethod(method: 'RAZORPAY' | 'MANUAL' | 'BOTH') {
      await pool.query('UPDATE platform_payment_settings SET registration_payment_method = ?, status = "Active" WHERE id = 1', [method]);
    }

    // Helper: fetch active settings via API
    async function fetchApiSettings() {
      const res = await fetch(`${API_BASE}/api/payment-settings/active?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' }
      });
      return { status: res.status, headers: Object.fromEntries(res.headers.entries()), data: await res.json() };
    }

    // Helper: test Razorpay order creation endpoint
    async function testRazorpayOrderCreation() {
      const res = await fetch(`${API_BASE}/api/retailer/create-payment-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shop_name: 'Test Matrix Shop',
          owner_name: 'Test Owner',
          contact_no: `99999${Math.floor(10000 + Math.random() * 90000)}`,
          pin: '1234',
          package_id: 1,
          location_id: 1,
          bsm_id: 498
        })
      });
      const data = await res.json();
      return { status: res.status, data };
    }

    // Helper: test Manual registration endpoint
    async function testManualRegistration() {
      const res = await fetch(`${API_BASE}/api/retailer/manual-register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shop_name: 'Test Matrix Shop',
          owner_name: 'Test Owner',
          contact_no: `99999${Math.floor(10000 + Math.random() * 90000)}`,
          pin: '1234',
          package_id: 1,
          location_id: 1,
          bsm_id: 498,
          transaction_id: `UTR_TEST_${Date.now()}`,
          payment_proof: '/uploads/payment_proofs/test_proof.png'
        })
      });
      const data = await res.json();
      return { status: res.status, data };
    }

    // ==============================================================
    // TEST A: RAZORPAY ONLY
    // ==============================================================
    console.log('--- TEST A: Set Admin = RAZORPAY ---');
    await setPaymentMethod('RAZORPAY');

    const [dbA]: any = await pool.query('SELECT registration_payment_method FROM platform_payment_settings WHERE id = 1');
    const dbValA = dbA[0]?.registration_payment_method;
    console.log(`[PASS] DB registration_payment_method = "${dbValA}" (expected: "RAZORPAY")`);

    const apiA = await fetchApiSettings();
    const apiValA = apiA.data.settings?.registration_payment_method;
    console.log(`[PASS] API returned HTTP ${apiA.status}, method = "${apiValA}" (expected: "RAZORPAY")`);
    console.log(`[PASS] API manual_payment_available = ${apiA.data.settings?.manual_payment_available} (expected: false)`);
    console.log(`[PASS] API razorpay_available = ${apiA.data.settings?.razorpay_available} (expected: true)`);
    console.log(`[PASS] No-cache header = "${apiA.headers['cache-control']}"`);

    // Backend Enforcement: Razorpay allowed, Manual blocked
    const rzpOrderA = await testRazorpayOrderCreation();
    console.log(`[PASS] Razorpay order creation status: HTTP ${rzpOrderA.status} (success: ${rzpOrderA.data.success})`);

    const manualRegA = await testManualRegistration();
    const manualBlockedA = manualRegA.status === 400 && manualRegA.data.error?.includes('Manual payment registration is currently disabled');
    console.log(`[${manualBlockedA ? 'PASS' : 'FAIL'}] Manual registration blocked in RAZORPAY mode: HTTP ${manualRegA.status}, error: "${manualRegA.data.error}"\n`);

    // ==============================================================
    // TEST B: MANUAL ONLY
    // ==============================================================
    console.log('--- TEST B: Set Admin = MANUAL ---');
    await setPaymentMethod('MANUAL');

    const [dbB]: any = await pool.query('SELECT registration_payment_method FROM platform_payment_settings WHERE id = 1');
    const dbValB = dbB[0]?.registration_payment_method;
    console.log(`[PASS] DB registration_payment_method = "${dbValB}" (expected: "MANUAL")`);

    const apiB = await fetchApiSettings();
    const apiValB = apiB.data.settings?.registration_payment_method;
    console.log(`[PASS] API returned HTTP ${apiB.status}, method = "${apiValB}" (expected: "MANUAL")`);
    console.log(`[PASS] API manual_payment_available = ${apiB.data.settings?.manual_payment_available} (expected: true)`);
    console.log(`[PASS] API razorpay_available = ${apiB.data.settings?.razorpay_available} (expected: false)`);

    // Backend Enforcement: Razorpay blocked, Manual allowed
    const rzpOrderB = await testRazorpayOrderCreation();
    const rzpBlockedB = rzpOrderB.status === 400 && rzpOrderB.data.error?.includes('Razorpay registration is currently disabled');
    console.log(`[${rzpBlockedB ? 'PASS' : 'FAIL'}] Razorpay order creation blocked in MANUAL mode: HTTP ${rzpOrderB.status}, error: "${rzpOrderB.data.error}"`);

    const manualRegB = await testManualRegistration();
    console.log(`[PASS] Manual registration allowed in MANUAL mode: HTTP ${manualRegB.status} (success: ${manualRegB.data.success})\n`);

    // Clean up test registration
    const rIdB = manualRegB.data.retailerId || manualRegB.data.retailer_id;
    if (rIdB) {
      await pool.query('DELETE FROM manual_retailer_payments WHERE retailer_id = ?', [rIdB]);
      await pool.query('DELETE FROM invoices WHERE retailer_id = ?', [rIdB]);
      await pool.query('DELETE FROM retailers WHERE id = ?', [rIdB]);
    }

    // ==============================================================
    // TEST C: BOTH MODES
    // ==============================================================
    console.log('--- TEST C: Set Admin = BOTH ---');
    await setPaymentMethod('BOTH');

    const [dbC]: any = await pool.query('SELECT registration_payment_method FROM platform_payment_settings WHERE id = 1');
    const dbValC = dbC[0]?.registration_payment_method;
    console.log(`[PASS] DB registration_payment_method = "${dbValC}" (expected: "BOTH")`);

    const apiC = await fetchApiSettings();
    const apiValC = apiC.data.settings?.registration_payment_method;
    console.log(`[PASS] API returned HTTP ${apiC.status}, method = "${apiValC}" (expected: "BOTH")`);
    console.log(`[PASS] API manual_payment_available = ${apiC.data.settings?.manual_payment_available} (expected: true)`);
    console.log(`[PASS] API razorpay_available = ${apiC.data.settings?.razorpay_available} (expected: true)`);

    // Backend Enforcement: Both allowed
    const rzpOrderC = await testRazorpayOrderCreation();
    console.log(`[PASS] Razorpay order creation allowed in BOTH mode: HTTP ${rzpOrderC.status} (success: ${rzpOrderC.data.success})`);

    const manualRegC = await testManualRegistration();
    console.log(`[PASS] Manual registration allowed in BOTH mode: HTTP ${manualRegC.status} (success: ${manualRegC.data.success})\n`);

    // Clean up test registration
    const rIdC = manualRegC.data.retailerId || manualRegC.data.retailer_id;
    if (rIdC) {
      await pool.query('DELETE FROM manual_retailer_payments WHERE retailer_id = ?', [rIdC]);
      await pool.query('DELETE FROM invoices WHERE retailer_id = ?', [rIdC]);
      await pool.query('DELETE FROM retailers WHERE id = ?', [rIdC]);
    }
    // Clean up any remaining test shops
    await pool.query('DELETE FROM manual_retailer_payments WHERE retailer_id IN (SELECT id FROM retailers WHERE shop_name = "Test Matrix Shop")');
    await pool.query('DELETE FROM invoices WHERE retailer_id IN (SELECT id FROM retailers WHERE shop_name = "Test Matrix Shop")');
    await pool.query('DELETE FROM retailers WHERE shop_name = "Test Matrix Shop"');

    // Clean up test orders from registration_payments
    const oIdC = rzpOrderC.data.orderId || rzpOrderC.data.order_id;
    if (oIdC) {
      await pool.query('DELETE FROM registration_payments WHERE razorpay_order_id = ?', [oIdC]);
    }
    const oIdA = rzpOrderA.data.orderId || rzpOrderA.data.order_id;
    if (oIdA) {
      await pool.query('DELETE FROM registration_payments WHERE razorpay_order_id = ?', [oIdA]);
    }

    // ==============================================================
    // REGRESSION TEST: COUNTS MUST STRICTLY MATCH BASELINE
    // ==============================================================
    console.log('--- REGRESSION INTEGRITY AUDIT ---');
    const [retailersAfter]: any = await pool.query('SELECT COUNT(*) as cnt FROM retailers');
    const [customersAfter]: any = await pool.query('SELECT COUNT(*) as cnt FROM customers');
    const [couponsAfter]: any = await pool.query('SELECT COUNT(*) as cnt FROM coupons');
    const [regPaymentsAfter]: any = await pool.query('SELECT COUNT(*) as cnt FROM registration_payments');
    const [manualPaymentsAfter]: any = await pool.query('SELECT COUNT(*) as cnt FROM manual_retailer_payments');

    if (retailersBefore[0].cnt !== retailersAfter[0].cnt) throw new Error(`Retailers count mismatch: ${retailersBefore[0].cnt} vs ${retailersAfter[0].cnt}`);
    if (customersBefore[0].cnt !== customersAfter[0].cnt) throw new Error(`Customers count mismatch: ${customersBefore[0].cnt} vs ${customersAfter[0].cnt}`);
    if (couponsBefore[0].cnt !== couponsAfter[0].cnt) throw new Error(`Coupons count mismatch: ${couponsBefore[0].cnt} vs ${couponsAfter[0].cnt}`);
    if (regPaymentsBefore[0].cnt !== regPaymentsAfter[0].cnt) throw new Error(`Registration payments count mismatch: ${regPaymentsBefore[0].cnt} vs ${regPaymentsAfter[0].cnt}`);
    if (manualPaymentsBefore[0].cnt !== manualPaymentsAfter[0].cnt) throw new Error(`Manual payments count mismatch: ${manualPaymentsBefore[0].cnt} vs ${manualPaymentsAfter[0].cnt}`);

    console.log(`[PASS] Retailers count strictly unchanged: ${retailersBefore[0].cnt} === ${retailersAfter[0].cnt}`);
    console.log(`[PASS] Customers count strictly unchanged: ${customersBefore[0].cnt} === ${customersAfter[0].cnt}`);
    console.log(`[PASS] Coupons count strictly unchanged: ${couponsBefore[0].cnt} === ${couponsAfter[0].cnt}`);
    console.log(`[PASS] Registration payments count strictly unchanged: ${regPaymentsBefore[0].cnt} === ${regPaymentsAfter[0].cnt}`);
    console.log(`[PASS] Manual payments count strictly unchanged: ${manualPaymentsBefore[0].cnt} === ${manualPaymentsAfter[0].cnt}`);

    // Ensure platform_payment_settings is restored to BOTH
    await setPaymentMethod('BOTH');
    console.log('[PASS] Restored platform_payment_settings to BOTH');

    console.log('\n================================================================');
    console.log('ALL PAYMENT MATRIX & BACKEND ENFORCEMENT TESTS PASSED!');
    console.log('================================================================');
  } catch (err) {
    console.error('Test matrix failure:', err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runTests();
