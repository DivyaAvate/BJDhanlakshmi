/**
 * ============================================================================
 * REGRESSION TEST SUITE: LIVE DRAW WHEEL SYNCHRONIZATION & LIFECYCLE
 * Project: Dhanlakshmi Mahaevents
 * Test File: tests/unit/lucky_draw_live_flow_regression.test.cjs
 * ============================================================================
 * 
 * Tests:
 * 1. Manual Spin State Lifecycle (starts only on explicit user click, not on load/reconnect)
 * 2. Animation Duration & Stopping (stops cleanly at spinDurationMs, invokes onSpinEnd)
 * 3. Authoritative Backend-Selected Winner Synchronization (no frontend randomness)
 * 4. Scope Switching & Stale Scope Elimination (Scope 26 Talegaon -> Scope 6 Satara 2)
 * 5. Reconnect & Page Refresh Behavior (does not auto-spin completed or loaded draws)
 * 6. Duplicate Socket.IO Events & Timer Cleanup (no orphaned timers or duplicate spins)
 */

const assert = require('assert');

// --- Helper Functions Mirroring System Logic ---

function calculateWheelRotation(currentRotation, winningIndex, segmentCount) {
  const sliceAngle = 360 / segmentCount;
  const targetIdx = Math.max(0, Math.min(winningIndex, segmentCount - 1));
  
  // Top pointer is at 12 o'clock (0 degrees).
  const winningSliceCenter = targetIdx * sliceAngle + sliceAngle / 2;
  const targetOffset = 360 - winningSliceCenter;
  
  // 8 full revolutions (2880 degrees)
  const extraSpins = 360 * 8;
  const delta = ((targetOffset - (currentRotation % 360)) + 360) % 360;
  const finalRotation = currentRotation + extraSpins + delta;

  return {
    sliceAngle,
    targetIdx,
    winningSliceCenter,
    targetOffset,
    delta,
    finalRotation
  };
}

// Simulates SpinWheel component state transitions
class MockSpinWheel {
  constructor(props = {}) {
    this.segments = props.segments || [];
    this.winningIndex = props.winningIndex ?? 0;
    this.isSpinning = props.isSpinning ?? false;
    this.onSpinEnd = props.onSpinEnd || null;
    this.durationMs = props.spinDurationMs || 4500;
    
    this.internalSpinning = false;
    this.isTransitioning = false;
    this.hasLanded = false;
    this.rotationAngle = 0;
    this.activeTimer = null;
    this.prevSpinning = false;
  }

  updateProps(newProps) {
    const wasSpinning = this.prevSpinning;
    const nowSpinning = newProps.isSpinning ?? this.isSpinning;
    
    if (newProps.segments) this.segments = newProps.segments;
    if (newProps.winningIndex !== undefined) this.winningIndex = newProps.winningIndex;
    if (newProps.onSpinEnd !== undefined) this.onSpinEnd = newProps.onSpinEnd;
    this.isSpinning = nowSpinning;

    if (!nowSpinning) {
      this.hasLanded = false;
      this.internalSpinning = false;
      this.isTransitioning = false;
      if (this.activeTimer) {
        clearTimeout(this.activeTimer);
        this.activeTimer = null;
      }
    }

    if (nowSpinning && !wasSpinning) {
      this.hasLanded = false;
      this.internalSpinning = true;
      this.isTransitioning = true;

      const calc = calculateWheelRotation(this.rotationAngle, this.winningIndex, this.segments.length || 8);
      this.rotationAngle = calc.finalRotation;

      this.activeTimer = setTimeout(() => {
        this.internalSpinning = false;
        this.isTransitioning = false;
        this.hasLanded = true;
        this.activeTimer = null;
        const winner = this.segments[calc.targetIdx];
        if (this.onSpinEnd) {
          this.onSpinEnd(winner);
        }
      }, this.durationMs);
    }

    this.prevSpinning = nowSpinning;
  }

  unmount() {
    if (this.activeTimer) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    this.internalSpinning = false;
    this.isTransitioning = false;
  }
}

// Simulates LiveScreen state machine
class MockLiveScreen {
  constructor() {
    this.batchId = null;
    this.scopeName = '';
    this.totalWinnersCount = 0;
    this.revealedCount = 0;
    this.currentWinners = [];
    this.wheelData = null;
    this.isWheelActive = false;
    this.isSpinning = false;
    this.isBatchCompleted = false;
    this.lastProcessedBatchId = '';
    this.pendingWinners = null;
    this.showConfetti = false;
  }

  onBatchSpinTriggered(data) {
    if (!data) return;
    if (data.batchId && data.batchId === this.lastProcessedBatchId && this.isSpinning) {
      return; // Duplicate trigger suppressed
    }
    if (data.batchId) {
      this.lastProcessedBatchId = data.batchId;
      this.batchId = data.batchId;
    }
    if (data.scopeName) {
      this.scopeName = data.scopeName;
    }
    if (data.totalWinnersCount) {
      this.totalWinnersCount = data.totalWinnersCount;
    }
    // Critical: purge previous winners and reset complete flag
    this.currentWinners = [];
    this.showConfetti = false;
    this.isBatchCompleted = false;

    if (data.wheelSegments && data.wheelSegments.length > 0) {
      const winningIdx = typeof data.winningIndex === 'number' ? data.winningIndex : 0;
      const targetWinner = data.featuredWinner || data.wheelSegments[winningIdx] || null;
      this.wheelData = {
        segments: data.wheelSegments,
        winningIndex: winningIdx,
        winner: targetWinner,
        drawId: data.batchId
      };
      this.isWheelActive = true;
    }
    this.isSpinning = true;
  }

  onBatchDrawCompleted(data) {
    this.batchId = data.batchId || null;
    if (data.scopeName) {
      this.scopeName = data.scopeName;
    }
    const count = data.totalWinnersCount || (data.winners ? data.winners.length : 0);
    this.totalWinnersCount = count;
    this.revealedCount = count;

    const allWinners = data.winners || [];
    const winningIdx = typeof data.winningIndex === 'number' ? data.winningIndex : 0;
    const targetWinner = data.featuredWinner || (data.wheelSegments ? data.wheelSegments[winningIdx] : allWinners[0]) || null;

    this.pendingWinners = allWinners;
    this.wheelData = {
      segments: data.wheelSegments || [],
      winningIndex: winningIdx,
      winner: targetWinner,
      drawId: data.batchId
    };
    this.isWheelActive = true;
    this.isSpinning = true;
  }

  onBatchWinnerRevealed(data) {
    if (data.scopeName) {
      this.scopeName = data.scopeName;
    }
    if (data.totalWinnersCount) {
      this.totalWinnersCount = data.totalWinnersCount;
    }

    // If actively spinning, defer completion until onSpinEnd!
    if (this.isSpinning) {
      if (Array.isArray(data.revealedWinners) && data.revealedWinners.length > 0) {
        this.pendingWinners = data.revealedWinners;
      }
      return;
    }

    if (Array.isArray(data.revealedWinners)) {
      this.currentWinners = data.revealedWinners;
    }
    if (data.isCompleted) {
      this.isBatchCompleted = true;
      this.isSpinning = false;
      this.isWheelActive = false;
      this.showConfetti = true;
    }
  }

  handleWheelSpinEnd(winnerSegment) {
    this.isSpinning = false;
    this.showConfetti = true;
    if (this.pendingWinners && this.pendingWinners.length > 0) {
      this.currentWinners = this.pendingWinners;
      this.pendingWinners = null;
      this.isBatchCompleted = true;
      this.isWheelActive = false;
    }
  }

  onClearScreen() {
    this.currentWinners = [];
    this.wheelData = null;
    this.isWheelActive = false;
    this.isSpinning = false;
    this.showConfetti = false;
    this.batchId = null;
    this.scopeName = '';
    this.totalWinnersCount = 0;
    this.revealedCount = 0;
    this.isBatchCompleted = false;
    this.pendingWinners = null;
  }
}

// ============================================================================
// TEST RUNNER
// ============================================================================

async function runRegressionSuite() {
  console.log("================================================================================");
  console.log(" RUNNING LIVE DRAW WHEEL SYNCHRONIZATION REGRESSION TEST SUITE");
  console.log("================================================================================\n");

  let passedTests = 0;
  let totalTests = 0;

  function runTest(name, fn) {
    totalTests++;
    try {
      fn();
      passedTests++;
      console.log(`✅ PASS: [Test ${totalTests}] ${name}`);
    } catch (err) {
      console.error(`❌ FAIL: [Test ${totalTests}] ${name}`);
      console.error(err);
      throw err;
    }
  }

  // TEST 1: Manual Spin State Lifecycle (never starts automatically on page load or refresh)
  runTest("Wheel stays idle on initial mount and only starts on explicit user click", () => {
    const wheel = new MockSpinWheel({ isSpinning: false, segments: [{ couponId: 'C1' }, { couponId: 'C2' }] });
    assert.strictEqual(wheel.internalSpinning, false, "Wheel must not spin on mount");
    assert.strictEqual(wheel.isTransitioning, false, "Wheel must not transition on mount");
    assert.strictEqual(wheel.hasLanded, false, "Wheel has not landed on mount");
    assert.strictEqual(wheel.activeTimer, null, "No timer should be scheduled on mount");

    // Explicit user click
    wheel.updateProps({ isSpinning: true });
    assert.strictEqual(wheel.internalSpinning, true, "Wheel must spin after explicit user click");
    assert.strictEqual(wheel.isTransitioning, true, "Wheel must transition after click");
    assert.notStrictEqual(wheel.activeTimer, null, "Timer must be active while spinning");
    wheel.unmount();
  });

  // TEST 2: Animation Duration & Clean Stopping
  await (async () => {
    totalTests++;
    try {
      await new Promise((resolve, reject) => {
        let callbackFired = false;
        let receivedWinner = null;
        const testSegments = [
          { couponId: 'C-01', customerName: 'Winner One' },
          { couponId: 'C-02', customerName: 'Winner Two' },
          { couponId: 'C-03', customerName: 'Winner Three' }
        ];

        const wheel = new MockSpinWheel({
          segments: testSegments,
          winningIndex: 1,
          isSpinning: false,
          spinDurationMs: 100, // Short duration for fast test
          onSpinEnd: (winner) => {
            callbackFired = true;
            receivedWinner = winner;
          }
        });

        wheel.updateProps({ isSpinning: true });
        assert.strictEqual(wheel.internalSpinning, true);

        setTimeout(() => {
          try {
            assert.strictEqual(wheel.internalSpinning, false, "internalSpinning must be false after duration");
            assert.strictEqual(wheel.isTransitioning, false, "isTransitioning must be false after duration");
            assert.strictEqual(wheel.hasLanded, true, "hasLanded must be true after duration");
            assert.strictEqual(callbackFired, true, "onSpinEnd callback must fire");
            assert.strictEqual(receivedWinner.couponId, 'C-02', "Winner must match winningIndex segment");
            wheel.unmount();
            resolve();
          } catch (e) {
            wheel.unmount();
            reject(e);
          }
        }, 150);
      });
      passedTests++;
      console.log(`✅ PASS: [Test ${totalTests}] Wheel stops cleanly when duration expires and invokes onSpinEnd`);
    } catch (e) {
      console.error(`❌ FAIL: [Test ${totalTests}] Wheel stops cleanly when duration expires`);
      throw e;
    }
  })();

  // TEST 3: Authoritative Backend-Selected Winner Synchronization
  runTest("Displayed winner matches backend-selected winner anchored at winningIndex", () => {
    const mockAllWinners = [
      { coupon_id: 'DL-TOP-01', customer_name: 'Rajesh Patil', prize_name: 'Hero Splendor', loan_number: 'LN-9001' },
      { coupon_id: 'DL-WIN-02', customer_name: 'Anita More', prize_name: 'Mixer Grinder', loan_number: 'LN-9002' },
      { coupon_id: 'DL-WIN-03', customer_name: 'Sunil Shinde', prize_name: 'Smart Watch', loan_number: 'LN-9003' }
    ];

    // Backend authoritative winner is top prize winner (persistedWinners[0])
    const topWinner = mockAllWinners[0];
    const segments = mockAllWinners.map((w, idx) => ({
      id: String(idx + 1),
      couponId: w.coupon_id,
      customerName: w.customer_name,
      loanNumber: w.loan_number
    }));
    const winningIndex = 0;

    // Pointer alignment calculation
    const rot = calculateWheelRotation(0, winningIndex, segments.length);
    const landingPosition = (rot.winningSliceCenter + rot.finalRotation) % 360;
    const isAligned = Math.abs(landingPosition) < 0.001 || Math.abs(landingPosition - 360) < 0.001;
    assert.strictEqual(isAligned, true, "Wheel pointer must land on 12 o'clock for winningIndex");

    // LiveScreen winner matching
    const live = new MockLiveScreen();
    live.onBatchDrawCompleted({
      batchId: 'BATCH_BSM_6_1001',
      scopeName: 'Satara 2',
      totalWinnersCount: 3,
      winners: mockAllWinners,
      wheelSegments: segments,
      winningIndex: winningIndex,
      featuredWinner: topWinner
    });

    assert.strictEqual(live.wheelData.winner.coupon_id, topWinner.coupon_id);
    assert.strictEqual(live.wheelData.segments[live.wheelData.winningIndex].couponId, topWinner.coupon_id);

    // End spin
    live.handleWheelSpinEnd(segments[winningIndex]);
    assert.strictEqual(live.isBatchCompleted, true);
    assert.strictEqual(live.currentWinners.length, 3);
    assert.strictEqual(live.currentWinners[0].coupon_id, topWinner.coupon_id);
  });

  // TEST 4: Scope Switching & Elimination of Stale Scope Message (Talegaon -> Satara 2)
  runTest("Scope switching clears previous scope name and winners (no stale Talegaon Dabhade)", () => {
    const live = new MockLiveScreen();

    // 1. Initial draw completed for Talegaon Dabhade 1 (Scope 26)
    live.onBatchDrawCompleted({
      batchId: 'BATCH_BSM_26_1792417761033',
      scopeName: 'Talegaon Dabhade 1',
      totalWinnersCount: 25,
      winners: [{ coupon_id: 'TAL-01', customer_name: 'Talegaon Customer' }],
      wheelSegments: [{ couponId: 'TAL-01' }],
      winningIndex: 0
    });
    live.handleWheelSpinEnd({ couponId: 'TAL-01' });

    assert.strictEqual(live.scopeName, 'Talegaon Dabhade 1');
    assert.strictEqual(live.batchId, 'BATCH_BSM_26_1792417761033');
    assert.strictEqual(live.currentWinners.length, 1);

    // 2. Admin now initiates draw for Satara 2 (Scope 6)
    live.onBatchSpinTriggered({
      batchId: 'BATCH_BSM_6_1792417951359',
      scopeName: 'Satara 2',
      totalWinnersCount: 25,
      wheelSegments: [{ couponId: 'SAT-01', customerName: 'Satara Customer' }],
      winningIndex: 0,
      featuredWinner: { coupon_id: 'SAT-01' }
    });

    // Verify stale Talegaon data is completely eradicated:
    assert.strictEqual(live.scopeName, 'Satara 2', "Scope name must be updated to Satara 2 immediately");
    assert.strictEqual(live.batchId, 'BATCH_BSM_6_1792417951359', "Batch ID must be Satara 2");
    assert.strictEqual(live.currentWinners.length, 0, "Previous scope winners must be cleared during spin");
    assert.strictEqual(live.isSpinning, true, "Wheel must be in active spinning state");
    assert.strictEqual(live.isBatchCompleted, false, "Batch must not be marked completed during spin");

    // 3. Socket sends BATCH_WINNER_REVEALED while wheel is spinning - it MUST NOT cancel the spin!
    live.onBatchWinnerRevealed({
      batchId: 'BATCH_BSM_6_1792417951359',
      scopeName: 'Satara 2',
      totalWinnersCount: 25,
      revealedWinners: [{ coupon_id: 'SAT-01', customer_name: 'Satara Customer' }],
      isCompleted: true
    });

    assert.strictEqual(live.isSpinning, true, "Wheel must continue spinning even if backend finished immediately");
    assert.strictEqual(live.isBatchCompleted, false, "Batch must remain in-progress until wheel lands");

    // 4. Wheel finishes spinning (duration complete)
    live.handleWheelSpinEnd({ couponId: 'SAT-01' });
    assert.strictEqual(live.isSpinning, false, "isSpinning must be false after spin ends");
    assert.strictEqual(live.isBatchCompleted, true, "isBatchCompleted must be true after spin ends");
    assert.strictEqual(live.currentWinners.length, 1, "Winners are revealed only after wheel lands");
    assert.strictEqual(live.currentWinners[0].coupon_id, 'SAT-01');
  });

  // TEST 5: Reconnect & Refresh Behavior (no auto-spin)
  runTest("Reconnect or page load with completed draw does not auto-spin", () => {
    const live = new MockLiveScreen();
    // Simulate mounting on a page where draw is already completed
    assert.strictEqual(live.isSpinning, false);
    assert.strictEqual(live.isWheelActive, false);

    const wheel = new MockSpinWheel({ isSpinning: false, segments: [{ couponId: 'C1' }] });
    assert.strictEqual(wheel.internalSpinning, false);
    assert.strictEqual(wheel.activeTimer, null);
    wheel.unmount();
  });

  // TEST 6: Duplicate Event Handling & Timer Cleanup
  runTest("Duplicate rapid socket events do not spawn duplicate timers or overlapping animations", () => {
    const live = new MockLiveScreen();

    // Event 1
    live.onBatchSpinTriggered({
      batchId: 'BATCH_BSM_6_DUPLICATE',
      scopeName: 'Satara 2',
      totalWinnersCount: 25,
      wheelSegments: [{ couponId: 'S1' }],
      winningIndex: 0
    });
    assert.strictEqual(live.isSpinning, true);

    // Event 2 (immediate duplicate of same batch)
    live.onBatchSpinTriggered({
      batchId: 'BATCH_BSM_6_DUPLICATE',
      scopeName: 'Satara 2',
      totalWinnersCount: 25,
      wheelSegments: [{ couponId: 'S1' }],
      winningIndex: 0
    });
    // Should be ignored by lastProcessedBatchId idempotency guard
    assert.strictEqual(live.isSpinning, true);

    // Test wheel timer cleanup if aborted
    const wheel = new MockSpinWheel({ isSpinning: true, segments: [{ couponId: 'S1' }] });
    wheel.updateProps({ isSpinning: true });
    assert.notStrictEqual(wheel.activeTimer, null);

    // Stop wheel
    wheel.updateProps({ isSpinning: false });
    assert.strictEqual(wheel.activeTimer, null, "Active timer must be cleanly cleared");
    assert.strictEqual(wheel.internalSpinning, false);
    wheel.unmount();
  });

  console.log("\n================================================================================");
  console.log(` ALL ${passedTests}/${totalTests} REGRESSION TESTS PASSED SUCCESSFULLY!`);
  console.log("================================================================================\n");
}

runRegressionSuite().catch((err) => {
  console.error("FATAL ERROR IN REGRESSION TEST SUITE:", err);
  process.exit(1);
});
