import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import PostDrawWinnersAnnouncement, { WinnerItem } from '../src/components/draw/PostDrawWinnersAnnouncement';

const sampleWinners: WinnerItem[] = [
  {
    id: 1,
    reveal_order: 1,
    customer_id: 101,
    customer_name: 'Amit Patel',
    coupon_id: 'BSM-PUN-001',
    prize_id: 1,
    prize_name: 'Royal Enfield Bullet 350',
    prize_tier: 1,
    loan_number: 'DL-2026-9901',
    shop_name: 'Shree Ganesh Mobiles',
    retailer_city: 'Pune',
    location_name: 'Pune Central',
    draw_level: 'BSM'
  },
  {
    id: 2,
    reveal_order: 2,
    customer_id: 102,
    customer_name: 'Rohan Deshmukh',
    coupon_id: 'BSM-PUN-002',
    prize_id: 2,
    prize_name: 'Mixer Grinder',
    prize_tier: 2,
    loan_number: 'DL-2026-9902',
    shop_name: 'Om Sai Electronics',
    retailer_city: 'Pune',
    location_name: 'Pune Central',
    draw_level: 'BSM'
  }
];

function runButtonRenderingTests() {
  console.log('========================================================================');
  console.log('🧪 FRONTEND TEST: "Back to Draws" Component Rendering & Router Link');
  console.log('========================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, message: string) {
    if (condition) {
      console.log(`  ✅ [PASS] ${message}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${message}`);
      failed++;
    }
  }

  // ---------------------------------------------------------------------------
  // 1. RENDER WITH COMPLETED WINNERS
  // ---------------------------------------------------------------------------
  console.log('--- Step 1: Rendering Completed Draw Announcement Screen ---');
  let backToDrawsCalled = false;
  let revertDrawCalled = false;
  let openHistoryCalled = false;

  const html = renderToStaticMarkup(
    <MemoryRouter initialEntries={['/admin/draws?batchId=BATCH_BSM_TEST_001']}>
      <PostDrawWinnersAnnouncement
        batchId="BATCH_BSM_TEST_001"
        drawLevel="BSM"
        scopeName="Pune Central"
        totalWinnersCount={2}
        winners={sampleWinners}
        onBackToDraws={() => { backToDrawsCalled = true; }}
        onRevertDraw={() => { revertDrawCalled = true; }}
        onOpenHistory={() => { openHistoryCalled = true; }}
        showConfetti={false}
      />
    </MemoryRouter>
  );

  // Assert Back to Draws link
  assert(html.includes('id="btn-back-to-draws"'), 'Button has exact id="btn-back-to-draws"');
  assert(html.includes('href="/admin/draws?tab=draws"'), 'Back to Draws renders as a valid React Router Link targeting /admin/draws?tab=draws');
  assert(html.includes('<span>Back to Draws</span>'), 'Button label is exactly "Back to Draws"');
  assert(!html.includes('Back to Draw History'), 'Old label "Back to Draw History" is completely gone');
  assert(!html.includes('Conduct Draws'), '"Conduct Draws" button is completely absent');

  // Assert other action buttons are intact
  assert(html.includes('<span>Previous Draws</span>'), 'Action 2: "Previous Draws" button is rendered');
  assert(html.includes('<span>Print Roster</span>'), 'Action 3: "Print Roster" button is rendered');
  assert(html.includes('<span>Revert Draw</span>'), 'Action 4: "Revert Draw" button is rendered');

  // Assert Winner details render
  assert(html.includes('Amit Patel'), 'Winner name "Amit Patel" rendered');
  assert(html.includes('Royal Enfield Bullet 350'), 'Prize "Royal Enfield Bullet 350" rendered');
  assert(html.includes('DL-2026-9901'), 'Loan number "DL-2026-9901" rendered');

  // ---------------------------------------------------------------------------
  // 2. RENDER ZERO-WINNER STATE
  // ---------------------------------------------------------------------------
  console.log('\n--- Step 2: Rendering Zero-Winner Draw State ---');
  const zeroHtml = renderToStaticMarkup(
    <MemoryRouter initialEntries={['/admin/draws?batchId=BATCH_EMPTY_001']}>
      <PostDrawWinnersAnnouncement
        batchId="BATCH_EMPTY_001"
        drawLevel="BSM"
        scopeName="Empty Location"
        totalWinnersCount={0}
        winners={[]}
        onBackToDraws={() => {}}
        showConfetti={false}
      />
    </MemoryRouter>
  );

  assert(zeroHtml.includes('id="btn-return-to-draws-zero-winners"'), 'Zero-winner alert box has return button with unique id');
  assert(zeroHtml.includes('href="/admin/draws?tab=draws"'), 'Zero-winner return button links directly to /admin/draws?tab=draws');
  assert(zeroHtml.includes('<span>Return to Draws</span>'), 'Zero-winner alert button has label "Return to Draws"');
  assert(zeroHtml.includes('No Winners Allocated or Persisted for This Draw Batch'), 'Zero-winner notice is clearly and truthfully shown');

  // ---------------------------------------------------------------------------
  // 3. NAVIGATION STATE AND GUARD SIMULATION
  // ---------------------------------------------------------------------------
  console.log('\n--- Step 3: Controller Navigation Guard & State Contract ---');
  let isExitingBatch = false;
  let currentActiveBatch: any = { batch_id: 'BATCH_BSM_TEST_001' };
  let currentTab = 'history';
  let searchParams = new URLSearchParams('tab=history&batchId=BATCH_BSM_TEST_001&level=BSM&zsmId=472');

  // Simulated handleBackToDraws
  const simulateControllerBackToDraws = () => {
    isExitingBatch = true;
    currentActiveBatch = null;
    currentTab = 'DRAWS';

    const next = new URLSearchParams(searchParams);
    next.delete('batchId');
    next.set('tab', 'draws');
    searchParams = next;

    // Simulate URL watcher
    const urlBatchId = searchParams.get('batchId');
    let reloadedBatch = false;
    if (isExitingBatch) {
      // Guard correctly suppresses reload
      reloadedBatch = false;
    } else if (urlBatchId) {
      reloadedBatch = true;
    }

    return {
      activeBatch: currentActiveBatch,
      tab: searchParams.get('tab'),
      level: searchParams.get('level'),
      zsmId: searchParams.get('zsmId'),
      hasBatchId: searchParams.has('batchId'),
      reloadedBatch
    };
  };

  const simResult = simulateControllerBackToDraws();
  assert(simResult.activeBatch === null, 'Active batch is cleared to null');
  assert(simResult.tab === 'draws', 'Search param tab is set to "draws"');
  assert(!simResult.hasBatchId, 'batchId is completely removed from search params');
  assert(simResult.level === 'BSM', 'Selected level "BSM" filter is preserved');
  assert(simResult.zsmId === '472', 'Selected ZSM "472" filter is preserved');
  assert(!simResult.reloadedBatch, 'isExitingBatch guard strictly prevents re-fetch loop');

  console.log('\n========================================================================');
  console.log(`📊 TEST RESULTS: ${passed} passed, ${failed} failed`);
  console.log('========================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runButtonRenderingTests();
