import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import LoanNumberSlotMachine from '../src/components/draw/LoanNumberSlotMachine';
import SpinWheel, { WheelSegment } from '../src/components/draw/SpinWheel';

const SAMPLE_SEGMENTS: WheelSegment[] = [
  { id: '1', couponId: 'CPN-001', customerName: 'Ramesh Patil', loanNumber: 'LN-2026-1001', color: '#b91c1c' },
  { id: '2', couponId: 'CPN-002', customerName: 'Sunita Sharma', loanNumber: 'LN-2026-1002', color: '#1d4ed8' },
  { id: '3', couponId: 'CPN-003', customerName: 'Vijay Kadam', loanNumber: 'LN-2026-1003', color: '#b45309' },
  { id: '4', couponId: 'CPN-004', customerName: 'Pooja Shinde', loanNumber: 'LN-2026-1004', color: '#047857' },
  { id: '5', couponId: 'CPN-005', customerName: 'Anil Deshmukh', loanNumber: 'LN-2026-1005', color: '#6d28d9' }
];

function runSlotMachineTests() {
  console.log('========================================================================');
  console.log('🎰 COMPREHENSIVE TEST SUITE: Loan Number Slot Machine Component');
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
  // TEST 1: The existing lucky draw wheel still renders and works
  // ---------------------------------------------------------------------------
  console.log('--- Test 1: Existing Wheel Component Rendering & Integrity ---');
  {
    const wheelHtml = renderToStaticMarkup(
      <SpinWheel
        segments={SAMPLE_SEGMENTS}
        winningIndex={2}
        isSpinning={false}
        size={440}
        prizeName="Pune Central BSM Draw"
        showSpinButton={true}
        spinButtonLabel="SPIN TO REVEAL WINNER"
      />
    );

    assert(wheelHtml.includes('svg'), 'Existing wheel renders SVG element');
    assert(wheelHtml.includes('/logo2.png'), 'Existing wheel preserves official company logo in center');
    assert(wheelHtml.includes('wheel-spin-button'), 'Existing wheel preserves manual spin button (#wheel-spin-button)');
    assert(wheelHtml.includes('SPIN TO REVEAL WINNER'), 'Existing wheel spin button has correct call to action');
    assert(wheelHtml.includes('Ramesh Patil'), 'Existing wheel renders participant segments');

    // Also verify landed callout with prizeName
    const landedWheelHtml = renderToStaticMarkup(
      <SpinWheel
        segments={SAMPLE_SEGMENTS}
        winningIndex={2}
        isSpinning={false}
        size={440}
        prizeName="Pune Central BSM Draw"
        showSpinButton={false}
        hideWinnerCallout={false}
      />
    );
    assert(landedWheelHtml.includes('Ramesh Patil'), 'Wheel preserves segment rendering on landed view');
  }

  // ---------------------------------------------------------------------------
  // TEST 2: Slot machine appears directly below the wheel in parent container
  // ---------------------------------------------------------------------------
  console.log('\n--- Test 2: Slot Machine Appears Below Wheel ---');
  {
    const combinedLayoutHtml = renderToStaticMarkup(
      <div className="relative flex flex-col items-center justify-center w-full">
        <SpinWheel
          segments={SAMPLE_SEGMENTS}
          winningIndex={2}
          isSpinning={false}
          size={440}
          prizeName="Pune Central BSM Draw"
          showSpinButton={true}
        />
        <div className="w-full max-w-lg mt-4 sm:mt-5">
          <LoanNumberSlotMachine
            winningLoanNumber="LN-2026-1003"
            candidateLoanNumbers={SAMPLE_SEGMENTS.map(s => s.loanNumber!).filter(Boolean)}
            isSpinning={false}
            hasLanded={false}
          />
        </div>
      </div>
    );

    const wheelPos = combinedLayoutHtml.indexOf('wheel-spin-button');
    const slotPos = combinedLayoutHtml.indexOf('loan-number-slot-window');
    assert(wheelPos !== -1 && slotPos !== -1, 'Both wheel and slot machine render in the container');
    assert(slotPos > wheelPos, 'Slot machine is positioned strictly below the wheel in DOM hierarchy');
  }

  // ---------------------------------------------------------------------------
  // TEST 2B: SpinWheel natively integrates the slot machine directly below Spin button
  // ---------------------------------------------------------------------------
  console.log('\n--- Test 2B: SpinWheel Natively Integrates Slot Machine Below Spin Button ---');
  {
    const nativeWheelHtml = renderToStaticMarkup(
      <SpinWheel
        segments={SAMPLE_SEGMENTS}
        winningIndex={2}
        isSpinning={false}
        size={440}
        prizeName="Pune Central BSM Draw"
        showSpinButton={true}
        showSlotMachine={true}
        spinButtonLabel="SPIN TO REVEAL WINNER"
      />
    );

    const btnIdx = nativeWheelHtml.indexOf('wheel-spin-button');
    const slotIdx = nativeWheelHtml.indexOf('loan-number-slot-window');
    assert(btnIdx !== -1, 'SpinWheel renders Spin button (#wheel-spin-button)');
    assert(slotIdx !== -1, 'SpinWheel renders Slot Machine (#loan-number-slot-window)');
    assert(slotIdx > btnIdx, 'Slot Machine is rendered directly below the Spin button inside SpinWheel');
    assert(nativeWheelHtml.includes('READY FOR THE REVEAL'), 'Slot Machine displays "READY FOR THE REVEAL" in idle state');
    assert(nativeWheelHtml.includes('LN-2026-XXXX') && !nativeWheelHtml.includes('LN-2026-1003'), 'Slot Machine contains the winning loan number, masked (last 4 hidden)');
  }

  // ---------------------------------------------------------------------------
  // TEST 3: Exactly one horizontal row and one visible column
  // ---------------------------------------------------------------------------
  console.log('\n--- Test 3: Single Row and Single Column Display Window ---');
  {
    const slotHtml = renderToStaticMarkup(
      <LoanNumberSlotMachine
        winningLoanNumber="LN-2026-1003"
        candidateLoanNumbers={['LN-2026-1001', 'LN-2026-1002', 'LN-2026-1003']}
        isSpinning={false}
        hasLanded={false}
      />
    );

    assert(slotHtml.includes('overflow-hidden'), 'Display window enforces clipping (overflow-hidden)');
    assert(slotHtml.includes('h-14') && slotHtml.includes('sm:h-16'), 'Display window enforces single-row height constraint');
    assert(slotHtml.includes('flex flex-col'), 'Reel items are aligned in a single vertical column');
    assert(slotHtml.includes('data-testid="loan-number-slot-window"'), 'Window has identifiable test id');
  }

  // ---------------------------------------------------------------------------
  // TEST 4: Slot machine does not spin automatically on page load
  // ---------------------------------------------------------------------------
  console.log('\n--- Test 4: Stationary Idle State on Page Load ---');
  {
    const idleHtml = renderToStaticMarkup(
      <LoanNumberSlotMachine
        winningLoanNumber="LN-2026-1003"
        candidateLoanNumbers={['LN-2026-1001', 'LN-2026-1002', 'LN-2026-1003']}
        isSpinning={false}
        hasLanded={false}
      />
    );

    assert(idleHtml.includes('OFFICIAL LOAN NUMBER REVEAL') || idleHtml.includes('Ready for Draw'), 'Displays standby/idle label before draw');
    assert(!idleHtml.includes('animate-spin text-amber'), 'Does not contain active spinning icon when idle');
    assert(!idleHtml.includes('SCANNING LOAN ACCOUNTS...'), 'Does not show spinning scanning text when idle');
  }

  // ---------------------------------------------------------------------------
  // TEST 5: Animation starts only through the existing draw flow (isSpinning=true)
  // ---------------------------------------------------------------------------
  console.log('\n--- Test 5: Spinning State Triggered by Existing Draw Flow ---');
  {
    const spinningHtml = renderToStaticMarkup(
      <LoanNumberSlotMachine
        winningLoanNumber="LN-2026-1003"
        candidateLoanNumbers={['LN-2026-1001', 'LN-2026-1002', 'LN-2026-1003']}
        isSpinning={true}
        spinDurationMs={25000}
        hasLanded={false}
      />
    );

    assert(!spinningHtml.includes('SCANNING LOAN ACCOUNTS') && spinningHtml.includes('SYNCED'), 'While spinning: no "SCANNING LOAN ACCOUNTS" label, SYNCED badge kept');
    assert(spinningHtml.includes('Synchronized with Live Wheel'), 'Displays synchronized with live wheel status badge');
    assert(spinningHtml.includes('data-testid="loan-number-reel-strip"'), 'Reel strip is mounted for vertical scrolling');
  }

  // ---------------------------------------------------------------------------
  // TEST 6: Final number matches persisted backend-selected winner
  // ---------------------------------------------------------------------------
  console.log('\n--- Test 6: Final Stop Matches Exact Persisted Backend Winner ---');
  {
    const targetWinnerLoan = 'LN-AUTHORITATIVE-9999';
    const landedHtml = renderToStaticMarkup(
      <LoanNumberSlotMachine
        winningLoanNumber={targetWinnerLoan}
        candidateLoanNumbers={['LN-1001', 'LN-1002', targetWinnerLoan]}
        isSpinning={false}
        hasLanded={true}
        winnerCustomerName="Sandip Karale"
      />
    );

    assert(landedHtml.includes(`${targetWinnerLoan.slice(0, -4)}XXXX`) && !landedHtml.includes(targetWinnerLoan), 'Reel strip ends on the backend winner loan number, masked');
    assert(landedHtml.includes('WINNER LOAN ACCOUNT'), 'Header changes to WINNER LOAN ACCOUNT after landing');
    assert(landedHtml.includes('Verified Winner Loan Account (Sandip Karale)'), 'Footer confirms database-verified winner and customer name');
    assert(landedHtml.includes('text-[#FDE047]'), 'Winner number receives highlighted golden celebration styling');
  }

  // ---------------------------------------------------------------------------
  // TEST 7: Repeated events do not create duplicate animations or re-triggering
  // ---------------------------------------------------------------------------
  console.log('\n--- Test 7: Idempotency Under Re-renders and Repeated Events ---');
  {
    const render1 = renderToStaticMarkup(
      <LoanNumberSlotMachine
        winningLoanNumber="LN-2026-1003"
        candidateLoanNumbers={['LN-2026-1001', 'LN-2026-1002', 'LN-2026-1003']}
        isSpinning={false}
        hasLanded={true}
      />
    );
    const render2 = renderToStaticMarkup(
      <LoanNumberSlotMachine
        winningLoanNumber="LN-2026-1003"
        candidateLoanNumbers={['LN-2026-1001', 'LN-2026-1002', 'LN-2026-1003']}
        isSpinning={false}
        hasLanded={true}
      />
    );

    assert(render1 === render2, 'Deterministic idempotent markup prevents re-render thrashing or restarts');
  }

  // ---------------------------------------------------------------------------
  // TEST 8: Refresh and reconnect preserve the correct winner without spinning
  // ---------------------------------------------------------------------------
  console.log('\n--- Test 8: Page Refresh / Reconnect Preserves Landed Winner ---');
  {
    const reconnectedHtml = renderToStaticMarkup(
      <LoanNumberSlotMachine
        winningLoanNumber="LN-RELOAD-555"
        candidateLoanNumbers={['LN-RELOAD-111', 'LN-RELOAD-555']}
        isSpinning={false}
        hasLanded={true}
        winnerCustomerName="Pooja More"
      />
    );

    assert(reconnectedHtml.includes('LN-RELOADXXXX') && !reconnectedHtml.includes('LN-RELOAD-555'), 'Preserves the (masked) winner loan number on reload/reconnect');
    assert(!reconnectedHtml.includes('SCANNING LOAN ACCOUNTS...'), 'Does not trigger spin animation on page reload');
    assert(reconnectedHtml.includes('Verified Winner Loan Account'), 'Immediately shows verified status badge');
  }

  // ---------------------------------------------------------------------------
  // TEST 9: Empty draws display truthful empty state without fake winners
  // ---------------------------------------------------------------------------
  console.log('\n--- Test 9: Truthful Empty State for Zero-Winner / Missing Data ---');
  {
    const emptyHtml = renderToStaticMarkup(
      <LoanNumberSlotMachine
        winningLoanNumber={null}
        candidateLoanNumbers={[]}
        isSpinning={false}
        hasLanded={false}
        emptyMessage="NO ELIGIBLE LOAN NUMBER"
      />
    );

    assert(emptyHtml.includes('NO ELIGIBLE LOAN NUMBER'), 'Displays truthful empty message');
    assert(emptyHtml.includes('Standby • No Winner Selected'), 'Footer indicates standby state with no winner');
    assert(!emptyHtml.includes('LN-'), 'Does not fabricate any fake loan numbers');
  }

  // ---------------------------------------------------------------------------
  // TEST 10: Mobile and Desktop Layouts Usable and Accessible
  // ---------------------------------------------------------------------------
  console.log('\n--- Test 10: Responsiveness & Accessibility ---');
  {
    const responsiveHtml = renderToStaticMarkup(
      <LoanNumberSlotMachine
        winningLoanNumber="LN-2026-1003"
        candidateLoanNumbers={['LN-2026-1001', 'LN-2026-1002', 'LN-2026-1003']}
        isSpinning={false}
        hasLanded={false}
      />
    );

    assert(responsiveHtml.includes('role="region"'), 'Includes ARIA region role for accessibility');
    assert(responsiveHtml.includes('aria-label="Loan Number Slot Machine Display"'), 'Includes accessible ARIA label');
    assert(responsiveHtml.includes('aria-live="polite"'), 'Includes aria-live for screen reader announcements');
    assert(responsiveHtml.includes('sm:h-16'), 'Includes responsive height utilities for mobile and desktop');
    assert(responsiveHtml.includes('sm:text-2xl'), 'Includes responsive typography scaling');
  }

  console.log('\n========================================================================');
  console.log(`📊 TEST RESULTS: ${passed} Passed, ${failed} Failed`);
  console.log('========================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runSlotMachineTests();
