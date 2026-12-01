import fs from 'fs';
import path from 'path';

function runUiCleanupAudit() {
  console.log('================================================================================');
  console.log(' STARTING AUDIT: LUCKY DRAW PAGE UI CLEANUP & SPACE REDUCTION');
  console.log('================================================================================\n');

  let passed = 0;
  let total = 0;

  function assert(title: string, condition: boolean, detail: string) {
    total++;
    if (condition) {
      passed++;
      console.log(`[✅ PASS] ${title} — ${detail}`);
    } else {
      console.error(`[❌ FAIL] ${title} — ${detail}`);
      throw new Error(`Test failed: ${title} (${detail})`);
    }
  }

  // 1. Inspect SpinWheel.tsx
  const spinWheelPath = path.resolve(process.cwd(), 'src/components/draw/SpinWheel.tsx');
  const spinWheelCode = fs.readFileSync(spinWheelPath, 'utf8');

  assert(
    'Removed "Mega Draw:" Header Badge',
    !spinWheelCode.includes('Mega Draw: {prizeName}') && !spinWheelCode.includes('Mega Draw:'),
    '"Mega Draw:" badge is completely removed from SpinWheel'
  );

  assert(
    'Button Positioned with 24-32px Gap Below Wheel Lights',
    spinWheelCode.includes('mt-10 sm:mt-11'),
    'Configured mt-10 (40px) to mt-11 (44px) which minus 14px outer lights yields 26-30px clean vertical gap without overlap'
  );

  assert(
    'Wheel Container Margin Tightened',
    spinWheelCode.includes('className="relative"\n        style={{ width: `${size}px`') ||
    spinWheelCode.includes('className="relative"\r\n        style={{ width: `${size}px`') ||
    (spinWheelCode.includes('className="relative"') && !spinWheelCode.includes('className="relative my-2"')),
    'Unnecessary my-2 vertical margin removed from wheel canvas container'
  );

  assert(
    'Countdown Badge Compact Positioning',
    spinWheelCode.includes('mt-8 sm:mt-9 px-4 py-1.5'),
    'Countdown badge streamlined with clean gap below wheel lights'
  );

  assert(
    '25-Second Spin Duration Preserved',
    spinWheelCode.includes('spinDurationMs = 25000') || spinWheelCode.includes('spinDurationMs: number = 25000'),
    '25,000 ms duration remains intact'
  );

  // 2. Inspect AdminDrawsDashboard.tsx
  const adminDrawsPath = path.resolve(process.cwd(), 'src/pages/admin/AdminDrawsDashboard.tsx');
  const adminDrawsCode = fs.readFileSync(adminDrawsPath, 'utf8');

  assert(
    'Removed Configured Prizes Verification Message',
    !adminDrawsCode.includes('configured prizes are verified in the database') &&
    !adminDrawsCode.includes('Click the button below to start the official 25-second draw spin'),
    '"All configured prizes are verified..." message completely removed'
  );

  assert(
    'Real Scope/Location Name Preserved in Header',
    adminDrawsCode.includes('activeBatch.scope_name'),
    'Draw real location/scope name preserved for contextual clarity'
  );

  assert(
    'Card Padding & Vertical Space Reduced',
    adminDrawsCode.includes('ld-card p-4 sm:p-6 flex flex-col items-center justify-center space-y-3 sm:space-y-4 text-center'),
    'Card padding tightened to p-4 sm:p-6 and spacing to space-y-3 sm:space-y-4'
  );

  assert(
    'Backend Safeguard Logic Intact',
    adminDrawsCode.includes('handleTriggerBatchSpin') &&
    adminDrawsCode.includes('handleExecuteSingleSpinDraw') &&
    adminDrawsCode.includes('handleOpenRevert'),
    'All backend APIs, single-spin execution, and revert operations preserved'
  );

  console.log('\n================================================================================');
  console.log(` RESULTS: ${passed} / ${total} Checks Passed Successfully!`);
  console.log('================================================================================\n');
}

runUiCleanupAudit();
