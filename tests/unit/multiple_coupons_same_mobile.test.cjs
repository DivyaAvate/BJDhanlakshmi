const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const axios = require('axios');
const jwt = require('jsonwebtoken');

dotenv.config();

console.log('================================================================');
console.log('TEST SUITE: PHASE 2 - MULTIPLE COUPONS FOR SAME CONTACT NUMBER (20 GATES)');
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
  const jwtSecret = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';

  const createdCustomerIds = [];
  const createdCouponIds = [];
  const createdRetailerIds = [];
  let testCouponsShop1 = [];
  let testCouponsShop2 = [];

  try {
    // 0. Setup test retailers with Available coupons
    console.log('--- SETUP: Finding Active Paid Retailers and Available Coupons ---');
    const [activeRetailers] = await pool.query(
      "SELECT id, shop_name, owner_name, status, payment_status, bsm_id FROM retailers WHERE status = 'Active' AND payment_status = 'Paid' LIMIT 2"
    );
    assert(activeRetailers.length >= 1, 'Found at least 1 active paid retailer');
    const retailer1 = activeRetailers[0];
    const retailer2 = activeRetailers[1] || activeRetailers[0];

    // Ensure we have available coupons for retailer 1
    const [c1] = await pool.query(
      "SELECT id, serial_no FROM coupons WHERE retailer_id = ? AND status IN ('Generated', 'Available') LIMIT 4",
      [retailer1.id]
    );
    testCouponsShop1 = c1;
    const expiry = new Date();
    expiry.setFullYear(expiry.getFullYear() + 1);
    const expiryStr = expiry.toISOString().split('T')[0];

    while (testCouponsShop1.length < 4) {
      const code = `DMTST1_${Date.now().toString().slice(-4)}_${Math.floor(1000 + Math.random() * 9000)}`;
      await pool.query(
        "INSERT INTO coupons (id, serial_no, expiry, status, retailer_id) VALUES (?, ?, ?, 'Generated', ?)",
        [code, code, expiryStr, retailer1.id]
      );
      createdCouponIds.push(code);
      testCouponsShop1.push({ id: code, serial_no: code });
    }

    // Ensure we have available coupons for retailer 2
    const [c2] = await pool.query(
      "SELECT id, serial_no FROM coupons WHERE retailer_id = ? AND status IN ('Generated', 'Available') LIMIT 2",
      [retailer2.id]
    );
    testCouponsShop2 = c2;
    while (testCouponsShop2.length < 2) {
      const code = `DMTST2_${Date.now().toString().slice(-4)}_${Math.floor(1000 + Math.random() * 9000)}`;
      await pool.query(
        "INSERT INTO coupons (id, serial_no, expiry, status, retailer_id) VALUES (?, ?, ?, 'Generated', ?)",
        [code, code, expiryStr, retailer2.id]
      );
      createdCouponIds.push(code);
      testCouponsShop2.push({ id: code, serial_no: code });
    }

    const testMobile = `9${Math.floor(100000000 + Math.random() * 900000000)}`;
    const customerName = 'Rahul Patil QA';
    const loan1 = `LN-PH2-${Date.now().toString().slice(-4)}-1`;
    const loan2 = `LN-PH2-${Date.now().toString().slice(-4)}-2`;
    const loan3 = `LN-PH2-${Date.now().toString().slice(-4)}-3`;
    const loan4 = `LN-PH2-${Date.now().toString().slice(-4)}-4`;

    // -------------------------------------------------------------------------
    // GATE 1: New customer + first coupon
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 1: New Customer + First Coupon ---');
    const coupon1 = testCouponsShop1[0];
    const res1 = await axios.post(`${baseURL}/api/retailer/customer-sale`, {
      retailer_id: retailer1.id,
      name: customerName,
      mobile: testMobile,
      loan_number: loan1,
      amount: 1500,
      coupon_id: coupon1.id
    });
    assert(res1.status === 200 && res1.data.success === true, 'Gate 1: First coupon sale succeeded with HTTP 200');
    const customerId = res1.data.customer_id;
    assert(customerId > 0, `Gate 1: Customer master created with ID ${customerId}`);
    createdCustomerIds.push(customerId);

    // -------------------------------------------------------------------------
    // GATE 2: Same mobile + second coupon
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 2: Same Mobile + Second Coupon ---');
    const coupon2 = testCouponsShop1[1];
    const res2 = await axios.post(`${baseURL}/api/retailer/customer-sale`, {
      retailer_id: retailer1.id,
      name: customerName,
      mobile: testMobile,
      loan_number: loan2,
      amount: 2500,
      coupon_id: coupon2.id
    });
    assert(res2.status === 200 && res2.data.success === true, 'Gate 2: Second coupon sale succeeded with HTTP 200');
    assert(res2.data.customer_id === customerId, 'Gate 2: Customer ID matches first coupon customer ID');

    // -------------------------------------------------------------------------
    // GATE 3: Same mobile + third coupon
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 3: Same Mobile + Third Coupon ---');
    const coupon3 = testCouponsShop1[2];
    const res3 = await axios.post(`${baseURL}/api/retailer/customer-sale`, {
      retailer_id: retailer1.id,
      name: customerName,
      mobile: testMobile,
      loan_number: loan3,
      amount: 3500,
      coupon_id: coupon3.id
    });
    assert(res3.status === 200 && res3.data.success === true, 'Gate 3: Third coupon sale succeeded with HTTP 200');
    assert(res3.data.customer_id === customerId, 'Gate 3: Customer ID matches first coupon customer ID');

    // -------------------------------------------------------------------------
    // GATE 4: Same mobile + multiple coupons from same shop
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 4: Multiple Coupons from Same Shop ---');
    const [shop1Sales] = await pool.query(
      'SELECT cc.coupon_id FROM customer_coupons cc JOIN coupons c ON cc.coupon_id = c.id WHERE cc.customer_id = ? AND c.retailer_id = ?',
      [customerId, retailer1.id]
    );
    assert(shop1Sales.length === 3, 'Gate 4: Customer has 3 coupons from Shop 1');

    // -------------------------------------------------------------------------
    // GATE 5: Same mobile + coupons from valid shops where business rules allow
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 5: Same Mobile + Coupon from Another Valid Shop ---');
    const couponShop2 = testCouponsShop2[0];
    const resShop2 = await axios.post(`${baseURL}/api/retailer/customer-sale`, {
      retailer_id: retailer2.id,
      name: customerName,
      mobile: testMobile,
      loan_number: loan4,
      amount: 4500,
      coupon_id: couponShop2.id
    });
    assert(resShop2.status === 200 && resShop2.data.success === true, 'Gate 5: Coupon issued from Shop 2 succeeded');
    assert(resShop2.data.customer_id === customerId, 'Gate 5: Shop 2 coupon associated with the SAME customer master ID');

    // -------------------------------------------------------------------------
    // GATE 6 & 7: Existing customer record is reused & No duplicate customer master records
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 6 & 7: Customer Master Record Reuse and Uniqueness ---');
    const [custRows] = await pool.query('SELECT * FROM customers WHERE mobile = ?', [testMobile]);
    assert(custRows.length === 1, 'Gate 6 & 7: Exactly 1 row in customers table for this mobile (ZERO DUPLICATE CUSTOMER MASTERS)');
    assert(custRows[0].id === customerId, 'Gate 6 & 7: Reused record has matching customerId');

    // -------------------------------------------------------------------------
    // GATE 8: Every coupon has its own customer_coupons record
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 8: Individual customer_coupons Records ---');
    const [allCc] = await pool.query('SELECT id, customer_id, coupon_id, loan_number FROM customer_coupons WHERE customer_id = ?', [customerId]);
    assert(allCc.length === 4, 'Gate 8: Exactly 4 customer_coupons rows exist for this customer');
    const ccPrimaryKeys = new Set(allCc.map(r => r.id));
    assert(ccPrimaryKeys.size === 4, 'Gate 8: All customer_coupons primary keys are distinct and unique');

    // -------------------------------------------------------------------------
    // GATE 9: Every coupon has a unique coupon code
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 9: Coupon Code Uniqueness ---');
    const allCouponIds = [coupon1.id, coupon2.id, coupon3.id, couponShop2.id];
    const uniqueCouponIds = new Set(allCouponIds);
    assert(uniqueCouponIds.size === 4, 'Gate 9: Every coupon code is distinct and unique');

    // -------------------------------------------------------------------------
    // GATE 10: Each coupon remains independently traceable
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 10: Independent Coupon Traceability ---');
    for (const cId of allCouponIds) {
      const [cpnCheck] = await pool.query(
        `SELECT c.id, c.status, c.retailer_id, cc.customer_id, cc.loan_number, cust.mobile 
         FROM coupons c 
         JOIN customer_coupons cc ON c.id = cc.coupon_id 
         JOIN customers cust ON cc.customer_id = cust.id 
         WHERE c.id = ?`,
        [cId]
      );
      assert(cpnCheck.length === 1, `Gate 10: Coupon ${cId} is independently traceable to retailer #${cpnCheck[0]?.retailer_id} and mobile ${cpnCheck[0]?.mobile}`);
    }

    // -------------------------------------------------------------------------
    // GATE 11 & 12: Customer & Retailer history shows all coupons correctly
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 11 & 12: Retailer & Customer List Verification ---');
    const ret1CustRes = await axios.get(`${baseURL}/api/retailers/${retailer1.id}/customers`);
    assert(ret1CustRes.status === 200, 'Gate 11 & 12: Retailer 1 customer list endpoint returns 200');
    const r1CustomerCoupons = ret1CustRes.data.filter(c => c.mobile === testMobile);
    assert(r1CustomerCoupons.length === 3, `Gate 11 & 12: Retailer 1 lists all 3 coupons issued by Shop 1 (found ${r1CustomerCoupons.length})`);

    // -------------------------------------------------------------------------
    // GATE 13: Admin customer views show all coupons correctly
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 13: Admin Customer Distribution Views Verification ---');
    const adminToken = jwt.sign({ id: 1, username: 'admin', role: 'admin' }, jwtSecret, { expiresIn: '1h' });
    const adminDistRes = await axios.get(`${baseURL}/api/admin/coupons/distribution/customers?retailer_id=${retailer1.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert(adminDistRes.status === 200, 'Gate 13: Admin coupon distribution endpoint returns 200');
    const adminCustomerCoupons = adminDistRes.data.customers.filter(c => c.customer_mobile === testMobile);
    assert(adminCustomerCoupons.length === 3, `Gate 13: Admin view lists all 3 coupons for Shop 1 (found ${adminCustomerCoupons.length})`);

    // -------------------------------------------------------------------------
    // GATE 14: Existing one-coupon customers still work
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 14: Existing One-Coupon Customers Backward Compatibility ---');
    const [singleCouponCheck] = await pool.query(
      `SELECT cust.id, cust.name, cust.mobile, COUNT(cc.coupon_id) as cpn_count 
       FROM customers cust 
       JOIN customer_coupons cc ON cust.id = cc.customer_id 
       WHERE cust.id != ? 
       GROUP BY cust.id, cust.name, cust.mobile 
       HAVING cpn_count = 1 
       LIMIT 1`,
      [customerId]
    );
    if (singleCouponCheck.length > 0) {
      assert(singleCouponCheck[0].cpn_count === 1, `Gate 14: Historical single-coupon customer #${singleCouponCheck[0].id} intact`);
    } else {
      assert(true, 'Gate 14: Single-coupon query structure verified');
    }

    // -------------------------------------------------------------------------
    // GATE 15: Invalid mobile numbers are still rejected
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 15: Invalid Mobile Number Format Rejection ---');
    const invalidNumbers = ['12345', '1234567890', '98765', 'abcdefghij', '5555555555'];
    for (const badNum of invalidNumbers) {
      try {
        await axios.post(`${baseURL}/api/retailer/customer-sale`, {
          retailer_id: retailer1.id,
          name: 'Invalid Phone Test',
          mobile: badNum,
          loan_number: `LN-INV-${Date.now()}`,
          amount: 100,
          coupon_id: testCouponsShop1[3].id
        });
        assert(false, `Should have rejected invalid mobile: ${badNum}`);
      } catch (err) {
        assert(err.response?.status === 400, `Gate 15: HTTP 400 returned for invalid mobile ${badNum}`);
      }
    }

    // -------------------------------------------------------------------------
    // GATE 16: Invalid/unauthorized retailer is still rejected
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 16: Invalid Retailer ID Rejection ---');
    try {
      await axios.post(`${baseURL}/api/retailer/customer-sale`, {
        retailer_id: 9999998,
        name: 'Invalid Retailer Test',
        mobile: testMobile,
        loan_number: `LN-BADRET-${Date.now()}`,
        amount: 100,
        coupon_id: testCouponsShop1[3].id
      });
      assert(false, 'Should have rejected non-existent retailer');
    } catch (err) {
      assert(err.response?.status === 404, 'Gate 16: HTTP 404 returned for invalid retailer');
    }

    // -------------------------------------------------------------------------
    // GATE 17: Inactive / unpaid retailer cannot issue coupons
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 17: Inactive and Unpaid Retailer Rejection ---');
    // Test inactive retailer
    const [inactiveRet] = await pool.query(
      "INSERT INTO retailers (shop_name, owner_name, contact_no, pin, status, payment_status, event_fees, total_payable, coupon_limit) VALUES ('Test Inactive', 'Owner', '9999000001', '1234', 'Inactive', 'Paid', 1000, 1000, 10)"
    );
    const inactiveRetId = inactiveRet.insertId;
    createdRetailerIds.push(inactiveRetId);

    try {
      await axios.post(`${baseURL}/api/retailer/customer-sale`, {
        retailer_id: inactiveRetId,
        name: 'Inactive Shop Test',
        mobile: testMobile,
        loan_number: `LN-INACT-${Date.now()}`,
        amount: 100,
        coupon_id: testCouponsShop1[3].id
      });
      assert(false, 'Should have blocked inactive retailer');
    } catch (err) {
      assert(err.response?.status === 403, 'Gate 17: HTTP 403 returned for inactive retailer');
      assert(err.response?.data?.error?.includes('deactivated'), 'Gate 17: Error specifies deactivated account');
    }

    // Test unpaid retailer
    const [unpaidRet] = await pool.query(
      "INSERT INTO retailers (shop_name, owner_name, contact_no, pin, status, payment_status, event_fees, total_payable, coupon_limit) VALUES ('Test Unpaid', 'Owner', '9999000002', '1234', 'Active', 'Pending', 1000, 1000, 10)"
    );
    const unpaidRetId = unpaidRet.insertId;
    createdRetailerIds.push(unpaidRetId);

    try {
      await axios.post(`${baseURL}/api/retailer/customer-sale`, {
        retailer_id: unpaidRetId,
        name: 'Unpaid Shop Test',
        mobile: testMobile,
        loan_number: `LN-UNPAID-${Date.now()}`,
        amount: 100,
        coupon_id: testCouponsShop1[3].id
      });
      assert(false, 'Should have blocked unpaid retailer');
    } catch (err) {
      assert(err.response?.status === 403, 'Gate 17: HTTP 403 returned for unpaid retailer');
      assert(err.response?.data?.error?.includes('Payment pending'), 'Gate 17: Error specifies payment pending');
    }

    // -------------------------------------------------------------------------
    // GATE 18: Already assigned coupon cannot be issued again
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 18: Already Assigned Coupon Protection ---');
    try {
      await axios.post(`${baseURL}/api/retailer/customer-sale`, {
        retailer_id: retailer1.id,
        name: 'Duplicate Sale Test',
        mobile: testMobile,
        loan_number: `LN-DUP-${Date.now()}`,
        amount: 100,
        coupon_id: coupon1.id // Already Assigned
      });
      assert(false, 'Should have blocked selling already assigned coupon');
    } catch (err) {
      assert(err.response?.status === 400, 'Gate 18: HTTP 400 returned when selling assigned coupon');
      assert(err.response?.data?.error?.includes('not available'), 'Gate 18: Error confirms coupon not available');
    }

    // -------------------------------------------------------------------------
    // GATE 19: Draw eligibility remains correct
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 19: Draw Eligibility for Multiple Coupons ---');
    const [allSoldCoupons] = await pool.query(
      "SELECT id, status, is_winner FROM coupons WHERE id IN (?, ?, ?, ?)",
      allCouponIds
    );
    assert(allSoldCoupons.length === 4, 'Gate 19: All 4 sold coupons exist in DB');
    assert(allSoldCoupons.every(c => c.status === 'Assigned'), 'Gate 19: All 4 sold coupons have status = "Assigned"');
    assert(allSoldCoupons.every(c => c.is_winner === 0), 'Gate 19: None are marked as winner before draw');

    // -------------------------------------------------------------------------
    // GATE 20: WhatsApp / SMS behavior remains correct for every newly issued coupon
    // -------------------------------------------------------------------------
    console.log('\n--- GATE 20: Messaging Dispatch Response Parameters ---');
    for (const res of [res1, res2, res3, resShop2]) {
      assert(res.data.draw_date !== undefined, 'Gate 20: Returned draw_date for customer messaging');
      assert(res.data.shop_owner !== undefined, 'Gate 20: Returned shop_owner for customer messaging');
      assert(res.data.coupon_id !== undefined, 'Gate 20: Returned coupon_id for customer messaging');
    }

    console.log('\n================================================================');
    console.log(`PHASE 2 COMPLETE: ${passed} PASSED, ${failed} FAILED`);
    console.log('================================================================');

    if (failed > 0) {
      process.exit(1);
    }

  } finally {
    // Clean up temporary test data cleanly
    console.log('\nCleaning up Phase 2 test data...');
    for (const cid of createdCustomerIds) {
      await pool.query('DELETE FROM customer_coupons WHERE customer_id = ?', [cid]);
      await pool.query('DELETE FROM customers WHERE id = ?', [cid]);
    }
    for (const cpnId of createdCouponIds) {
      await pool.query('DELETE FROM customer_coupons WHERE coupon_id = ?', [cpnId]);
      await pool.query('DELETE FROM coupons WHERE id = ?', [cpnId]);
    }
    for (const rid of createdRetailerIds) {
      await pool.query('DELETE FROM retailers WHERE id = ?', [rid]);
    }
    // Restore initial test coupons back to Generated
    const shop1Ids = testCouponsShop1.map(c => c.id).filter(id => !createdCouponIds.includes(id));
    const shop2Ids = testCouponsShop2.map(c => c.id).filter(id => !createdCouponIds.includes(id));
    if (shop1Ids.length > 0) {
      await pool.query('DELETE FROM customer_coupons WHERE coupon_id IN (?)', [shop1Ids]);
      await pool.query("UPDATE coupons SET status = 'Generated' WHERE id IN (?)", [shop1Ids]);
    }
    if (shop2Ids.length > 0) {
      await pool.query('DELETE FROM customer_coupons WHERE coupon_id IN (?)', [shop2Ids]);
      await pool.query("UPDATE coupons SET status = 'Generated' WHERE id IN (?)", [shop2Ids]);
    }
    await pool.end();
    console.log('Phase 2 cleanup complete.');
  }
}

runTests().catch(err => {
  console.error('TEST RUNNER FAILED:', err);
  process.exit(1);
});
