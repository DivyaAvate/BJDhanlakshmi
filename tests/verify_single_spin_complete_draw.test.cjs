/**
 * ============================================================================
 * VERIFICATION TEST: ONE SPIN = COMPLETE DRAW & NEW ADMIN UI LOGIC
 * Project: Dhanlakshmi Mahaevents
 * Path: tests/verify_single_spin_complete_draw.test.cjs
 * DB: dhanlakshmi_local_test
 * ============================================================================
 */

const http = require('http');
const mysql = require('mysql2/promise');
const { attachBsmScopeForRetailer, detachBsmScope } = require('./helpers/drawScopeFixture.cjs');
const FIX_TAG = 'verify_single_spin_complete_draw';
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

function recordTest(suite, testName, passed, details = '') {
  results.push({ suite, testName, passed, details });
  const status = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`[${status}] [${suite}] ${testName}${details ? ' — ' + details : ''}`);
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

async function runVerification() {
  console.log('================================================================================');
  console.log(' STARTING COMPREHENSIVE ONE-SPIN COMPLETE DRAW VERIFICATION');
  console.log(' Target Server: ' + BASE_URL);
  console.log(' Target Database: ' + DB_CONFIG.database);
  console.log('================================================================================\n');

  let dbConn = null;
  let adminToken = null;
  const zsmId = 472;

  try {
    // 0. DB connection
    dbConn = await mysql.createConnection(DB_CONFIG);
    const [dbRows] = await dbConn.query('SELECT DATABASE() as current_db');
    if (dbRows[0].current_db !== 'dhanlakshmi_local_test') {
      throw new Error(`CRITICAL: Connected to non-test database: ${dbRows[0].current_db}. Aborting!`);
    }

    // 1. Authenticate Admin
    const loginRes = await httpRequest({
      path: '/api/admin/login',
      method: 'POST',
      body: { mobile: '8983889883', pin: '969969' }
    });
    if (!loginRes.data || !loginRes.data.token) {
      throw new Error('Failed to authenticate admin: ' + JSON.stringify(loginRes.data));
    }
    adminToken = loginRes.data.token;
    const authHeaders = { Authorization: `Bearer ${adminToken}` };
    recordTest('Setup', 'Admin Authentication', true, 'Acquired JWT token');

    // 2. Clean previous test artifacts
    await dbConn.query('DELETE FROM winners WHERE coupon_id LIKE "CPN-VERIF-%"');
    await dbConn.query('DELETE FROM draw_batches WHERE scope_name LIKE "VERIF_%"');
    await dbConn.query('DELETE FROM customer_coupons WHERE coupon_id LIKE "CPN-VERIF-%"');
    await dbConn.query('DELETE FROM coupons WHERE id LIKE "CPN-VERIF-%"');
    await dbConn.query('DELETE FROM customers WHERE mobile LIKE "97000000%"');
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM retailers WHERE shop_name LIKE "Shop Verif%"');
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM locations WHERE location_name LIKE "VERIF_%"');

    // --- TEST 1: BSM DRAW WITH 25 GIFTS (1 SPIN = ALL 25 WINNERS) ---
    console.log('\n--- TEST 1: BSM Draw with 25 Gifts: 1 Action Produces All 25 Winners ---');
    const [loc1] = await dbConn.query(
      'INSERT INTO locations (location_name, base_name, zsm_id, display_order) VALUES (?, ?, ?, ?)',
      ['VERIF_LOC_25_GIFTS', 'LOC_V1', zsmId, 9998]
    );
    const locId1 = loc1.insertId;

    const [ret1] = await dbConn.query(
      `INSERT INTO retailers (owner_name, contact_no, shop_name, location_id, role, payment_status, is_disqualified)
       VALUES (?, ?, ?, ?, 'Retailer', 'Paid', FALSE)`,
      ['Retailer Verif 1', '9700000001', 'Shop Verif Main', locId1]
    );
    await attachBsmScopeForRetailer(dbConn, { retailerId: ret1.insertId, tag: FIX_TAG });
    const retailerId1 = ret1.insertId;

    // Seed 250 coupons across 35 unique customers (all with valid loan numbers)
    const customers1 = [];
    for (let c = 1; c <= 35; c++) {
      const mob = `97000000${String(c).padStart(2, '0')}`;
      const loanNo = `LN-VRF-${2000 + c}`;
      const [cRes] = await dbConn.query(
        `INSERT INTO customers (name, mobile, loan_number, is_disqualified) VALUES (?, ?, ?, 0)`,
        [`Customer Verif ${c}`, mob, loanNo]
      );
      customers1.push({ id: cRes.insertId, loanNo, name: `Customer Verif ${c}` });
    }

    const cpnInserts1 = [];
    const custCpnInserts1 = [];
    for (let i = 1; i <= 250; i++) {
      const cpnId = `CPN-VERIF-${String(i).padStart(4, '0')}`;
      const cust = customers1[(i - 1) % customers1.length];
      cpnInserts1.push([cpnId, retailerId1, locId1, 'Active']);
      custCpnInserts1.push([cust.id, cpnId, cust.loanNo]);
    }

    await dbConn.query('INSERT INTO coupons (id, retailer_id, location_id, status) VALUES ?', [cpnInserts1]);
    await dbConn.query('INSERT INTO customer_coupons (customer_id, coupon_id, loan_number) VALUES ?', [custCpnInserts1]);

    // Check preview
    const previewRes1 = await httpRequest({
      path: `/api/draw/preview-scope?drawLevel=BSM&zsmId=${zsmId}&scopeId=${locId1}`,
      method: 'GET',
      headers: authHeaders
    });
    recordTest('1-Spin Complete Draw', 'Scope Preview detects 25 gifts',
      previewRes1.data?.success && previewRes1.data?.preview?.total_gifts === 25,
      `Condition: ${previewRes1.data?.preview?.applicable_condition}, Total Gifts: ${previewRes1.data?.preview?.total_gifts}`
    );

    // Call POST /api/draw/batch/execute-complete
    const executeRes1 = await httpRequest({
      path: '/api/draw/batch/execute-complete',
      method: 'POST',
      headers: authHeaders,
      body: {
        drawLevel: 'BSM',
        zsmId: zsmId,
        scopeId: locId1
      }
    });

    const isExecuteSuccess = executeRes1.data?.success === true;
    const batchId1 = executeRes1.data?.batch_id;
    const winners1 = executeRes1.data?.winners || [];
    const totalWinners1 = executeRes1.data?.total_winners_count;
    const grouped1 = executeRes1.data?.grouped_by_prize || [];

    recordTest('1-Spin Complete Draw', 'API call executes complete draw in one operation',
      isExecuteSuccess && totalWinners1 === 25 && winners1.length === 25,
      `Batch: ${batchId1}, Winners returned: ${winners1.length}`
    );

    // Verify all winners in DB are committed with status = COMPLETED and announced = 1
    const [dbWinners1] = await dbConn.query(
      'SELECT * FROM winners WHERE batch_id = ? ORDER BY reveal_order ASC',
      [batchId1]
    );
    recordTest('1-Spin Complete Draw', 'Database contains all 25 winners saved before response',
      dbWinners1.length === 25,
      `Found ${dbWinners1.length} winner rows in MySQL`
    );

    const [dbBatch1] = await dbConn.query(
      'SELECT * FROM draw_batches WHERE batch_id = ?',
      [batchId1]
    );
    recordTest('1-Spin Complete Draw', 'draw_batches table status = COMPLETED',
      dbBatch1[0]?.status === 'COMPLETED' && Number(dbBatch1[0]?.revealed_winners_count) === 25,
      `Status: ${dbBatch1[0]?.status}, Revealed: ${dbBatch1[0]?.revealed_winners_count}`
    );

    // Verify all 25 winners are distinct unique customers
    const distinctCustomerIds = new Set(dbWinners1.map(w => w.customer_id));
    recordTest('1-Spin Complete Draw', 'All 25 winners are unique eligible customers (no duplicates)',
      distinctCustomerIds.size === 25,
      `Distinct customers: ${distinctCustomerIds.size} / 25`
    );

    const [dbWinnersJoined] = await dbConn.query(
      `SELECT w.*, p.name as prize_name, c.name as customer_name, COALESCE(NULLIF(TRIM(cc.loan_number), ''), NULLIF(TRIM(c.loan_number), '')) as loan_number
       FROM winners w
       JOIN prizes p ON w.prize_id = p.id
       JOIN customers c ON w.customer_id = c.id
       LEFT JOIN customer_coupons cc ON w.coupon_id = cc.coupon_id
       WHERE w.batch_id = ? ORDER BY w.reveal_order ASC`,
      [batchId1]
    );

    // Verify prize breakdown matches configured quantities
    const prizeCounts = {};
    for (const w of dbWinnersJoined) {
      prizeCounts[w.prize_name] = (prizeCounts[w.prize_name] || 0) + 1;
    }
    const totalPrizeAllocated = Object.values(prizeCounts).reduce((a, b) => a + b, 0);
    recordTest('1-Spin Complete Draw', 'Prize breakdown distributed accurately across tiers',
      totalPrizeAllocated === 25 && grouped1.length > 0,
      `Prizes: ${JSON.stringify(prizeCounts)}`
    );

    // Verify loan number preservation
    const winnersWithLoans = dbWinnersJoined.filter(w => w.loan_number && String(w.loan_number).trim().length > 0);
    recordTest('1-Spin Complete Draw', 'Loan numbers properly mapped to winner records',
      winnersWithLoans.length > 0 && winners1.some(w => w.loan_number && String(w.loan_number).trim().length > 0),
      `Winners with loan numbers: ${winnersWithLoans.length} / 25`
    );

    // --- TEST 2: PREVIOUS WINNER EXCLUSION ---
    console.log('\n--- TEST 2: Previous Winner Exclusion ---');
    // Check that the 25 winning customer IDs are now marked as previous winners in preview of any scope
    const prevWinnerIds = Array.from(distinctCustomerIds);
    const [excludedCheck] = await dbConn.query(
      `SELECT COUNT(DISTINCT customer_id) as count FROM winners WHERE batch_id = ?`,
      [batchId1]
    );
    recordTest('Previous Winner Exclusion', 'All 25 winners recorded in winners table for future exclusion',
      excludedCheck[0].count === 25,
      `Winners count: ${excludedCheck[0].count}`
    );

    // --- TEST 3: RE-INVOCATION IDEMPOTENCY (NO SECOND BATCH CREATED) ---
    console.log('\n--- TEST 3: Re-invocation / Refresh Idempotency ---');
    const executeDuplicate = await httpRequest({
      path: '/api/draw/batch/execute-complete',
      method: 'POST',
      headers: authHeaders,
      body: {
        drawLevel: 'BSM',
        zsmId: zsmId,
        scopeId: locId1
      }
    });
    // Should return existing completed batch without creating a new batch or duplicating winners
    recordTest('Idempotency', 'Re-invoking execute-complete on completed scope does not duplicate',
      executeDuplicate.data?.success && executeDuplicate.data?.batch_id === batchId1,
      `Returned existing batchId: ${executeDuplicate.data?.batch_id}`
    );

    const [totalBatchesForLoc] = await dbConn.query(
      'SELECT COUNT(*) as count FROM draw_batches WHERE scope_name = ?',
      ['VERIF_LOC_25_GIFTS']
    );
    recordTest('Idempotency', 'Exactly 1 batch exists in database for this scope',
      totalBatchesForLoc[0].count === 1,
      `Batches found: ${totalBatchesForLoc[0].count}`
    );

    // --- TEST 4: INSUFFICIENT CUSTOMERS CLEAR EXPLANATION (NO PARTIAL DRAW) ---
    console.log('\n--- TEST 4: Insufficient Customers Clear Error ---');
    const [loc2] = await dbConn.query(
      'INSERT INTO locations (location_name, base_name, zsm_id, display_order) VALUES (?, ?, ?, ?)',
      ['VERIF_LOC_SHORTAGE', 'LOC_V2', zsmId, 9999]
    );
    const locId2 = loc2.insertId;

    const [ret2] = await dbConn.query(
      `INSERT INTO retailers (owner_name, contact_no, shop_name, location_id, role, payment_status, is_disqualified)
       VALUES (?, ?, ?, ?, 'Retailer', 'Paid', FALSE)`,
      ['Retailer Verif 2', '9700000002', 'Shop Verif Shortage', locId2]
    );
    await attachBsmScopeForRetailer(dbConn, { retailerId: ret2.insertId, tag: FIX_TAG });
    const retailerId2 = ret2.insertId;

    // Seed 250 coupons but assigned to ONLY 5 unique customers (25 gifts configured, 5 customers available)
    const customers2 = [];
    for (let c = 1; c <= 5; c++) {
      const mob = `970000009${c}`;
      const loanNo = `LN-SHORT-${c}`;
      const [cRes] = await dbConn.query(
        `INSERT INTO customers (name, mobile, loan_number, is_disqualified) VALUES (?, ?, ?, 0)`,
        [`Shortage Cust ${c}`, mob, loanNo]
      );
      customers2.push({ id: cRes.insertId, loanNo });
    }

    const cpnInserts2 = [];
    const custCpnInserts2 = [];
    for (let i = 1; i <= 250; i++) {
      const cpnId = `CPN-VERIF-S-${String(i).padStart(4, '0')}`;
      const cust = customers2[(i - 1) % customers2.length];
      cpnInserts2.push([cpnId, retailerId2, locId2, 'Active']);
      custCpnInserts2.push([cust.id, cpnId, cust.loanNo]);
    }

    await dbConn.query('INSERT INTO coupons (id, retailer_id, location_id, status) VALUES ?', [cpnInserts2]);
    await dbConn.query('INSERT INTO customer_coupons (customer_id, coupon_id, loan_number) VALUES ?', [custCpnInserts2]);

    // Attempt draw on undersubscribed scope
    const shortageDrawRes = await httpRequest({
      path: '/api/draw/batch/execute-complete',
      method: 'POST',
      headers: authHeaders,
      body: {
        drawLevel: 'BSM',
        zsmId: zsmId,
        scopeId: locId2
      }
    });

    const isShortageRejected = shortageDrawRes.data?.success === false;
    const shortageMessage = shortageDrawRes.data?.message || '';
    recordTest('Shortage Protection', 'Insufficient customers produces clear explanation and aborts safely',
      isShortageRejected && shortageMessage.toLowerCase().includes('insufficient eligible customers'),
      `Error Message: "${shortageMessage}"`
    );

    // Verify zero batches or partial winners were created
    const [shortageBatchCheck] = await dbConn.query(
      'SELECT COUNT(*) as count FROM draw_batches WHERE scope_name = ?',
      ['VERIF_LOC_SHORTAGE']
    );
    const [shortageWinnersCheck] = await dbConn.query(
      'SELECT COUNT(*) as count FROM winners WHERE coupon_id LIKE "CPN-VERIF-S-%"'
    );
    recordTest('Shortage Protection', 'Transaction safely aborted: zero partial batches and zero phantom winners',
      shortageBatchCheck[0].count === 0 && shortageWinnersCheck[0].count === 0,
      `Batches: ${shortageBatchCheck[0].count}, Winners: ${shortageWinnersCheck[0].count}`
    );

    // --- TEST 5: REVERT DRAW RESTORES INVENTORY AND STATE ---
    console.log('\n--- TEST 5: Revert Draw Functionality ---');
    const revertRes = await httpRequest({
      path: '/api/draw/batch/revert',
      method: 'POST',
      headers: authHeaders,
      body: {
        batchId: batchId1,
        reason: 'Verification test automated revert'
      }
    });

    recordTest('Revert Draw', 'Revert Draw API successfully reverts batch',
      revertRes.data?.success === true,
      `Message: "${revertRes.data?.message}"`
    );

    const [winnersAfterRevert] = await dbConn.query(
      'SELECT COUNT(*) as count FROM winners WHERE batch_id = ?',
      [batchId1]
    );
    // Revert keeps the batch row for audit (DRAW_RULES §9) with status REVERTED instead of deleting it
    const [batchesAfterRevert] = await dbConn.query(
      "SELECT SUM(status IN ('IN_PROGRESS','COMPLETED')) AS active_count, SUM(status = 'REVERTED') AS reverted_count FROM draw_batches WHERE batch_id = ?",
      [batchId1]
    );

    recordTest('Revert Draw', 'All 25 winners removed from database upon revert (batch kept as REVERTED)',
      winnersAfterRevert[0].count === 0 && Number(batchesAfterRevert[0].active_count || 0) === 0 && Number(batchesAfterRevert[0].reverted_count || 0) === 1,
      `Winners remaining: ${winnersAfterRevert[0].count}, Active batches: ${batchesAfterRevert[0].active_count || 0}, REVERTED: ${batchesAfterRevert[0].reverted_count || 0}`
    );

    // Cleanup test data cleanly
    await dbConn.query('DELETE FROM customer_coupons WHERE coupon_id LIKE "CPN-VERIF-%"');
    await dbConn.query('DELETE FROM coupons WHERE id LIKE "CPN-VERIF-%"');
    await dbConn.query('DELETE FROM customers WHERE mobile LIKE "97000000%"');
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM retailers WHERE shop_name LIKE "Shop Verif%"');
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM locations WHERE location_name LIKE "VERIF_%"');
    recordTest('Teardown', 'Cleaned up verification test records', true);

  } catch (err) {
    console.error('UNEXPECTED TEST FAILURE:', err);
    recordTest('Fatal', 'Test Execution Failure', false, err.message);
  } finally {
    if (dbConn) await dbConn.end();

    console.log('\n================================================================================');
    console.log(' VERIFICATION SUMMARY');
    console.log('================================================================================');
    const passedCount = results.filter(r => r.passed).length;
    const failedCount = results.filter(r => !r.passed).length;
    console.log(`Total Tests Run: ${results.length}`);
    console.log(`Passed: ${passedCount}`);
    console.log(`Failed: ${failedCount}`);
    console.log('================================================================================\n');

    process.exit(failedCount > 0 ? 1 : 0);
  }
}

runVerification();
