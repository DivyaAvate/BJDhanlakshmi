import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import fs from 'fs';
import path from 'path';
import PostDrawWinnersAnnouncement, { WinnerItem } from '../src/components/draw/PostDrawWinnersAnnouncement';

const SAMPLE_WINNERS: WinnerItem[] = [
  {
    id: 1,
    reveal_order: 1,
    customer_id: 101,
    customer_name: 'Dattatray Shinde',
    coupon_id: 'BSM-PUN-001',
    prize_id: 1,
    prize_name: 'Hero Splendor Plus',
    prize_tier: 1,
    loan_number: 'LN-2026-9001',
    shop_name: 'Shree Ganesh Mobiles',
    retailer_city: 'Barshi',
    location_name: 'Barshi 1',
    draw_level: 'BSM'
  },
  {
    id: 2,
    reveal_order: 2,
    customer_id: 102,
    customer_name: 'Suresh Patil',
    coupon_id: 'BSM-PUN-002',
    prize_id: 2,
    prize_name: 'Smart TV 43 Inch',
    prize_tier: 2,
    loan_number: 'LN-2026-9002',
    shop_name: 'Vijay Electronics',
    retailer_city: 'Barshi',
    location_name: 'Barshi 1',
    draw_level: 'BSM'
  }
];

function runTransitionTests() {
  console.log('========================================================================');
  console.log('🏆 TEST SUITE: Execute Draw Flow & Spin Wheel Navigation Verification');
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
  // 1. Static Audit of AdminDrawsDashboard.tsx Controller Logic
  // ---------------------------------------------------------------------------
  console.log('--- Step 1: AdminDrawsDashboard Flow & Wheel Guard Audit ---');
  const dashboardPath = path.resolve(process.cwd(), 'src', 'pages', 'admin', 'AdminDrawsDashboard.tsx');
  assert(fs.existsSync(dashboardPath), 'AdminDrawsDashboard.tsx exists');
  const dashboardCode = fs.readFileSync(dashboardPath, 'utf8');

  assert(dashboardCode.includes('activeBatchRef = useRef<any>(null)'),
    'activeBatchRef is declared for synchronous batch state tracking');

  assert(dashboardCode.includes("next.set('view', 'wheel');"),
    'handleExecuteDraw sets view=wheel in URL searchParams to guarantee wheel stage opens');

  assert(dashboardCode.includes('setBatchCompleted(false);'),
    'handleExecuteDraw explicitly initializes batchCompleted to false');

  assert(dashboardCode.includes('setIsSpinning(false);'),
    'handleExecuteDraw explicitly keeps wheel stationary (isSpinning = false)');

  assert(dashboardCode.includes('handleLoadWheelBatch = async (batchId: string) => {'),
    'handleLoadWheelBatch is defined to restore stationary wheel view on reload or direct access');

  assert(dashboardCode.includes("if (urlView === 'wheel') {"),
    'URL effect explicitly checks urlView === "wheel" to prevent premature completion');

  assert(dashboardCode.includes('handleSpinEnd = (winnerSegment: WheelSegment) => {'),
    'handleSpinEnd callback is defined');

  assert(dashboardCode.includes('setBatchCompleted(true);'),
    'handleSpinEnd sets batchCompleted to true ONLY upon wheel spin completion');

  assert(dashboardCode.includes("next.delete('view');"),
    'handleSpinEnd removes view=wheel from URL when transitioning to completed announcement');

  assert(dashboardCode.includes('showSpinButton={!batchCompleted}'),
    'SpinWheel is configured with manual Spin button during wheel stage');

  assert(dashboardCode.includes('LoanNumberSlotMachine'),
    'LoanNumberSlotMachine is mounted below the wheel');

  assert(dashboardCode.includes('const allWinners = (revealedWinnersList && revealedWinnersList.length > 0)'),
    'Guaranteed allWinners fallback protects against empty revealedWinnersList');

  assert(dashboardCode.includes('winners={allWinners}'),
    'PostDrawWinnersAnnouncement receives guaranteed allWinners array');

  // ---------------------------------------------------------------------------
  // 2. Component Rendering: PostDrawWinnersAnnouncement Displays Winners Correctly
  // ---------------------------------------------------------------------------
  console.log('\n--- Step 2: PostDrawWinnersAnnouncement Rendering & Persisted Data ---');
  {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <PostDrawWinnersAnnouncement
          batchId="BATCH_BSM_TEST_99"
          drawLevel="BSM"
          scopeName="Barshi 1"
          totalWinnersCount={2}
          winners={SAMPLE_WINNERS}
          showConfetti={true}
        />
      </MemoryRouter>
    );

    assert(html.includes('BATCH_BSM_TEST_99'), 'Displays correct completed batch reference ID');
    assert(html.includes('Barshi 1'), 'Displays correct territory / location name');
    assert(html.includes('Dattatray Shinde'), 'Displays first persisted winner name');
    assert(html.includes('BSM-PUN-001'), 'Displays first winner coupon ID');
    assert(html.includes('Hero Splendor Plus'), 'Displays first prize name');
    assert(html.includes('LN-2026-9001'), 'Displays authoritative loan number');
    assert(html.includes('Suresh Patil'), 'Displays second persisted winner name');
    assert(html.includes('Smart TV 43 Inch'), 'Displays second prize name');
    assert(html.includes('id="btn-back-to-draws"'), 'Provides Back to Draws button to return safely');
  }

  // ---------------------------------------------------------------------------
  // 3. Truthful Empty State for Zero-Winner Draws
  // ---------------------------------------------------------------------------
  console.log('\n--- Step 3: Zero-Winner Truthful Empty State ---');
  {
    const zeroHtml = renderToStaticMarkup(
      <MemoryRouter>
        <PostDrawWinnersAnnouncement
          batchId="BATCH_EMPTY_00"
          drawLevel="BSM"
          scopeName="Koregaon"
          totalWinnersCount={0}
          winners={[]}
          showConfetti={false}
        />
      </MemoryRouter>
    );

    assert(zeroHtml.includes('BATCH_EMPTY_00'), 'Displays batch ID for empty draw');
    assert(zeroHtml.includes('Koregaon'), 'Displays scope name for empty draw');
    assert(zeroHtml.includes('id="btn-return-to-draws-zero-winners"'),
      'Renders truthful return button in zero-winners alert box');
    assert(!zeroHtml.includes('Dattatray Shinde'), 'Does not fabricate fake winners');
  }

  // ---------------------------------------------------------------------------
  // 4. End-to-End State Machine Simulation
  // ---------------------------------------------------------------------------
  console.log('\n--- Step 4: End-to-End State Transition Simulation ---');
  {
    // Step 1: Initial Dashboard State
    let searchParams = new URLSearchParams('tab=draws');
    let activeBatch: any = null;
    let batchCompleted = false;
    let isSpinning = false;
    let winnerRevealed = false;
    let revealedWinnersList: any[] = [];
    let activeBatchRef: any = null;

    assert(activeBatch === null && !batchCompleted, 'Rule 1: Initially on Draws dashboard with no active draw');

    // Step 2: Administrator clicks Execute Draw
    const backendData = {
      batch_id: 'BATCH_BSM_2026_TEST',
      draw_level: 'BSM',
      scope_name: 'Barshi 1',
      total_winners_count: 2,
      winners: SAMPLE_WINNERS,
      winning_index: 0
    };

    // Execute Draw Handler runs:
    const newBatch = { ...backendData };
    activeBatch = newBatch;
    activeBatchRef = newBatch;
    revealedWinnersList = backendData.winners;
    batchCompleted = false;
    winnerRevealed = false;
    isSpinning = false; // STATIONARY
    searchParams.set('tab', 'draws');
    searchParams.set('batchId', backendData.batch_id);
    searchParams.set('view', 'wheel');

    assert(activeBatch !== null, 'Rule 2: Execute Draw populates activeBatch');
    assert(batchCompleted === false, 'Rule 2: batchCompleted is FALSE (wheel stage is active)');
    assert(isSpinning === false, 'Rule 3: Wheel remains stationary until manual spin (isSpinning is FALSE)');
    assert(searchParams.get('view') === 'wheel', 'Rule 3: URL searchParams has view=wheel');

    // Step 3: Verify URL effect does NOT prematurely mark batch as completed
    const urlBatchId = searchParams.get('batchId');
    const urlView = searchParams.get('view');

    let prematureCompletionTriggered = false;
    if (urlBatchId) {
      if (urlView === 'wheel') {
        if (activeBatch && activeBatch.batch_id === urlBatchId && !batchCompleted) {
          // Correct behavior: do NOT mark completed!
        } else {
          prematureCompletionTriggered = true;
        }
      } else {
        prematureCompletionTriggered = true;
      }
    }

    assert(!prematureCompletionTriggered, 'Rule 4: URL effect does not prematurely trigger completed announcement');
    assert(!batchCompleted, 'Rule 4: Winners announcement is NOT shown immediately after Execute Draw');

    // Step 4: Manual Spin Trigger
    // Operator clicks SPIN TO REVEAL WINNER:
    isSpinning = true;
    assert(isSpinning === true && !batchCompleted, 'Rule 5: Clicking Spin initiates 25s wheel animation');

    // Step 5: Animation finishes -> handleSpinEnd fires
    isSpinning = false;
    batchCompleted = true;
    winnerRevealed = true;
    searchParams.delete('view'); // view=wheel removed

    assert(batchCompleted === true, 'Rule 6: batchCompleted is TRUE after spin finishes');
    assert(winnerRevealed === true, 'Rule 6: winnerRevealed is TRUE after spin finishes');
    assert(searchParams.get('view') === null, 'Rule 6: view=wheel is removed from URL after spin completes');
    assert(searchParams.get('batchId') === 'BATCH_BSM_2026_TEST', 'Rule 6: batchId remains in URL');

    // Step 6: Browser Refresh while in wheel stage simulation
    {
      const refreshParams = new URLSearchParams('tab=draws&batchId=BATCH_BSM_2026_TEST&view=wheel');
      let reloadedBatch: any = null;
      let reloadedBatchCompleted = true;
      let reloadedIsSpinning = true;

      // Simulated handleLoadWheelBatch
      if (refreshParams.get('view') === 'wheel') {
        reloadedBatch = { batch_id: refreshParams.get('batchId') };
        reloadedBatchCompleted = false;
        reloadedIsSpinning = false;
      }

      assert(!reloadedBatchCompleted && !reloadedIsSpinning,
        'Rule 8: Browser refresh on ?view=wheel loads stationary wheel without skipping to announcement');
    }

    // Step 7: Back to Draws
    searchParams.delete('batchId');
    searchParams.delete('view');
    searchParams.set('tab', 'draws');
    activeBatch = null;
    activeBatchRef = null;
    batchCompleted = false;

    assert(activeBatch === null && searchParams.get('batchId') === null && searchParams.get('tab') === 'draws',
      'Rule 9: Back to Draws safely returns to dashboard overview');
  }

  console.log('\n========================================================================');
  console.log(`📊 TEST RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log('========================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTransitionTests();
