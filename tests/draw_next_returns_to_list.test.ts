/**
 * NEXT on the Winners Declared screen returns to the location list and never comes back to the same winners.
 *
 * Bug: NEXT called /api/draw/clear, which refuses draw-key operator tokens (role draw_operator), so the server
 * live snapshot kept "batch X completed / winners showing". NEXT also re-created the socket (effect deps
 * changed), which re-pulled that snapshot and put the screen back on the winners of the batch it had left.
 *
 *  - acknowledgedBatches: remembered per batch, survives a "reload" (localStorage), never blocks another batch
 *  - server: /api/draw/batch/reveal-finished (draw-operator token), clears only that batch, emits CLEAR_LIVE_SCREEN
 *  - operator screen: NEXT is synchronous, acknowledges the batch, calls reveal-finished, socket stays connected,
 *    every replay path ignores an acknowledged batch, refresh failure shows Retry (with a request timeout)
 *  - live screen: same guards
 *  - spin text: "Revealing winners in Xs"
 *
 * Run: npx tsx tests/draw_next_returns_to_list.test.ts
 */
import fs from 'fs';
import path from 'path';

let passed = 0;
let failed = 0;
function assert(cond: boolean, msg: string) {
  if (cond) {
    console.log(`  ✅ [PASS] ${msg}`);
    passed++;
  } else {
    console.error(`  ❌ [FAIL] ${msg}`);
    failed++;
  }
}
const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');

/** Minimal localStorage for node */
function installLocalStorage() {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  };
  return store;
}

async function main() {
  console.log('--- 1. acknowledgedBatches ---');
  {
    const store = installLocalStorage();
    const mod = await import('../src/utils/acknowledgedBatches');
    assert(!mod.isBatchAcknowledged('B-GOLD-1'), 'a batch is not acknowledged before NEXT');
    assert(!mod.isBatchAcknowledged(''), 'empty batch id is never acknowledged');
    mod.acknowledgeBatch('B-GOLD-1');
    assert(mod.isBatchAcknowledged('B-GOLD-1'), 'batch is acknowledged after NEXT');
    assert(!mod.isBatchAcknowledged('B-GOLD-2'), 'a NEW batch is not blocked');
    const persisted = JSON.parse(store.get('draw_acknowledged_batch_ids') || '[]');
    assert(persisted.includes('B-GOLD-1'), 'acknowledgement is stored in localStorage (survives reload / other windows)');

    // Another window acknowledges a batch: this tab sees it
    store.set('draw_acknowledged_batch_ids', JSON.stringify([...persisted, 'B-OTHER-WINDOW']));
    assert(mod.isBatchAcknowledged('B-OTHER-WINDOW'), 'batch acknowledged by another window is seen');

    for (let i = 0; i < 150; i++) mod.acknowledgeBatch(`B-${i}`);
    const after = JSON.parse(store.get('draw_acknowledged_batch_ids') || '[]');
    assert(after.length <= 100 && after.includes('B-149'), 'stored list is capped and keeps the newest');

    // Storage broken: this tab is still protected
    (globalThis as any).localStorage = {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('denied'); },
    };
    mod.acknowledgeBatch('B-NO-STORAGE');
    assert(mod.isBatchAcknowledged('B-NO-STORAGE'), 'works without localStorage (in-tab memory)');
  }

  const server = read('server.ts');
  const op = read('src/pages/admin/HierarchicalDrawWorkflow.tsx');
  const live = read('src/pages/LiveScreen.tsx');
  const wheel = read('src/components/draw/SpinWheel.tsx');

  console.log('--- 2. Server: reveal-finished ---');
  {
    const i = server.indexOf('app.post("/api/draw/batch/reveal-finished"');
    const body = i >= 0 ? server.slice(i, i + 1600) : '';
    assert(i >= 0, 'POST /api/draw/batch/reveal-finished exists');
    assert(body.includes('authenticateDrawWorkflowToken'), 'reveal-finished accepts admin and draw_operator tokens');
    assert(/liveBatchId && liveBatchId !== batchId/.test(body), 'a newer draw on the live stage is not cleared');
    assert(/activeLiveBroadcastState = null;[\s\S]*io\.emit\('CLEAR_LIVE_SCREEN', \{ batchId/.test(body), 'clears the live snapshot, then emits CLEAR_LIVE_SCREEN with batchId');
    assert(server.includes("'/api/draw/batch/reveal-finished',"), 'reveal-finished does not invalidate the draw list snapshot');
  }

  console.log('--- 3. Operator screen ---');
  {
    const i = op.indexOf('const handleNextAfterWinners = () =>');
    const end = op.indexOf('// --- RENDER 1', i);
    const next = i >= 0 ? op.slice(i, end) : '';
    assert(i >= 0, 'NEXT handler is synchronous (never awaits the network)');
    assert(!/await /.test(next), 'NEXT handler has no await');
    assert(!next.includes('setLoadingNext(true)'), 'NEXT never enters a "LOADING NEXT..." state');
    assert(next.indexOf('acknowledgeBatch(leftBatchId)') >= 0 && next.indexOf('acknowledgeBatch(leftBatchId)') < next.indexOf("setStage('SELECTING_LOCATION')"), 'NEXT acknowledges the batch before leaving the screen');
    assert(next.includes("fetch('/api/draw/batch/reveal-finished'") && next.includes('JSON.stringify({ batchId: leftBatchId })'), 'NEXT tells the server the reveal is finished (any device)');
    assert(!next.includes("fetch('/api/draw/clear'"), 'NEXT no longer calls /api/draw/clear (refused for draw_operator)');
    assert(next.includes('markScopeCompletedLocally') && next.includes('void fetchStatus(true, false, true)'), 'list shown at once with the drawn scope Completed, refreshed in background');

    assert(/if \(isBatchAcknowledged\(data\.batchId\)\)/.test(op), 'applyRemoteCompleted ignores an acknowledged batch');
    assert(/if \(isBatchAcknowledged\(state\.batchId\)\)/.test(op), 'applyRemoteLiveState ignores an acknowledged batch');
    assert(op.includes("s.on('BATCH_DRAW_STARTED', (data: any) => {\n      if (!data || isBatchAcknowledged(data.batchId)) return;") ||
      op.includes("s.on('BATCH_DRAW_STARTED', (data: any) => {\r\n      if (!data || isBatchAcknowledged(data.batchId)) return;"), 'BATCH_DRAW_STARTED replay ignored for acknowledged batch');
    assert(/s\.on\('BATCH_SPIN_TRIGGERED', \(data: any\) => \{\s*if \(!data \|\| isBatchAcknowledged\(data\.batchId\)\) return;/.test(op), 'BATCH_SPIN_TRIGGERED replay ignored for acknowledged batch');
    assert(/s\.on\('CLEAR_LIVE_SCREEN', \(data: any\) => \{[\s\S]{0,300}acknowledgeBatch\(clearedBatchId\)/.test(op), 'CLEAR_LIVE_SCREEN from another device acknowledges the batch');
    assert(op.includes('}, [operator, updateClockOffset]);'), 'socket is not re-created on every screen change');
    assert(op.includes('syncLatestRef.current = {'), 'socket handlers read the latest callbacks from a ref');

    assert(op.includes('STATUS_REQUEST_TIMEOUT_MS') && op.includes('controller.abort()'), 'list request has a timeout');
    assert(op.includes('data-testid="status-refresh-failed"') && op.includes('Couldn&rsquo;t refresh') && op.includes('data-testid="status-refresh-retry"'), 'refresh failure shows "Couldn\'t refresh — Retry"');
  }

  console.log('--- 4. Live screen ---');
  {
    assert(live.includes("from '../utils/acknowledgedBatches'"), 'live screen uses acknowledged batches');
    assert(/applyLiveBroadcastState = useCallback\(\(state: any\) => \{\s*if \(!state\) return;[\s\S]{0,200}isBatchAcknowledged\(state\.batchId\)/.test(live), 'live snapshot of an acknowledged batch is ignored');
    for (const ev of ['BATCH_DRAW_STARTED', 'BATCH_WINNER_REVEALED', 'BATCH_DRAW_COMPLETED']) {
      assert(new RegExp(`s\\.on\\('${ev}', \\(data\\) => \\{\\s*if \\(!data \\|\\| isBatchAcknowledged\\(data\\.batchId\\)\\) return;`).test(live), `${ev} replay ignored on live screen`);
    }
    assert(/s\.on\('CLEAR_LIVE_SCREEN', \(data\?: any\) => \{[\s\S]{0,400}acknowledgeBatch\(clearedBatchId\)[\s\S]{0,300}currentBatchIdRef\.current !== clearedBatchId\) return;/.test(live), 'live screen clears only the finished batch and remembers it');
  }

  console.log('--- 5. Spin text ---');
  {
    // Singular / plural by the draw's gift count: "Revealing winner in Xs" (1 gift), "Revealing winners in Xs" otherwise
    assert(wheel.includes("Revealing {pluralWord(giftCount ?? 2, 'winner', 'winners')} in"), 'spin countdown: "Revealing winner(s) in Xs" by gift count');
    assert(!/<span>Revealing winners? in /.test(wheel), 'no hard-coded singular / plural countdown text');
  }

  console.log(`\nRESULTS: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
