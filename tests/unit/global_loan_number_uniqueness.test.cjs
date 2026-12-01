const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const axios = require('axios');

dotenv.config();

console.log('================================================================');
console.log('TEST SUITE: STRICT GLOBAL LOAN NUMBER UNIQUENESS');
console.log('================================================================\n');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`[PASS] ${message}`);
  } else {
    failed++;
    console.error(`[FAIL] ${message}`);
  }
}

async function runTests() {
  const dbUrl = (process.env.DATABASE_URL || 'mysql://root:admin@127.0.0.1:3306/latest_dhanalkshmi_db').replace('@localhost:', '@127.0.0.1:');
  const pool = mysql.createPool(dbUrl);
  const baseURL = 'http://127.0.0.1:5002';

  const createdCustomerIds = [];
  const createdCouponIds = [];

  const timestamp = Date.now().toString().slice(-6);
  const MOBILE_A = `98${timestamp}11`;
  const MOBILE_B = `98${timestamp}22`;
  const LOAN_1 = `LN-GLB-1-${timestamp}`;
  const LOAN_2 = `LN-GLB-2-${timestamp}`;
  const LOAN_3 = `LN-GLB-3-${timestamp}`;
  const LOAN_4 = `LN-GLB-4-${timestamp}`;

  try {
    // 0. Find an active retailer
    console.log('--- SETUP: Finding Active Paid Retailer ---');
    const [retailers] = await pool.query(
      "SELECT id, shop_name, owner_name, status, payment_status, bsm_id FROM retailers WHERE status = 'Active' AND payment_status = 'Paid' LIMIT 1"
    );
    assert(retailers.length >= 1, 'Active paid retailer found');
    const retailer = retailers[0];

    // Create 6 test coupons in shop inventory
    const expiry = new Date();
    expiry.setFullYear(expiry.getFullYear() + 1);
    const expiryStr = expiry.toISOString().split('T')[0];

    const testCoupons = [];
    for (let i = 1; i <= 6; i++) {
      const cId = `DMGLB_${timestamp}_${i}`;
      await pool.query(
        "INSERT INTO coupons (id, serial_no, expiry, status, retailer_id) VALUES (?, ?, ?, 'Generated', ?)",
        [cId, cId, expiryStr, retailer.id]
      );
      testCoupons.push(cId);
      createdCouponIds.push(cId);
    }
    assert(testCoupons.length === 6, 'Created 6 test coupons in retailer stock');

    // -------------------------------------------------------------
    // TEST 1: New mobile + new loan + first coupon -> PASS
    // -------------------------------------------------------------
    console.log('\n--- TEST 1: New Mobile + New Loan -> PASS ---');
    const res1 = await axios.post(`${baseURL}/api/retailer/customer-sale`, {
      retailer_id: retailer.id,
      name: 'Customer Global A',
      mobile: MOBILE_A,
      loan_number: LOAN_1,
      coupon_id: testCoupons[0],
      amount: 500
    });
    assert(res1.status === 200, 'Test 1: HTTP 200 OK for new mobile + new loan');
    assert(res1.data.success === true, 'Test 1: success = true');

    const [custARows] = await pool.query("SELECT id, name, mobile, loan_number FROM customers WHERE mobile = ?", [MOBILE_A]);
    assert(custARows.length === 1, 'Customer A master record created');
    const custA = custARows[0];
    createdCustomerIds.push(custA.id);

    const [cc1Rows] = await pool.query("SELECT * FROM customer_coupons WHERE coupon_id = ?", [testCoupons[0]]);
    assert(cc1Rows.length === 1, 'customer_coupons record created for coupon 1');
    assert(cc1Rows[0].customer_id === custA.id, 'customer_coupons linked to Customer A');
    assert(cc1Rows[0].loan_number === LOAN_1, `customer_coupons has loan ${LOAN_1}`);

    // -------------------------------------------------------------
    // TEST 2: Same mobile + SAME loan -> MUST FAIL (HTTP 400)
    // -------------------------------------------------------------
    console.log('\n--- TEST 2: Same Mobile + SAME Loan -> MUST FAIL ---');
    let test2FailedAsExpected = false;
    let test2ErrorMsg = '';
    try {
      await axios.post(`${baseURL}/api/retailer/customer-sale`, {
        retailer_id: retailer.id,
        name: 'Customer Global A',
        mobile: MOBILE_A,
        loan_number: LOAN_1, // Reusing SAME loan LOAN_1!
        coupon_id: testCoupons[1],
        amount: 500
      });
    } catch (err) {
      test2FailedAsExpected = err.response && err.response.status === 400;
      test2ErrorMsg = err.response?.data?.error || err.response?.data?.loanError || '';
    }
    assert(test2FailedAsExpected, 'Test 2: Re-issuing SAME loan to SAME mobile returns HTTP 400');
    assert(test2ErrorMsg.includes('Loan number already exists'), `Test 2: Error message is "${test2ErrorMsg}"`);

    // Verify coupon 2 was NOT assigned and no customer_coupons record was created
    const [coupon2Rows] = await pool.query("SELECT status FROM coupons WHERE id = ?", [testCoupons[1]]);
    assert(coupon2Rows[0].status === 'Generated', 'Test 2: Coupon 2 status remains "Generated" (not Assigned)');
    const [cc2Check] = await pool.query("SELECT * FROM customer_coupons WHERE coupon_id = ?", [testCoupons[1]]);
    assert(cc2Check.length === 0, 'Test 2: Zero customer_coupons records created for failed sale');

    // -------------------------------------------------------------
    // TEST 3: Different mobile + SAME loan -> MUST FAIL (HTTP 400)
    // -------------------------------------------------------------
    console.log('\n--- TEST 3: Different Mobile + SAME Loan -> MUST FAIL ---');
    let test3FailedAsExpected = false;
    let test3ErrorMsg = '';
    try {
      await axios.post(`${baseURL}/api/retailer/customer-sale`, {
        retailer_id: retailer.id,
        name: 'Customer Global B',
        mobile: MOBILE_B,
        loan_number: LOAN_1, // Trying to use Customer A's loan!
        coupon_id: testCoupons[1],
        amount: 500
      });
    } catch (err) {
      test3FailedAsExpected = err.response && err.response.status === 400;
      test3ErrorMsg = err.response?.data?.error || err.response?.data?.loanError || '';
    }
    assert(test3FailedAsExpected, 'Test 3: Different mobile attempting SAME loan returns HTTP 400');
    assert(test3ErrorMsg.includes('Loan number already exists'), `Test 3: Error message is "${test3ErrorMsg}"`);

    // -------------------------------------------------------------
    // TEST 4: Same mobile + DIFFERENT loan -> PASS
    // -------------------------------------------------------------
    console.log('\n--- TEST 4: Same Mobile + DIFFERENT Loan -> PASS ---');
    const res4 = await axios.post(`${baseURL}/api/retailer/customer-sale`, {
      retailer_id: retailer.id,
      name: 'Customer Global A',
      mobile: MOBILE_A,
      loan_number: LOAN_2, // DIFFERENT LOAN LOAN_2!
      coupon_id: testCoupons[1],
      amount: 500
    });
    assert(res4.status === 200, 'Test 4: Same mobile with DIFFERENT loan succeeds with HTTP 200');
    assert(res4.data.success === true, 'Test 4: Sale success = true');

    const [allCustA] = await pool.query("SELECT id, name, mobile FROM customers WHERE mobile = ?", [MOBILE_A]);
    assert(allCustA.length === 1, 'Test 4: Customer master record was REUSED (no duplicate customer created)');
    assert(allCustA[0].id === custA.id, 'Test 4: Master record ID is identical');

    const [custACoupons] = await pool.query(
      "SELECT coupon_id, loan_number FROM customer_coupons WHERE customer_id = ? ORDER BY id ASC",
      [custA.id]
    );
    assert(custACoupons.length === 2, 'Test 4: Customer A now has exactly 2 customer_coupons records');
    assert(custACoupons[0].loan_number === LOAN_1, `Test 4: Coupon 1 has loan ${LOAN_1}`);
    assert(custACoupons[1].loan_number === LOAN_2, `Test 4: Coupon 2 has loan ${LOAN_2}`);

    // -------------------------------------------------------------
    // TEST 5: Different mobile + DIFFERENT loan -> PASS
    // -------------------------------------------------------------
    console.log('\n--- TEST 5: Different Mobile + DIFFERENT Loan -> PASS ---');
    const res5 = await axios.post(`${baseURL}/api/retailer/customer-sale`, {
      retailer_id: retailer.id,
      name: 'Customer Global B',
      mobile: MOBILE_B,
      loan_number: LOAN_3, // NEW UNIQUE LOAN LOAN_3
      coupon_id: testCoupons[2],
      amount: 500
    });
    assert(res5.status === 200, 'Test 5: Different mobile + different loan succeeds with HTTP 200');

    const [custBRows] = await pool.query("SELECT id, name, mobile FROM customers WHERE mobile = ?", [MOBILE_B]);
    assert(custBRows.length === 1, 'Test 5: Customer B master record created');
    createdCustomerIds.push(custBRows[0].id);

    // -------------------------------------------------------------
    // TEST 6 & 7: Attempt duplicate loan through /api/retailer/assign-coupon alias
    // -------------------------------------------------------------
    console.log('\n--- TEST 6 & 7: Duplicate Loan via /api/retailer/assign-coupon Alias ---');
    let aliasFailedAsExpected = false;
    let aliasErrorMsg = '';
    try {
      await axios.post(`${baseURL}/api/retailer/assign-coupon`, {
        retailer_id: retailer.id,
        name: 'Customer Global B',
        mobile: MOBILE_B,
        loan_number: LOAN_2, // Customer A's second loan!
        coupon_id: testCoupons[3],
        amount: 500
      });
    } catch (err) {
      aliasFailedAsExpected = err.response && err.response.status === 400;
      aliasErrorMsg = err.response?.data?.error || err.response?.data?.loanError || '';
    }
    assert(aliasFailedAsExpected, 'Test 6 & 7: /api/retailer/assign-coupon rejects duplicate loan with HTTP 400');
    assert(aliasErrorMsg.includes('Loan number already exists'), `Test 6 & 7: Alias error is "${aliasErrorMsg}"`);

    // -------------------------------------------------------------
    // TEST 8, 9, 10: Invariant Checks on Failed Duplicate Transactions
    // -------------------------------------------------------------
    console.log('\n--- TEST 8, 9, 10: Invariant Integrity on Failed Duplicate Transaction ---');
    const [coupon3Rows] = await pool.query("SELECT status FROM coupons WHERE id = ?", [testCoupons[3]]);
    assert(coupon3Rows[0].status === 'Generated', 'Test 9: Coupon status strictly remains "Generated" after rejected sale');

    const [cc3Rows] = await pool.query("SELECT * FROM customer_coupons WHERE coupon_id = ?", [testCoupons[3]]);
    assert(cc3Rows.length === 0, 'Test 8: Zero customer_coupons records created for rejected sale');

    // Issue 3rd coupon to Customer A with LOAN_4 (Same mobile + 3rd different loan)
    console.log('\n--- BONUS: Same Mobile + 3rd Different Loan (Coupon 3) ---');
    const resA3 = await axios.post(`${baseURL}/api/retailer/customer-sale`, {
      retailer_id: retailer.id,
      name: 'Customer Global A',
      mobile: MOBILE_A,
      loan_number: LOAN_4,
      coupon_id: testCoupons[4],
      amount: 500
    });
    assert(resA3.status === 200, 'Same mobile receives 3rd coupon with 3rd unique loan number');

    const [finalACoupons] = await pool.query(
      "SELECT coupon_id, loan_number FROM customer_coupons WHERE customer_id = ? ORDER BY id ASC",
      [custA.id]
    );
    assert(finalACoupons.length === 3, 'Customer A now has 3 coupons under 1 mobile number');
    assert(finalACoupons[0].loan_number === LOAN_1, 'Coupon 1 has loan 1');
    assert(finalACoupons[1].loan_number === LOAN_2, 'Coupon 2 has loan 2');
    assert(finalACoupons[2].loan_number === LOAN_4, 'Coupon 3 has loan 4');

  } catch (err) {
    console.error('Test execution error:', err.message);
    if (err.response) {
      console.error('Response data:', err.response.data);
    }
  } finally {
    // Teardown test fixtures
    console.log('\n--- TEARDOWN: Cleaning up test records ---');
    for (const cpnId of createdCouponIds) {
      await pool.query("DELETE FROM customer_coupons WHERE coupon_id = ?", [cpnId]);
      await pool.query("DELETE FROM coupons WHERE id = ?", [cpnId]);
    }
    for (const custId of createdCustomerIds) {
      await pool.query("DELETE FROM customer_coupons WHERE customer_id = ?", [custId]);
      await pool.query("DELETE FROM customers WHERE id = ?", [custId]);
    }
    console.log(`Cleaned up ${createdCouponIds.length} test coupons and ${createdCustomerIds.length} test customers.`);
    await pool.end();
  }

  console.log('\n================================================================');
  console.log(`GLOBAL LOAN NUMBER UNIQUENESS SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================');
  if (failed > 0) process.exit(1);
}

runTests().catch(console.error);
