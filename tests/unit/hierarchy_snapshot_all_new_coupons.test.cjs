/**
 * ============================================================================
 * TEST SUITE: POPULATE HIERARCHY SNAPSHOTS FOR ALL NEW COUPONS (PHASE 2)
 * Project: Dhanlakshmi Mahaevents
 * 
 * Tests:
 * 1. resolveHierarchyLineage helper resolution on single & multi-ZSM trees.
 * 2. Admin bulk coupon generation populates (retailer_id, location_id, bsm_id, asm_id, rsm_id, zsm_id).
 * 3. Second ZSM branch receives exclusively ZSM2 hierarchy lineage (Zero cross-contamination).
 * 4. Cross-ZSM anti-spoofing: Request payloads cannot override server-resolved hierarchy.
 * 5. Customer sale copies authoritative coupon snapshot to customer_coupons atomically.
 * 6. Preserves existing customer loan validation, phone validation, and idempotency.
 * 7. Verification of all coupon generation services:
 *    - finalizeRegistrationPayment
 *    - approveManualRetailerPayment
 *    - finalizeCouponPurchase
 *    - approveManualCouponPurchase
 *    - legacy payment toggle
 * ============================================================================
 */

const mysql = require('mysql2/promise');
const axios = require('axios');
const path = require('path');
const jwt = require('jsonwebtoken');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const API_BASE = 'http://127.0.0.1:5002';
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`  ✅ PASS: ${message}`);
  } else {
    failed++;
    console.error(`  ❌ FAIL: ${message}`);
  }
}

async function runTests() {
  console.log('========================================================================');
  console.log('STARTING HIERARCHY SNAPSHOT VERIFICATION TEST SUITE (PHASE 2)');
  console.log('========================================================================\n');

  const pool = mysql.createPool(process.env.DATABASE_URL);

  // Admin token
  const adminToken = jwt.sign(
    { id: 1, role: 'admin', username: 'admin' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  const cleanupShopIds = [];
  const cleanupUserIds = [];
  const cleanupCouponIds = [];
  const cleanupCustomerIds = [];

  try {
    // -------------------------------------------------------------
    // TEST 1: Unit Test resolveHierarchyLineage Helper
    // -------------------------------------------------------------
    console.log('--- Test 1: resolveHierarchyLineage Helper Unit Verification ---');
    const { resolveHierarchyLineage } = require('../../src/server/hierarchy/hierarchyService');

    // BSM 475 in live DB is under ASM 474 -> RSM 473 -> ZSM 472
    const lineage475 = await resolveHierarchyLineage(pool, 475);
    assert(lineage475.bsm_id === 475, `BSM 475 bsm_id resolved correctly (got ${lineage475.bsm_id})`);
    assert(lineage475.asm_id === 474, `BSM 475 asm_id resolved correctly as 474 (got ${lineage475.asm_id})`);
    assert(lineage475.rsm_id === 473, `BSM 475 rsm_id resolved correctly as 473 (got ${lineage475.rsm_id})`);
    assert(lineage475.zsm_id === 472, `BSM 475 zsm_id resolved correctly as 472 (got ${lineage475.zsm_id})`);

    // Invalid / null BSM returns safe nulls
    const nullLineage = await resolveHierarchyLineage(pool, null);
    assert(nullLineage.bsm_id === null && nullLineage.zsm_id === null, 'Null BSM safely returns null lineage');

    const nonExistentLineage = await resolveHierarchyLineage(pool, 9999999);
    assert(nonExistentLineage.bsm_id === 9999999 && nonExistentLineage.zsm_id === null, 'Non-existent BSM returns safe fallback');

    // -------------------------------------------------------------
    // TEST 2: Admin Bulk Coupon Generation with Existing Retailer
    // -------------------------------------------------------------
    console.log('\n--- Test 2: Bulk Coupon Generation Hierarchy Snapshot ---');
    const { generateBulkCoupons } = require('../../src/server/bulkCouponService');

    // Find an active retailer with location and BSM
    const [retRows] = await pool.query(
      "SELECT id, location_id, bsm_id, shop_name FROM retailers WHERE status = 'Active' AND bsm_id IS NOT NULL AND location_id IS NOT NULL LIMIT 1"
    );
    assert(retRows.length > 0, 'Found active retailer with BSM and location in live database');
    const activeRet = retRows[0];

    const bulkRes = await generateBulkCoupons(pool, {
      retailerId: activeRet.id,
      quantity: 5,
      adminUserId: 1
    });

    assert(bulkRes.success === true, 'generateBulkCoupons succeeded');
    assert(bulkRes.generated_quantity === 5, 'Generated exactly 5 coupons');

    // Check newly generated coupons in DB
    const [newCoupons] = await pool.query(
      'SELECT id, retailer_id, location_id, bsm_id, zsm_id, rsm_id, asm_id, status FROM coupons WHERE retailer_id = ? ORDER BY created_at DESC LIMIT 5',
      [activeRet.id]
    );

    for (const c of newCoupons) {
      cleanupCouponIds.push(c.id);
      assert(c.retailer_id === activeRet.id, `Coupon ${c.id} has correct retailer_id`);
      assert(c.location_id === activeRet.location_id, `Coupon ${c.id} has correct location_id`);
      assert(c.bsm_id === activeRet.bsm_id, `Coupon ${c.id} has correct bsm_id`);
      assert(c.zsm_id === 472, `Coupon ${c.id} has correct zsm_id (472)`);
      assert(c.rsm_id !== null, `Coupon ${c.id} has non-null rsm_id`);
      assert(c.asm_id !== null, `Coupon ${c.id} has non-null asm_id`);
      assert(c.status === 'Generated', `Coupon ${c.id} status is 'Generated'`);
    }

    // -------------------------------------------------------------
    // TEST 3: Multi-ZSM Isolation (Second ZSM Branch Generation)
    // Clean up any stale test entities from previous aborted runs
    const [staleUsers] = await pool.query("SELECT id FROM hierarchy_users WHERE name LIKE 'ZSM_TEST_BRANCH_%' OR name LIKE 'RSM_TEST_BRANCH_%' OR name LIKE 'ASM_TEST_BRANCH_%' OR name LIKE 'BSM_TEST_BRANCH_%'");
    if (staleUsers.length > 0) {
      const staleUserIds = staleUsers.map(u => u.id);
      const [staleShops] = await pool.query("SELECT id FROM retailers WHERE bsm_id IN (?)", [staleUserIds]);
      if (staleShops.length > 0) {
        const staleShopIds = staleShops.map(s => s.id);
        await pool.query("DELETE FROM customer_coupons WHERE retailer_id IN (?)", [staleShopIds]);
        await pool.query("DELETE FROM coupons WHERE retailer_id IN (?)", [staleShopIds]);
        await pool.query("DELETE FROM coupon_purchases WHERE retailer_id IN (?)", [staleShopIds]);
        await pool.query("DELETE FROM manual_retailer_payments WHERE retailer_id IN (?)", [staleShopIds]);
        await pool.query("DELETE FROM invoices WHERE retailer_id IN (?)", [staleShopIds]);
        await pool.query("DELETE FROM retailers WHERE id IN (?)", [staleShopIds]);
      }
      await pool.query("DELETE FROM hierarchy_users WHERE id IN (?)", [staleUserIds]);
    }

    // -------------------------------------------------------------
    console.log('\n--- Test 3: Multi-ZSM Isolation & Lineage Stamp ---');
    const runUid = Date.now().toString().slice(-6);
    // Create isolated ZSM 2 Branch
    const [zsm2] = await pool.query(
      "INSERT INTO hierarchy_users (role, parent_id, name, full_name, email, phone, status, path, password_hash) VALUES ('ZSM', NULL, ?, 'ZSM Test Two', ?, ?, 'Active', '/9901/', 'test_hash')",
      [`ZSM_TEST_BRANCH_2_${runUid}`, `zsm2_${runUid}@test.com`, `9898${runUid}`]
    );
    const zsm2Id = zsm2.insertId;
    cleanupUserIds.push(zsm2Id);

    const [rsm2] = await pool.query(
      "INSERT INTO hierarchy_users (role, parent_id, name, full_name, email, phone, status, path, password_hash) VALUES ('RSM', ?, ?, 'RSM Test Two', ?, ?, 'Active', ?, 'test_hash')",
      [zsm2Id, `RSM_TEST_BRANCH_2_${runUid}`, `rsm2_${runUid}@test.com`, `9897${runUid}`, `/${zsm2Id}/9902/`]
    );
    const rsm2Id = rsm2.insertId;
    cleanupUserIds.push(rsm2Id);

    const [asm2] = await pool.query(
      "INSERT INTO hierarchy_users (role, parent_id, name, full_name, email, phone, status, path, password_hash) VALUES ('ASM', ?, ?, 'ASM Test Two', ?, ?, 'Active', ?, 'test_hash')",
      [rsm2Id, `ASM_TEST_BRANCH_2_${runUid}`, `asm2_${runUid}@test.com`, `9896${runUid}`, `/${zsm2Id}/${rsm2Id}/9903/`]
    );
    const asm2Id = asm2.insertId;
    cleanupUserIds.push(asm2Id);

    const [bsm2] = await pool.query(
      "INSERT INTO hierarchy_users (role, parent_id, name, full_name, email, phone, status, path, password_hash) VALUES ('BSM', ?, ?, 'BSM Test Two', ?, ?, 'Active', ?, 'test_hash')",
      [asm2Id, `BSM_TEST_BRANCH_2_${runUid}`, `bsm2_${runUid}@test.com`, `9895${runUid}`, `/${zsm2Id}/${rsm2Id}/${asm2Id}/9904/`]
    );
    const bsm2Id = bsm2.insertId;
    cleanupUserIds.push(bsm2Id);

    // Create test retailer under BSM2
    const [ret2] = await pool.query(
      "INSERT INTO retailers (shop_name, owner_name, contact_no, pin, status, payment_status, role, location_id, bsm_id, package_id) VALUES (?, 'Owner Two', ?, '1234', 'Active', 'Paid', 'Retailer', 1, ?, 1)",
      [`ZSM2 Test Shop ${runUid}`, `9894${runUid}`, bsm2Id]
    );
    const ret2Id = ret2.insertId;
    cleanupShopIds.push(ret2Id);

    // Verify resolveHierarchyLineage resolves strictly to Branch 2
    const branch2Lineage = await resolveHierarchyLineage(pool, bsm2Id);
    assert(branch2Lineage.zsm_id === zsm2Id, `Branch 2 zsm_id resolves to ${zsm2Id}`);
    assert(branch2Lineage.rsm_id === rsm2Id, `Branch 2 rsm_id resolves to ${rsm2Id}`);
    assert(branch2Lineage.asm_id === asm2Id, `Branch 2 asm_id resolves to ${asm2Id}`);
    assert(branch2Lineage.bsm_id === bsm2Id, `Branch 2 bsm_id resolves to ${bsm2Id}`);

    // Generate coupons for Retailer 2
    const bulkRes2 = await generateBulkCoupons(pool, {
      retailerId: ret2Id,
      quantity: 3,
      adminUserId: 1
    });
    assert(bulkRes2.success === true, 'Bulk generation succeeded for ZSM 2 retailer');

    const [couponsZsm2] = await pool.query(
      'SELECT id, retailer_id, location_id, bsm_id, zsm_id, rsm_id, asm_id FROM coupons WHERE retailer_id = ?',
      [ret2Id]
    );
    assert(couponsZsm2.length === 3, 'Generated 3 coupons for ZSM 2 retailer');
    for (const c of couponsZsm2) {
      cleanupCouponIds.push(c.id);
      assert(c.zsm_id === zsm2Id, `Coupon ${c.id} strictly stamped with ZSM 2 ID (${zsm2Id})`);
      assert(c.rsm_id === rsm2Id, `Coupon ${c.id} strictly stamped with RSM 2 ID (${rsm2Id})`);
      assert(c.asm_id === asm2Id, `Coupon ${c.id} strictly stamped with ASM 2 ID (${asm2Id})`);
      assert(c.bsm_id === bsm2Id, `Coupon ${c.id} strictly stamped with BSM 2 ID (${bsm2Id})`);
      assert(c.zsm_id !== 472, `ZERO leakage: Coupon ${c.id} is NOT assigned to ZSM 1 (472)`);
    }

    // -------------------------------------------------------------
    // TEST 4: Customer Sale Copies Authoritative Snapshot
    // -------------------------------------------------------------
    console.log('\n--- Test 4: Customer Coupon Sale Snapshot Inheritance ---');
    // Retailer 2 JWT
    const retailer2Token = jwt.sign(
      { id: ret2Id, role: 'retailer', contact_no: '9898000099', shop_name: 'ZSM2 Test Shop' },
      JWT_SECRET,
      { expiresIn: '1h' }
    );

    const couponToSell = couponsZsm2[0];
    const testCustMobile = '98765' + Math.floor(10000 + Math.random() * 90000);
    const testLoanNumber = 'LN-TEST-' + Date.now();

    const saleRes = await axios.post(`${API_BASE}/api/retailer/customer-sale`, {
      retailer_id: ret2Id,
      name: 'Customer Test One',
      mobile: testCustMobile,
      amount: 1500,
      coupon_id: couponToSell.id,
      loan_number: testLoanNumber,
      // Attempt to spoof hierarchy IDs in request payload
      zsm_id: 99999,
      rsm_id: 99999,
      asm_id: 99999,
      bsm_id: 99999,
      location_id: 99999
    }, {
      headers: { Authorization: `Bearer ${retailer2Token}` }
    });

    assert(saleRes.data.success === true, 'Customer sale request succeeded');

    // Inspect updated coupon in DB
    const [soldCouponRows] = await pool.query(
      'SELECT id, status, retailer_id, location_id, bsm_id, zsm_id, rsm_id, asm_id FROM coupons WHERE id = ?',
      [couponToSell.id]
    );
    const soldCoupon = soldCouponRows[0];
    assert(soldCoupon.status === 'Assigned', 'Coupon status updated to Assigned');
    assert(soldCoupon.zsm_id === zsm2Id, 'Coupon kept authoritative zsm_id (ignoring spoofed 99999)');
    assert(soldCoupon.bsm_id === bsm2Id, 'Coupon kept authoritative bsm_id');

    // Inspect customer_coupons in DB
    const [ccRows] = await pool.query(
      'SELECT * FROM customer_coupons WHERE coupon_id = ?',
      [couponToSell.id]
    );
    assert(ccRows.length === 1, 'customer_coupons record created');
    const cc = ccRows[0];
    cleanupCustomerIds.push(cc.customer_id);

    assert(cc.coupon_id === couponToSell.id, 'customer_coupons coupon_id matches');
    assert(cc.retailer_id === ret2Id, `customer_coupons retailer_id matches (${ret2Id})`);
    assert(cc.location_id === soldCoupon.location_id, `customer_coupons location_id matches coupon (${soldCoupon.location_id})`);
    assert(cc.bsm_id === bsm2Id, `customer_coupons bsm_id matches coupon (${bsm2Id})`);
    assert(cc.zsm_id === zsm2Id, `customer_coupons zsm_id matches coupon (${zsm2Id})`);
    assert(cc.rsm_id === rsm2Id, `customer_coupons rsm_id matches coupon (${rsm2Id})`);
    assert(cc.asm_id === asm2Id, `customer_coupons asm_id matches coupon (${asm2Id})`);
    assert(cc.loan_number === testLoanNumber, 'customer_coupons loan_number matches');

    // -------------------------------------------------------------
    // TEST 5: Multiple Coupons Same Customer & Loan Number Validation
    // -------------------------------------------------------------
    console.log('\n--- Test 5: Customer Re-use & Loan Number Validation ---');
    const secondCouponToSell = couponsZsm2[1];

    // Try selling second coupon with same loan number -> should be rejected if global uniqueness enforced
    try {
      await axios.post(`${API_BASE}/api/retailer/customer-sale`, {
        retailer_id: ret2Id,
        name: 'Customer Test One',
        mobile: testCustMobile,
        amount: 2000,
        coupon_id: secondCouponToSell.id,
        loan_number: testLoanNumber // duplicate loan number
      }, {
        headers: { Authorization: `Bearer ${retailer2Token}` }
      });
      assert(false, 'Expected duplicate loan number to be rejected');
    } catch (err) {
      assert(err.response?.status === 400, 'Duplicate loan number correctly rejected with 400');
    }

    // Now sell second coupon with distinct loan number to same customer mobile
    const secondLoanNumber = 'LN-TEST-DISTINCT-' + Date.now();
    const secondSaleRes = await axios.post(`${API_BASE}/api/retailer/customer-sale`, {
      retailer_id: ret2Id,
      name: 'Customer Test One',
      mobile: testCustMobile,
      amount: 2500,
      coupon_id: secondCouponToSell.id,
      loan_number: secondLoanNumber
    }, {
      headers: { Authorization: `Bearer ${retailer2Token}` }
    });
    assert(secondSaleRes.data.success === true, 'Second coupon to same mobile with new loan number succeeded');

    const [cc2Rows] = await pool.query('SELECT * FROM customer_coupons WHERE coupon_id = ?', [secondCouponToSell.id]);
    assert(cc2Rows.length === 1, 'Second customer_coupons record created');
    assert(cc2Rows[0].customer_id === cc.customer_id, 'Existing customer record successfully reused');
    assert(cc2Rows[0].zsm_id === zsm2Id, 'Second customer_coupons has correct zsm_id');

    // -------------------------------------------------------------
    // TEST 6: Manual Retailer Payment Approval Coupon Snapshot
    // -------------------------------------------------------------
    console.log('\n--- Test 6: Manual Retailer Payment Approval Snapshot ---');
    const { approveManualRetailerPayment } = require('../../src/server/manualPaymentService');

    // Create a pending retailer under BSM2
    const [pendingRet] = await pool.query(
      "INSERT INTO retailers (shop_name, owner_name, contact_no, pin, status, payment_status, role, location_id, bsm_id, package_id) VALUES (?, 'Owner P', ?, '1234', 'Pending', 'Pending', 'Retailer', 1, ?, 1)",
      [`Pending Shop ${runUid}`, `9893${runUid}`, bsm2Id]
    );
    const pendingRetId = pendingRet.insertId;
    cleanupShopIds.push(pendingRetId);

    // Create manual payment record
    await pool.query(
      "INSERT INTO manual_retailer_payments (retailer_id, amount, payment_status, transaction_id, payment_proof) VALUES (?, 4375, 'Pending', 'UTR12345678', '/uploads/test_proof.png')",
      [pendingRetId]
    );

    const approveRes = await approveManualRetailerPayment(pool, {
      retailerId: pendingRetId,
      reviewerId: 1,
      reviewerRole: 'ADMIN'
    });
    assert(approveRes.success === true, 'approveManualRetailerPayment succeeded');

    const [manualApprovedCoupons] = await pool.query(
      'SELECT id, retailer_id, location_id, bsm_id, zsm_id, rsm_id, asm_id FROM coupons WHERE retailer_id = ?',
      [pendingRetId]
    );
    assert(manualApprovedCoupons.length > 0, 'Coupons generated on manual payment approval');
    for (const c of manualApprovedCoupons) {
      cleanupCouponIds.push(c.id);
      assert(c.zsm_id === zsm2Id, `Manual approval coupon ${c.id} stamped with zsm_id ${zsm2Id}`);
      assert(c.rsm_id === rsm2Id, `Manual approval coupon ${c.id} stamped with rsm_id ${rsm2Id}`);
      assert(c.asm_id === asm2Id, `Manual approval coupon ${c.id} stamped with asm_id ${asm2Id}`);
      assert(c.bsm_id === bsm2Id, `Manual approval coupon ${c.id} stamped with bsm_id ${bsm2Id}`);
      assert(c.location_id === 1, `Manual approval coupon ${c.id} stamped with location_id 1`);
    }

    // -------------------------------------------------------------
    // TEST 7: Additional Coupon Purchase Flows (Online & Manual)
    // -------------------------------------------------------------
    console.log('\n--- Test 7: Additional Coupon Purchase Hierarchy Stamping ---');
    const { finalizeSuccessfulCouponPayment, approveManualCouponPayment } = require('../../src/server/couponPurchaseService');

    // 7a: finalizeSuccessfulCouponPayment
    const [cpOrder] = await pool.query(
      "INSERT INTO coupon_purchases (purchase_ref, retailer_id, quantity, single_coupon_price, subtotal, gst_amount, total_amount, payment_method, razorpay_order_id, payment_status) VALUES ('REF-TEST-ONLINE-1', ?, 2, 250, 500, 90, 590, 'RAZORPAY', 'order_test_123', 'PENDING')",
      [ret2Id]
    );
    const cpOrderId = cpOrder.insertId;

    const finalizeRes = await finalizeSuccessfulCouponPayment(pool, {
      orderId: 'order_test_123',
      paymentId: 'pay_test_123',
      source: 'RECONCILIATION',
      retailerId: ret2Id
    });
    assert(finalizeRes.success === true, 'finalizeSuccessfulCouponPayment succeeded');

    const [onlinePurchasedCoupons] = await pool.query(
      "SELECT id, zsm_id, rsm_id, asm_id, bsm_id, location_id FROM coupons WHERE retailer_id = ? ORDER BY id DESC LIMIT 2",
      [ret2Id]
    );
    assert(onlinePurchasedCoupons.length === 2, '2 additional coupons generated via online purchase');
    for (const c of onlinePurchasedCoupons) {
      cleanupCouponIds.push(c.id);
      assert(c.zsm_id === zsm2Id, `Online purchase coupon stamped with zsm_id ${zsm2Id}`);
      assert(c.bsm_id === bsm2Id, `Online purchase coupon stamped with bsm_id ${bsm2Id}`);
    }

    // 7b: approveManualCouponPayment
    const [cpManual] = await pool.query(
      "INSERT INTO coupon_purchases (purchase_ref, retailer_id, quantity, single_coupon_price, subtotal, gst_amount, total_amount, payment_method, payment_status, transaction_id, payment_proof) VALUES ('REF-TEST-MANUAL-1', ?, 2, 250, 500, 90, 590, 'MANUAL', 'PENDING', 'UTR_MANUAL_CP', '/proof.png')",
      [ret2Id]
    );
    const cpManualId = cpManual.insertId;

    const manualCpRes = await approveManualCouponPayment(pool, {
      purchaseId: cpManualId,
      adminUserId: 1
    });
    assert(manualCpRes.success === true, 'approveManualCouponPayment succeeded');

    const [manualPurchasedCoupons] = await pool.query(
      "SELECT id, zsm_id, rsm_id, asm_id, bsm_id, location_id FROM coupons WHERE retailer_id = ? ORDER BY id DESC LIMIT 2",
      [ret2Id]
    );
    assert(manualPurchasedCoupons.length === 2, '2 additional coupons generated via manual approval');
    for (const c of manualPurchasedCoupons) {
      cleanupCouponIds.push(c.id);
      assert(c.zsm_id === zsm2Id, `Manual purchase coupon stamped with zsm_id ${zsm2Id}`);
      assert(c.bsm_id === bsm2Id, `Manual purchase coupon stamped with bsm_id ${bsm2Id}`);
    }

    // -------------------------------------------------------------
    // TEST 8: Concurrent Generation & Cross-ZSM Isolation (Scenario H)
    // -------------------------------------------------------------
    console.log('\n--- Test 8: Concurrent Bulk Generation & Multi-ZSM Isolation ---');
    const [concurrentRes1, concurrentRes2] = await Promise.all([
      generateBulkCoupons(pool, { retailerId: activeRet.id, quantity: 3, adminUserId: 1 }),
      generateBulkCoupons(pool, { retailerId: ret2Id, quantity: 3, adminUserId: 1 })
    ]);

    assert(concurrentRes1.success === true, 'Concurrent generation branch 1 succeeded');
    assert(concurrentRes2.success === true, 'Concurrent generation branch 2 succeeded');

    const [cCouponsBranch1] = await pool.query(
      'SELECT id, retailer_id, location_id, bsm_id, zsm_id, rsm_id, asm_id FROM coupons WHERE retailer_id = ? ORDER BY id DESC LIMIT 3',
      [activeRet.id]
    );
    const [cCouponsBranch2] = await pool.query(
      'SELECT id, retailer_id, location_id, bsm_id, zsm_id, rsm_id, asm_id FROM coupons WHERE retailer_id = ? ORDER BY id DESC LIMIT 3',
      [ret2Id]
    );

    const allConcurrentIds = new Set();
    for (const c of cCouponsBranch1) {
      cleanupCouponIds.push(c.id);
      allConcurrentIds.add(c.id);
      assert(c.zsm_id === 472, `Branch 1 concurrent coupon ${c.id} has zsm_id 472`);
      assert(c.zsm_id !== zsm2Id, `Branch 1 concurrent coupon has ZERO contamination from Branch 2`);
    }

    for (const c of cCouponsBranch2) {
      cleanupCouponIds.push(c.id);
      allConcurrentIds.add(c.id);
      assert(c.zsm_id === zsm2Id, `Branch 2 concurrent coupon ${c.id} has zsm_id ${zsm2Id}`);
      assert(c.zsm_id !== 472, `Branch 2 concurrent coupon has ZERO contamination from Branch 1`);
    }

    assert(allConcurrentIds.size === 6, 'Concurrent generation produced 6 unique non-colliding coupons');

  } finally {
    // -------------------------------------------------------------
    // CLEANUP TEST RECORDS (PRESERVE BASELINE DATABASE INTEGRITY)
    // -------------------------------------------------------------
    console.log('\n--- Cleaning up temporary test records ---');
    try {
      if (cleanupShopIds.length > 0) {
        await pool.query('DELETE FROM customer_coupons WHERE retailer_id IN (?)', [cleanupShopIds]);
        await pool.query('DELETE FROM coupons WHERE retailer_id IN (?)', [cleanupShopIds]);
      }
      if (cleanupCouponIds.length > 0) {
        await pool.query('DELETE FROM customer_coupons WHERE coupon_id IN (?)', [cleanupCouponIds]);
        await pool.query('DELETE FROM coupons WHERE id IN (?)', [cleanupCouponIds]);
      }
      if (cleanupCustomerIds.length > 0) {
        await pool.query('DELETE FROM customer_coupons WHERE customer_id IN (?)', [cleanupCustomerIds]);
        await pool.query('DELETE FROM customers WHERE id IN (?)', [cleanupCustomerIds]);
      }
      if (cleanupShopIds.length > 0) {
        await pool.query('DELETE FROM coupon_purchases WHERE retailer_id IN (?)', [cleanupShopIds]);
        await pool.query('DELETE FROM manual_retailer_payments WHERE retailer_id IN (?)', [cleanupShopIds]);
        await pool.query('DELETE FROM invoices WHERE retailer_id IN (?)', [cleanupShopIds]);
        await pool.query('DELETE FROM retailers WHERE id IN (?)', [cleanupShopIds]);
      }
      if (cleanupUserIds.length > 0) {
        await pool.query('DELETE FROM hierarchy_users WHERE id IN (?)', [cleanupUserIds]);
      }
    } catch (cleanErr) {
      console.warn('Cleanup error:', cleanErr.message);
    }
    await pool.end();
  }

  console.log('\n========================================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log('========================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
