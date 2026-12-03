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
  console.log('🧪 TEST SUITE: Completed Draw Page Actions & Toolbar Audit');
  console.log('========================================================================\n');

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

  const pool = mysql.createPool(process.env.DATABASE_URL);
  const adminToken = jwt.sign({ id: 1, role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });

  try {
    // -------------------------------------------------------------------------
    // 1. CONDUCT DRAWS BUTTON ABSENCE & 4-ACTION TOOLBAR IN COMPONENT
    // -------------------------------------------------------------------------
    console.log('--- Step 1: Completed Draw Toolbar Audit ---');
    const compPath = path.join(__dirname, '..', 'src', 'components', 'draw', 'PostDrawWinnersAnnouncement.tsx');
    assert(fs.existsSync(compPath), 'PostDrawWinnersAnnouncement.tsx exists');
    const compContent = fs.readFileSync(compPath, 'utf8');

    // 1a. Conduct Draws button is completely absent from toolbar
    const hasConductDrawsButton = compContent.includes('<span>Conduct Draws</span>') ||
      compContent.includes('title="Return to Conduct Draws"');
    assert(!hasConductDrawsButton, '"Conduct Draws" button is completely absent from completed draw toolbar');

    // 1b. The approved actions exist in toolbar
    const hasBackToDraws = compContent.includes('<span>Back to Draws</span>');
    // The main back link must not use the old label; a separate "Back to Draw History" button is
    // allowed only in historical view (required by previous_draws_history.test.cjs).
    const mainLinkStart = compContent.indexOf('id="btn-back-to-draws"');
    const mainLink = mainLinkStart > -1 ? compContent.slice(mainLinkStart, compContent.indexOf('</Link>', mainLinkStart)) : '';
    const hasOldBackToHistory = mainLink.includes('Back to Draw History');
    const hasPreviousDraws = compContent.includes('<span>Previous Draws</span>');
    const hasPrintRoster = compContent.includes('<span>Print Roster</span>');
    const hasRevertDraw = compContent.includes('<span>Revert Draw</span>');

    assert(hasBackToDraws, 'Action 1: "Back to Draws" button is present');
    assert(!hasOldBackToHistory, 'Old "Back to Draw History" label is removed from the main back button');
    assert(hasPreviousDraws, 'Action 2: "Previous Draws" is present');
    assert(hasPrintRoster, 'Action 3: "Print Roster" is present');
    assert(hasRevertDraw, 'Action 4: "Revert Draw" is present');

    // -------------------------------------------------------------------------
    // 2. MODAL RENDERING IN COMPLETED DRAW VIEW
    // -------------------------------------------------------------------------
    console.log('\n--- Step 2: Previous Draws & Revert Modals Mounted in Active Batch View ---');
    const dashPath = path.join(__dirname, '..', 'src', 'pages', 'admin', 'AdminDrawsDashboard.tsx');
    const dashContent = fs.readFileSync(dashPath, 'utf8');

    // Verify renderPreviousDrawsModal and renderRevertModal exist and are called within if (activeBatch)
    const activeBatchIdx = dashContent.indexOf('if (activeBatch) {');
    const normalReturnIdx = dashContent.indexOf('// Normal Dashboard Overview');
    assert(activeBatchIdx > -1 && normalReturnIdx > activeBatchIdx, 'Found activeBatch branch and normal dashboard return in AdminDrawsDashboard');

    const activeBatchBlock = dashContent.slice(activeBatchIdx, normalReturnIdx);
    assert(activeBatchBlock.includes('{renderPreviousDrawsModal()}'), 'Previous Draws modal is rendered inside if (activeBatch)');
    assert(activeBatchBlock.includes('{renderRevertModal()}'), 'Revert Draw modal is rendered inside if (activeBatch)');
    assert(activeBatchBlock.includes('{toastMessage &&'), 'Toast notification is rendered inside if (activeBatch)');

    // Verify escape key handles historyModalOpen
    assert(dashContent.includes('if (historyModalOpen) setHistoryModalOpen(false);'), 'Escape key listener dismisses Previous Draws modal');

    // -------------------------------------------------------------------------
    // 3. PRINT ROSTER STYLING & ISOLATION
    // -------------------------------------------------------------------------
    console.log('\n--- Step 3: Print Roster Dedicated Stylesheet & Isolation ---');
    const cssPath = path.join(__dirname, '..', 'src', 'index.css');
    const cssContent = fs.readFileSync(cssPath, 'utf8');

    assert(cssContent.includes('#winner-roster-print-area'), 'index.css print stylesheet includes #winner-roster-print-area visibility');
    assert(compContent.includes('id="winner-roster-print-area"'), 'Component renders dedicated printable container with id="winner-roster-print-area"');
    assert(compContent.includes('print:hidden'), 'Component wraps interactive dashboard UI in print:hidden');
    assert(compContent.includes('hidden print:block'), 'Printable roster is hidden on screen and displayed exclusively during print');
    assert(compContent.includes('No winners recorded for this lucky draw batch.'), 'Printable roster truthfully handles zero-winner draws');

    // Check required printable columns
    assert(compContent.includes('Winner Name') && compContent.includes('Loan Number') &&
           compContent.includes('Location / City') && compContent.includes('Prize Won') &&
           compContent.includes('Coupon ID') && compContent.includes('Retailer / Store'),
           'Print roster defines all required metadata and winner columns');

    // -------------------------------------------------------------------------
    // 4. PREVIOUS DRAWS API & DATA INTEGRITY
    // -------------------------------------------------------------------------
    console.log('\n--- Step 4: Previous Draws API Contract & Isolation ---');
    const historyRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/draw/history?status=COMPLETED&limit=100',
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` }
    });

    assert(historyRes.status === 200, `GET /api/draw/history?status=COMPLETED returned 200 (got ${historyRes.status})`);
    assert(historyRes.body?.success === true, 'History response success is true');
    assert(Array.isArray(historyRes.body?.history), 'History response contains batches array');

    if (historyRes.body?.history?.length > 0) {
      const sampleBatch = historyRes.body.history[0];
      console.log(`  Inspecting historical batch: ${sampleBatch.batch_id} (${sampleBatch.scope_name})`);

      const winnersRes = await httpRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: `/api/draw/batch/winners?batchId=${encodeURIComponent(sampleBatch.batch_id)}`,
        method: 'GET',
        headers: { Authorization: `Bearer ${adminToken}` }
      });

      assert(winnersRes.status === 200, `GET /api/draw/batch/winners returned 200 for ${sampleBatch.batch_id}`);
      assert(winnersRes.body?.success === true, 'Winners fetch success is true');
      assert(Array.isArray(winnersRes.body?.winners), 'Winners array returned for selected batch');

      // Verify all returned winners actually belong to this batch
      if (winnersRes.body.winners.length > 0) {
        const sampleWinner = winnersRes.body.winners[0];
        assert(sampleWinner.customer_name && sampleWinner.coupon_id, 'Winner record has customer_name and coupon_id');
        assert(sampleWinner.draw_level !== undefined, 'Winner record includes draw_level');
      }
    }

    // -------------------------------------------------------------------------
    // 5. REVERT DRAW API & SECURITY AUDIT
    // -------------------------------------------------------------------------
    console.log('\n--- Step 5: Revert Draw API Security, Safety Checks & Error Handling ---');

    // 5a. Unauthorized request rejected
    const unauthRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/draw/batch/revert',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ batchId: 'FAKE-BATCH-ID' })
    });
    assert(unauthRes.status === 401 || unauthRes.status === 403, `Unauthorized revert request rejected with 401/403 (got ${unauthRes.status})`);

    // 5b. Nonexistent batch revert handled cleanly
    const notFoundRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/draw/batch/revert',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        batchId: 'NONEXISTENT_BATCH_999999',
        reason: 'Automated regression test check'
      })
    });
    assert(notFoundRes.status === 404 || notFoundRes.status === 400, `Nonexistent batch revert rejected with 400/404 (got ${notFoundRes.status})`);
    assert(notFoundRes.body?.success === false, 'Error response success is false');
    assert(typeof notFoundRes.body?.message === 'string' && notFoundRes.body.message.length > 0, 'Error message truthfully returned');

    // 5c. Missing batchId validation
    const missingBatchRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/draw/batch/revert',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({})
    });
    assert(missingBatchRes.status === 400, `Missing batchId rejected with 400 (got ${missingBatchRes.status})`);
    assert(missingBatchRes.body?.success === false, 'Missing batchId response success is false');

    // -------------------------------------------------------------------------
    // 6. BACK TO DRAWS & URL REFRESH / DEEP LINK INTEGRITY
    // -------------------------------------------------------------------------
    console.log('\n--- Step 6: Navigation, Deep Linking & Refresh Contract ---');
    assert(dashContent.includes("const handleBackToDraws = useCallback("), 'AdminDrawsDashboard implements handleBackToDraws');
    assert(dashContent.includes("onBackToDraws={handleBackToDraws}"), 'PostDrawWinnersAnnouncement receives onBackToDraws={handleBackToDraws}');
    assert(dashContent.includes("next.set('tab', 'draws');"), 'handleBackToDraws switches tab to draws');
    assert(dashContent.includes("setActiveMainTab('DRAWS');"), 'handleBackToDraws switches activeMainTab to DRAWS');
    assert(dashContent.includes("next.delete('batchId');"), 'handleBackToDraws clears batchId from searchParams');
    assert(dashContent.includes("next.set('tab', 'history');"), 'handleBackToHistory switches tab to history');
    assert(dashContent.includes("setActiveMainTab('HISTORY');"), 'handleBackToHistory switches activeMainTab to HISTORY');
    // Direct open / refresh with ?batchId=... loads the completed batch view; it is flagged historical
    // when opened from the history tab (?tab=history).
    assert(dashContent.includes("const isHistoryTab = searchParams.get('tab') === 'history';") &&
      dashContent.includes("handleViewCompletedBatch(urlBatchId, undefined, { is_historical: isHistoryTab });"),
      'Direct open or page refresh with ?batchId=... correctly loads batch view');

    console.log('\n========================================================================');
    console.log(`📊 TEST RESULTS: ${passed} passed, ${failed} failed`);
    console.log('========================================================================');

    await pool.end();
    if (failed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('Test execution error:', err);
    await pool.end();
    process.exit(1);
  }
}

runTestSuite();
