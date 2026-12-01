import React from 'react';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';

console.log('=================================================================');
console.log('   ALL COUPONS HEADER EXPORT EXCEL BUTTON TEST SUITE             ');
console.log('=================================================================\n');

const allCouponsViewPath = path.resolve('src/components/hierarchy/coupons/HierarchyAllCouponsView.tsx');
const allCouponsViewCode = fs.readFileSync(allCouponsViewPath, 'utf-8');

let passedTests = 0;
let failedTests = 0;

function runTest(description: string, fn: () => void) {
  try {
    fn();
    console.log(`  [PASS] ${description}`);
    passedTests++;
  } catch (err: any) {
    console.error(`  [FAIL] ${description}`);
    console.error(`         ${err.message}`);
    failedTests++;
  }
}

// 1. Check removal of Showing badge
runTest('1. "Showing X of Y coupons" badge is removed from header top-right', () => {
  assert.ok(
    !allCouponsViewCode.includes('Showing ${coupons.length.toLocaleString()} of'),
    'Badge with "Showing X of Y coupons" must be removed'
  );
  assert.ok(
    !allCouponsViewCode.includes('Refreshing...'),
    'Badge with "Refreshing..." must be removed'
  );
});

// 2. Check placement of Export Excel in header
runTest('2. Export Excel button is placed in header top-right aligned with heading', () => {
  // Check that the button is inside the CardHeader top row div
  const headerSectionMatch = allCouponsViewCode.match(
    /<CardHeader[\s\S]*?<CardTitle[\s\S]*?All Coupons[\s\S]*?<\/CardTitle>[\s\S]*?id="all-coupons-export-excel-btn"[\s\S]*?<form/
  );
  assert.ok(headerSectionMatch, 'Export Excel button must be inside CardHeader before the form');
});

// 3. Check removal from below filter controls
runTest('3. No duplicate Export Excel button exists inside the filter toolbar', () => {
  const formMatch = allCouponsViewCode.match(/<form[\s\S]*?<\/form>/);
  assert.ok(formMatch, 'Form element found');
  const formContent = formMatch[0];
  assert.ok(
    !formContent.includes('id="all-coupons-export-excel-btn"'),
    'Export Excel button must not appear inside or below filter controls'
  );
  assert.ok(
    !formContent.includes('Export Excel'),
    'Text "Export Excel" must not appear inside filter form'
  );
});

// 4. Exactly ONE Export Excel button on the page
runTest('4. Exactly ONE Export Excel button exists on HierarchyAllCouponsView', () => {
  const exportMatches = allCouponsViewCode.match(/id="all-coupons-export-excel-btn"/g) || [];
  assert.strictEqual(exportMatches.length, 1, `Expected exactly 1 button ID, found ${exportMatches.length}`);
});

// 5. Preserves green styling and export handler
runTest('5. Preserves green outlined styling, loading state, and onClick handler', () => {
  assert.ok(
    allCouponsViewCode.includes('border-emerald-600/30 text-emerald-800 bg-emerald-50/70'),
    'Button must retain green outlined styling'
  );
  assert.ok(
    allCouponsViewCode.includes('onClick={handleExportExcel}'),
    'Button must retain handleExportExcel onClick handler'
  );
  assert.ok(
    allCouponsViewCode.includes("exporting ? 'Exporting...' : 'Export Excel'"),
    'Button must retain loading state text'
  );
});

console.log('\n=================================================================');
console.log(`TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED`);
console.log('=================================================================\n');

if (failedTests > 0) {
  process.exit(1);
}
