/**
 * Diamond (ZSM level) two draws per Diamond: MAIN (every gift except the Thar, one spin) and THAR
 * (the Thar alone, its own draw), configured by "separate_draw": "THAR" in the ZSM gift_breakdown
 * (migration 20261204_001_zsm_separate_sub_draw).
 *
 * Part A (pure, always runs): split of the breakdown, names, per-draw batch state, legacy single
 *   117-prize batch, lock reason, campaign progress (level complete only when BOTH draws of BOTH
 *   Diamonds are done).
 * Part B (source guards, always runs): routes pass subDraw, Revert ALL reverts newest first, single
 *   revert refuses MAIN while THAR is drawn, the operator UI keys Diamond draws by "<id>:<SUB>" and
 *   shows ONE featured winner card for the Thar.
 * Part C (dhanlakshmi_local_test only; SKIPPED when the DB is unreachable or the migration is not
 *   applied there): a two-Diamond fixture campaign (rows tagged ZZT<run>, removed in finally):
 *   MAIN gives N winners without the Thar; THAR is locked before and unlocked after; THAR gives one
 *   winner who never won before; reverting MAIN while THAR is drawn is refused; reverting THAR then
 *   MAIN re-locks THAR; Revert ALL Diamond reverts both; proofs verify MATCH.
 *
 * Run: npx tsx tests/diamond_two_draws.test.ts
 */
import 'dotenv/config';
// These checks are about the ENFORCED order (DRAW_ENFORCE_LEVEL_ORDER=true: Thar after the 116-prize
// draw); the no-order default is covered by tests/draw_any_level_order.test.ts.
process.env.DRAW_ENFORCE_LEVEL_ORDER = 'true';
import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import {
  MAIN_SUB_DRAW,
  normalizeSubDraw,
  splitZsmBreakdown,
  subDrawScopeName,
  resolveSubDrawStates,
  separateDrawLockReason,
  isMainDrawDone,
  subDrawWhere,
  resetSubDrawColumnCache,
  hasSubDrawColumn,
} from '../src/server/zsmSubDraw';
import {
  isScopePending,
  summarizeCampaignLevel,
  previewDrawScope,
  executeCompleteDrawBatch,
  revertDrawBatch,
  verifyDrawBatchProof,
  getDrawScopes,
} from '../src/server/luckyDrawService';
import { loadConflictingLoans } from '../src/server/drawPool';
import { executeLevelResetAll, levelResetConfirmPhrase } from '../src/server/drawRevertService';

let passed = 0;
let failed = 0;
function check(cond: boolean, name: string, detail = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${detail ? ' — ' + detail : ''}`); }
}

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// ------------------------------------------------------------------ A. pure
function partA() {
  console.log('A. split, names, state, lock, progress (pure)');
  const breakdown = [
    { prize_id: 42, name: 'Thar', quantity: 1, tier: 1, separate_draw: 'THAR' },
    { prize_id: 43, name: 'Mobile', quantity: 5, tier: 2 },
    { prize_id: 49, name: 'Wall Clock', quantity: 111, tier: 3 },
  ];
  const plans = splitZsmBreakdown(breakdown);
  check(plans.length === 2 && plans[0].key === 'MAIN' && plans[1].key === 'THAR', 'MAIN first, then THAR', JSON.stringify(plans.map((p) => p.key)));
  check(plans[0].total === 116 && !plans[0].gifts.some((g) => g.prize_id === 42), 'MAIN = 116 prizes, no Thar');
  check(plans[1].total === 1 && plans[1].gifts[0].prize_id === 42, 'THAR = the Thar alone');
  check(plans[0].total + plans[1].total === 117, 'stock per Diamond unchanged: 116 + 1 = 117');
  check(splitZsmBreakdown(breakdown.map(({ separate_draw, ...g }) => g)).length === 1, 'no marker -> one draw (old behaviour)');
  check(subDrawScopeName(472, plans[0]) === 'Diamond #472: 116 prizes', 'MAIN name', subDrawScopeName(472, plans[0]));
  check(subDrawScopeName(472, plans[1]) === 'Diamond #472: Thar (grand prize)', 'THAR name', subDrawScopeName(472, plans[1]));
  check(normalizeSubDraw('ZSM', 'thar') === 'THAR' && normalizeSubDraw('ZSM', '') === 'MAIN' && normalizeSubDraw('ZSM', "x'; --") === 'MAIN', 'normalizeSubDraw (ZSM)');
  check(normalizeSubDraw('BSM', 'THAR') === 'MAIN' && normalizeSubDraw('RSM', 'THAR') === 'MAIN', 'Silver/Gold/Platinum are always MAIN');
  check(subDrawWhere(true, 'ZSM', 'THAR').sql === ' AND sub_draw = ?' && subDrawWhere(false, 'ZSM', 'THAR').sql === '' && subDrawWhere(true, 'RSM', 'MAIN').sql === '',
    'sub_draw filter only for Diamond and only when the column exists');

  // batch state
  const done = (id: string, sub: string, n: number) => ({ batch_id: id, sub_draw: sub, status: 'COMPLETED', total_winners_count: n, revealed_winners_count: n });
  let st = resolveSubDrawStates(plans, []);
  check(!isMainDrawDone(st) && /Thar \(grand prize\) is locked: complete the 116-prize draw of Diamond #472 first\./.test(String(separateDrawLockReason(472, plans[1], plans, st))),
    'nothing drawn: THAR locked with a clear message', String(separateDrawLockReason(472, plans[1], plans, st)));
  check(separateDrawLockReason(472, plans[0], plans, st) === null, 'MAIN is never order-locked');
  st = resolveSubDrawStates(plans, [{ batch_id: 'M1', sub_draw: 'MAIN', status: 'IN_PROGRESS', total_winners_count: 116, revealed_winners_count: 3 }]);
  check(separateDrawLockReason(472, plans[1], plans, st) !== null, 'MAIN in progress: THAR still locked');
  st = resolveSubDrawStates(plans, [done('M1', 'MAIN', 116)]);
  check(isMainDrawDone(st) && separateDrawLockReason(472, plans[1], plans, st) === null && !st.get('THAR')!.completed, 'MAIN completed: THAR unlocked, not completed');
  st = resolveSubDrawStates(plans, [done('T1', 'THAR', 1), done('M1', 'MAIN', 116)]);
  check(st.get('THAR')!.completed?.batch_id === 'T1' && st.get('MAIN')!.completed?.batch_id === 'M1', 'each draw has its own batch');
  st = resolveSubDrawStates(plans, [done('OLD', 'MAIN', 117)]);
  check(st.get('THAR')!.completed?.batch_id === 'OLD' && st.get('THAR')!.legacy, 'legacy single 117-prize batch counts the Thar as drawn');
  st = resolveSubDrawStates(plans, [{ batch_id: 'OLD', status: 'COMPLETED', total_winners_count: 117, revealed_winners_count: 117 }]);
  check(st.get('MAIN')!.completed?.batch_id === 'OLD', 'rows without sub_draw (column absent) are MAIN');

  // campaign progress: two Diamonds x two draws
  const item = (zsm: number, sub: string, s: { done?: boolean; eligible?: boolean; waiting?: boolean }) => ({
    scope_id: zsm, sub_draw: sub, is_completed: Boolean(s.done), is_eligible: Boolean(s.eligible), waiting_on_previous_draw: Boolean(s.waiting), active_batch: null,
  });
  check(isScopePending(item(472, 'THAR', { waiting: true })), 'a THAR waiting for its MAIN draw counts as pending');
  const lists = (a: any[], b: any[]) => [{ zsm_id: 472, zsm_name: 'A', scopes: a }, { zsm_id: 589, zsm_name: 'B', scopes: b }];
  let p = summarizeCampaignLevel('ZSM', lists(
    [item(472, 'MAIN', { eligible: true }), item(472, 'THAR', { waiting: true })],
    [item(589, 'MAIN', { eligible: true }), item(589, 'THAR', { waiting: true })]));
  check(p.total === 4 && p.pending === 4 && p.completed === 0, 'Diamond level: 4 draws pending (2 per Diamond)', p.label);
  p = summarizeCampaignLevel('ZSM', lists(
    [item(472, 'MAIN', { done: true }), item(472, 'THAR', { done: true })],
    [item(589, 'MAIN', { done: true }), item(589, 'THAR', { eligible: true })]));
  check(p.pending === 1 && p.completed === 3, 'three draws done, one Thar pending -> level NOT complete', p.label);
  p = summarizeCampaignLevel('ZSM', lists(
    [item(472, 'MAIN', { done: true }), item(472, 'THAR', { done: true })],
    [item(589, 'MAIN', { done: true }), item(589, 'THAR', { done: true })]));
  check(p.pending === 0 && p.completed === 4, 'both draws of both Diamonds done -> level complete', p.label);
}

// ------------------------------------------------------------------ B. source guards
function partB() {
  console.log('B. routes, revert order, operator UI (source)');
  const server = read('server.ts');
  check((server.match(/subDraw: req\.body\.subDraw \? String\(req\.body\.subDraw\) : null/g) || []).length === 3,
    'batch/create (both paths) and execute-complete pass subDraw');
  check(/getScopePrizes\(pool, drawLevel, zsmId, scopeId, \(req\.query\.subDraw as string\) \|\| null\)/.test(server), '/api/draw/prizes passes subDraw');
  check(/const \{ operator, drawLevel, scopeId, zsmId, subDraw \} = req\.body;/.test(server), 'workflow execute-draw passes subDraw');
  const wf = read('src/server/drawWorkflowService.ts');
  check(/subDraw: params\.subDraw \?\? null/.test(wf) && /sub_draw: s\.sub_draw \|\| 'MAIN'/.test(wf), 'workflow service threads sub_draw');
  const rev = read('src/server/drawRevertService.ts');
  check(/zsm_id, created_at DESC, batch_id/.test(rev), 'Revert ALL reverts newest first (Thar before its main draw)');
  const svc = read('src/server/luckyDrawService.ts');
  check(/sub_draw <> \? AND status IN \('IN_PROGRESS', 'COMPLETED'\)/.test(svc) && /created_at > \?/.test(svc) && /first: it was drawn after this/.test(svc),
    'single revert refused while a later draw of the same Diamond is live');
  const ui = read('src/pages/admin/HierarchicalDrawWorkflow.tsx');
  check(/sub !== 'MAIN' \? `\$\{id\}:\$\{sub\}` : id/.test(ui), 'UI keys a Diamond separate draw as "<id>:<SUB>"');
  check(/subDraw: targetSubDraw/.test(ui) && /&subDraw=\$\{encodeURIComponent\(targetSubDraw\)\}/.test(ui), 'UI sends subDraw to batch/create and /api/draw/prizes');
  check(/featured-winner-card/.test(ui) && /winners-card-grid--featured/.test(read('src/index.css')), 'Thar winners screen: one featured winner card');
  check(/Boolean\(selectedItem\?\.is_locked\)/.test(ui), 'START is disabled for a locked Thar, with its lock reason');
  const up = read('migrations/20261204_001_zsm_separate_sub_draw.up.sql');
  const upSql = up.replace(/--.*$/gm, '').replace(/DROP TEMPORARY TABLE IF EXISTS `dl_seq`;/g, '');
  check(!/\b(DROP\s+TABLE|TRUNCATE|DELETE\s+FROM)\b/i.test(upSql), 'up migration: no DROP TABLE / TRUNCATE / DELETE');
}

// ------------------------------------------------------------------ C. DB fixture
async function partC() {
  console.log('C. two-Diamond fixture (dhanlakshmi_local_test)');
  const url = String(process.env.DATABASE_URL || '').replace(/^"|"$/g, '');
  let u: URL;
  try { u = new URL(url); } catch { console.log('  SKIP  no DATABASE_URL'); return; }
  if (!['localhost', '127.0.0.1'].includes(u.hostname) || u.pathname.replace(/^\//, '') !== 'dhanlakshmi_local_test') {
    console.log(`  SKIP  DATABASE_URL is not localhost/dhanlakshmi_local_test`); return;
  }
  const pool: any = mysql.createPool({ uri: url, connectionLimit: 8 });
  try {
    try { await pool.query('SELECT 1'); } catch (e: any) { console.log(`  SKIP  test DB unreachable (${e.message})`); return; }
    resetSubDrawColumnCache();
    if (!(await hasSubDrawColumn(pool))) {
      console.log('  SKIP  migration 20261204_001 not applied on the test DB (draw_batches.sub_draw missing)');
      return;
    }
    await fixture(pool);
  } finally {
    await pool.end();
  }
}

async function fixture(pool: any) {
  process.env.LOAN_NUMBER_PATTERN = process.env.LOAN_NUMBER_PATTERN || '^(?:[A-Z]{2}[0-9]{9}|ZZT[0-9]+-[A-Z0-9-]+)$';
  const tag = `ZZT${Date.now().toString().slice(-7)}`;
  const ids: any = { hu: [] as number[], loc: [] as number[], ret: [] as number[], prize: [] as number[], cust: [] as number[], coupons: [] as string[], zsm: [] as number[] };
  let seq = 0;
  const phone = () => `7${tag.slice(3)}${String(++seq).padStart(2, '0')}`.slice(0, 10);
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

  try {
    const prize: Record<string, number> = {};
    for (const key of ['LOWER', 'MAINP', 'THAR']) {
      const [pr]: any = await pool.query('INSERT INTO prizes (name, tier, total_quantity, drawn_quantity) VALUES (?, 1, 100, 0)', [`${tag}_${key}`]);
      prize[key] = Number(pr.insertId); ids.prize.push(prize[key]);
    }
    const build = async (label: 'A' | 'B') => {
      const zsm = await hu('ZSM', null, '/', `ZSM_${label}`);
      ids.zsm.push(zsm.id);
      const rsm = await hu('RSM', zsm.id, zsm.path, `RSM_${label}`);
      const asm = await hu('ASM', rsm.id, rsm.path, `ASM_${label}`);
      const bsm = await hu('BSM', asm.id, asm.path, `BSM_${label}`);
      for (const lvl of ['BSM', 'ASM', 'RSM'] as const) {
        await pool.query(
          `INSERT INTO zsm_draw_rules (zsm_id, tier_level, min_coupons, max_coupons, condition_name, total_gifts, gift_breakdown) VALUES (?, ?, ?, NULL, ?, 1, ?)`,
          [zsm.id, lvl, lvl === 'BSM' ? 1 : 0, `${tag} ${lvl}`, JSON.stringify([{ prize_id: prize.LOWER, name: `${tag}_LOWER`, quantity: 1, tier: 1 }])]
        );
      }
      await pool.query(
        `INSERT INTO zsm_draw_rules (zsm_id, tier_level, min_coupons, max_coupons, condition_name, total_gifts, gift_breakdown) VALUES (?, 'ZSM', 0, NULL, ?, ?, ?)`,
        [zsm.id, `${tag} ZSM`, MAIN_QTY + 1, JSON.stringify([
          { prize_id: prize.THAR, name: 'Thar', quantity: 1, tier: 1, separate_draw: 'THAR' },
          { prize_id: prize.MAINP, name: `${tag}_MAINP`, quantity: MAIN_QTY, tier: 2 },
        ])]
      );
      for (const p of [prize.LOWER, prize.MAINP, prize.THAR]) {
        await pool.query('INSERT INTO zsm_prize_inventory (zsm_id, prize_id, allocated_quantity, drawn_quantity) VALUES (?, ?, 50, 0)', [zsm.id, p]);
      }
      const locs: number[] = [];
      for (let i = 1; i <= 2; i++) {
        const [lr]: any = await pool.query('INSERT INTO locations (zsm_id, location_name, base_name) VALUES (?, ?, ?)', [zsm.id, `${tag}_${label}_LOC${i}`, `${tag}_${label}_LOC${i}`]);
        const loc = Number(lr.insertId); ids.loc.push(loc); locs.push(loc);
        await pool.query('INSERT INTO bsm_locations (bsm_id, location_id) VALUES (?, ?)', [bsm.id, loc]);
        const [rr]: any = await pool.query(
          `INSERT INTO retailers (shop_name, owner_name, contact_no, role, payment_status, is_disqualified, bsm_id, location_id) VALUES (?, ?, ?, 'Retailer', 'Paid', 0, ?, ?)`,
          [`${tag}_${label}_SHOP${i}`, `${tag} owner`, phone(), bsm.id, loc]
        );
        const ret = Number(rr.insertId); ids.ret.push(ret);
        for (let c = 1; c <= 3; c++) {
          const loan = `${tag}-${label}${i}${c}`;
          const [cr]: any = await pool.query('INSERT INTO customers (name, mobile, is_disqualified, loan_number) VALUES (?, ?, 0, ?)', [`${tag}_${label}${i}${c}`, phone(), loan]);
          const cust = Number(cr.insertId); ids.cust.push(cust);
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
      // lower levels already done (fake completed batches) so the Diamond level is open
      let n = 0;
      for (const [lvl, sid] of [['BSM', locs[0]], ['BSM', locs[1]], ['ASM', asm.id], ['RSM', rsm.id]] as const) {
        await pool.query(
          `INSERT INTO draw_batches (batch_id, draw_level, zsm_id, scope_id, scope_name, total_winners_count, revealed_winners_count, status, completed_at)
           VALUES (?, ?, ?, ?, ?, 1, 1, 'COMPLETED', NOW())`,
          [`${tag}_${label}_F${++n}`, lvl, zsm.id, sid, tag]
        );
      }
      return zsm.id;
    };
    const A = await build('A');
    const B = await build('B');
    const only = [A, B];
    const run = (zsmId: number, subDraw: string) =>
      executeCompleteDrawBatch(pool, { drawLevel: 'ZSM', zsmId, scopeId: zsmId, adminUserId: 1, subDraw, testOnlyCampaignZsmIds: only });
    const zsmItems = async (zsmId: number) => getDrawScopes(pool, 'ZSM', zsmId, await loadConflictingLoans(pool));
    const progress = async () =>
      summarizeCampaignLevel('ZSM', [
        { zsm_id: A, zsm_name: 'A', scopes: await zsmItems(A) },
        { zsm_id: B, zsm_name: 'B', scopes: await zsmItems(B) },
      ]);

    let items = await zsmItems(A);
    check(items.length === 2 && items[0].sub_draw === 'MAIN' && items[1].sub_draw === 'THAR', 'list: two Diamond draws per Diamond', JSON.stringify(items.map((i: any) => i.scope_name)));
    check(items[0].scope_name === `Diamond #${A}: ${MAIN_QTY} prizes` && items[1].scope_name === `Diamond #${A}: Thar (grand prize)`, 'list names');
    check(items[1].waiting_on_previous_draw && !items[1].is_eligible && /complete the 3-prize draw/.test(items[1].lock_reason), 'THAR locked before MAIN', items[1].lock_reason);
    let err = '';
    try { await run(A, 'THAR'); } catch (e: any) { err = e.message; }
    check(/Thar \(grand prize\) is locked/.test(err), 'THAR draw refused before MAIN', err);

    const mainA = await run(A, 'MAIN');
    check(mainA.total_winners_count === MAIN_QTY && mainA.winners.every((w: any) => Number(w.prize_id) === prize.MAINP), 'MAIN: N winners, no Thar', `${mainA.total_winners_count}`);
    check(mainA.sub_draw === 'MAIN' && /^BATCH_ZSM_\d+_\d+$/.test(mainA.batch_id), 'MAIN batch identity');
    const pv = await previewDrawScope(pool, 'ZSM', A, A, undefined, 'THAR');
    check(!pv.is_locked && pv.total_gifts === 1 && pv.gift_breakdown.length === 1 && pv.gift_breakdown[0].prize_id === prize.THAR, 'THAR unlocked after MAIN', pv.lock_reason || '');
    let p = await progress();
    check(p.pending === 3 && p.completed === 1, 'Diamond level not complete after one MAIN', p.label);

    const tharA = await run(A, 'THAR');
    const mainCust = new Set(mainA.winners.map((w: any) => Number(w.customer_id)));
    check(tharA.total_winners_count === 1 && Number(tharA.winners[0].prize_id) === prize.THAR, 'THAR: exactly one winner, the Thar');
    check(!mainCust.has(Number(tharA.winners[0].customer_id)), 'THAR winner never won before');
    check(tharA.batch_id.includes('_THAR_') && tharA.scope_name === `Diamond #${A}: Thar (grand prize)`, 'THAR batch identity + name', tharA.batch_id);
    const [[subRow]]: any = await pool.query('SELECT sub_draw FROM draw_batches WHERE batch_id = ?', [tharA.batch_id]);
    check(subRow?.sub_draw === 'THAR', 'draw_batches.sub_draw = THAR');
    const again = await run(A, 'THAR');
    check(again.recovered && again.batch_id === tharA.batch_id, 'THAR is idempotent (second call returns the same batch)');
    check((await verifyDrawBatchProof(pool, mainA.batch_id)).status === 'MATCH' && (await verifyDrawBatchProof(pool, tharA.batch_id)).status === 'MATCH', 'proofs verify MATCH (MAIN + THAR)');

    await run(B, 'MAIN');
    p = await progress();
    check(p.pending === 1 && p.completed === 3, "three draws done, B's Thar pending -> level NOT complete", p.label);
    await run(B, 'THAR');
    p = await progress();
    check(p.pending === 0 && p.completed === 4, 'both draws of both Diamonds done -> level complete', p.label);

    // single revert: MAIN refused while THAR is drawn; THAR then MAIN re-locks THAR
    err = '';
    try { await revertDrawBatch(pool, mainA.batch_id, 1, '127.0.0.1', 'fixture revert test'); } catch (e: any) { err = e.message; }
    check(/first: it was drawn after this Diamond draw/.test(err), 'revert MAIN refused while THAR is drawn', err);
    await revertDrawBatch(pool, tharA.batch_id, 1, '127.0.0.1', 'fixture revert test');
    await revertDrawBatch(pool, mainA.batch_id, 1, '127.0.0.1', 'fixture revert test');
    items = await zsmItems(A);
    check(!items[0].is_completed && items[1].waiting_on_previous_draw, 'after reverting THAR + MAIN: MAIN pending, THAR locked again');
    check((await verifyDrawBatchProof(pool, tharA.batch_id)).status === 'MATCH', 'reverted THAR proof still MATCH');

    // Revert ALL Diamond (fixture Diamonds only): reverts both draws of B
    const res: any = await executeLevelResetAll(pool, {
      drawLevel: 'ZSM', reason: 'fixture revert all test', confirmPhrase: levelResetConfirmPhrase('ZSM'),
      adminId: 1, adminIp: '127.0.0.1', testOnlyZsmIds: only,
    });
    const [left]: any = await pool.query("SELECT COUNT(*) n FROM draw_batches WHERE zsm_id IN (?) AND draw_level = 'ZSM' AND status <> 'REVERTED'", [only]);
    check(Number(left[0].n) === 0, 'Revert ALL Diamond reverts MAIN and THAR', JSON.stringify(res?.summary || res).slice(0, 200));
  } finally {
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
  partA();
  partB();
  await partC();
  console.log(`\nRESULTS: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('❌ [FAIL] suite error:', e?.message || e);
  process.exit(1);
});
