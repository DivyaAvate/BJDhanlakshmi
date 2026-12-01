/**
 * ============================================================================
 * CONFIRM BATCH DRAW MODAL REMOVAL & DIRECT EXECUTION VERIFICATION TEST
 * Project: Dhanlakshmi Mahaevents
 * Path: tests/unit/admin_draw_confirm_modal.test.cjs
 * ============================================================================
 * Verifies:
 * 1. "Confirm Batch Draw" title and confirmation modal are completely removed.
 * 2. Unwanted confirmation checkbox terms are completely removed.
 * 3. Draw execution buttons on scope cards and location detail view call handleExecuteDraw directly.
 * 4. Double-click protection, loading spinners, and disabled button states are preserved.
 * 5. No replacement confirmation popups are introduced.
 * ============================================================================
 */

const fs = require('fs');
const path = require('path');

const targetFilePath = path.join(__dirname, '../../src/pages/admin/AdminDrawsDashboard.tsx');
const content = fs.readFileSync(targetFilePath, 'utf8');

const tests = [];

function check(name, condition, details = '') {
  tests.push({ name, passed: Boolean(condition), details });
  const status = condition ? '✅ PASS' : '❌ FAIL';
  console.log(`[${status}] ${name}${details ? ' — ' + details : ''}`);
}

console.log('================================================================================');
console.log(' STARTING DIRECT DRAW EXECUTION & CONFIRMATION POPUP REMOVAL VERIFICATION');
console.log(' Target File: ' + targetFilePath);
console.log('================================================================================\n');

// 1. Unwanted Confirmation Popup Removal
check(
  'Modal Title "Confirm Batch Draw" is completely removed',
  !content.includes('Confirm Batch Draw')
);
check(
  'Modal Subtitle "Review eligibility and prize allocation before creating the draw" is completely removed',
  !content.includes('Review eligibility and prize allocation before creating the draw')
);
check(
  'Confirmation terms checkbox "I confirm coupon counts, prize allocations" is completely removed',
  !content.includes('I confirm coupon counts, prize allocations')
);
check(
  'No previewScopeId modal container exists in execution flow',
  !content.includes('{previewScopeId !== null && (')
);

// 2. Direct Draw Execution Wiring
check(
  'handleExecuteDraw function exists and sends POST to /api/draw/batch/execute-complete directly',
  content.includes('const handleExecuteDraw = async (scopeId: number)') &&
  content.includes("fetch('/api/draw/batch/execute-complete'")
);
check(
  'Scope Card button invokes handleExecuteDraw(scope.scope_id) directly',
  content.includes('onClick={() => handleExecuteDraw(scope.scope_id)}')
);
check(
  'Location Detail View button invokes handleExecuteDraw(locationDetails.scope_id) directly',
  content.includes('onClick={() => handleExecuteDraw(locationDetails.scope_id)}')
);

// 3. Concurrency, Double-Click Guards & Disabled States
check(
  'handleExecuteDraw prevents double-clicks via isStartingBatch guard',
  content.includes('if (isStartingBatch) return;') &&
  content.includes('setIsStartingBatch(true);')
);
check(
  'executingScopeId tracks active scope and resets in finally block',
  content.includes('setExecutingScopeId(scopeId);') &&
  content.includes('setExecutingScopeId(null);')
);
check(
  'Draw execution buttons are disabled while isStartingBatch is active',
  content.includes('disabled={isStartingBatch}')
);
check(
  'Button displays animated spinner and "Preparing Draw..." during execution',
  content.includes('<span>Preparing Draw...</span>') &&
  content.includes('animate-spin')
);

// 4. Manual Wheel & Post-Execution State
check(
  'Stationary wheel state: Wheel does not auto-spin until operator clicks SPIN',
  content.includes('setIsSpinning(false); // Wheel remains stationary until operator clicks SPIN TO REVEAL WINNER')
);
check(
  'Action message prompts operator to spin wheel',
  content.includes('Draw prepared. Click "SPIN TO REVEAL WINNER" below to start the 25s spin!')
);

console.log('\n================================================================================');
const passed = tests.filter(t => t.passed).length;
const failed = tests.filter(t => !t.passed).length;
console.log(`TOTAL CHECKS: ${tests.length}`);
console.log(`PASSED:       ${passed}`);
console.log(`FAILED:       ${failed}`);
console.log('================================================================================\n');

if (failed > 0) {
  process.exit(1);
} else {
  console.log('🎉 ALL CONFIRMATION POPUP REMOVAL & DIRECT EXECUTION CHECKS PASSED PERFECTLY!\n');
  process.exit(0);
}
