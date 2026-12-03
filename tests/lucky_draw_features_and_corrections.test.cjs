/**
 * ============================================================================
 * LUCKY DRAW CORRECTIONS & FEATURES VERIFICATION TEST SUITE
 * Project: Dhanlakshmi Mahaevents
 * Path: C:\Users\Hp\Downloads\NewDhanLakshmi
 * Target DB: dhanlakshmi_local_test (Local test DB exclusively)
 * 
 * Verifies:
 * 1. Customer-Assigned Coupon Counting (vs Retailer Inventory)
 * 2. View Prizes API for BSM, ASM, RSM, ZSM
 * 3. Revert Draw Batch API (Transactions, Inventory Restore, Winner Deletion, Audits, Idempotency)
 * ============================================================================
 */

const http = require('http');
const mysql = require('mysql2/promise');
const { attachBsmScopeForRetailer, detachBsmScope } = require('./helpers/drawScopeFixture.cjs');
const FIX_TAG = 'lucky_draw_features_and_corrections';
const dotenv = require('dotenv');

dotenv.config();

const BASE_URL = 'http://127.0.0.1:5002';
const DB_CONFIG = {
  host: '127.0.0.1',
  port: 3306,
  user: 'root',
  password: 'admin',
  database: 'dhanlakshmi_local_test'
};

const results = [];

function recordTest(featureNum, featureTitle, testName, passed, details = '') {
  results.push({ featureNum, featureTitle, testName, passed, details });
  const status = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`[${status}] [Feature ${featureNum}: ${featureTitle}] ${testName}${details ? ' — ' + details : ''}`);
}

function httpRequest({ path, method = 'GET', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        'Accept': 'application/json',
        ...headers
      }
    };

    if (body) {
      if (typeof body === 'object') {
        body = JSON.stringify(body);
        options.headers['Content-Type'] = 'application/json';
      }
      options.headers['Content-Length'] = Buffer.byteLength(body);
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch (e) {
          json = data;
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: json,
          rawData: data
        });
      });
    });

    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function runTestSuite() {
  console.log('================================================================================');
  console.log(' STARTING LUCKY DRAW CORRECTIONS & NEW FEATURES TEST SUITE');
  console.log(' Base URL: ' + BASE_URL);
  console.log(' Target DB: ' + DB_CONFIG.database);
  console.log('================================================================================\n');

  let dbConn = null;
  let adminToken = null;
  let testLocId = null;
  let testRetailerId = null;

  try {
    dbConn = await mysql.createConnection(DB_CONFIG);

    // Verify local test db
    const [dbRows] = await dbConn.query('SELECT DATABASE() as current_db');
    if (dbRows[0].current_db !== 'dhanlakshmi_local_test') {
      throw new Error(`CRITICAL: Connected to non-test database: ${dbRows[0].current_db}. Aborting!`);
    }

    // Authenticate Admin
    const loginRes = await httpRequest({
      path: '/api/admin/login',
      method: 'POST',
      body: { mobile: '8983889883', pin: '969969' }
    });
    if (!loginRes.data || !loginRes.data.token) {
      throw new Error('Admin authentication failed. Cannot proceed with tests.');
    }
    adminToken = loginRes.data.token;
    const authHeaders = { Authorization: `Bearer ${adminToken}` };
    console.log('  Admin Authenticated. Token acquired.\n');

    // ==========================================================================
    // 1. VERIFY CUSTOMER-ASSIGNED COUPON COUNTING (CRITICAL REQUIREMENT)
    // ==========================================================================
    console.log('--- Feature 1: Customer-Assigned Coupon Counting vs Retailer Inventory ---');

    // 1.1 Clean prior test records
    await dbConn.query('DELETE FROM winners WHERE coupon_id LIKE "CPN-FEAT-%"').catch(() => {});
    await dbConn.query('DELETE FROM draw_batches WHERE batch_id LIKE "%FEAT%"').catch(() => {});
    await dbConn.query('DELETE FROM customer_coupons WHERE coupon_id LIKE "CPN-FEAT-%"').catch(() => {});
    await dbConn.query('DELETE FROM coupons WHERE id LIKE "CPN-FEAT-%"').catch(() => {});
    await dbConn.query('DELETE FROM customers WHERE mobile LIKE "97000000%"').catch(() => {});
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM retailers WHERE shop_name = "Feature Test Shop"').catch(() => {});
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM locations WHERE location_name = "TEST_FEATURE_LOCATION"').catch(() => {});

    // Create a location under ZSM 472
    const [locRes] = await dbConn.query(
      'INSERT INTO locations (location_name, base_name, zsm_id, display_order) VALUES ("TEST_FEATURE_LOCATION", "FEAT_LOC", 472, 9999)'
    );
    testLocId = locRes.insertId;

    // Create a paid retailer
    const [retRes] = await dbConn.query(
      `INSERT INTO retailers (owner_name, contact_no, shop_name, location_id, role, payment_status, is_disqualified)
       VALUES ("Feature Retailer", "9700000001", "Feature Test Shop", ?, "Retailer", "Paid", FALSE)`,
      [testLocId]
    );
    await attachBsmScopeForRetailer(dbConn, { retailerId: retRes.insertId, tag: FIX_TAG });
    testRetailerId = retRes.insertId;

    // Insert 300 coupons for this retailer in coupons table
    const couponRows = [];
    for (let i = 1; i <= 300; i++) {
      couponRows.push([`CPN-FEAT-${String(i).padStart(4, '0')}`, testRetailerId, testLocId, 'Active']);
    }
    await dbConn.query('INSERT INTO coupons (id, retailer_id, location_id, status) VALUES ?', [couponRows]);

    // Insert 50 customers
    const custRows = [];
    for (let i = 1; i <= 50; i++) {
      custRows.push([`Feature Cust ${i}`, `97000000${String(i).padStart(2, '0')}`, `LN-FEAT-${String(i).padStart(4, '0')}`, false]);
    }
    await dbConn.query('INSERT INTO customers (name, mobile, loan_number, is_disqualified) VALUES ?', [custRows]);
    const [insertedCusts] = await dbConn.query('SELECT id, loan_number FROM customers WHERE mobile LIKE "97000000%" ORDER BY id ASC');

    // Assign ONLY 50 coupons to customers in customer_coupons
    const cc50Rows = [];
    for (let i = 0; i < 50; i++) {
      cc50Rows.push([insertedCusts[i].id, `CPN-FEAT-${String(i + 1).padStart(4, '0')}`, insertedCusts[i].loan_number]);
    }
    await dbConn.query('INSERT INTO customer_coupons (customer_id, coupon_id, loan_number) VALUES ?', [cc50Rows]);

    // Check Scope API
    const scopes50Res = await httpRequest({
      path: '/api/draw/scopes?drawLevel=BSM&zsmId=472',
      headers: authHeaders
    });
    const scope50 = scopes50Res.data?.scopes?.find(s => s.scope_id === testLocId);

    recordTest(
      1,
      'Customer-Assigned Counting',
      'Retailer with 300 coupons but only 50 assigned to customers reports issued_coupons = 50',
      scope50 && scope50.issued_coupons === 50 && scope50.customer_assigned_coupons === 50 && scope50.total_retailer_coupons === 300,
      `Issued: ${scope50?.issued_coupons}, Customer-assigned: ${scope50?.customer_assigned_coupons}, Retailer total: ${scope50?.total_retailer_coupons}`
    );

    recordTest(
      1,
      'Customer-Assigned Counting',
      'Draw is locked because customer-assigned count (50) < 250 threshold despite 300 retailer coupons',
      scope50 && scope50.is_locked === true && scope50.lock_reason?.includes('250 issued coupons required'),
      `Locked: ${scope50?.is_locked}, Reason: ${scope50?.lock_reason}`
    );

    // Attempt to create batch for locked location -> Must return 400 Bad Request
    const rejectBatchRes = await httpRequest({
      path: '/api/draw/batch/create',
      method: 'POST',
      headers: authHeaders,
      body: { drawLevel: 'BSM', zsmId: 472, scopeId: testLocId }
    });
    recordTest(
      1,
      'Customer-Assigned Counting',
      'Backend rejects batch creation when customer-assigned count < 250',
      rejectBatchRes.statusCode === 400 && rejectBatchRes.data?.message?.includes('Draw locked — 250 issued coupons required'),
      `Status: ${rejectBatchRes.statusCode}, Message: ${rejectBatchRes.data?.message}`
    );

    // Now assign 200 more coupons to customers (total 250 assigned)
    const cc200Rows = [];
    for (let i = 50; i < 250; i++) {
      const c = insertedCusts[i % insertedCusts.length];
      cc200Rows.push([c.id, `CPN-FEAT-${String(i + 1).padStart(4, '0')}`, c.loan_number]);
    }
    await dbConn.query('INSERT INTO customer_coupons (customer_id, coupon_id, loan_number) VALUES ?', [cc200Rows]);

    // Check Scope API again
    const scopes250Res = await httpRequest({
      path: '/api/draw/scopes?drawLevel=BSM&zsmId=472',
      headers: authHeaders
    });
    const scope250 = scopes250Res.data?.scopes?.find(s => s.scope_id === testLocId);

    recordTest(
      1,
      'Customer-Assigned Counting',
      'Assigning 200 more customer coupons unlocks draw at 250 threshold (Condition 1: 25 gifts)',
      scope250 && scope250.issued_coupons === 250 && scope250.is_locked === false && scope250.total_gifts === 25,
      `Issued: ${scope250?.issued_coupons}, Locked: ${scope250?.is_locked}, Gifts: ${scope250?.total_gifts}`
    );

    // Check Preview API consistency
    const previewRes = await httpRequest({
      path: `/api/draw/preview-scope?drawLevel=BSM&zsmId=472&scopeId=${testLocId}`,
      headers: authHeaders
    });
    const previewData = previewRes.data?.preview;
    recordTest(
      1,
      'Customer-Assigned Counting',
      'Preview API returns matching customer coupon count (250) and unlocked status',
      previewData && previewData.issued_coupons === 250 && previewData.customer_assigned_coupons === 250 && previewData.is_locked === false,
      `Preview Issued: ${previewData?.issued_coupons}, Assigned: ${previewData?.customer_assigned_coupons}`
    );

    // ==========================================================================
    // 2. VERIFY VIEW PRIZES API
    // ==========================================================================
    console.log('\n--- Feature 2: View Prizes Catalog API ---');

    // 2.1 BSM Level without scopeId
    const bsmPrizesAllRes = await httpRequest({
      path: '/api/draw/prizes?drawLevel=BSM&zsmId=472',
      headers: authHeaders
    });
    recordTest(
      2,
      'View Prizes',
      'GET /api/draw/prizes for BSM returns all 5 tier rules and enriched prize inventory',
      bsmPrizesAllRes.statusCode === 200 &&
        bsmPrizesAllRes.data?.success === true &&
        Array.isArray(bsmPrizesAllRes.data?.prizes) &&
        Array.isArray(bsmPrizesAllRes.data?.all_rules) &&
        bsmPrizesAllRes.data?.all_rules?.length === 5,
      `Status: ${bsmPrizesAllRes.statusCode}, Rules count: ${bsmPrizesAllRes.data?.all_rules?.length}`
    );

    // 2.2 BSM Level for specific scope
    const bsmPrizesScopeRes = await httpRequest({
      path: `/api/draw/prizes?drawLevel=BSM&zsmId=472&scopeId=${testLocId}`,
      headers: authHeaders
    });
    recordTest(
      2,
      'View Prizes',
      'GET /api/draw/prizes for BSM scope returns scope-specific condition (250+ -> 25 gifts)',
      bsmPrizesScopeRes.statusCode === 200 &&
        bsmPrizesScopeRes.data?.total_gifts === 25 &&
        bsmPrizesScopeRes.data?.prizes?.length > 0,
      `Scope: ${bsmPrizesScopeRes.data?.scope_name}, Gifts: ${bsmPrizesScopeRes.data?.total_gifts}, Itemized count: ${bsmPrizesScopeRes.data?.prizes?.length}`
    );

    // 2.3 ASM Level Prize (Honda Activa)
    const asmPrizesRes = await httpRequest({
      path: '/api/draw/prizes?drawLevel=ASM&zsmId=472',
      headers: authHeaders
    });
    const asmPrize = asmPrizesRes.data?.prizes?.[0];
    recordTest(
      2,
      'View Prizes',
      'GET /api/draw/prizes for ASM returns Honda Activa (Prize ID 70)',
      asmPrizesRes.statusCode === 200 &&
        asmPrize &&
        asmPrize.prize_id === 70 &&
        asmPrize.name.toLowerCase().includes('activa'),
      `Prize ID: ${asmPrize?.prize_id}, Name: ${asmPrize?.name}, Available: ${asmPrize?.remaining_quantity}`
    );

    // 2.4 RSM Level Prize (Alto Car)
    const rsmPrizesRes = await httpRequest({
      path: '/api/draw/prizes?drawLevel=RSM&zsmId=472',
      headers: authHeaders
    });
    const rsmPrize = rsmPrizesRes.data?.prizes?.[0];
    recordTest(
      2,
      'View Prizes',
      'GET /api/draw/prizes for RSM returns Alto Car (Prize ID 44)',
      rsmPrizesRes.statusCode === 200 &&
        rsmPrize &&
        rsmPrize.prize_id === 44 &&
        rsmPrize.name.toLowerCase().includes('alto'),
      `Prize ID: ${rsmPrize?.prize_id}, Name: ${rsmPrize?.name}, Available: ${rsmPrize?.remaining_quantity}`
    );

    // 2.5 ZSM Diamond Level Prizes (117 Grand Prizes in reveal order)
    const zsmPrizesRes = await httpRequest({
      path: '/api/draw/prizes?drawLevel=ZSM&zsmId=472',
      headers: authHeaders
    });
    const zsmPrizes = zsmPrizesRes.data?.prizes || [];
    const hasThar = zsmPrizes.some(p => p.prize_id === 42 && p.reveal_order === 1);
    const hasOven = zsmPrizes.some(p => p.prize_id === 63 && p.reveal_order === 11);
    recordTest(
      2,
      'View Prizes',
      'GET /api/draw/prizes for ZSM returns 117 Grand Prizes with reveal order 1 (Thar) to 11 (Oven)',
      zsmPrizesRes.statusCode === 200 &&
        zsmPrizesRes.data?.total_gifts === 117 &&
        hasThar &&
        hasOven,
      `Total Gifts: ${zsmPrizesRes.data?.total_gifts}, Thar present: ${hasThar}, Oven present: ${hasOven}`
    );

    // 2.6 BSM Level for location below threshold (Ratnagiri 2, Scope 15, <250 coupons)
    const bsmPrizesBelowRes = await httpRequest({
      path: '/api/draw/prizes?drawLevel=BSM&zsmId=472&scopeId=15',
      headers: authHeaders
    });
    recordTest(
      2,
      'View Prizes',
      'GET /api/draw/prizes for below-threshold scope returns is_eligible: false and empty prizes list (no misleading prizes)',
      bsmPrizesBelowRes.statusCode === 200 &&
        bsmPrizesBelowRes.data?.is_eligible === false &&
        bsmPrizesBelowRes.data?.total_gifts === 0 &&
        Array.isArray(bsmPrizesBelowRes.data?.prizes) &&
        bsmPrizesBelowRes.data?.prizes.length === 0 &&
        typeof bsmPrizesBelowRes.data?.lock_reason === 'string',
      `Locked: ${!bsmPrizesBelowRes.data?.is_eligible}, Reason: ${bsmPrizesBelowRes.data?.lock_reason}, Prizes: ${bsmPrizesBelowRes.data?.prizes?.length}`
    );

    // 2.7 BSM Level for completed location
    const tempCompletedBatch = `BATCH_TEST_VERIFY_${Date.now()}`;
    await dbConn.query(
      'INSERT INTO draw_batches (batch_id, draw_level, zsm_id, scope_id, scope_name, total_winners_count, status, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())',
      [tempCompletedBatch, 'BSM', 472, 2, 'Barshi 2', 25, 'COMPLETED']
    );
    const bsmPrizesCompletedRes = await httpRequest({
      path: '/api/draw/prizes?drawLevel=BSM&zsmId=472&scopeId=2',
      headers: authHeaders
    });
    await dbConn.query('DELETE FROM draw_batches WHERE batch_id = ?', [tempCompletedBatch]);
    recordTest(
      2,
      'View Prizes',
      'GET /api/draw/prizes for completed scope returns is_eligible: false, is_completed: true, and empty prizes list',
      bsmPrizesCompletedRes.statusCode === 200 &&
        bsmPrizesCompletedRes.data?.is_eligible === false &&
        bsmPrizesCompletedRes.data?.is_completed === true &&
        bsmPrizesCompletedRes.data?.total_gifts === 0 &&
        Array.isArray(bsmPrizesCompletedRes.data?.prizes) &&
        bsmPrizesCompletedRes.data?.prizes.length === 0,
      `Completed: ${bsmPrizesCompletedRes.data?.is_completed}, Reason: ${bsmPrizesCompletedRes.data?.lock_reason}`
    );

    // ==========================================================================
    // 3. VERIFY REVERT DRAW FEATURE
    // ==========================================================================
    console.log('\n--- Feature 3: Revert Draw Feature (Transactional & Inventory Safe) ---');

    // 3.1 Unauthorized revert blocked
    const unauthRevertRes = await httpRequest({
      path: '/api/draw/batch/revert',
      method: 'POST',
      body: { batchId: 'BATCH_TEST' }
    });
    recordTest(
      3,
      'Revert Security',
      'POST /api/draw/batch/revert rejects unauthenticated requests with 401 Unauthorized',
      unauthRevertRes.statusCode === 401,
      `Status: ${unauthRevertRes.statusCode}`
    );

    // 3.2 Non-existent batch revert rejected
    const invalidRevertRes = await httpRequest({
      path: '/api/draw/batch/revert',
      method: 'POST',
      headers: authHeaders,
      body: { batchId: 'BATCH_NON_EXISTENT_999999' }
    });
    recordTest(
      3,
      'Revert Validation',
      'POST /api/draw/batch/revert returns 404 for nonexistent batch ID',
      invalidRevertRes.statusCode === 404 && invalidRevertRes.data?.success === false,
      `Status: ${invalidRevertRes.statusCode}, Message: ${invalidRevertRes.data?.message}`
    );

    // 3.3 Record baseline prize inventory before creating batch
    const [[preSumRow]] = await dbConn.query('SELECT SUM(drawn_quantity) AS total_drawn FROM prizes');
    const totalBaseline = Number(preSumRow.total_drawn || 0);

    // 3.4 Create an active draw batch for test location
    const createRes = await httpRequest({
      path: '/api/draw/batch/create',
      method: 'POST',
      headers: authHeaders,
      body: { drawLevel: 'BSM', zsmId: 472, scopeId: testLocId }
    });
    const batchId = createRes.data?.batch_id;
    if (!batchId) {
      throw new Error(`Failed to create batch for revert test: ${JSON.stringify(createRes.data)}`);
    }

    // Verify winners exist in DB
    const [winnerRows] = await dbConn.query('SELECT id, customer_id, prize_id FROM winners WHERE batch_id = ?', [batchId]);
    const winnerCustIds = winnerRows.map(w => w.customer_id);

    // Verify drawn_quantity incremented in prizes table
    const [[midSumRow]] = await dbConn.query('SELECT SUM(drawn_quantity) AS total_drawn FROM prizes');
    const totalDrawnBeforeRevert = Number(midSumRow.total_drawn || 0);

    recordTest(
      3,
      'Revert Workflow',
      'Batch creation populates winners table and increments drawn_quantity inventory',
      winnerRows.length === 25 && totalDrawnBeforeRevert === totalBaseline + 25,
      `Winners created: ${winnerRows.length}, Inventory increment: +${totalDrawnBeforeRevert - totalBaseline}`
    );

    // 3.5 Execute Revert Draw
    const revertRes = await httpRequest({
      path: '/api/draw/batch/revert',
      method: 'POST',
      headers: authHeaders,
      body: {
        batchId: batchId,
        reason: 'Automated test suite verification of revert feature'
      }
    });

    recordTest(
      3,
      'Revert Workflow',
      'POST /api/draw/batch/revert successfully executes with 200 OK',
      revertRes.statusCode === 200 && revertRes.data?.success === true,
      `Status: ${revertRes.statusCode}, Message: ${revertRes.data?.message}`
    );

    // Revert keeps the batch row for the audit trail (DRAW_RULES §9) with status REVERTED;
    // it must no longer be an active (IN_PROGRESS/COMPLETED) batch.
    const [postBatches] = await dbConn.query('SELECT status FROM draw_batches WHERE batch_id = ?', [batchId]);
    recordTest(
      3,
      'Revert Workflow',
      'Batch record is no longer active: kept for audit with status REVERTED',
      postBatches.length === 1 && postBatches[0].status === 'REVERTED',
      `Batch rows: ${postBatches.length}, status: ${postBatches[0]?.status}`
    );

    // Verify winners deleted from winners table
    const [postWinners] = await dbConn.query('SELECT id FROM winners WHERE batch_id = ?', [batchId]);
    recordTest(
      3,
      'Revert Workflow',
      'Winner records for reverted batch are deleted from winners table',
      postWinners.length === 0,
      `Remaining winners in DB: ${postWinners.length}`
    );

    // Verify drawn_quantity restored to baseline
    const [[postSumRow]] = await dbConn.query('SELECT SUM(drawn_quantity) AS total_drawn FROM prizes');
    const totalDrawnAfterRevert = Number(postSumRow.total_drawn || 0);
    recordTest(
      3,
      'Revert Inventory',
      'Prize drawn_quantity inventory is strictly restored to baseline after revert',
      totalDrawnAfterRevert === totalBaseline,
      `Baseline: ${totalBaseline}, After Revert: ${totalDrawnAfterRevert}`
    );

    // Verify customer eligibility restored
    const [custInWinners] = await dbConn.query(
      'SELECT id FROM winners WHERE customer_id IN (?)',
      [winnerCustIds]
    );
    recordTest(
      3,
      'Revert Eligibility',
      'Previously selected customers have their winner records cleared and eligibility reinstated',
      custInWinners.length === 0,
      `Winner records for customers: ${custInWinners.length}`
    );

    // Verify audit log entry in draw_audits table
    const [auditRows] = await dbConn.query(
      'SELECT * FROM draw_audits WHERE draw_type = "REVERT_BATCH" AND draw_hash = ? ORDER BY id DESC LIMIT 1',
      [batchId]
    );
    recordTest(
      3,
      'Revert Audit Trail',
      'Immutable audit trail recorded in draw_audits table with admin user ID and revert details',
      auditRows.length > 0 && auditRows[0].draw_type === 'REVERT_BATCH' && auditRows[0].draw_hash === batchId,
      `Audit ID: ${auditRows[0]?.id}, Hash/Batch: ${auditRows[0]?.draw_hash}, Admin ID: ${auditRows[0]?.admin_id}`
    );

    // 3.6 Duplicate Revert Protection (attempting to revert already reverted batch)
    const duplicateRevertRes = await httpRequest({
      path: '/api/draw/batch/revert',
      method: 'POST',
      headers: authHeaders,
      body: { batchId: batchId }
    });
    recordTest(
      3,
      'Revert Idempotency',
      'Duplicate revert attempt on already-reverted batch safely rejected with 404',
      duplicateRevertRes.statusCode === 404,
      `Status: ${duplicateRevertRes.statusCode}, Message: ${duplicateRevertRes.data?.message}`
    );

  } catch (err) {
    console.error('Test execution error:', err);
    recordTest(0, 'Test Runner', 'Test suite completed without fatal error', false, err.message);
  } finally {
    if (dbConn) {
      // Clean up test data
      await dbConn.query('DELETE FROM winners WHERE coupon_id LIKE "CPN-FEAT-%"').catch(() => {});
      await dbConn.query('DELETE FROM draw_batches WHERE batch_id LIKE "%FEAT%"').catch(() => {});
      await dbConn.query('DELETE FROM customer_coupons WHERE coupon_id LIKE "CPN-FEAT-%"').catch(() => {});
      await dbConn.query('DELETE FROM coupons WHERE id LIKE "CPN-FEAT-%"').catch(() => {});
      await dbConn.query('DELETE FROM customers WHERE mobile LIKE "97000000%"').catch(() => {});
      await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
      await dbConn.query('DELETE FROM retailers WHERE shop_name = "Feature Test Shop"').catch(() => {});
      await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
      await dbConn.query('DELETE FROM locations WHERE location_name = "TEST_FEATURE_LOCATION"').catch(() => {});
      await dbConn.end();
    }
  }

  // Summary Report
  console.log('\n================================================================================');
  console.log(' FINAL TEST REPORT: LUCKY DRAW CORRECTIONS & FEATURES');
  console.log('================================================================================');
  const passedCount = results.filter(r => r.passed).length;
  const totalCount = results.length;
  const allPassed = passedCount === totalCount;

  console.log(`\nTotal Tests: ${totalCount}`);
  console.log(`Passed:      ${passedCount}`);
  console.log(`Failed:      ${totalCount - passedCount}`);
  console.log(`Result:      ${allPassed ? '🎉 ALL TESTS PASSED' : '⚠️ SOME TESTS FAILED'}\n`);

  if (!allPassed) {
    process.exit(1);
  }
}

runTestSuite();
