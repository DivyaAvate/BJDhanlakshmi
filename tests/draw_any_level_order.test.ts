/**
 * DRAW_ENFORCE_LEVEL_ORDER=false (the default): no level order between Silver / Gold / Platinum /
 * Diamond. The Diamond order (both Diamonds' 116-prize draws, then the Thars) is ALWAYS on and is
 * covered in depth by tests/diamond_two_draws.test.ts.
 *
 * Part A (pure): with the flag false no campaign level is order-locked; with the flag true the old
 *   campaign rule applies as before; the Thar lock is the same with the flag on or off.
 * Part B (source): the flag is read in assertLevelUnlocked / campaignLevelLockReason (NOT in the
 *   Thar lock), the workflow status reports it, the operator screen opens any level, both .env
 *   examples list it (default false).
 * Part C (dhanlakshmi_local_test; rows tagged ZZT<run>, removed in finally), flag false, two Diamonds,
 *   ZERO Silver draws done:
 *   - a Gold draw, a Platinum draw (via the workflow execute-draw path) and the Diamond draws
 *     (both 116-prize draws, then a Thar; the Thar is refused before) all succeed;
 *   - one win per customer across levels: no customer wins twice, and the Gold winner is left out of
 *     the later Silver pool of their location;
 *   - each scope only once (a second call returns the same batch), each Diamond uses only its own
 *     stock, a missing allocation still blocks that one draw, proofs verify MATCH;
 *   - revert order follows the actual draw order (the later Diamond draw must be reverted first).
 *   The Thar order counts the two fixture Diamonds only (setDiamondCampaignZsmIdsForTests).
 *
 * Run: npx tsx tests/draw_any_level_order.test.ts
 */
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import {
  campaignLevelLockReason,
  assertLevelUnlocked,
  executeCompleteDrawBatch,
  previewDrawScope,
  revertDrawBatch,
  verifyDrawBatchProof,
  setDiamondCampaignZsmIdsForTests,
} from '../src/server/luckyDrawService';
import { executeWorkflowDraw } from '../src/server/drawWorkflowService';
import { splitZsmBreakdown, resolveSubDrawStates, separateDrawLockReason, hasSubDrawColumn, resetSubDrawColumnCache } from '../src/server/zsmSubDraw';
import { isLevelOrderEnforced } from '../src/server/drawLevelOrder';

let passed = 0;
let failed = 0;
function check(cond: boolean, name: string, detail = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${detail ? ' — ' + detail : ''}`); }
}
const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');
const setFlag = (v: string | undefined) => { if (v === undefined) delete process.env.DRAW_ENFORCE_LEVEL_ORDER; else process.env.DRAW_ENFORCE_LEVEL_ORDER = v; };

// ------------------------------------------------------------------ A. pure
function partA() {
  console.log('A. flag on / off (pure)');
  const pending = { level: 'BSM', total: 5, completed: 0, pending: 5, label: '', by_zsm: [{ zsm_id: 1, zsm_name: 'A', total: 5, completed: 0, pending: 5, allocation_missing: 0 }] } as any;
  const plans = splitZsmBreakdown([
    { prize_id: 1, name: 'Thar', quantity: 1, tier: 1, separate_draw: 'THAR' },
    { prize_id: 2, name: 'Clock', quantity: 116, tier: 3 },
  ]);
  const nothingDrawn = resolveSubDrawStates(plans, []);

  setFlag(undefined);
  check(!isLevelOrderEnforced(), 'flag unset -> order NOT enforced (default false)');
  setFlag('false');
  check(['ASM', 'RSM', 'ZSM'].every((l) => campaignLevelLockReason(l as any, { BSM: pending, ASM: pending, RSM: pending }) === null),
    'flag false: Gold / Platinum / Diamond never locked, even with every Silver pending');
  const tharMsg = 'Thar draws open after both Diamond 116-prize draws are complete (0/2)';
  check(separateDrawLockReason(plans[1], plans, { done: 0, total: 2 }) === tharMsg && nothingDrawn.size > 0, 'flag false: the Thar is STILL locked (Diamond order is always on)');

  setFlag('true');
  check(/Gold locked: 5 Silver locations pending/.test(String(campaignLevelLockReason('ASM', { BSM: pending }))), 'flag true: campaign rule as before',
    String(campaignLevelLockReason('ASM', { BSM: pending })));
  check(separateDrawLockReason(plans[1], plans, { done: 0, total: 2 }) === tharMsg, 'flag true: the same Thar lock');
  setFlag('TRUE ');
  check(isLevelOrderEnforced(), 'flag value is case / space tolerant');
  setFlag('false');
}

// ------------------------------------------------------------------ B. source
function partB() {
  console.log('B. wiring (source)');
  const svc = read('src/server/luckyDrawService.ts');
  check(/if \(!isLevelOrderEnforced\(\)\) return;\s*\n\s*const targetIdx = LEVEL_ORDER\.indexOf\(drawLevel\);/.test(svc), 'assertLevelUnlocked returns early when the flag is false');
  check(/if \(!isLevelOrderEnforced\(\)\) return null;\s*\n\s*const targetIdx = LEVEL_ORDER\.indexOf\(target\);/.test(svc), 'campaignLevelLockReason returns null when the flag is false');
  check((svc.match(/await assertLevelUnlocked\(pool, drawLevel, zsmId, conflicts/g) || []).length === 2, 'createDrawBatch + executeCompleteDrawBatch still call the gate');
  check(/await assertLevelUnlocked\(pool, drawLevel, zsmId\);/.test(read('src/server/drawWorkflowService.ts')), 'workflow execute-draw still calls the gate');
  check(!/isLevelOrderEnforced/.test(read('src/server/zsmSubDraw.ts')), 'the Thar lock does not follow the flag (always on)');
  check(/levelOrderEnforced: orderEnforced/.test(read('src/server/drawWorkflowService.ts')), 'workflow status reports the flag');
  const ui = read('src/pages/admin/HierarchicalDrawWorkflow.tsx');
  check(/const isLevelOrderLocked = /.test(ui) && /if \(!wf \|\| !isLevelOrderOn\(wf\)\) return false;/.test(ui), 'operator screen: no level lock when the server does not enforce the order');
  check(/data-testid=\{`level-step-\$\{lvl\}`\}/.test(ui) && /setActiveLevel\(lvl\);/.test(ui), 'operator screen: Silver / Gold / Platinum / Diamond steps open that level');
  check(/every pending and completed draw of both Diamonds/.test(ui), 'Gold / Platinum / Diamond dropdown lists pending + completed draws of both Diamonds');
  check(/data-testid="campaign-level-progress"/.test(ui), 'per-level progress line kept');
  for (const f of ['.env.example', 'release/.env.production.example']) {
    check(/^DRAW_ENFORCE_LEVEL_ORDER=false$/m.test(read(f)), `${f} lists DRAW_ENFORCE_LEVEL_ORDER=false`);
  }
}

// ------------------------------------------------------------------ C. DB fixture
async function partC() {
  console.log('C. two Diamonds, zero Silver draws, flag false (dhanlakshmi_local_test)');
  const url = String(process.env.DATABASE_URL || '').replace(/^"|"$/g, '');
  let u: URL;
  try { u = new URL(url); } catch { console.log('  SKIP  no DATABASE_URL'); return; }
  if (!['localhost', '127.0.0.1'].includes(u.hostname) || u.pathname.replace(/^\//, '') !== 'dhanlakshmi_local_test') {
    console.log('  SKIP  DATABASE_URL is not localhost/dhanlakshmi_local_test'); return;
  }
  const pool: any = mysql.createPool({ uri: url, connectionLimit: 8 });
  try {
    try { await pool.query('SELECT 1'); } catch (e: any) { console.log(`  SKIP  test DB unreachable (${e.message})`); return; }
    resetSubDrawColumnCache();
    if (!(await hasSubDrawColumn(pool))) { console.log('  SKIP  draw_batches.sub_draw missing on the test DB'); return; }
    await fixture(pool);
  } finally {
    await pool.end();
  }
}

async function fixture(pool: any) {
  setFlag('false');
  process.env.LOAN_NUMBER_PATTERN = process.env.LOAN_NUMBER_PATTERN || '^(?:[A-Z]{2}[0-9]{9}|ZZT[0-9]+-[A-Z0-9-]+)$';
  const tag = `ZZT${Date.now().toString().slice(-7)}`;
  const ids: any = { hu: [] as number[], loc: [] as number[], ret: [] as number[], prize: [] as number[], cust: [] as number[], coupons: [] as string[], zsm: [] as number[] };
  let seq = 0;
  const phone = () => `6${tag.slice(3)}${String(++seq).padStart(2, '0')}`.slice(0, 10);
  const hu = async (role: string, parentId: number | null, parentPath: string, label: string) => {
    const [r]: any = await pool.query(
      `INSERT INTO hierarchy_users (role, parent_id, name, full_name, phone, password_hash, status) VALUES (?, ?, ?, ?, ?, 'x', 'Active')`,
      [role, parentId, `${tag}_${label}`, `${tag} ${label}`, phone()]
    );
    const id = Number(r.insertId);
    const p = `${parentPath}${id}/`;
    await pool.query('UPDATE hierarchy_users SET path = ? WHERE id = ?', [p, id]);
    ids.hu.push(id);
    return { id, path: p };
  };
  const MAIN_QTY = 3;
  const CUST_PER_LOC = 4;

  try {
    const prize: Record<string, number> = {};
    for (const key of ['SILVER', 'GOLD', 'PLAT', 'MAINP', 'THAR']) {
      const [pr]: any = await pool.query('INSERT INTO prizes (name, tier, total_quantity, drawn_quantity) VALUES (?, 1, 100, 0)', [`${tag}_${key}`]);
      prize[key] = Number(pr.insertId); ids.prize.push(prize[key]);
    }
    const build = async (label: 'A' | 'B') => {
      const zsm = await hu('ZSM', null, '/', `ZSM_${label}`);
      ids.zsm.push(zsm.id);
      const rsm = await hu('RSM', zsm.id, zsm.path, `RSM_${label}`);
      const asm = await hu('ASM', rsm.id, rsm.path, `ASM_${label}`);
      const bsm = await hu('BSM', asm.id, asm.path, `BSM_${label}`);
      const rule = async (lvl: string, prizeId: number) => pool.query(
        `INSERT INTO zsm_draw_rules (zsm_id, tier_level, min_coupons, max_coupons, condition_name, total_gifts, gift_breakdown) VALUES (?, ?, ?, NULL, ?, 1, ?)`,
        [zsm.id, lvl, lvl === 'BSM' ? 1 : 0, `${tag} ${lvl}`, JSON.stringify([{ prize_id: prizeId, name: `${tag}_${lvl}`, quantity: 1, tier: 1 }])]
      );
      await rule('BSM', prize.SILVER);
      await rule('ASM', prize.GOLD);
      await rule('RSM', prize.PLAT);
      await pool.query(
        `INSERT INTO zsm_draw_rules (zsm_id, tier_level, min_coupons, max_coupons, condition_name, total_gifts, gift_breakdown) VALUES (?, 'ZSM', 0, NULL, ?, ?, ?)`,
        [zsm.id, `${tag} ZSM`, MAIN_QTY + 1, JSON.stringify([
          { prize_id: prize.THAR, name: 'Thar', quantity: 1, tier: 1, separate_draw: 'THAR' },
          { prize_id: prize.MAINP, name: `${tag}_MAINP`, quantity: MAIN_QTY, tier: 2 },
        ])]
      );
      for (const p of Object.values(prize)) {
        await pool.query('INSERT INTO zsm_prize_inventory (zsm_id, prize_id, allocated_quantity, drawn_quantity) VALUES (?, ?, 20, 0)', [zsm.id, p]);
      }
      const locs: number[] = [];
      const custLoc = new Map<number, number>();
      for (let i = 1; i <= 2; i++) {
        const [lr]: any = await pool.query('INSERT INTO locations (zsm_id, location_name, base_name) VALUES (?, ?, ?)', [zsm.id, `${tag}_${label}_LOC${i}`, `${tag}_${label}_LOC${i}`]);
        const loc = Number(lr.insertId); ids.loc.push(loc); locs.push(loc);
        await pool.query('INSERT INTO bsm_locations (bsm_id, location_id) VALUES (?, ?)', [bsm.id, loc]);
        const [rr]: any = await pool.query(
          `INSERT INTO retailers (shop_name, owner_name, contact_no, role, payment_status, is_disqualified, bsm_id, location_id) VALUES (?, ?, ?, 'Retailer', 'Paid', 0, ?, ?)`,
          [`${tag}_${label}_SHOP${i}`, `${tag} owner`, phone(), bsm.id, loc]
        );
        const ret = Number(rr.insertId); ids.ret.push(ret);
        for (let c = 1; c <= CUST_PER_LOC; c++) {
          const loan = `${tag}-${label}${i}${c}`;
          const [cr]: any = await pool.query('INSERT INTO customers (name, mobile, is_disqualified, loan_number) VALUES (?, ?, 0, ?)', [`${tag}_${label}${i}${c}`, phone(), loan]);
          const cust = Number(cr.insertId); ids.cust.push(cust);
          custLoc.set(cust, loc);
          const code = `${tag}${label}${i}${c}`;
          await pool.query(
            `INSERT INTO coupons (id, serial_no, status, retailer_id, location_id, bsm_id, zsm_id, rsm_id, asm_id, is_winner) VALUES (?, ?, 'Assigned', ?, ?, ?, ?, ?, ?, 0)`,
            [code, code, ret, loc, bsm.id, zsm.id, rsm.id, asm.id]
          );
          await pool.query(
            `INSERT INTO customer_coupons (customer_id, coupon_id, amount, loan_number, retailer_id, location_id, bsm_id, asm_id, rsm_id, zsm_id) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`,
            [cust, code, loan, ret, loc, bsm.id, asm.id, rsm.id, zsm.id]
          );
          ids.coupons.push(code);
        }
      }
      return { zsm: zsm.id, rsm: rsm.id, asm: asm.id, locs, custLoc };
    };
    const A = await build('A');
    const B = await build('B');
    setDiamondCampaignZsmIdsForTests([A.zsm, B.zsm]);
    const [[silverDone]]: any = await pool.query("SELECT COUNT(*) n FROM draw_batches WHERE zsm_id IN (?) AND draw_level = 'BSM'", [[A.zsm, B.zsm]]);
    check(Number(silverDone.n) === 0, 'fixture: zero Silver draws done');

    let gateErr = '';
    try { for (const l of ['ASM', 'RSM', 'ZSM'] as const) await assertLevelUnlocked(pool, l, A.zsm); } catch (e: any) { gateErr = e.message; }
    check(gateErr === '', 'assertLevelUnlocked never blocks with the flag false', gateErr);

    // Gold first (direct service path = /api/draw/batch/execute-complete)
    const gold = await executeCompleteDrawBatch(pool, { drawLevel: 'ASM', zsmId: A.zsm, scopeId: A.asm, adminUserId: 1 });
    check(gold.total_winners_count === 1 && Number(gold.winners[0].prize_id) === prize.GOLD, 'Gold draw succeeds with zero Silver draws');
    const goldCust = Number(gold.winners[0].customer_id);
    const again = await executeCompleteDrawBatch(pool, { drawLevel: 'ASM', zsmId: A.zsm, scopeId: A.asm, adminUserId: 1 });
    check(Boolean(again.recovered) && again.batch_id === gold.batch_id, 'each scope only once: a second Gold call returns the same batch');

    // Platinum via the workflow execute-draw path
    const plat: any = await executeWorkflowDraw(pool, { operator: { id: 1 } as any, drawLevel: 'RSM', scopeId: A.rsm, zsmId: A.zsm });
    check(plat.total_winners_count === 1 && Number(plat.winners[0].prize_id) === prize.PLAT, 'Platinum draw (workflow execute-draw) succeeds with zero Silver / Gold-incomplete');
    check(Number(plat.winners[0].customer_id) !== goldCust, 'Platinum winner is not the Gold winner');

    // Diamond (flag false): the Thar is refused until BOTH 116-prize draws are done, then succeeds
    const pvThar = await previewDrawScope(pool, 'ZSM', A.zsm, A.zsm, undefined, 'THAR');
    const tharLock = (d: number) => `Thar draws open after both Diamond ${MAIN_QTY}-prize draws are complete (${d}/2)`;
    check(pvThar.is_locked && pvThar.lock_reason === tharLock(0), 'Thar preview locked before the 116-prize draws, even with the flag false', pvThar.lock_reason || '');
    let tharErr = '';
    try { await executeCompleteDrawBatch(pool, { drawLevel: 'ZSM', zsmId: A.zsm, scopeId: A.zsm, adminUserId: 1, subDraw: 'THAR' }); } catch (e: any) { tharErr = e.message; }
    check(tharErr === tharLock(0), 'Thar draw refused before the 116-prize draws', tharErr);
    const main = await executeCompleteDrawBatch(pool, { drawLevel: 'ZSM', zsmId: A.zsm, scopeId: A.zsm, adminUserId: 1, subDraw: 'MAIN' });
    check(main.total_winners_count === MAIN_QTY && main.winners.every((w: any) => Number(w.prize_id) === prize.MAINP), 'Diamond A 116-prize (main) draw succeeds');
    const mainB = await executeCompleteDrawBatch(pool, { drawLevel: 'ZSM', zsmId: B.zsm, scopeId: B.zsm, adminUserId: 1, subDraw: 'MAIN' });
    check(mainB.total_winners_count === MAIN_QTY, 'Diamond B 116-prize (main) draw succeeds (any order between the two)');
    const thar = await executeCompleteDrawBatch(pool, { drawLevel: 'ZSM', zsmId: A.zsm, scopeId: A.zsm, adminUserId: 1, subDraw: 'THAR' });
    check(thar.total_winners_count === 1 && Number(thar.winners[0].prize_id) === prize.THAR, 'Diamond Thar draw succeeds after both 116-prize draws');

    // one win per customer across every level
    const all = [...gold.winners, ...plat.winners, ...thar.winners, ...main.winners, ...mainB.winners].map((w: any) => Number(w.customer_id));
    check(new Set(all).size === all.length, 'no customer won twice (Gold, Platinum, Thar, both mains)', JSON.stringify(all));

    // the Gold winner is left out of the later Silver pool of their location
    const goldLoc = A.custLoc.get(goldCust)!;
    const winnersInLoc = all.filter((c) => A.custLoc.get(c) === goldLoc).length;
    const pvSilver = await previewDrawScope(pool, 'BSM', A.zsm, goldLoc);
    check(Number(pvSilver.eligible_unique_customers) === CUST_PER_LOC - winnersInLoc,
      'Silver pool of the Gold winner\'s location excludes earlier winners', `${pvSilver.eligible_unique_customers} vs ${CUST_PER_LOC - winnersInLoc}`);
    if (Number(pvSilver.eligible_unique_customers) > 0) {
      const silver = await executeCompleteDrawBatch(pool, { drawLevel: 'BSM', zsmId: A.zsm, scopeId: goldLoc, adminUserId: 1 });
      check(!all.includes(Number(silver.winners[0].customer_id)), 'Silver winner never won at Gold / Platinum / Diamond');
    }

    // each Diamond only its own stock
    const drawnOf = async (zsmId: number) => {
      const [inv]: any = await pool.query('SELECT prize_id, drawn_quantity FROM zsm_prize_inventory WHERE zsm_id = ? AND prize_id IN (?, ?)', [zsmId, prize.THAR, prize.MAINP]);
      return Object.fromEntries(inv.map((r: any) => [Number(r.prize_id), Number(r.drawn_quantity)]));
    };
    const drawnA = await drawnOf(A.zsm);
    const drawnB = await drawnOf(B.zsm);
    check(drawnA[prize.THAR] === 1 && drawnA[prize.MAINP] === MAIN_QTY && drawnB[prize.THAR] === 0 && drawnB[prize.MAINP] === MAIN_QTY,
      'each Diamond used only its own stock', JSON.stringify({ drawnA, drawnB }));

    // allocation missing still blocks that one draw (Diamond B, Thar)
    await pool.query('UPDATE zsm_prize_inventory SET allocated_quantity = 0 WHERE zsm_id = ? AND prize_id = ?', [B.zsm, prize.THAR]);
    let allocErr = '';
    try { await executeCompleteDrawBatch(pool, { drawLevel: 'ZSM', zsmId: B.zsm, scopeId: B.zsm, adminUserId: 1, subDraw: 'THAR' }); } catch (e: any) { allocErr = e.message; }
    check(/alloc|in stock|inventory/i.test(allocErr), 'missing allocation still blocks that draw', allocErr.slice(0, 160));

    // proofs
    const proofs = await Promise.all([gold, plat, thar, main, mainB].map((b: any) => verifyDrawBatchProof(pool, b.batch_id)));
    check(proofs.every((p: any) => p.status === 'MATCH'), 'proofs verify MATCH', proofs.map((p: any) => p.status).join(','));

    // revert order follows the actual draw order: the Thar was drawn after the main draw
    let revErr = '';
    try { await revertDrawBatch(pool, main.batch_id, 1, '127.0.0.1', 'fixture revert test'); } catch (e: any) { revErr = e.message; }
    check(/first: it was drawn after this Diamond draw/.test(revErr), 'reverting the earlier main draw is refused while the later Thar is live', revErr);
    await revertDrawBatch(pool, thar.batch_id, 1, '127.0.0.1', 'fixture revert test');
    await revertDrawBatch(pool, main.batch_id, 1, '127.0.0.1', 'fixture revert test');
    const [[left]]: any = await pool.query("SELECT COUNT(*) n FROM draw_batches WHERE zsm_id = ? AND draw_level = 'ZSM' AND status <> 'REVERTED'", [A.zsm]);
    check(Number(left.n) === 0, 'Thar then main reverted');
  } finally {
    setDiamondCampaignZsmIdsForTests(null);
    const q = (sql: string, prm: any[]) => pool.query(sql, prm).catch((e: any) => console.error('cleanup:', sql.slice(0, 60), e.message));
    if (ids.zsm.length) {
      const [bs]: any = await pool.query('SELECT batch_id FROM draw_batches WHERE zsm_id IN (?)', [ids.zsm]);
      const batches = (bs || []).map((b: any) => b.batch_id);
      if (batches.length) {
        await q('DELETE FROM winners WHERE batch_id IN (?)', [batches]);
        await q('DELETE FROM winners_reverted WHERE batch_id IN (?)', [batches]);
        await q('DELETE FROM draw_batch_proofs WHERE batch_id IN (?)', [batches]);
        await q('DELETE FROM draw_revert_audit_logs WHERE batch_id IN (?)', [batches]);
        await q('DELETE FROM draw_audits WHERE draw_hash IN (?)', [batches]);
      }
      await q('DELETE FROM draw_batches WHERE zsm_id IN (?)', [ids.zsm]);
    }
    if (ids.cust.length) await q('DELETE FROM customer_coupons WHERE customer_id IN (?)', [ids.cust]);
    if (ids.coupons.length) await q('DELETE FROM coupons WHERE id IN (?)', [ids.coupons]);
    if (ids.cust.length) await q('DELETE FROM customers WHERE id IN (?)', [ids.cust]);
    if (ids.prize.length) {
      await q('DELETE FROM draw_audits WHERE prize_id IN (?)', [ids.prize]);
      await q('DELETE FROM zsm_prize_inventory WHERE prize_id IN (?)', [ids.prize]);
    }
    if (ids.zsm.length) await q('DELETE FROM zsm_draw_rules WHERE zsm_id IN (?)', [ids.zsm]);
    if (ids.ret.length) await q('DELETE FROM retailers WHERE id IN (?)', [ids.ret]);
    if (ids.loc.length) {
      await q('DELETE FROM bsm_locations WHERE location_id IN (?)', [ids.loc]);
      await q('DELETE FROM locations WHERE id IN (?)', [ids.loc]);
    }
    if (ids.prize.length) await q('DELETE FROM prizes WHERE id IN (?)', [ids.prize]);
    for (const id of [...ids.hu].reverse()) await q('DELETE FROM hierarchy_users WHERE id = ?', [id]);
  }
}

(async () => {
  const saved = process.env.DRAW_ENFORCE_LEVEL_ORDER;
  partA();
  partB();
  await partC();
  setFlag(saved);
  console.log(`\nRESULTS: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('❌ [FAIL] suite error:', e?.message || e);
  process.exit(1);
});
