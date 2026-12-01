const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
const http = require('http');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';
const PORT = process.env.PORT || 5002;

function httpRequest(options, body = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function runTestSuite() {
  console.log('========================================================================');
  console.log('🧪 TEST SUITE: Previous Draw Winners History Verification');
  console.log('========================================================================\n');

  const pool = mysql.createPool(process.env.DATABASE_URL);
  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✅ [PASS] ${message}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${message}`);
      failed++;
    }
  }

  const adminToken = jwt.sign({ id: 1, role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });

  try {
    // -------------------------------------------------------------------------
    // 1. DATABASE COMPLETED DRAWS QUERY AND FIELDS
    // -------------------------------------------------------------------------
    console.log('--- Step 1: Database Completed Batches & Prize Aggregations ---');
    const [completedBatches] = await pool.query(
      `SELECT batch_id, draw_level, scope_name, status, total_winners_count, completed_at 
       FROM draw_batches 
       WHERE status = 'COMPLETED' 
       ORDER BY completed_at DESC, id DESC 
       LIMIT 10`
    );
    assert(completedBatches.length > 0, `Database has completed lucky draw batches (found ${completedBatches.length})`);
    
    // -------------------------------------------------------------------------
    // 2. BACKEND API: GET /api/draw/history?status=COMPLETED
    // -------------------------------------------------------------------------
    console.log('\n--- Step 2: GET /api/draw/history (Status=COMPLETED, Prize Summaries, is_latest) ---');
    const historyRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/draw/history?status=COMPLETED&limit=20',
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` }
    });

    assert(historyRes.status === 200, `GET /api/draw/history?status=COMPLETED returned 200 (got ${historyRes.status})`);
    assert(historyRes.body && historyRes.body.success === true, 'Response success is true');
    assert(Array.isArray(historyRes.body?.history), 'History is an array');

    const historyItems = historyRes.body.history;
    assert(historyItems.length > 0, `Returned ${historyItems.length} completed draw history records`);

    // Verify all returned items have status = COMPLETED
    const allCompleted = historyItems.every(b => b.status === 'COMPLETED');
    assert(allCompleted, 'All returned batches have status === "COMPLETED"');

    // Verify latest draw distinction
    const latestItem = historyItems[0];
    assert(latestItem && latestItem.is_latest === true, 'First completed batch is marked with is_latest === true');
    if (historyItems.length > 1) {
      const olderItems = historyItems.slice(1);
      const noneAreLatest = olderItems.every(b => b.is_latest === false);
      assert(noneAreLatest, 'All older completed batches have is_latest === false');
    }

    // Verify prize_summary is present on batches with winners
    const batchWithPrizes = historyItems.find(b => b.prize_summary && b.prize_summary.length > 0);
    assert(Boolean(batchWithPrizes), `Prize summary populated: "${batchWithPrizes?.prize_summary?.slice(0, 60)}..."`);

    // -------------------------------------------------------------------------
    // 3. FILTERING & SEARCH IN HISTORY API
    // -------------------------------------------------------------------------
    console.log('\n--- Step 3: Draw History Search and Filtering ---');
    if (batchWithPrizes) {
      const searchTerm = batchWithPrizes.scope_name.slice(0, 4);
      const searchRes = await httpRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: `/api/draw/history?status=COMPLETED&search=${encodeURIComponent(searchTerm)}`,
        method: 'GET',
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      assert(searchRes.status === 200, 'Search by scope_name returns 200');
      assert(Array.isArray(searchRes.body?.history), 'Search result is an array');
      const foundMatch = searchRes.body?.history?.some(b => b.batch_id === batchWithPrizes.batch_id);
      assert(foundMatch, `Search for "${searchTerm}" returned the expected batch "${batchWithPrizes.batch_id}"`);
    }

    // -------------------------------------------------------------------------
    // 4. DRAW ISOLATION & NO CROSS-CONTAMINATION BETWEEN HISTORICAL DRAWS
    // -------------------------------------------------------------------------
    console.log('\n--- Step 4: Strict Winner Record Isolation Between Multiple Batches ---');
    const [batchesWithWinners] = await pool.query(`
      SELECT b.batch_id, COUNT(w.id) as w_count
      FROM draw_batches b
      JOIN winners w ON w.batch_id = b.batch_id
      WHERE b.status = 'COMPLETED'
      GROUP BY b.batch_id
      HAVING w_count > 0
      LIMIT 2
    `);

    if (batchesWithWinners.length >= 2) {
      const batchA = batchesWithWinners[0].batch_id;
      const batchB = batchesWithWinners[1].batch_id;

      const resA = await httpRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: `/api/draw/batch/winners?batchId=${encodeURIComponent(batchA)}`,
        method: 'GET',
        headers: { Authorization: `Bearer ${adminToken}` }
      });

      const resB = await httpRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: `/api/draw/batch/winners?batchId=${encodeURIComponent(batchB)}`,
        method: 'GET',
        headers: { Authorization: `Bearer ${adminToken}` }
      });

      assert(resA.status === 200 && resA.body?.success === true, `Loaded winners for Batch A (${batchA})`);
      assert(resB.status === 200 && resB.body?.success === true, `Loaded winners for Batch B (${batchB})`);

      const winnersA = resA.body?.winners || [];
      const winnersB = resB.body?.winners || [];

      // Verify each batch only returns its own winners
      const aOnlyMatchesA = winnersA.every(w => w.batch_id === batchA);
      const bOnlyMatchesB = winnersB.every(w => w.batch_id === batchB);
      assert(aOnlyMatchesA, `All ${winnersA.length} winners in Batch A have batch_id = "${batchA}"`);
      assert(bOnlyMatchesB, `All ${winnersB.length} winners in Batch B have batch_id = "${batchB}"`);

      // Verify no winner IDs intersect
      const idsA = new Set(winnersA.map(w => w.id));
      const hasIntersection = winnersB.some(w => idsA.has(w.id));
      assert(!hasIntersection, 'Zero overlap or cross-contamination of winner records between Batch A and Batch B');

      // Verify winner loan numbers and fields
      const sampleWinnerA = winnersA[0];
      assert(sampleWinnerA && typeof sampleWinnerA.customer_name === 'string', 'Winner has customer_name');
      assert(sampleWinnerA && sampleWinnerA.loan_number !== undefined, 'Winner has loan_number field');
      assert(sampleWinnerA && typeof sampleWinnerA.prize_name === 'string', 'Winner has prize_name');
      assert(sampleWinnerA && typeof sampleWinnerA.location_name === 'string', 'Winner has location_name');
    } else {
      console.log('  ⚠️ Fewer than 2 distinct batches with winners; skipping cross-batch intersection test.');
    }

    // -------------------------------------------------------------------------
    // 5. SECURITY & ERROR HANDLING
    // -------------------------------------------------------------------------
    console.log('\n--- Step 5: Security, Unauthorized Access & Missing Data Handling ---');
    // Missing batchId
    const missingIdRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/draw/batch/winners',
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert(missingIdRes.status === 400, `GET /api/draw/batch/winners without batchId returns 400 (got ${missingIdRes.status})`);

    // Non-existent batchId
    const nonExistentRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/draw/batch/winners?batchId=NON_EXISTENT_BATCH_ID_99999',
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert(nonExistentRes.status === 200 && Array.isArray(nonExistentRes.body?.winners) && nonExistentRes.body.winners.length === 0,
      'Non-existent batchId returns empty winners array gracefully');

    // Unauthorized without token
    const unauthRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/draw/history?status=COMPLETED',
      method: 'GET'
    });
    assert(unauthRes.status === 401, `Request without authorization header returns 401 (got ${unauthRes.status})`);

    // -------------------------------------------------------------------------
    // 6. UI COMPONENT PROP CONTRACTS & NAVIGATION CHECKS
    // -------------------------------------------------------------------------
    console.log('\n--- Step 6: Frontend Component Contract Verification ---');
    const postDrawFile = fs.readFileSync(
      path.join(__dirname, '..', 'src', 'components', 'draw', 'PostDrawWinnersAnnouncement.tsx'),
      'utf8'
    );
    assert(postDrawFile.includes('onOpenHistory?: () => void;'), 'PostDrawWinnersAnnouncement accepts onOpenHistory prop');
    assert(postDrawFile.includes('isHistoricalView?: boolean;'), 'PostDrawWinnersAnnouncement accepts isHistoricalView prop');
    assert(postDrawFile.includes('onBackToHistory?: () => void;'), 'PostDrawWinnersAnnouncement accepts onBackToHistory prop');
    assert(postDrawFile.includes('completedAt?: string;'), 'PostDrawWinnersAnnouncement accepts completedAt prop');
    assert(postDrawFile.includes('isLatestCompleted?: boolean;'), 'PostDrawWinnersAnnouncement accepts isLatestCompleted prop');
    assert(postDrawFile.includes('Back to Draw History'), 'PostDrawWinnersAnnouncement renders "Back to Draw History" button in historical view');
    assert(postDrawFile.includes('Previous Draws'), 'PostDrawWinnersAnnouncement renders "Previous Draws" button');

    const adminDrawsFile = fs.readFileSync(
      path.join(__dirname, '..', 'src', 'pages', 'admin', 'AdminDrawsDashboard.tsx'),
      'utf8'
    );
    assert(adminDrawsFile.includes('historyModalOpen'), 'AdminDrawsDashboard manages historyModalOpen state');
    assert(adminDrawsFile.includes('fetchCompletedHistory'), 'AdminDrawsDashboard defines fetchCompletedHistory');
    assert(adminDrawsFile.includes('handleSelectHistoricalDraw'), 'AdminDrawsDashboard defines handleSelectHistoricalDraw');
    assert(adminDrawsFile.includes('Previous Draw Winners History'), 'AdminDrawsDashboard includes Previous Draw Winners History modal');
    assert(adminDrawsFile.includes('LATEST COMPLETED DRAW'), 'AdminDrawsDashboard displays LATEST COMPLETED DRAW indicator');

    const liveScreenFile = fs.readFileSync(
      path.join(__dirname, '..', 'src', 'pages', 'LiveScreen.tsx'),
      'utf8'
    );
    assert(liveScreenFile.includes('Previous Draws'), 'LiveScreen includes Previous Draws navigation option');

    // -------------------------------------------------------------------------
    // SUMMARY
    // -------------------------------------------------------------------------
    console.log('\n========================================================================');
    console.log(`📊 TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('========================================================================\n');

    await pool.end();
    if (failed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('Test execution failed with error:', err);
    await pool.end();
    process.exit(1);
  }
}

runTestSuite();
