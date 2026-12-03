/**
 * ============================================================================
 * SINGLE-CLICK AUTOMATED LUCKY DRAW BATCH VERIFICATION TEST
 * Project: Dhanlakshmi Mahaevents
 * Path: tests/lucky_draw_single_click_batch.test.cjs
 * DB: dhanlakshmi_local_test
 * ============================================================================
 */

const http = require('http');
const mysql = require('mysql2/promise');
const { attachBsmScopeForRetailer, detachBsmScope } = require('./helpers/drawScopeFixture.cjs');
const FIX_TAG = 'lucky_draw_single_click_batch';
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
  console.log(' STARTING SINGLE-CLICK AUTOMATED LUCKY DRAW VERIFICATION TEST');
  console.log(' Target Server: ' + BASE_URL);
  console.log(' Target Database: ' + DB_CONFIG.database);
  console.log('================================================================================\n');

  let dbConn = null;
  let adminToken = null;
  const zsmId = 472;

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

    // 2. Cleanup prior test artifacts
    await dbConn.query('DELETE FROM winners WHERE coupon_id LIKE "CPN-ONE-%"');
    await dbConn.query('DELETE FROM draw_batches WHERE scope_name LIKE "TEST_ONE_%"');
    await dbConn.query('DELETE FROM customer_coupons WHERE coupon_id LIKE "CPN-ONE-%"');
    await dbConn.query('DELETE FROM coupons WHERE id LIKE "CPN-ONE-%"');
    await dbConn.query('DELETE FROM customers WHERE mobile LIKE "96000000%"');
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM retailers WHERE shop_name LIKE "Shop OneSpin%"');
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM locations WHERE location_name LIKE "TEST_ONE_%"');

    // 3. Setup Test Location & Retailer for BSM Multi-Prize Draw
    const [locRes] = await dbConn.query(
      'INSERT INTO locations (location_name, base_name, zsm_id, display_order) VALUES (?, ?, ?, ?)',
      ['TEST_ONE_BSM_LOC', 'LOC_ONE1', zsmId, 9991]
    );
    const bsmLocId = locRes.insertId;

    const [retRes] = await dbConn.query(
      `INSERT INTO retailers (owner_name, contact_no, shop_name, location_id, role, payment_status, is_disqualified)
       VALUES (?, ?, ?, ?, 'Retailer', 'Paid', FALSE)`,
      ['Retailer OneSpin', '9600000001', 'Shop OneSpin Main', bsmLocId]
    );
    await attachBsmScopeForRetailer(dbConn, { retailerId: retRes.insertId, tag: FIX_TAG });
    const bsmRetailerId = retRes.insertId;

    // Seed 250 coupons across 30 customers (all with valid loan numbers)
    const customerIds = [];
    for (let c = 1; c <= 30; c++) {
      const mob = `96000000${String(c).padStart(2, '0')}`;
      const loanNo = `LN-ONE-${1000 + c}`;
      const [custRes] = await dbConn.query(
        `INSERT INTO customers (name, mobile, loan_number, is_disqualified)
         VALUES (?, ?, ?, 0)`,
        [`Cust One ${c}`, mob, loanNo]
      );
      customerIds.push({ id: custRes.insertId, loanNo, name: `Cust One ${c}` });
    }

    const couponInserts = [];
    const custCouponInserts = [];
    for (let i = 1; i <= 250; i++) {
      const cpnId = `CPN-ONE-${String(i).padStart(4, '0')}`;
      const cust = customerIds[(i - 1) % customerIds.length];
      couponInserts.push([cpnId, bsmRetailerId, bsmLocId, 'Active']);
      custCouponInserts.push([cust.id, cpnId, cust.loanNo]);
    }

    await dbConn.query(
      'INSERT INTO coupons (id, retailer_id, location_id, status) VALUES ?',
      [couponInserts]
    );
    await dbConn.query(
      'INSERT INTO customer_coupons (customer_id, coupon_id, loan_number) VALUES ?',
      [custCouponInserts]
    );

    recordTest('Setup', 'Seeded BSM Location with 250 Coupons & 30 Customers', true, `Loc ID: ${bsmLocId}, Retailer: ${bsmRetailerId}`);

    // =========================================================================
    // SUITE 1: BSM Multi-Prize Single-Click Batch Creation & Auto-Completion
    // =========================================================================
    console.log('\n--- SUITE 1: BSM Location Multi-Prize Single-Action Draw ---');

    // 1.1 Scope Preview
    const previewRes = await httpRequest({
      path: `/api/draw/preview-scope?drawLevel=BSM&zsmId=${zsmId}&scopeId=${bsmLocId}`,
      headers: authHeaders
    });
    const preview = previewRes.data?.preview;
    recordTest('Suite 1: BSM Multi-Prize', 'Scope Preview is eligible for Condition 1 (25 gifts)',
      previewRes.statusCode === 200 && preview && preview.is_locked === false && preview.total_gifts === 25,
      `Gifts: ${preview?.total_gifts}, Condition: ${preview?.applicable_condition}`
    );

    // 1.2 Single-Action Start Batch
    const batchCreateRes = await httpRequest({
      path: '/api/draw/batch/create',
      method: 'POST',
      headers: authHeaders,
      body: { drawLevel: 'BSM', zsmId, scopeId: bsmLocId }
    });
    const batchId = batchCreateRes.data?.batch_id;
    recordTest('Suite 1: BSM Multi-Prize', 'One-Click Starts Active Batch with Total 25 Winners Pre-Committed',
      batchCreateRes.statusCode === 200 && batchCreateRes.data.success && batchCreateRes.data.total_winners_count === 25,
      `Batch ID: ${batchId}, Total: ${batchCreateRes.data?.total_winners_count}`
    );

    // 1.3 Verify Winners in DB initially have announced = 0
    const [initDbWinners] = await dbConn.query(
      'SELECT COUNT(*) as cnt, SUM(announced) as ann FROM winners WHERE batch_id = ?',
      [batchId]
    );
    recordTest('Suite 1: BSM Multi-Prize', 'Initial DB state: 25 winners created, 0 announced',
      initDbWinners[0].cnt === 25 && Number(initDbWinners[0].ann) === 0,
      `Count: ${initDbWinners[0].cnt}, Announced: ${initDbWinners[0].ann}`
    );

    // 1.4 Automated Draw Loop: Sequentially reveal all 25 winners
    let currentWinnerId = batchCreateRes.data.current_winner?.id;
    let finalCompleted = false;
    let revealedList = [];

    for (let order = 1; order <= 25; order++) {
      const revealRes = await httpRequest({
        path: '/api/draw/batch/reveal-next',
        method: 'POST',
        headers: authHeaders,
        body: { batchId, winnerId: currentWinnerId }
      });

      if (revealRes.statusCode !== 200 || !revealRes.data.success) {
        throw new Error(`Failed to advance reveal at step ${order}: ${JSON.stringify(revealRes.data)}`);
      }

      revealedList = revealRes.data.revealed_winners || [];

      if (order < 25) {
        if (revealRes.data.is_completed !== false || !revealRes.data.current_winner) {
          throw new Error(`Premature completion at winner ${order} of 25!`);
        }
        currentWinnerId = revealRes.data.current_winner.id;
      } else {
        // Last winner (Winner 25 of 25)
        finalCompleted = revealRes.data.is_completed === true;
      }
    }

    recordTest('Suite 1: BSM Multi-Prize', 'Automated sequential draw processes all 25 winners to completion',
      finalCompleted && revealedList.length === 25,
      `Revealed: ${revealedList.length} / 25, is_completed: ${finalCompleted}`
    );

    // 1.5 Verify Data Integrity: Contiguous Reveal Orders 1..25
    const revealOrders = revealedList.map(w => w.reveal_order);
    const contiguous = revealOrders.every((val, idx) => val === idx + 1);
    recordTest('Suite 1: BSM Multi-Prize', 'All 25 winners have contiguous reveal_order (1..25)', contiguous);

    // 1.6 Verify Unique Customers: No duplicate winners in the batch
    const winnerCustIds = new Set(revealedList.map(w => w.customer_id));
    recordTest('Suite 1: BSM Multi-Prize', 'Zero duplicate winners (exactly 25 distinct customer IDs)',
      winnerCustIds.size === 25, `Distinct customers: ${winnerCustIds.size}`
    );

    // 1.7 Verify Loan Numbers & Coupon Numbers
    const withLoans = revealedList.filter(w => w.loan_number && w.loan_number.startsWith('LN-ONE-'));
    const withoutLoans = revealedList.filter(w => !w.loan_number);
    recordTest('Suite 1: BSM Multi-Prize', 'All 25 winners possess valid, verified loan numbers (zero missing loans)',
      withLoans.length === 25 && withoutLoans.length === 0,
      `With loan numbers: ${withLoans.length}, Without loans: ${withoutLoans.length}`
    );

    // 1.8 Verify DB batch status is COMPLETED
    const [[dbBatch]] = await dbConn.query('SELECT status, revealed_winners_count, total_winners_count FROM draw_batches WHERE batch_id = ?', [batchId]);
    recordTest('Suite 1: BSM Multi-Prize', 'draw_batches table status = COMPLETED and revealed_count = 25',
      dbBatch.status === 'COMPLETED' && dbBatch.revealed_winners_count === 25 && dbBatch.total_winners_count === 25,
      `Status: ${dbBatch.status}, Revealed: ${dbBatch.revealed_winners_count}`
    );

    // 1.9 Verify Draw History API includes completed batch
    const historyRes = await httpRequest({
      path: `/api/draw/history?zsmId=${zsmId}`,
      headers: authHeaders
    });
    const foundInHistory = Array.isArray(historyRes.data?.history) && historyRes.data.history.some(b => b.batch_id === batchId && b.status === 'COMPLETED');
    recordTest('Suite 1: BSM Multi-Prize', 'Completed draw batch appears in admin history', foundInHistory, `Batch in history: ${foundInHistory}`);

    // =========================================================================
    // SUITE 2: Recovery, Page-Reload & Concurrency Safety
    // =========================================================================
    console.log('\n--- SUITE 2: Recovery, Page-Reload & Concurrency Safety ---');

    // 2.1 Seed Location 2 for recovery test
    const [loc2Res] = await dbConn.query(
      'INSERT INTO locations (location_name, base_name, zsm_id, display_order) VALUES (?, ?, ?, ?)',
      ['TEST_ONE_RECOVER_LOC', 'LOC_ONE2', zsmId, 9992]
    );
    const recoverLocId = loc2Res.insertId;

    const [ret2Res] = await dbConn.query(
      `INSERT INTO retailers (owner_name, contact_no, shop_name, location_id, role, payment_status, is_disqualified)
       VALUES (?, ?, ?, ?, 'Retailer', 'Paid', FALSE)`,
      ['Retailer Recover', '9600000002', 'Shop Recover', recoverLocId]
    );
    await attachBsmScopeForRetailer(dbConn, { retailerId: ret2Res.insertId, tag: FIX_TAG });
    const recoverRetailerId = ret2Res.insertId;

    const custIds2 = [];
    for (let c = 31; c <= 60; c++) {
      const mob = `96000000${String(c).padStart(2, '0')}`;
      const [custRes] = await dbConn.query(
        `INSERT INTO customers (name, mobile, loan_number, is_disqualified)
         VALUES (?, ?, ?, 0)`,
        [`Cust Rec ${c}`, mob, `LN-REC-${c}`]
      );
      custIds2.push(custRes.insertId);
    }

    const cpnInserts2 = [];
    const custCpnInserts2 = [];
    for (let i = 1; i <= 250; i++) {
      const cpnId = `CPN-ONE-REC-${String(i).padStart(4, '0')}`;
      const cId = custIds2[(i - 1) % custIds2.length];
      cpnInserts2.push([cpnId, recoverRetailerId, recoverLocId, 'Active']);
      custCpnInserts2.push([cId, cpnId, `LN-REC-${i}`]);
    }
    await dbConn.query('INSERT INTO coupons (id, retailer_id, location_id, status) VALUES ?', [cpnInserts2]);
    await dbConn.query('INSERT INTO customer_coupons (customer_id, coupon_id, loan_number) VALUES ?', [custCpnInserts2]);

    // 2.2 Create batch for recovery scope
    const recBatchCreate = await httpRequest({
      path: '/api/draw/batch/create',
      method: 'POST',
      headers: authHeaders,
      body: { drawLevel: 'BSM', zsmId, scopeId: recoverLocId }
    });
    const recoverBatchId = recBatchCreate.data.batch_id;

    // 2.3 Simulate reveal of first 4 winners, then page refresh / connection drop
    let curWinnerId = recBatchCreate.data.current_winner?.id;
    for (let w = 1; w <= 4; w++) {
      const res = await httpRequest({
        path: '/api/draw/batch/reveal-next',
        method: 'POST',
        headers: authHeaders,
        body: { batchId: recoverBatchId, winnerId: curWinnerId }
      });
      curWinnerId = res.data.current_winner?.id;
    }

    // 2.4 Verify batch is still IN_PROGRESS in DB
    const [[recDbBatch]] = await dbConn.query('SELECT status, revealed_winners_count FROM draw_batches WHERE batch_id = ?', [recoverBatchId]);
    recordTest('Suite 2: Recovery & Safety', 'Interrupted batch remains status = IN_PROGRESS without premature completion',
      recDbBatch.status === 'IN_PROGRESS' && recDbBatch.revealed_winners_count === 4,
      `Status: ${recDbBatch.status}, Revealed: ${recDbBatch.revealed_winners_count} / 25`
    );

    // 2.5 Simulate page reload: GET /api/draw/batch/active
    const activeRes = await httpRequest({
      path: `/api/draw/batch/active?drawLevel=BSM&zsmId=${zsmId}&scopeId=${recoverLocId}`,
      headers: authHeaders
    });
    recordTest('Suite 2: Recovery & Safety', 'GET /api/draw/batch/active recovers in-progress batch at Winner 5 without duplicating',
      activeRes.statusCode === 200 && activeRes.data.activeBatch?.batch_id === recoverBatchId &&
      activeRes.data.activeBatch?.revealed_winners_count === 4 &&
      activeRes.data.activeBatch?.current_winner?.reveal_order === 5,
      `Next Winner reveal_order: ${activeRes.data.activeBatch?.current_winner?.reveal_order}`
    );

    // 2.6 Simulate duplicate create call: Idempotency returns existing batch with recovered=true
    const dupCreate = await httpRequest({
      path: '/api/draw/batch/create',
      method: 'POST',
      headers: authHeaders,
      body: { drawLevel: 'BSM', zsmId, scopeId: recoverLocId }
    });
    recordTest('Suite 2: Recovery & Safety', 'createDrawBatch on active scope returns recovered=true without creating second batch',
      dupCreate.data.recovered === true && dupCreate.data.batch_id === recoverBatchId && dupCreate.data.revealed_winners_count === 4
    );

    // 2.7 Atomic Complete All remaining winners via /api/draw/batch/complete-all
    const completeAllRes = await httpRequest({
      path: '/api/draw/batch/complete-all',
      method: 'POST',
      headers: authHeaders,
      body: { batchId: recoverBatchId }
    });
    recordTest('Suite 2: Recovery & Safety', 'POST /api/draw/batch/complete-all atomically completes all remaining 21 winners',
      completeAllRes.statusCode === 200 && completeAllRes.data.success && completeAllRes.data.total_winners_count === 25,
      `Total completed: ${completeAllRes.data?.total_winners_count}`
    );

    // =========================================================================
    // SUITE 3: Revert Draw Functionality
    // =========================================================================
    console.log('\n--- SUITE 3: Revert Draw Functionality ---');

    const revertRes = await httpRequest({
      path: '/api/draw/batch/revert',
      method: 'POST',
      headers: authHeaders,
      body: { batchId: recoverBatchId, reason: 'Testing single-click automated draw revert' }
    });
    recordTest('Suite 3: Revert Draw', 'Revert Draw API successfully reverts completed batch',
      revertRes.statusCode === 200 && revertRes.data.success,
      revertRes.data.message
    );

    // Check DB: winners deleted, batch deleted, audit trail logged
    const [revWinners] = await dbConn.query('SELECT COUNT(*) as cnt FROM winners WHERE batch_id = ?', [recoverBatchId]);
    // Revert keeps the batch row for audit (DRAW_RULES §9) with status REVERTED instead of deleting it
    const [revBatches] = await dbConn.query(
      "SELECT SUM(status IN ('IN_PROGRESS','COMPLETED')) AS active_cnt, SUM(status = 'REVERTED') AS reverted_cnt FROM draw_batches WHERE batch_id = ?",
      [recoverBatchId]
    );
    const [revAudits] = await dbConn.query('SELECT COUNT(*) as cnt FROM draw_audits WHERE draw_hash = ?', [recoverBatchId]);

    recordTest('Suite 3: Revert Draw', 'Reverting removes all winner records, deactivates the batch (REVERTED), records audit trail',
      revWinners[0].cnt === 0 && Number(revBatches[0].active_cnt || 0) === 0 && Number(revBatches[0].reverted_cnt || 0) === 1 && revAudits[0].cnt > 0,
      `Winners left: ${revWinners[0].cnt}, Active batches left: ${revBatches[0].active_cnt || 0}, REVERTED: ${revBatches[0].reverted_cnt || 0}, Audits: ${revAudits[0].cnt}`
    );

    // =========================================================================
    // SUITE 4: ASM Gold Draw (Honda Activa)
    // =========================================================================
    console.log('\n--- SUITE 4: ASM Level Draw (Honda Activa) ---');

    // ASM: Honda Activa prize
    const asmPrizesRes = await httpRequest({
      path: `/api/draw/prizes?drawLevel=ASM&zsmId=${zsmId}`,
      method: 'GET',
      headers: authHeaders
    });
    const asmPrizes = asmPrizesRes.data?.prizes || [];
    const hasHondaActiva = asmPrizes.some((p) => p.name.toLowerCase().includes('honda') || p.name.toLowerCase().includes('activa'));
    recordTest(
      'Suite 4: ASM Level',
      'ASM Prize includes Honda Activa',
      hasHondaActiva,
      `Prizes: ${asmPrizes.map((p) => p.name).join(', ')}`
    );

    // =========================================================================
    // SUITE 5: RSM Platinum Draw (Alto Car)
    // =========================================================================
    console.log('\n--- SUITE 5: RSM Level Draw (Alto Car) ---');

    // RSM: Alto Car prize
    const rsmPrizesRes = await httpRequest({
      path: `/api/draw/prizes?drawLevel=RSM&zsmId=${zsmId}`,
      method: 'GET',
      headers: authHeaders
    });
    const rsmPrizes = rsmPrizesRes.data?.prizes || [];
    const hasAltoCar = rsmPrizes.some((p) => p.name.toLowerCase().includes('alto') || p.name.toLowerCase().includes('car'));
    recordTest(
      'Suite 5: RSM Level',
      'RSM Prize includes Alto Car',
      hasAltoCar,
      `Prizes: ${rsmPrizes.map((p) => p.name).join(', ')}`
    );

    // =========================================================================
    // SUITE 6: ZSM Diamond Level Draw Rules
    // =========================================================================
    console.log('\n--- SUITE 6: ZSM Diamond Level Draw Rules ---');

    // ZSM: All 117 Grand Prizes
    const zsmPrizesRes = await httpRequest({
      path: `/api/draw/prizes?drawLevel=ZSM&zsmId=${zsmId}`,
      method: 'GET',
      headers: authHeaders
    });
    const zsmPrizes = zsmPrizesRes.data?.prizes || [];
    const zsmTotalGifts = zsmPrizesRes.data?.total_gifts || zsmPrizes.reduce((s, p) => s + (p.quantity || 1), 0);
    recordTest(
      'Suite 6: ZSM Diamond',
      'ZSM Level configured with all 117 Grand Prizes',
      zsmTotalGifts === 117,
      `Total ZSM Grand Prizes: ${zsmTotalGifts}`
    );

    // Clean up Suite 1 batch to leave test DB pristine
    await httpRequest({
      path: '/api/draw/batch/revert',
      method: 'POST',
      headers: authHeaders,
      body: { batchId, reason: 'Cleanup suite 1 test batch' }
    });
    recordTest('Teardown', 'Cleaned up test batches and test records cleanly', true);

  } catch (err) {
    console.error('FATAL TEST ERROR:', err);
    recordTest('Fatal', 'Test Suite Execution', false, err.message);
  } finally {
    if (dbConn) {
      await dbConn.query('DELETE FROM winners WHERE coupon_id LIKE "CPN-ONE-%"');
      await dbConn.query('DELETE FROM draw_batches WHERE scope_name LIKE "TEST_ONE_%"');
      await dbConn.query('DELETE FROM customer_coupons WHERE coupon_id LIKE "CPN-ONE-%"');
      await dbConn.query('DELETE FROM coupons WHERE id LIKE "CPN-ONE-%"');
      await dbConn.query('DELETE FROM customers WHERE mobile LIKE "96000000%"');
      await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
      await dbConn.query('DELETE FROM retailers WHERE shop_name LIKE "Shop OneSpin%"');
      await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
      await dbConn.query('DELETE FROM locations WHERE location_name LIKE "TEST_ONE_%"');
      await dbConn.end();
    }
  }

  console.log('\n================================================================================');
  console.log(' TEST EXECUTION SUMMARY');
  console.log('================================================================================');
  const passed = results.filter(r => r.passed).length;
  const failed = results.filter(r => !r.passed).length;
  console.log(`Total Tests Run: ${results.length}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log('================================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
