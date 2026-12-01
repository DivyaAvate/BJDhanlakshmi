import React from 'react';
import fs from 'fs';
import path from 'path';
import assert from 'assert';

console.log('=================================================================');
console.log('   DASHBOARD SUMMARY CARDS INTERNAL TEXT ALIGNMENT TEST SUITE    ');
console.log('=================================================================\n');

const dashboardPath = path.resolve('src/pages/hierarchy/HierarchyDashboardPage.tsx');
const dashboardCode = fs.readFileSync(dashboardPath, 'utf-8');

let passed = 0;
let failed = 0;

function runTest(desc: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✓ [PASS] ${desc}`);
    passed++;
  } catch (err: any) {
    console.error(`  ✗ [FAIL] ${desc}`);
    console.error(`    ${err.message}`);
    failed++;
  }
}

// 1. Consistent Internal Structure across all 6 cards
runTest('1. All 6 Summary Cards have h-full and flex flex-col justify-between', () => {
  const cardSectionRegex = /2\. KPI SUMMARY CARDS[\s\S]*?3, 4, 5\. MIDDLE OPERATIONAL GRID/;
  const match = dashboardCode.match(cardSectionRegex);
  assert.ok(match, 'KPI Summary Cards section must exist in dashboard');
  const section = match[0];

  const fullHeightMatches = section.match(/h-full/g) || [];
  assert.strictEqual(fullHeightMatches.length, 6, `Expected all 6 cards to have h-full, found ${fullHeightMatches.length}`);

  const flexColMatches = section.match(/flex flex-col justify-between/g) || [];
  assert.strictEqual(flexColMatches.length, 6, `Expected all 6 cards to have flex flex-col justify-between, found ${flexColMatches.length}`);
});

// 2. Title Area Reserved Height & Alignment
runTest('2. All 6 Cards have a consistent reserved title height (h-9 flex items-start)', () => {
  const cardSectionRegex = /2\. KPI SUMMARY CARDS[\s\S]*?3, 4, 5\. MIDDLE OPERATIONAL GRID/;
  const section = dashboardCode.match(cardSectionRegex)![0];

  const titleContainerMatches = section.match(/className="h-9 flex items-start"/g) || [];
  assert.strictEqual(titleContainerMatches.length, 6, `Expected all 6 cards to have h-9 flex items-start title container, found ${titleContainerMatches.length}`);

  const titleSpanMatches = section.match(/className="text-\[11px\] font-bold uppercase tracking-wider text-slate-500 leading-snug line-clamp-2"/g) || [];
  assert.strictEqual(titleSpanMatches.length, 6, `Expected all 6 cards to use consistent title typography with line-clamp-2, found ${titleSpanMatches.length}`);
});

// 3. Numerical Values Alignment & Comma Formatting
runTest('3. All 6 Cards have consistent number area typography and toLocaleString formatting', () => {
  const cardSectionRegex = /2\. KPI SUMMARY CARDS[\s\S]*?3, 4, 5\. MIDDLE OPERATIONAL GRID/;
  const section = dashboardCode.match(cardSectionRegex)![0];

  const numberMatches = section.match(/className="text-2xl font-extrabold text-\[#0B1F3A\] tracking-tight mt-1 leading-none truncate"/g) || [];
  assert.strictEqual(numberMatches.length, 6, `Expected all 6 cards to have uniform number area classes, found ${numberMatches.length}`);

  const localeMatches = section.match(/\.toLocaleString\('en-IN'\)/g) || [];
  assert.ok(localeMatches.length >= 6, `Expected at least 6 toLocaleString('en-IN') calls, found ${localeMatches.length}`);
});

// 4. Divider and Supporting Text Wrapping (No Awkward Truncation)
runTest('4. All 6 Cards have consistent divider, min-h-[36px], and line-clamp-2 text wrapping', () => {
  const cardSectionRegex = /2\. KPI SUMMARY CARDS[\s\S]*?3, 4, 5\. MIDDLE OPERATIONAL GRID/;
  const section = dashboardCode.match(cardSectionRegex)![0];

  const bottomSectionMatches = section.match(/className="mt-3 pt-2 border-t border-slate-100 min-h-\[36px\] flex items-start"/g) || [];
  assert.strictEqual(bottomSectionMatches.length, 6, `Expected all 6 cards to have uniform bottom container with divider and min-h-[36px], found ${bottomSectionMatches.length}`);

  // In previous code, cards had single line "truncate" on the supporting text which cut "Ready in shop inven..."
  // Now they must use line-clamp-2 with leading-snug
  const supportTextMatches = section.match(/className="text-\[11px\] text-slate-500 leading-snug line-clamp-2"/g) || [];
  assert.strictEqual(supportTextMatches.length, 6, `Expected all 6 cards to have line-clamp-2 supporting text, found ${supportTextMatches.length}`);
});

// 5. Verification of Specific Uncut Text
runTest('5. Supporting texts contain full words ("Ready in shop inventory", "Active • Pending")', () => {
  assert.ok(dashboardCode.includes('Ready in shop inventory'), 'Ready in shop inventory must be fully spelled out');
  assert.ok(dashboardCode.includes('Active • '), 'Active indicator must be present');
  assert.ok(dashboardCode.includes('Pending'), 'Pending indicator must be present');
  assert.ok(dashboardCode.includes('Linked via coupons'), 'Linked via coupons must be present');
  assert.ok(dashboardCode.includes('Issued to customers'), 'Issued to customers must be present');
  assert.ok(dashboardCode.includes('Assigned locations'), 'Assigned locations must be present');
});

console.log(`\n=================================================================`);
console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log(`=================================================================\n`);

if (failed > 0) {
  process.exit(1);
}
