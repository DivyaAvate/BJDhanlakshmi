/**
 * Wheel segments show MASKED loan numbers (last 4 characters -> XXXX); full loan numbers
 * are never sent to the live screen through the wheel. Winner cards keep the full number.
 * Also checks the per-level spin duration constant shared by both draw screens.
 *
 * Run: npx tsx tests/mask_loan_number.test.ts
 */
import fs from 'fs';
import path from 'path';
import { maskLoanNumber, maskWheelSegments } from '../src/utils/maskLoanNumber';
import { generateWheelSegments } from '../src/server/luckyDrawService';
import { SPIN_DURATION_MS_BY_LEVEL, getSpinDurationMs, DEFAULT_SPIN_DURATION_MS } from '../src/utils/spinDuration';

let passed = 0;
let failed = 0;
function assert(cond: boolean, msg: string) {
  if (cond) { console.log(`  ✅ [PASS] ${msg}`); passed++; } else { console.error(`  ❌ [FAIL] ${msg}`); failed++; }
}
const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');

console.log('--- maskLoanNumber ---');
assert(maskLoanNumber('BR189209959') === 'BR18920XXXX', 'BR189209959 -> BR18920XXXX (last 4 masked)');
assert(maskLoanNumber('LN-778899') === 'LN-77XXXX', 'LN-778899 -> LN-77XXXX');
assert(maskLoanNumber('ABCDE') === 'AXXXX', '5 chars keep the first one');
assert(maskLoanNumber('1234') === 'XXXX', '4 chars -> all X');
assert(maskLoanNumber('12') === 'XX', '2 chars -> all X');
assert(maskLoanNumber('  BR189209959  ') === 'BR18920XXXX', 'trims whitespace');
assert(maskLoanNumber(null) === '' && maskLoanNumber(undefined) === '' && maskLoanNumber('') === '', 'empty -> ""');
assert(maskLoanNumber(maskLoanNumber('BR189209959')) === 'BR18920XXXX', 'idempotent (masking twice is a no-op)');
assert(!maskLoanNumber('BR189209959').includes('9959'), 'last 4 characters are not present');

console.log('--- maskWheelSegments ---');
const segs = [
  { id: 'BR189209959_0', couponId: 'C1', customerName: 'A', loanNumber: 'BR189209959', color: '#1' },
  { id: 'MH123456789_1', couponId: 'C2', customerName: 'B', loanNumber: 'MH123456789', color: '#2' },
  { id: 'x_2', couponId: 'C3', customerName: 'C', loanNumber: null, color: '#3' },
];
const masked = maskWheelSegments(segs)!;
assert(masked.length === 3 && masked.map((s) => s.couponId).join() === 'C1,C2,C3', 'order preserved (winningIndex still valid)');
assert(masked[0].loanNumber === 'BR18920XXXX' && masked[1].loanNumber === 'MH12345XXXX', 'loanNumber masked');
assert(masked[2].loanNumber === null, 'missing loanNumber stays null');
assert(masked.every((s) => !/9959|6789/.test(JSON.stringify(s))), 'no full loan number anywhere in the segment (id included)');
assert(segs[0].loanNumber === 'BR189209959', 'input not mutated');
assert(maskWheelSegments(null) === null && maskWheelSegments(undefined) === undefined, 'null/undefined passthrough');

console.log('--- generateWheelSegments (server) masks and lands on the winner ---');
const pool = Array.from({ length: 20 }, (_, i) => ({
  coupon_id: `CPN-${i}`,
  customer_name: `Cust ${i}`,
  shop_name: 'Shop',
  loan_number: `BR1892${String(10000 + i)}`,
}));
for (let run = 0; run < 25; run++) {
  const winner = pool[run % pool.length];
  const { segments, winningIndex } = generateWheelSegments(winner, pool);
  const seg = segments[winningIndex];
  const okLanding = seg?.couponId === winner.coupon_id && seg?.loanNumber === maskLoanNumber(winner.loan_number);
  const noFull = !JSON.stringify(segments).match(/BR1892\d{5}/);
  if (!okLanding || !noFull) {
    assert(false, `run ${run}: winning segment = winner (${okLanding}), no full loan numbers (${noFull})`);
    break;
  }
  if (run === 24) assert(true, '25 runs: winning segment is the winner (masked loan no.), no full loan numbers in segments');
}

console.log('--- relays + wheel rendering ---');
const server = read('server.ts');
const spinRoute = server.slice(server.indexOf('app.post("/api/draw/batch/spin"'), server.indexOf('app.post("/api/draw/batch/completed"'));
const completedRoute = server.slice(server.indexOf('app.post("/api/draw/batch/completed"'), server.indexOf('// 5c. Get All Winners'));
assert(/const wheelSegments = maskWheelSegments\(req\.body\.wheelSegments\)/.test(spinRoute), '/api/draw/batch/spin re-masks relayed segments');
assert(/const wheelSegments = maskWheelSegments\(req\.body\.wheelSegments\)/.test(completedRoute), '/api/draw/batch/completed re-masks relayed segments');
assert(!/maskWheelSegments|maskLoanNumber/.test(completedRoute.replace(/const wheelSegments = maskWheelSegments\(req\.body\.wheelSegments\);/, '')),
  'winner cards (winners / featuredWinner) are NOT masked');
const wheel = read('src/components/draw/SpinWheel.tsx');
assert(wheel.includes('{segmentLabel}') && !wheel.includes('{segment.couponId}\n'), 'SpinWheel segments render the masked loan number, not the coupon code');

console.log('--- per-level spin duration ---');
assert(SPIN_DURATION_MS_BY_LEVEL.BSM === 10000 && SPIN_DURATION_MS_BY_LEVEL.ASM === 20000
  && SPIN_DURATION_MS_BY_LEVEL.RSM === 30000 && SPIN_DURATION_MS_BY_LEVEL.ZSM === 45000, 'BSM 10s, ASM 20s, RSM 30s, ZSM 45s');
assert(getSpinDurationMs('bsm') === 10000 && getSpinDurationMs('ZSM') === 45000, 'lookup is case-insensitive');
assert(getSpinDurationMs('') === DEFAULT_SPIN_DURATION_MS && getSpinDurationMs(undefined) === DEFAULT_SPIN_DURATION_MS, 'unknown level -> default');
const op = read('src/pages/admin/HierarchicalDrawWorkflow.tsx');
const live = read('src/pages/LiveScreen.tsx');
assert(op.includes('spinDurationMs={getSpinDurationMs(activeScope?.drawLevel || activeLevel)}'), 'operator wheel uses the shared constant');
assert(live.includes('spinDurationMs={getSpinDurationMs(drawLevel)}'), 'live wheel uses the shared constant');
assert(op.includes('drawLevel: activeScope.drawLevel') && /drawLevel,\s*\n\s*scopeName,/.test(spinRoute), 'draw level travels operator -> /batch/spin -> BATCH_SPIN_TRIGGERED');

console.log(`\nRESULTS: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
