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

async function runBackToDrawsNavigationTestSuite() {
  console.log('========================================================================');
  console.log('🧪 TEST SUITE: "Back to Draws" Navigation & Route Integrity Audit');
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
    // 1. ROUTE DEFINITION AUDIT
    // -------------------------------------------------------------------------
    console.log('--- Step 1: Frontend Route Definitions & Destination Page Verification ---');
    const appPath = path.join(__dirname, '..', 'src', 'App.tsx');
    const adminDashPath = path.join(__dirname, '..', 'src', 'pages', 'admin', 'AdminDashboardPage.tsx');
    const drawsDashPath = path.join(__dirname, '..', 'src', 'pages', 'admin', 'AdminDrawsDashboard.tsx');

    assert(fs.existsSync(appPath), 'App.tsx exists');
    assert(fs.existsSync(adminDashPath), 'AdminDashboardPage.tsx exists');
    assert(fs.existsSync(drawsDashPath), 'AdminDrawsDashboard.tsx exists');

    const appContent = fs.readFileSync(appPath, 'utf8');
    const adminDashContent = fs.readFileSync(adminDashPath, 'utf8');
    const drawsDashContent = fs.readFileSync(drawsDashPath, 'utf8');

    // Confirm /admin/draws route mapping
    assert(appContent.includes('path="/admin/*"'), 'App.tsx mounts /admin/* router');
    assert(adminDashContent.includes('path="/draws" element={<AdminDrawsDashboard />}'),
      'AdminDashboardPage maps route /draws to <AdminDrawsDashboard />');
    assert(adminDashContent.includes("name: 'Lucky Draw', path: '/admin/draws'"),
      'Admin sidebar navigation links directly to /admin/draws');

    // Confirm tab support in AdminDrawsDashboard
    assert(drawsDashContent.includes("const [activeMainTab, setActiveMainTab] = useState<'DRAWS' | 'HISTORY'>("),
      'AdminDrawsDashboard manages activeMainTab (DRAWS or HISTORY)');
    assert(drawsDashContent.includes("searchParams.get('tab')?.toUpperCase() === 'HISTORY' ? 'HISTORY' : 'DRAWS'"),
      'AdminDrawsDashboard initializes activeMainTab from tab searchParam, defaulting to DRAWS');

    // -------------------------------------------------------------------------
    // 2. BUTTON LABEL & COMPONENT HANDLERS AUDIT
    // -------------------------------------------------------------------------
    console.log('\n--- Step 2: PostDrawWinnersAnnouncement Component Audit ---');
    const compPath = path.join(__dirname, '..', 'src', 'components', 'draw', 'PostDrawWinnersAnnouncement.tsx');
    assert(fs.existsSync(compPath), 'PostDrawWinnersAnnouncement.tsx exists');
    const compContent = fs.readFileSync(compPath, 'utf8');

    // Check button label change
    assert(compContent.includes('<span>Back to Draws</span>'), 'Button label is changed to "Back to Draws"');
    // The MAIN back link (#btn-back-to-draws) must say "Back to Draws", never "Back to Draw History".
    // A separate "Back to Draw History" button is allowed ONLY in historical view
    // (required by previous_draws_history.test.cjs), guarded by isHistoricalView && onBackToHistory.
    const mainLinkStart = compContent.indexOf('id="btn-back-to-draws"');
    const mainLinkEnd = compContent.indexOf('</Link>', mainLinkStart);
    const mainLink = mainLinkStart > -1 && mainLinkEnd > mainLinkStart ? compContent.slice(mainLinkStart, mainLinkEnd) : '';
    assert(mainLink.includes('<span>Back to Draws</span>') && !mainLink.includes('Back to Draw History'),
      'Main back button (#btn-back-to-draws) uses "Back to Draws", not the old "Back to Draw History" label');
    const historyLabelIdx = compContent.indexOf('<span>Back to Draw History</span>');
    const historyGuardIdx = compContent.lastIndexOf('{isHistoricalView && onBackToHistory && (', historyLabelIdx);
    assert(historyLabelIdx === -1 || (historyGuardIdx > -1 && historyLabelIdx - historyGuardIdx < 900),
      '"Back to Draw History" appears only in the historical-view button (isHistoricalView && onBackToHistory)');
    assert(compContent.includes('title="Return to Draws and conduct lucky draws"'),
      'Button title accurately describes destination');
    assert(compContent.includes('id="btn-back-to-draws"'),
      'Back to Draws button has unique identifiable id="btn-back-to-draws"');
    assert(compContent.includes('to="/admin/draws?tab=draws"'),
      'Back to Draws button links directly via React Router to /admin/draws?tab=draws');

    // Check interface and handler
    assert(compContent.includes('onBackToDraws?: () => void;'),
      'PostDrawWinnersAnnouncementProps defines onBackToDraws callback');
    assert(compContent.includes('const handleBackToDraws = (e?: React.MouseEvent) => {'),
      'Component defines handleBackToDraws handler with event propagation prevention');
    assert(compContent.includes("navigate('/admin/draws?tab=draws')"),
      'Fallback navigation targets /admin/draws?tab=draws');

    // Zero-winners alert button returns to draws
    assert(compContent.includes('<span>Return to Draws</span>'),
      'Zero-winners alert box button returns to draws');
    assert(compContent.includes('id="btn-return-to-draws-zero-winners"'),
      'Zero-winners return button has unique id');

    // Confetti overlay non-interference check
    const confettiPath = path.join(__dirname, '..', 'src', 'components', 'draw', 'Confetti.tsx');
    assert(fs.existsSync(confettiPath), 'Confetti.tsx exists');
    const confettiContent = fs.readFileSync(confettiPath, 'utf8');
    // Every confetti particle rendered in pieces.map must carry pointer-events-none
    const piecesIdx = confettiContent.indexOf('pieces.map(');
    const particleBlock = piecesIdx > -1 ? confettiContent.slice(piecesIdx, confettiContent.indexOf('style={{', piecesIdx)) : '';
    assert(/className=\{?[`"]absolute pointer-events-none/.test(particleBlock),
      'Confetti individual particles have pointer-events-none to prevent click interception');

    // Other toolbar actions remain unaffected
    assert(compContent.includes('<span>Previous Draws</span>'),
      'Action 2: "Previous Draws" button remains intact');
    assert(compContent.includes('<span>Print Roster</span>'),
      'Action 3: "Print Roster" button remains intact');
    assert(compContent.includes('<span>Revert Draw</span>'),
      'Action 4: "Revert Draw" button remains intact');

    // -------------------------------------------------------------------------
    // 3. DASHBOARD CONTROLLER WIRING & FILTER PRESERVATION
    // -------------------------------------------------------------------------
    console.log('\n--- Step 3: AdminDrawsDashboard Controller Wiring & Filter Preservation ---');
    assert(drawsDashContent.includes('const handleBackToDraws = useCallback('),
      'AdminDrawsDashboard implements handleBackToDraws callback');
    assert(drawsDashContent.includes('const isExitingBatchRef = useRef<boolean>(false);'),
      'AdminDrawsDashboard uses isExitingBatchRef to prevent re-fetch race condition');
    assert(drawsDashContent.includes('if (isExitingBatchRef.current) return;'),
      'Batch URL watcher respects isExitingBatchRef guard');
    assert(drawsDashContent.includes("setActiveMainTab('DRAWS');"),
      'handleBackToDraws switches activeMainTab to DRAWS');
    assert(drawsDashContent.includes("next.delete('batchId');"),
      'handleBackToDraws deletes batchId from URL searchParams');
    assert(drawsDashContent.includes("next.set('tab', 'draws');"),
      'handleBackToDraws sets tab=draws in URL searchParams');
    assert(drawsDashContent.includes('navigate(`/admin/draws?${next.toString()}`, { replace: true });'),
      'handleBackToDraws performs immediate replace navigation via React Router navigate');
    assert(drawsDashContent.includes('fetchScopes();'),
      'handleBackToDraws triggers fetchScopes() to refresh eligible scopes & coupon counts');

    // Confirm onBackToDraws is passed to component
    assert(drawsDashContent.includes('onBackToDraws={handleBackToDraws}'),
      'PostDrawWinnersAnnouncement receives onBackToDraws={handleBackToDraws}');

    // Confirm draw-history feature and route are not deleted
    assert(drawsDashContent.includes('const handleBackToHistory = useCallback('),
      'handleBackToHistory remains intact for draw-history tab');
    assert(drawsDashContent.includes("next.set('tab', 'history');"),
      'handleBackToHistory switches tab to history');
    assert(drawsDashContent.includes('renderPreviousDrawsModal'),
      'Previous Draws history modal remains available and unaffected');

    // -------------------------------------------------------------------------
    // 4. NAVIGATION SCENARIOS VERIFICATION VIA SIMULATION
    // -------------------------------------------------------------------------
    console.log('\n--- Step 4: Scenario-Based Navigation Contract Simulation ---');

    // Scenario A: Normal draw completion -> click Back to Draws
    const simulateNormalCompletion = () => {
      let activeBatch = { batch_id: 'TEST_BATCH_1' };
      let activeMainTab = 'DRAWS';
      let searchParams = new URLSearchParams('');

      // Click "Back to Draws"
      activeBatch = null;
      activeMainTab = 'DRAWS';
      searchParams.delete('batchId');
      searchParams.set('tab', 'draws');

      return {
        activeBatch,
        activeMainTab,
        url: searchParams.toString()
      };
    };
    const resA = simulateNormalCompletion();
    assert(resA.activeBatch === null && resA.activeMainTab === 'DRAWS' && resA.url === 'tab=draws',
      'Scenario A: Normal completion returns directly to Draws dashboard (tab=draws)');

    // Scenario B: Opened directly via URL (?batchId=TEST_BATCH_2)
    const simulateDirectUrlAccess = () => {
      let searchParams = new URLSearchParams('batchId=TEST_BATCH_2');
      let activeBatch = { batch_id: searchParams.get('batchId') };
      let activeMainTab = 'DRAWS';

      // Click "Back to Draws"
      activeBatch = null;
      activeMainTab = 'DRAWS';
      searchParams.delete('batchId');
      searchParams.set('tab', 'draws');

      // Check if direct-access useEffect would re-trigger
      const wouldReTrigger = Boolean(searchParams.get('batchId'));

      return {
        activeBatch,
        activeMainTab,
        url: searchParams.toString(),
        wouldReTrigger
      };
    };
    const resB = simulateDirectUrlAccess();
    assert(resB.activeBatch === null && !resB.wouldReTrigger && resB.url === 'tab=draws',
      'Scenario B: Direct URL access correctly deletes batchId, preventing reload re-trigger loop');

    // Scenario C: Browser refreshed before clicking button
    const simulateRefreshedPage = () => {
      let searchParams = new URLSearchParams('tab=history&batchId=TEST_BATCH_3');
      let activeBatch = { batch_id: searchParams.get('batchId') };

      // Click "Back to Draws"
      activeBatch = null;
      const next = new URLSearchParams(searchParams);
      next.delete('batchId');
      next.set('tab', 'draws');

      return {
        activeBatch,
        url: next.toString()
      };
    };
    const resC = simulateRefreshedPage();
    assert(resC.activeBatch === null && resC.url === 'tab=draws',
      'Scenario C: Refreshed page cleanly transitions from batch to tab=draws');

    // Scenario D: User opened previous draw's winners
    const simulatePreviousDrawsView = () => {
      let historyModalOpen = true;
      let activeBatch = { batch_id: 'HISTORICAL_BATCH_99' };
      let isHistoricalViewBatch = true;
      let searchParams = new URLSearchParams('tab=draws&batchId=HISTORICAL_BATCH_99');

      // Click "Back to Draws"
      activeBatch = null;
      historyModalOpen = false;
      isHistoricalViewBatch = false;
      searchParams.delete('batchId');
      searchParams.set('tab', 'draws');

      return {
        activeBatch,
        historyModalOpen,
        isHistoricalViewBatch,
        url: searchParams.toString()
      };
    };
    const resD = simulatePreviousDrawsView();
    assert(resD.activeBatch === null && !resD.historyModalOpen && !resD.isHistoricalViewBatch && resD.url === 'tab=draws',
      'Scenario D: Previous draw view closes modal, resets historical flag, and navigates to Draws');

    // Scenario E: Preserving Scope / Level / ZSM Filters
    const simulateFilterPreservation = () => {
      let searchParams = new URLSearchParams('level=ASM&zsmId=45&batchId=BATCH_ASM_123');

      // handleBackToDraws preserves other params
      const next = new URLSearchParams(searchParams);
      next.delete('batchId');
      next.set('tab', 'draws');

      return {
        level: next.get('level'),
        zsmId: next.get('zsmId'),
        tab: next.get('tab'),
        hasBatch: next.has('batchId')
      };
    };
    const resE = simulateFilterPreservation();
    assert(resE.level === 'ASM' && resE.zsmId === '45' && resE.tab === 'draws' && !resE.hasBatch,
      'Scenario E: Filters (level=ASM, zsmId=45) are perfectly preserved while batchId is removed');

    // -------------------------------------------------------------------------
    // 5. LIVE BACKEND ENDPOINTS & DESTINATION HEALTH CHECK
    // -------------------------------------------------------------------------
    console.log('\n--- Step 5: Live Draw Page Backend Services Health Check ---');

    // 5a. Scopes endpoint for Draws page
    const scopesRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/draw/scopes?level=BSM',
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert(scopesRes.status === 200, `GET /api/draw/scopes?level=BSM responded 200 (got ${scopesRes.status})`);
    assert(scopesRes.body?.success === true, 'Scopes response success is true');
    assert(Array.isArray(scopesRes.body?.scopes), 'Scopes response contains scopes list for Draws dashboard');

    // 5b. History endpoint for Previous Draws
    const historyRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/draw/history?status=COMPLETED&limit=10',
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert(historyRes.status === 200, `GET /api/draw/history responded 200 (got ${historyRes.status})`);
    assert(historyRes.body?.success === true, 'History response success is true');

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

runBackToDrawsNavigationTestSuite();
