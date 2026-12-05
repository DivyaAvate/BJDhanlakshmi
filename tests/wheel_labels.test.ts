/**
 * Wheel label layout + visible-segment cap (src/components/draw/wheelLabels.ts). Pure, no DOM.
 *  - labels stay between the hub and the rim and inside the slice width, at every wheel size;
 *  - a normal masked loan number is readable (>= 14px) on a 1366x768 wheel (~430px);
 *  - the name is a smaller second line, shortened with "…" or left out when it does not fit;
 *  - with more than 16 segments a subset is shown that always contains the winner, and the
 *    returned index points at the same winner.
 *
 * Run: npx tsx tests/wheel_labels.test.ts
 */
import { fitWheelLabel, pickVisibleSegments, WHEEL_MAX_VISIBLE_SEGMENTS, WHEEL_HUB_GAP, WHEEL_RIM_GAP } from '../src/components/draw/wheelLabels';

let passed = 0;
let failed = 0;
function check(cond: boolean, name: string, detail = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${detail ? ' — ' + detail : ''}`); }
}

const RADIUS = 226;
const hubUnits = (size: number) => ((Math.min(112, Math.max(56, size * 0.19)) / 2 + 4) * 500) / size;
const LOAN_EM = 0.72;

console.log('1. labels fit between hub and rim and inside the slice');
const labels = ['BR18804XXXX', 'MH12XXXX345678', 'LN-TEST-9-179284266752XXXX', 'C-000123'];
const names = ['Sachin suryawanshi', 'Shri Venkateshwara Balasaheb Deshmukh-Patil', '', 'A'];
let allInside = true;
let detail = '';
for (const size of [180, 260, 330, 430, 560, 760, 1000]) {
  for (const slices of [8, 12, 16]) {
    const sliceDeg = 360 / slices;
    const rInner = hubUnits(size) + WHEEL_HUB_GAP;
    const rOuter = RADIUS - WHEEL_RIM_GAP;
    labels.forEach((label, i) => {
      const fit = fitWheelLabel({ label, name: names[i], sliceDeg, rInner, rOuter, pxPerUnit: size / 500 });
      const len = LOAN_EM * label.length * fit.fontSize;
      const rStart = rOuter - len;
      const width = 2 * rStart * Math.tan(((sliceDeg / 2) * Math.PI) / 180);
      const blockH = fit.name ? Math.abs(fit.nameY - fit.loanY) + 0.4 * (fit.fontSize + fit.nameFontSize) : 0.8 * fit.fontSize;
      const ok = (rStart >= rInner - 0.01 || fit.fontSize === 6) && blockH <= width + 0.01;
      if (!ok && allInside) { allInside = false; detail = `size ${size} slices ${slices} "${label}": rStart ${rStart.toFixed(1)} < ${rInner.toFixed(1)} or ${blockH.toFixed(1)} > ${width.toFixed(1)}`; }
      if (fit.name && fit.name.length > names[i].length + 1) { allInside = false; detail = 'name grew'; }
    });
  }
}
check(allInside, 'no label under the hub, past the rim or wider than its slice (7 sizes x 3 slice counts x 4 labels)', detail);

console.log('2. readability');
{
  const size = 430; // 1366x768 wheel
  const fit = fitWheelLabel({ label: 'BR18804XXXX', name: 'Sachin suryawanshi', sliceDeg: 22.5, rInner: hubUnits(size) + WHEEL_HUB_GAP, rOuter: RADIUS - WHEEL_RIM_GAP, pxPerUnit: size / 500 });
  check(fit.fontSize * (size / 500) >= 14, `masked loan number >= 14px on a 1366x768 wheel (${(fit.fontSize * size / 500).toFixed(1)}px)`);
  check(!fit.name || fit.nameFontSize < fit.fontSize, 'name is the smaller second line');
}
{
  const fit = fitWheelLabel({ label: 'BR18804XXXX', name: 'Shri Venkateshwara Balasaheb Deshmukh-Patil', sliceDeg: 22.5, rInner: 70, rOuter: 214, pxPerUnit: 1.2 });
  check(fit.name === '' || fit.name.endsWith('…'), 'a long name is shortened with … (or hidden)', fit.name);
}
{
  const fit = fitWheelLabel({ label: 'BR18804XXXX', name: 'Sachin', sliceDeg: 22.5, rInner: 90, rOuter: 214, pxPerUnit: 0.3 });
  check(fit.name === '' && fit.nameFontSize === 0, 'name hidden when it would be tiny on a small wheel');
}
{
  const fit = fitWheelLabel({ label: 'BR18804XXXX', sliceDeg: 22.5, rInner: 70, rOuter: 214, pxPerUnit: 1 });
  check(fit.loanY === 0 && fit.name === '', 'without a name the loan number sits on the slice centre line');
}

console.log('3. visible segments');
const all = Array.from({ length: 41 }, (_, i) => ({ id: i }));
let keepsWinner = true;
for (let w = 0; w < all.length; w++) {
  const p = pickVisibleSegments(all, w);
  if (p.segments.length !== WHEEL_MAX_VISIBLE_SEGMENTS || p.segments[p.winningIndex] !== all[w] || new Set(p.segments).size !== p.segments.length) keepsWinner = false;
}
check(keepsWinner, 'more than 16 segments: 16 distinct shown, the winner always among them, index maps to the same winner');
const few = all.slice(0, 9);
const pf = pickVisibleSegments(few, 4);
check(pf.segments === few && pf.winningIndex === 4, '16 or fewer: unchanged list and index');
check(pickVisibleSegments(few, 99).winningIndex === 8 && pickVisibleSegments(few, -3).winningIndex === 0, 'out-of-range winner index clamped like before');
const p2 = pickVisibleSegments(all, 40);
check(p2.segments.map((s) => s.id).every((v, i, a) => i === 0 || v > a[i - 1]), 'visible segments keep their original order');

console.log(`\nRESULTS: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
