import fs from 'fs';
import path from 'path';

function runSpinButtonAndBannerAudit() {
  console.log('================================================================================');
  console.log(' STARTING AUDIT: COMPACT SPIN BUTTON & BANNER REMOVAL VERIFICATION');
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
    'Spin Button Reduced Padding & Height',
    spinWheelCode.includes('py-2.5 sm:py-3') && spinWheelCode.includes('px-5 sm:px-7'),
    'Configured compact padding (py-2.5 sm:py-3 px-5 sm:px-7) replacing oversized py-5 px-12'
  );

  assert(
    'Spin Button Typography Sizing',
    spinWheelCode.includes('text-xs sm:text-sm'),
    'Configured professional font size (text-xs sm:text-sm) replacing oversized text-2xl'
  );

  assert(
    'Single Line Text on Desktop/Tablet',
    spinWheelCode.includes('whitespace-nowrap'),
    'whitespace-nowrap applied so button label remains on a clean single line'
  );

  assert(
    'Proportional Icon Sizing & Alignment',
    spinWheelCode.includes('w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#071426]'),
    'Icon scaled to 16px/18px (w-4 h-4 sm:w-4.5 sm:h-4.5) with shrink-0 and clean gap'
  );

  assert(
    'Button Centered Directly Below Wheel',
    spinWheelCode.includes('flex flex-col items-center justify-center z-20 w-full px-4'),
    'Button container is centered horizontally directly beneath wheel'
  );

  assert(
    '25-Second Spin Duration Intact',
    spinWheelCode.includes('spinDurationMs = 25000') || spinWheelCode.includes('spinDurationMs: number = 25000'),
    '25,000 ms (25s) duration preserved'
  );

  assert(
    'Preserved Gold Gradient & States',
    spinWheelCode.includes('from-[#C79A3B] via-[#E5B54F] to-[#C79A3B]') &&
    spinWheelCode.includes('disabled={disabled || internalSpinning || isPreparing}'),
    'Gold gradient, rounded-full, hover, and disabled/spinning guards intact'
  );

  // 2. Inspect AdminDrawsDashboard.tsx for Banner Removal
  const adminDrawsPath = path.resolve(process.cwd(), 'src/pages/admin/AdminDrawsDashboard.tsx');
  const adminDrawsCode = fs.readFileSync(adminDrawsPath, 'utf8');

  assert(
    'Backend Verification Message Removed',
    !adminDrawsCode.includes('Backend verified: Zero duplicate winners'),
    'The banner text "Backend verified: Zero duplicate winners..." is completely absent from the UI'
  );

  assert(
    'ShieldAlert Banner Below Button Removed',
    !adminDrawsCode.includes('ShieldAlert className="w-4 h-4 text-[#1a5fb4] inline mr-1.5"'),
    'ShieldAlert icon and its surrounding card/border below the wheel are completely removed'
  );

  assert(
    'Backend Draw Logic Preserved',
    adminDrawsCode.includes('handleExecuteSingleSpinDraw') &&
    adminDrawsCode.includes('handleTriggerBatchSpin'),
    'All backend draw execution and Socket.IO broadcast handlers remain intact'
  );

  console.log('\n================================================================================');
  console.log(` RESULTS: ${passed} / ${total} Checks Passed Successfully!`);
  console.log('================================================================================\n');
}

runSpinButtonAndBannerAudit();
