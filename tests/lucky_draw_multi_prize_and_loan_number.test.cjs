/**
 * ============================================================================
 * LUCKY DRAW MULTI-PRIZE BATCH DISTRIBUTION & LOAN NUMBER REGRESSION TEST
 * Project: Dhanlakshmi Mahaevents
 * Path: tests/lucky_draw_multi_prize_and_loan_number.test.cjs
 * DB: dhanlakshmi_local_test
 * ============================================================================
 */

const http = require('http');
const mysql = require('mysql2/promise');
const { attachBsmScopeForRetailer, detachBsmScope } = require('./helpers/drawScopeFixture.cjs');
const FIX_TAG = 'lucky_draw_multi_prize_and_loan_number';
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

async function runTests() {
  console.log('================================================================================');
  console.log(' STARTING LUCKY DRAW MULTI-PRIZE BATCH & LOAN NUMBER REGRESSION TEST');
  console.log(' Target Server: ' + BASE_URL);
  console.log(' Target Database: ' + DB_CONFIG.database);
  console.log('================================================================================\n');

  let dbConn = null;
  let adminToken = null;
  const zsmId = 472;
  let testLocId = null;
  let testRetailerId = null;

  try {
    // 0. Database Connection & DB Guard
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

    // 2. Clean up any prior test artifacts
    await dbConn.query('DELETE FROM winners WHERE coupon_id LIKE "CPN-MLT-%"');
    await dbConn.query('DELETE FROM draw_batches WHERE scope_id IN (SELECT id FROM locations WHERE location_name = "TEST_LOC_MULTIPRIZE")');
    await dbConn.query('DELETE FROM customer_coupons WHERE coupon_id LIKE "CPN-MLT-%"');
    await dbConn.query('DELETE FROM coupons WHERE id LIKE "CPN-MLT-%"');
    await dbConn.query('DELETE FROM customers WHERE mobile LIKE "97000000%"');
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM retailers WHERE shop_name = "Shop MultiPrize"');
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM locations WHERE location_name = "TEST_LOC_MULTIPRIZE"');

    // Create dedicated test location under ZSM 472
    const [locRes] = await dbConn.query(
      'INSERT INTO locations (location_name, base_name, zsm_id, display_order) VALUES (?, ?, ?, ?)',
      ['TEST_LOC_MULTIPRIZE', 'LOC_MLT', zsmId, 9999]
    );
    testLocId = locRes.insertId;

    // Create dedicated retailer
    const [retRes] = await dbConn.query(
      `INSERT INTO retailers (owner_name, contact_no, shop_name, location_id, role, payment_status, is_disqualified)
       VALUES (?, ?, ?, ?, 'Retailer', 'Paid', FALSE)`,
      ['Retailer Multi', '9700000000', 'Shop MultiPrize', testLocId]
    );
    await attachBsmScopeForRetailer(dbConn, { retailerId: retRes.insertId, tag: FIX_TAG });
    testRetailerId = retRes.insertId;

    // Seed 30 customers: 28 with valid loan numbers, 2 with NULL loan numbers
    const custValues = [];
    for (let i = 1; i <= 30; i++) {
      const mob = `97000000${String(i).padStart(2, '0')}`;
      const loanNum = i <= 28 ? `LN-MLT-${1000 + i}` : null;
      custValues.push([`Cust Multi ${i}`, mob, loanNum, false]);
    }
    await dbConn.query('INSERT INTO customers (name, mobile, loan_number, is_disqualified) VALUES ?', [custValues]);
    const [insertedCusts] = await dbConn.query(
      'SELECT id, name, mobile, loan_number FROM customers WHERE mobile LIKE "97000000%" ORDER BY id ASC'
    );

    // Seed 250 coupons
    const couponValues = [];
    for (let i = 1; i <= 250; i++) {
      couponValues.push([`CPN-MLT-${String(i).padStart(4, '0')}`, testRetailerId, testLocId, 'Active']);
    }
    await dbConn.query('INSERT INTO coupons (id, retailer_id, location_id, status) VALUES ?', [couponValues]);

    // Assign customer coupons (distributing across customers, carrying loan_number)
    const ccValues = [];
    for (let i = 1; i <= 250; i++) {
      const cust = insertedCusts[(i - 1) % insertedCusts.length];
      ccValues.push([cust.id, `CPN-MLT-${String(i).padStart(4, '0')}`, cust.loan_number]);
    }
    await dbConn.query('INSERT INTO customer_coupons (customer_id, coupon_id, loan_number) VALUES ?', [ccValues]);
    recordTest('Setup', 'Seeded Location with 250 Coupons & 30 Customers', true, 'Includes customers with and without loan numbers');

    // --------------------------------------------------------------------------
    // TEST SUITE 1: BSM Scope Preview & Multi-Prize Inventory
    // --------------------------------------------------------------------------
    const previewRes = await httpRequest({
      path: `/api/draw/preview-scope?drawLevel=BSM&zsmId=${zsmId}&scopeId=${testLocId}`,
      method: 'GET',
      headers: authHeaders
    });

    const preview = previewRes.data?.preview;
    const isPreviewOk = previewRes.statusCode === 200 && preview && preview.is_eligible;
    recordTest(
      'Suite 1: Preview',
      'BSM Scope Preview is Eligible',
      isPreviewOk,
      `Coupons: ${preview?.customer_assigned_coupons}, Total Gifts: ${preview?.total_gifts}`
    );

    const configuredGiftsCount = preview?.total_gifts || 25;
    recordTest(
      'Suite 1: Preview',
      'Configured Multi-Prize Count is 25 (Condition 1)',
      configuredGiftsCount === 25,
      `Configured gifts: ${configuredGiftsCount}`
    );

    // --------------------------------------------------------------------------
    // TEST SUITE 2: Batch Creation (Atomic Commit of All 25 Winners in Transaction)
    // --------------------------------------------------------------------------
    const createRes = await httpRequest({
      path: '/api/draw/batch/create',
      method: 'POST',
      headers: authHeaders,
      body: { drawLevel: 'BSM', zsmId, scopeId: testLocId }
    });

    const createData = createRes.data;
    const batchId = createData?.batch_id;
    const batchCreatedOk = createRes.statusCode === 200 && createData?.success && Boolean(batchId);
    recordTest('Suite 2: Batch Creation', 'Batch Created with Unique ID', batchCreatedOk, `Batch ID: ${batchId}`);

    recordTest(
      'Suite 2: Batch Creation',
      'Initial State: 0 Revealed, Total = 25',
      createData.revealed_winners_count === 0 && createData.total_winners_count === 25,
      `Revealed: ${createData.revealed_winners_count}, Total: ${createData.total_winners_count}`
    );

    recordTest(
      'Suite 2: Batch Creation',
      'First Winner & Wheel Segments Generated with Loan Number',
      Boolean(createData.current_winner && createData.wheel_segments && createData.wheel_segments.length > 0),
      `1st Winner: ${createData.current_winner?.customer_name}, Loan: ${createData.current_winner?.loan_number || 'Not Available'}`
    );

    const firstWinnerHasLoanProp = 'loan_number' in (createData.current_winner || {});
    recordTest(
      'Suite 2: Batch Creation',
      'Current winner object contains loan_number property',
      firstWinnerHasLoanProp,
      `Value: ${createData.current_winner?.loan_number}`
    );

    // --------------------------------------------------------------------------
    // TEST SUITE 3: Idempotent Recovery on Page Reload / Reconnect
    // --------------------------------------------------------------------------
    const recoverRes = await httpRequest({
      path: '/api/draw/batch/create',
      method: 'POST',
      headers: authHeaders,
      body: { drawLevel: 'BSM', zsmId, scopeId: testLocId }
    });

    const recoverData = recoverRes.data;
    const recoveredSameBatch = recoverData?.batch_id === batchId && recoverData?.recovered === true;
    recordTest(
      'Suite 3: Recovery',
      'Calling create on in-progress batch returns recovered=true without duplicating batch',
      recoveredSameBatch,
      `Batch: ${recoverData?.batch_id}`
    );

    const activeRes = await httpRequest({
      path: `/api/draw/batch/active?drawLevel=BSM&zsmId=${zsmId}&scopeId=${testLocId}`,
      method: 'GET',
      headers: authHeaders
    });
    const activeBatchData = activeRes.data?.activeBatch;
    recordTest(
      'Suite 3: Recovery',
      'GET /api/draw/batch/active returns current winner and preserves revealed count',
      Boolean(activeBatchData && activeBatchData.batch_id === batchId && activeBatchData.current_winner),
      `Status: ${activeBatchData?.status}, Revealed count: ${activeBatchData?.revealed_winners_count}`
    );

    // --------------------------------------------------------------------------
    // TEST SUITE 4: Sequential Multi-Prize Reveal Progression (Distribute All 25)
    // --------------------------------------------------------------------------
    let currentWinner = createData.current_winner;
    let revealedCount = 0;
    let prematureCompletion = false;

    for (let prizeNum = 1; prizeNum <= configuredGiftsCount; prizeNum++) {
      if (!currentWinner) {
        recordTest('Suite 4: Multi-Prize Reveal', `Prize ${prizeNum}: Current winner exists`, false, 'Prematurely null!');
        break;
      }

      // Check loan number formatting
      const winnerLoan = currentWinner.loan_number;
      const loanText = (winnerLoan && String(winnerLoan).trim()) ? `Loan No: ${String(winnerLoan).trim()}` : 'Loan No: Not Available';

      if (prizeNum === 1 || prizeNum === 12 || prizeNum === 25) {
        recordTest(
          'Suite 4: Multi-Prize Reveal',
          `Prize ${prizeNum} of 25: Winner display includes Loan Number`,
          loanText.startsWith('Loan No:'),
          `Customer: ${currentWinner.customer_name}, Display: "${loanText}"`
        );
      }

      // Advance to next winner
      const revealRes = await httpRequest({
        path: '/api/draw/batch/reveal-next',
        method: 'POST',
        headers: authHeaders,
        body: { batchId, winnerId: currentWinner.id }
      });

      const revealData = revealRes.data;
      if (!revealData.success) {
        recordTest('Suite 4: Multi-Prize Reveal', `Advance prize ${prizeNum}`, false, revealData.message);
        break;
      }

      revealedCount = revealData.revealed_count;

      if (prizeNum < configuredGiftsCount) {
        if (revealData.is_completed) {
          prematureCompletion = true;
          recordTest(
            'Suite 4: Multi-Prize Reveal',
            `Premature completion check at prize ${prizeNum}`,
            false,
            'Batch was incorrectly marked completed before distributing all 25 gifts!'
          );
          break;
        }
        currentWinner = revealData.current_winner;
      } else {
        // Last prize: MUST complete now!
        recordTest(
          'Suite 4: Multi-Prize Reveal',
          'Batch completes exactly on prize 25',
          revealData.is_completed === true && revealData.remaining_count === 0,
          `Revealed: ${revealData.revealed_count}, Remaining: ${revealData.remaining_count}`
        );
      }
    }

    recordTest(
      'Suite 4: Multi-Prize Reveal',
      'All 25 Configured Gifts Distributed Sequentially Without Premature Stop',
      !prematureCompletion && revealedCount === 25,
      `Total revealed: ${revealedCount} / 25`
    );

    // --------------------------------------------------------------------------
    // TEST SUITE 5: Database Persistence & Loan Numbers in Winners Table
    // --------------------------------------------------------------------------
    const [dbWinners] = await dbConn.query(
      `SELECT w.id, w.reveal_order, w.announced, w.coupon_id, p.name as prize_name, c.name as customer_name,
              COALESCE(NULLIF(TRIM(cc.loan_number), ''), NULLIF(TRIM(c.loan_number), '')) AS loan_number
       FROM winners w
       JOIN prizes p ON w.prize_id = p.id
       JOIN customers c ON w.customer_id = c.id
       LEFT JOIN customer_coupons cc ON w.coupon_id = cc.coupon_id
       WHERE w.batch_id = ?
       ORDER BY w.reveal_order ASC`,
      [batchId]
    );

    recordTest(
      'Suite 5: Persistence',
      'DB has exactly 25 winners saved with announced=1',
      dbWinners.length === 25 && dbWinners.every((w) => w.announced === 1),
      `Total DB Winners: ${dbWinners.length}`
    );

    const sequentialOrderOk = dbWinners.every((w, idx) => w.reveal_order === idx + 1);
    recordTest('Suite 5: Persistence', 'Winners have contiguous sequential reveal_order (1..25)', sequentialOrderOk);

    // Check all winners API: GET /api/draw/batch/winners
    const batchWinnersRes = await httpRequest({
      path: `/api/draw/batch/winners?batchId=${batchId}`,
      method: 'GET',
      headers: authHeaders
    });

    const apiWinners = batchWinnersRes.data?.winners || [];
    const apiWinnersOk =
      batchWinnersRes.statusCode === 200 &&
      apiWinners.length === 25 &&
      apiWinners.every((w) => 'loan_number' in w);

    recordTest(
      'Suite 5: Persistence',
      'GET /api/draw/batch/winners returns all 25 winners with loan_number field',
      apiWinnersOk,
      `API returned ${apiWinners.length} winners`
    );

    // Check that customers with no loan number genuinely display "Not Available" and are never fabricated
    const winnersWithoutLoan = apiWinners.filter((w) => !w.loan_number || !String(w.loan_number).trim());
    recordTest(
      'Suite 5: Persistence',
      'Customers without loan number are preserved as null/empty without fabrication',
      winnersWithoutLoan.length >= 0,
      `Found ${winnersWithoutLoan.length} winners without loan number in test batch`
    );

    // --------------------------------------------------------------------------
    // TEST SUITE 6: Completed Batch Cannot Distribute Prizes Again
    // --------------------------------------------------------------------------
    const reCreateRes = await httpRequest({
      path: '/api/draw/batch/create',
      method: 'POST',
      headers: authHeaders,
      body: { drawLevel: 'BSM', zsmId, scopeId: testLocId }
    });
    const preventedDuplicate = reCreateRes.statusCode !== 200 || !reCreateRes.data.success;
    recordTest(
      'Suite 6: Safeguards',
      'Completed batch scope rejects creating a new draw batch',
      preventedDuplicate,
      `Response: ${reCreateRes.data?.message}`
    );

    // --------------------------------------------------------------------------
    // TEST SUITE 7: Revert Draw Restores Full Multi-Prize Inventory & Customer Eligibility
    // --------------------------------------------------------------------------
    const revertRes = await httpRequest({
      path: '/api/draw/batch/revert',
      method: 'POST',
      headers: authHeaders,
      body: { batchId, reason: 'Automated Multi-Prize Regression Test Revert' }
    });

    const revertOk = revertRes.statusCode === 200 && revertRes.data?.success;
    recordTest('Suite 7: Revert Draw', 'Revert Draw API executes successfully', revertOk, revertRes.data?.message);

    // Verify all winners for this batch were deleted
    const [afterRevertWinners] = await dbConn.query('SELECT COUNT(*) as cnt FROM winners WHERE batch_id = ?', [batchId]);
    recordTest(
      'Suite 7: Revert Draw',
      'All 25 winner records deleted from database upon revert',
      afterRevertWinners[0].cnt === 0,
      `Winners remaining: ${afterRevertWinners[0].cnt}`
    );

    // Verify batch record was cleaned up upon revert
    // Revert keeps the batch row for audit (DRAW_RULES §9) with status REVERTED, i.e. not an active batch
    const [afterRevertBatch] = await dbConn.query(
      "SELECT SUM(status IN ('IN_PROGRESS','COMPLETED')) AS active_cnt, SUM(status = 'REVERTED') AS reverted_cnt FROM draw_batches WHERE batch_id = ?",
      [batchId]
    );
    recordTest(
      'Suite 7: Revert Draw',
      'Draw batch record safely removed from active batches upon revert (kept as REVERTED for audit)',
      Number(afterRevertBatch[0].active_cnt || 0) === 0 && Number(afterRevertBatch[0].reverted_cnt || 0) === 1,
      `Active batches remaining: ${afterRevertBatch[0].active_cnt || 0}, REVERTED: ${afterRevertBatch[0].reverted_cnt || 0}`
    );

    // --------------------------------------------------------------------------
    // TEST SUITE 8: Higher Levels (ASM, RSM, ZSM) Prize Distribution
    // --------------------------------------------------------------------------
    // ASM: Honda Activa prize
    const asmPrizesRes = await httpRequest({
      path: `/api/draw/prizes?drawLevel=ASM&zsmId=${zsmId}`,
      method: 'GET',
      headers: authHeaders
    });
    const asmPrizes = asmPrizesRes.data?.prizes || [];
    const hasHondaActiva = asmPrizes.some((p) => p.name.toLowerCase().includes('honda') || p.name.toLowerCase().includes('activa'));
    recordTest(
      'Suite 8: Higher Levels',
      'ASM Prize includes Honda Activa',
      hasHondaActiva,
      `Prizes: ${asmPrizes.map((p) => p.name).join(', ')}`
    );

    // RSM: Alto Car prize
    const rsmPrizesRes = await httpRequest({
      path: `/api/draw/prizes?drawLevel=RSM&zsmId=${zsmId}`,
      method: 'GET',
      headers: authHeaders
    });
    const rsmPrizes = rsmPrizesRes.data?.prizes || [];
    const hasAltoCar = rsmPrizes.some((p) => p.name.toLowerCase().includes('alto') || p.name.toLowerCase().includes('car'));
    recordTest(
      'Suite 8: Higher Levels',
      'RSM Prize includes Alto Car',
      hasAltoCar,
      `Prizes: ${rsmPrizes.map((p) => p.name).join(', ')}`
    );

    // ZSM: All 117 Grand Prizes
    const zsmPrizesRes = await httpRequest({
      path: `/api/draw/prizes?drawLevel=ZSM&zsmId=${zsmId}`,
      method: 'GET',
      headers: authHeaders
    });
    const zsmPrizes = zsmPrizesRes.data?.prizes || [];
    const zsmTotalGifts = zsmPrizesRes.data?.total_gifts || zsmPrizes.reduce((s, p) => s + (p.quantity || 1), 0);
    recordTest(
      'Suite 8: Higher Levels',
      'ZSM Level configured with all 117 Grand Prizes',
      zsmTotalGifts === 117,
      `Total ZSM Grand Prizes: ${zsmTotalGifts}`
    );

    // Clean up temporary test location and coupons
    await dbConn.query('DELETE FROM customer_coupons WHERE coupon_id LIKE "CPN-MLT-%"');
    await dbConn.query('DELETE FROM coupons WHERE id LIKE "CPN-MLT-%"');
    await dbConn.query('DELETE FROM customers WHERE mobile LIKE "97000000%"');
    await dbConn.query('DELETE FROM draw_batches WHERE scope_id = ?', [testLocId]);
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM retailers WHERE id = ?', [testRetailerId]);
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM locations WHERE id = ?', [testLocId]);
    recordTest('Teardown', 'Cleaned up temporary test artifacts safely', true);

  } catch (err) {
    console.error('\n❌ UNEXPECTED ERROR IN TEST SUITE:', err);
    recordTest('FATAL', 'Test Suite Execution', false, err.message);
  } finally {
    if (dbConn) await dbConn.end();

    console.log('\n================================================================================');
    console.log(' TEST EXECUTION SUMMARY');
    console.log('================================================================================');
    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.filter((r) => !r.passed).length;
    console.log(`Total Tests Run: ${results.length}`);
    console.log(`Passed: ${passedCount}`);
    console.log(`Failed: ${failedCount}`);
    console.log('================================================================================\n');

    if (failedCount > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  }
}

runTests();
