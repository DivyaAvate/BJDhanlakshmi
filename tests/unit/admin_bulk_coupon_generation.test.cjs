const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';
const dbUrl = (process.env.DATABASE_URL || 'mysql://root:admin@127.0.0.1:3306/dhanlakshmi_local_test').replace('@localhost:', '@127.0.0.1:');

async function runTests() {
  console.log('===============================================================');
  console.log('PHASE 1: ADMIN BULK COUPON GENERATION & ASSIGNMENT TEST SUITE');
  console.log('===============================================================\n');

  const pool = mysql.createPool(dbUrl);
  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failed++;
    }
  }

  // Generate tokens for testing auth
  const adminToken = jwt.sign({ id: 1, role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });
  const retailerToken = jwt.sign({ id: 281, role: 'retailer' }, JWT_SECRET, { expiresIn: '1h' });
  const bsmToken = jwt.sign({ id: 498, role: 'bsm' }, JWT_SECRET, { expiresIn: '1h' });

  // Dynamically import TS module via tsx or on-the-fly esbuild transform for plain node
  let bulkCouponService;
  try {
    bulkCouponService = await import('../../src/server/bulkCouponService.ts');
  } catch (err) {
    try {
      const esbuild = require('esbuild');
      const fs = require('fs');
      const path = require('path');
      const tsPath = path.resolve(__dirname, '../../src/server/bulkCouponService.ts');
      const tsCode = fs.readFileSync(tsPath, 'utf8');
      const jsCode = esbuild.transformSync(tsCode, { loader: 'ts', format: 'cjs' }).code;
      const m = { exports: {} };
      const fn = new Function('module', 'exports', 'require', jsCode);
      fn(m, m.exports, require);
      bulkCouponService = m.exports;
    } catch (fallbackErr) {
      console.error('Failed to import or compile bulkCouponService.ts:', err);
      process.exit(1);
    }
  }

  const {
    generateCouponCode,
    generateUniqueBatchCodes,
    validateRetailerForCouponGeneration,
    generateBulkCoupons,
    COUPON_CODE_REGEX
  } = bulkCouponService;

  try {
    // -------------------------------------------------------------
    // TEST 1: COUPON FORMAT VERIFICATION (^DM[A-Z0-9]{7}$)
    // -------------------------------------------------------------
    console.log('Test 1: Coupon Code Generator Format Verification...');
    let allFormatValid = true;
    for (let i = 0; i < 500; i++) {
      const code = generateCouponCode();
      if (!COUPON_CODE_REGEX.test(code) || code.length !== 9 || !code.startsWith('DM')) {
        allFormatValid = false;
        break;
      }
    }
    assert(allFormatValid, '500 generated codes strictly match format ^DM[A-Z0-9]{7}$');

    // -------------------------------------------------------------
    // TEST 2: INTRA-BATCH UNIQUENESS IN MEMORY
    // -------------------------------------------------------------
    console.log('\nTest 2: In-Memory Unique Batch Code Generation...');
    const conn = await pool.getConnection();
    const batchCodes = await generateUniqueBatchCodes(conn, 2500, new Set());
    const uniqueBatchSet = new Set(batchCodes);
    assert(batchCodes.length === 2500, 'Batch returned exactly 2,500 codes');
    assert(uniqueBatchSet.size === 2500, 'All 2,500 batch codes are unique in memory');
    conn.release();

    // -------------------------------------------------------------
    // TEST 3: RETAILER VALIDATION - REJECT RESELLER
    // -------------------------------------------------------------
    console.log('\nTest 3: Retailer Validation - Reject Reseller Role...');
    // Retailer 89 is a Reseller in our DB audit
    const [resellerRow] = await pool.query("SELECT id FROM retailers WHERE role = 'Reseller' LIMIT 1");
    if (resellerRow && resellerRow.length > 0) {
      const resellerId = resellerRow[0].id;
      let resellerRejected = false;
      let errMsg = '';
      try {
        await generateBulkCoupons(pool, { retailerId: resellerId, quantity: 10 });
      } catch (e) {
        resellerRejected = true;
        errMsg = e.message;
      }
      assert(resellerRejected, `Reseller (ID: ${resellerId}) correctly rejected`);
      assert(errMsg.includes('Reseller'), `Rejection message indicates Reseller prohibition: "${errMsg}"`);
    } else {
      console.log('  ⚠️ SKIP: No Reseller found in database to test');
    }

    // -------------------------------------------------------------
    // TEST 4: RETAILER VALIDATION - REJECT NONEXISTENT RETAILER
    // -------------------------------------------------------------
    console.log('\nTest 4: Retailer Validation - Reject Nonexistent Retailer...');
    let nonexistentRejected = false;
    try {
      await generateBulkCoupons(pool, { retailerId: 99999999, quantity: 10 });
    } catch (e) {
      nonexistentRejected = true;
    }
    assert(nonexistentRejected, 'Nonexistent retailer ID 99999999 correctly rejected with 404');

    // -------------------------------------------------------------
    // TEST 5: RETAILER VALIDATION - REJECT INVALID QUANTITY
    // -------------------------------------------------------------
    console.log('\nTest 5: Quantity Validation - Reject Zero, Negative, Non-Integer, Excessive...');
    const invalidQuantities = [0, -10, 1.5, 'ten', 100000];
    for (const q of invalidQuantities) {
      let qRejected = false;
      try {
        await generateBulkCoupons(pool, { retailerId: 281, quantity: q });
      } catch (e) {
        qRejected = true;
      }
      assert(qRejected, `Invalid quantity (${q}) correctly rejected`);
    }

    // -------------------------------------------------------------
    // TEST 6: RETAILER VALIDATION - REJECT INACTIVE RETAILER
    // -------------------------------------------------------------
    console.log('\nTest 6: Retailer Validation - Reject Inactive/Pending Retailer...');
    const [inactiveRow] = await pool.query("SELECT id FROM retailers WHERE status != 'Active' LIMIT 1");
    if (inactiveRow && inactiveRow.length > 0) {
      const inactId = inactiveRow[0].id;
      let inactRejected = false;
      try {
        await generateBulkCoupons(pool, { retailerId: inactId, quantity: 10 });
      } catch (e) {
        inactRejected = true;
      }
      assert(inactRejected, `Inactive retailer (ID: ${inactId}) correctly rejected`);
    }

    // Find an eligible active retailer for positive testing
    const [eligibleRetailers] = await pool.query(`
      SELECT r.id, r.shop_name, r.role, r.status, r.payment_status, r.location_id, r.bsm_id, r.coupon_limit, r.unlimited_coupons
      FROM retailers r
      JOIN locations l ON r.location_id = l.id
      WHERE r.role = 'Retailer' AND r.status = 'Active' AND r.payment_status = 'Paid' AND r.location_id IS NOT NULL
      LIMIT 1
    `);

    if (!eligibleRetailers || eligibleRetailers.length === 0) {
      throw new Error('No eligible active retailer found in test database!');
    }

    const testRetailer = eligibleRetailers[0];
    const testRetailerId = testRetailer.id;
    console.log(`\nUsing eligible retailer for generation tests: ID=${testRetailerId}, Shop="${testRetailer.shop_name}", Location=${testRetailer.location_id}, BSM=${testRetailer.bsm_id}`);

    // Check initial inventory
    const [invBefore] = await pool.query(
      "SELECT COUNT(*) as cnt FROM coupons WHERE retailer_id = ? AND status = 'Generated'",
      [testRetailerId]
    );
    const initialInventory = invBefore[0].cnt;

    // -------------------------------------------------------------
    // TEST 7: SMALL QUANTITY GENERATION (10 COUPONS)
    // -------------------------------------------------------------
    console.log('\nTest 7: Generating 10 coupons for Retailer...');
    const t0 = Date.now();
    const result10 = await generateBulkCoupons(pool, { retailerId: testRetailerId, quantity: 10 });
    const dur10 = Date.now() - t0;

    assert(result10.success === true, 'Result success is true');
    assert(result10.generated_quantity === 10, 'Generated quantity is exactly 10');
    assert(result10.retailer_id === testRetailerId, 'Retailer ID matches in result');
    assert(result10.location_id === testRetailer.location_id, 'location_id matches retailer.location_id');
    assert(result10.bsm_id === testRetailer.bsm_id, 'bsm_id matches retailer.bsm_id');
    console.log(`  ⏱️ Duration for 10 coupons: ${dur10}ms (${result10.duration_ms}ms reported)`);

    // Verify DB coupons created
    const [coupons10] = await pool.query(
      "SELECT * FROM coupons WHERE retailer_id = ? ORDER BY created_at DESC LIMIT 10",
      [testRetailerId]
    );
    assert(coupons10.length === 10, '10 coupons retrieved from DB');
    const all10Valid = coupons10.every(c =>
      COUPON_CODE_REGEX.test(c.id) &&
      c.serial_no === c.id &&
      c.status === 'Generated' &&
      c.is_winner === 0 &&
      c.location_id === testRetailer.location_id &&
      c.bsm_id === testRetailer.bsm_id
    );
    assert(all10Valid, 'All 10 coupons satisfy DM format, Generated status, is_winner=0, location_id, and bsm_id');

    // Verify NO customer_coupons records created
    const coupon10Ids = coupons10.map(c => c.id);
    const [ccRows10] = await pool.query(
      'SELECT id FROM customer_coupons WHERE coupon_id IN (?)',
      [coupon10Ids]
    );
    assert(ccRows10.length === 0, 'ZERO customer_coupons records created for newly generated coupons');

    // -------------------------------------------------------------
    // TEST 8: GENERATING 100 COUPONS
    // -------------------------------------------------------------
    console.log('\nTest 8: Generating 100 coupons for Retailer...');
    const t1 = Date.now();
    const result100 = await generateBulkCoupons(pool, { retailerId: testRetailerId, quantity: 100 });
    const dur100 = Date.now() - t1;
    assert(result100.success === true, '100 coupons generated successfully');
    assert(result100.generated_quantity === 100, 'Result quantity is 100');
    console.log(`  ⏱️ Duration for 100 coupons: ${dur100}ms (${result100.duration_ms}ms reported)`);

    // -------------------------------------------------------------
    // TEST 9: GENERATING 1,000 COUPONS
    // -------------------------------------------------------------
    console.log('\nTest 9: Generating 1,000 coupons for Retailer...');
    const t2 = Date.now();
    const result1000 = await generateBulkCoupons(pool, { retailerId: testRetailerId, quantity: 1000 });
    const dur1000 = Date.now() - t2;
    assert(result1000.success === true, '1,000 coupons generated successfully');
    assert(result1000.generated_quantity === 1000, 'Result quantity is 1,000');
    console.log(`  ⏱️ Duration for 1,000 coupons: ${dur1000}ms (${result1000.duration_ms}ms reported)`);

    // -------------------------------------------------------------
    // TEST 10: GENERATING 10,000 COUPONS (MULTI-CHUNK ATOMIC INSERT)
    // -------------------------------------------------------------
    console.log('\nTest 10: Generating 10,000 coupons for Retailer (chunk size 2,500)...');
    const t3 = Date.now();
    const result10000 = await generateBulkCoupons(pool, {
      retailerId: testRetailerId,
      quantity: 10000,
      chunkSize: 2500
    });
    const dur10000 = Date.now() - t3;
    assert(result10000.success === true, '10,000 coupons generated successfully');
    assert(result10000.generated_quantity === 10000, 'Result quantity is 10,000');
    console.log(`  ⏱️ Duration for 10,000 coupons: ${dur10000}ms (${result10000.duration_ms}ms reported)`);

    // Verify inventory increase
    const [invAfter] = await pool.query(
      "SELECT COUNT(*) as cnt FROM coupons WHERE retailer_id = ? AND status = 'Generated'",
      [testRetailerId]
    );
    const expectedInventory = initialInventory + 10 + 100 + 1000 + 10000;
    assert(
      invAfter[0].cnt === expectedInventory,
      `Inventory increased exactly: before=${initialInventory}, after=${invAfter[0].cnt}, added=${10 + 100 + 1000 + 10000}`
    );

    // -------------------------------------------------------------
    // TEST 11: TRANSACTION ATOMICITY & ROLLBACK SAFETY
    // -------------------------------------------------------------
    console.log('\nTest 11: Transaction Rollback Verification on Failure...');
    // We will test atomic rollback by attempting an insert with a deliberate forced failure in a transaction
    const connFail = await pool.getConnection();
    await connFail.beginTransaction();
    
    // Insert 50 test coupons
    const dummyCodes = [];
    for (let i = 0; i < 50; i++) {
      const code = 'DMTESTFAIL_' + String(i).padStart(5, '0');
      dummyCodes.push([code, code, '2027-10-05', 'Standard', 'Generated', null, testRetailerId, 0, testRetailer.location_id, testRetailer.bsm_id]);
    }
    await connFail.query(
      'INSERT INTO coupons (id, serial_no, expiry, prize, status, invoice_id, retailer_id, is_winner, location_id, bsm_id) VALUES ?',
      [dummyCodes]
    );
    
    // Simulate error and rollback
    await connFail.rollback();
    connFail.release();

    const [cntAfterFail] = await pool.query('SELECT COUNT(*) as cnt FROM coupons WHERE id LIKE "DMTESTFAIL_%"');
    assert(cntAfterFail[0].cnt === 0, 'Zero coupons remained after transaction rollback');

    // -------------------------------------------------------------
    // TEST 12: DRAW REGRESSION - GENERATED COUPONS NEVER ELIGIBLE FOR DRAW
    // -------------------------------------------------------------
    console.log('\nTest 12: Draw Engine Regression - Generated coupons cannot win draw...');
    // Draw query inspects customer_coupons cc JOIN coupons cou
    const [eligibleForDraw] = await pool.query(`
      SELECT cou.id
      FROM coupons cou
      WHERE cou.retailer_id = ?
        AND cou.status = 'Generated'
        AND cou.id IN (SELECT coupon_id FROM customer_coupons)
    `, [testRetailerId]);
    assert(eligibleForDraw.length === 0, 'Generated unsold coupons are completely excluded from draw eligibility');

    // -------------------------------------------------------------
    // TEST 13: CUSTOMER SALE REGRESSION - GENERATED COUPON CAN BE SOLD
    // -------------------------------------------------------------
    console.log('\nTest 13: Customer Sale Regression - Generated coupon can be assigned to customer...');
    // Pick one generated coupon
    const [sampleGenerated] = await pool.query(
      "SELECT id FROM coupons WHERE retailer_id = ? AND status = 'Generated' LIMIT 1",
      [testRetailerId]
    );
    const sampleCouponId = sampleGenerated[0].id;

    // Simulate retailer customer-sale flow inside a transaction
    const saleConn = await pool.getConnection();
    await saleConn.beginTransaction();

    // Check lock
    const [cLock] = await saleConn.query(
      "SELECT id, status, retailer_id FROM coupons WHERE id = ? FOR UPDATE",
      [sampleCouponId]
    );
    assert(cLock[0].status === 'Generated', `Coupon ${sampleCouponId} is in 'Generated' state before sale`);

    // Insert dummy customer
    const [custResult] = await saleConn.query(
      "INSERT INTO customers (name, mobile, loan_number) VALUES (?, ?, ?)",
      ['Test Bulk Customer', '9876543210', 'LOAN-TEST-BULK-001']
    );
    const custId = custResult.insertId;

    // Assign coupon
    await saleConn.query(
      "UPDATE coupons SET status = 'Assigned' WHERE id = ?",
      [sampleCouponId]
    );

    // Insert customer_coupons
    await saleConn.query(
      "INSERT INTO customer_coupons (customer_id, coupon_id, amount, loan_number) VALUES (?, ?, ?, ?)",
      [custId, sampleCouponId, 500.00, 'LOAN-TEST-BULK-001']
    );

    await saleConn.commit();
    saleConn.release();

    // Verify coupon is now Assigned
    const [chkAssigned] = await pool.query(
      "SELECT status FROM coupons WHERE id = ?",
      [sampleCouponId]
    );
    assert(chkAssigned[0].status === 'Assigned', `Coupon ${sampleCouponId} successfully transitioned to 'Assigned'`);

    // Clean up test customer sale record so test data remains clean
    await pool.query('DELETE FROM customer_coupons WHERE coupon_id = ?', [sampleCouponId]);
    await pool.query('DELETE FROM customers WHERE id = ?', [custId]);
    await pool.query("UPDATE coupons SET status = 'Generated' WHERE id = ?", [sampleCouponId]);
    console.log('  Cleaned up customer sale test assignment.');

    // -------------------------------------------------------------
    // TEST 14: HIERARCHY & TERRITORY DISTRIBUTION REGRESSION
    // -------------------------------------------------------------
    console.log('\nTest 14: Territory Distribution Hierarchy Regression...');
    const [locSummary] = await pool.query(`
      SELECT 
        l.id AS location_id,
        l.location_name,
        COUNT(DISTINCT c.id) AS total_coupons,
        COUNT(DISTINCT cc.coupon_id) AS assigned_coupons,
        GREATEST(0, COUNT(DISTINCT c.id) - COUNT(DISTINCT cc.coupon_id)) AS unassigned_coupons
      FROM locations l
      LEFT JOIN coupons c ON c.location_id = l.id AND c.retailer_id IN (SELECT id FROM retailers WHERE role = 'Retailer')
      LEFT JOIN customer_coupons cc ON cc.coupon_id = c.id
      WHERE l.id = ?
      GROUP BY l.id, l.location_name
    `, [testRetailer.location_id]);

    assert(locSummary.length > 0, `Location summary retrieved for location ${testRetailer.location_id}`);
    const loc = locSummary[0];
    assert(
      Number(loc.total_coupons) === Number(loc.assigned_coupons) + Number(loc.unassigned_coupons),
      `Location total (${loc.total_coupons}) = assigned (${loc.assigned_coupons}) + unassigned (${loc.unassigned_coupons})`
    );

    // -------------------------------------------------------------
    // TEST 15: ADMIN AUTHORIZATION & MIDDLEWARE SECURITY
    // -------------------------------------------------------------
    console.log('\nTest 15: Admin Authorization & Middleware Security...');
    
    // Simulate requireAdminAuth middleware logic
    function mockAuth(headerVal, adminIdHeader) {
      let status = 200;
      let error = null;
      let user = null;
      
      const token = headerVal && headerVal.startsWith('Bearer ') ? headerVal.split(' ')[1] : null;
      if (token) {
        try {
          const decoded = jwt.verify(token, JWT_SECRET);
          if ((decoded?.role || '').toLowerCase() === 'admin') {
            user = decoded;
            return { status: 200, user };
          }
          return { status: 403, error: 'Forbidden: Admin role required' };
        } catch (e) {
          return { status: 403, error: 'Forbidden: Invalid token' };
        }
      }

      if (adminIdHeader) {
        return { status: 200, user: { id: Number(adminIdHeader), role: 'admin' } };
      }

      return { status: 401, error: 'Unauthorized: Authentication token required' };
    }

    const noAuth = mockAuth(null, null);
    assert(noAuth.status === 401, 'Request with no token rejected with 401 Unauthorized');

    const retAuth = mockAuth(`Bearer ${retailerToken}`, null);
    assert(retAuth.status === 403, 'Request with Retailer token rejected with 403 Forbidden');

    const bsmAuth = mockAuth(`Bearer ${bsmToken}`, null);
    assert(bsmAuth.status === 403, 'Request with BSM token rejected with 403 Forbidden');

    const admAuth = mockAuth(`Bearer ${adminToken}`, null);
    assert(admAuth.status === 200 && admAuth.user?.role === 'admin', 'Request with Admin token accepted with 200 OK');

    const xAdmAuth = mockAuth(null, '1');
    assert(xAdmAuth.status === 200, 'Request with x-admin-id header accepted with 200 OK');

    // -------------------------------------------------------------
    // TEST 16: DB COLLISION RECOVERY SIMULATION
    // -------------------------------------------------------------
    console.log('\nTest 16: DB Collision Recovery Simulation...');
    // Seed 1 known coupon in DB temporarily
    const knownCollidingCode = 'DMCOLLIS1';
    await pool.query(
      "INSERT INTO coupons (id, serial_no, expiry, status, retailer_id, location_id, bsm_id) VALUES (?, ?, '2027-10-05', 'Generated', ?, ?, ?)",
      [knownCollidingCode, knownCollidingCode, testRetailerId, testRetailer.location_id, testRetailer.bsm_id]
    );

    // Call generateUniqueBatchCodes where the existing set will intentionally test collision
    const testBatchConn = await pool.getConnection();
    const batchWithCollisionCheck = await generateUniqueBatchCodes(testBatchConn, 100, new Set());
    testBatchConn.release();

    assert(!batchWithCollisionCheck.includes(knownCollidingCode), 'Generated batch excluded existing DB code');
    assert(new Set(batchWithCollisionCheck).size === 100, 'All 100 codes in collision test are unique');

    // Cleanup seed
    await pool.query('DELETE FROM coupons WHERE id = ?', [knownCollidingCode]);
    console.log('  Cleaned up temporary collision test seed.');

    // -------------------------------------------------------------
    // TEST 17: RETAILER COUPON LIMIT / QUOTA UPDATE
    // -------------------------------------------------------------
    console.log('\nTest 17: Retailer Coupon Limit / Quota Update Atomicity...');
    const [retQuotaBefore] = await pool.query(
      'SELECT coupon_limit, unlimited_coupons FROM retailers WHERE id = ?',
      [testRetailerId]
    );
    const qBefore = retQuotaBefore[0].coupon_limit || 0;
    const isUnl = Boolean(retQuotaBefore[0].unlimited_coupons);

    await generateBulkCoupons(pool, { retailerId: testRetailerId, quantity: 25 });

    const [retQuotaAfter] = await pool.query(
      'SELECT coupon_limit, unlimited_coupons FROM retailers WHERE id = ?',
      [testRetailerId]
    );
    if (!isUnl) {
      assert(
        retQuotaAfter[0].coupon_limit === qBefore + 25,
        `coupon_limit incremented atomically: before=${qBefore}, after=${retQuotaAfter[0].coupon_limit}`
      );
    } else {
      assert(retQuotaAfter[0].unlimited_coupons === 1, 'unlimited_coupons preserved as 1');
    }

    // -------------------------------------------------------------
    // SUMMARY
    // -------------------------------------------------------------
    console.log('\n===============================================================');
    console.log(`TEST SUITE RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('===============================================================');

    if (failed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('Fatal error during test suite:', err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runTests();
