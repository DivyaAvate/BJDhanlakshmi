/**
 * Campaign-wide draw order across ALL active ZSMs:
 *   all BSM locations of every ZSM -> all ASMs -> all RSMs -> the ZSM draws.
 *
 * Part A (pure): summarizeCampaignLevel + campaignLevelLockReason with two synthetic ZSMs.
 * Part B1 (dhanlakshmi_local_test, read-only): the real campaign-wide gate and status over every
 *   active ZSM (472 + 589); createDrawBatch / workflow execute-draw are refused with the same reason.
 * Part B2: a two-ZSM fixture campaign (rows tagged ZZT<run>, all removed in finally); every level is
 *   walked with the real gate restricted to the two fixture ZSMs (test-only option), so draws the
 *   shared test DB happens to have open do not interfere.
 *
 * Run: npx tsx tests/campaign_wide_level_order.test.ts
 */
import 'dotenv/config';
// These checks are about the ENFORCED campaign order (DRAW_ENFORCE_LEVEL_ORDER=true); the no-order
// default is covered by tests/draw_any_level_order.test.ts.
process.env.DRAW_ENFORCE_LEVEL_ORDER = 'true';
import mysql from 'mysql2/promise';
import {
  summarizeCampaignLevel,
  campaignLevelLockReason,
  assertLevelUnlocked,
  createDrawBatch,
  isScopePending,
  loadCampaignScopes,
  CampaignLevelProgress,
  DrawLevel,
} from '../src/server/luckyDrawService';
import { getWorkflowStatus, executeWorkflowDraw } from '../src/server/drawWorkflowService';

let passed = 0;
let failed = 0;
function assert(cond: boolean, msg: string, detail = '') {
  if (cond) { console.log(`  ✅ [PASS] ${msg}`); passed++; } else { console.error(`  ❌ [FAIL] ${msg}${detail ? ` — ${detail}` : ''}`); failed++; }
}

// ---------------------------------------------------------------- Part A: pure rule
const done = (id: number) => ({ scope_id: id, is_completed: true, is_eligible: false });
const pending = (id: number, extra: any = {}) => ({ scope_id: id, is_completed: false, is_eligible: true, ...extra });
const notEligible = (id: number) => ({ scope_id: id, is_completed: false, is_eligible: false }); // < 250 coupons / no loans
const inProgress = (id: number) => ({ scope_id: id, is_completed: false, is_eligible: false, active_batch: { batch_id: 'X' } });

type Lists = Record<DrawLevel, { a: any[]; b: any[] }>;
function progressOf(l: Lists): Record<DrawLevel, CampaignLevelProgress> {
  const mk = (lvl: DrawLevel) =>
    summarizeCampaignLevel(lvl, [
      { zsm_id: 1, zsm_name: 'A', scopes: l[lvl].a },
      { zsm_id: 2, zsm_name: 'B', scopes: l[lvl].b },
    ]);
  return { BSM: mk('BSM'), ASM: mk('ASM'), RSM: mk('RSM'), ZSM: mk('ZSM') };
}
const lock = (l: Lists, lvl: DrawLevel) => campaignLevelLockReason(lvl, progressOf(l));

function partA() {
  console.log('--- A. campaign-wide rule (2 synthetic ZSMs) ---');
  const l: Lists = {
    BSM: { a: [done(1), done(2), notEligible(3)], b: [done(11), pending(12)] },
    ASM: { a: [pending(101)], b: [pending(111)] },
    RSM: { a: [pending(201)], b: [pending(211)] },
    ZSM: { a: [pending(1)], b: [pending(2)] },
  };
  const r1 = lock(l, 'ASM');
  assert(r1 === 'Gold locked: 1 Silver location pending (Diamond 2: 1)', 'A all BSM done + B 1 pending -> ASM locked (same reason for both ZSMs)', String(r1));
  assert(lock(l, 'RSM')!.startsWith('Platinum locked: 1 Silver location pending') && lock(l, 'ZSM')!.startsWith('Diamond locked: 1 Silver location pending'),
    'RSM and ZSM report the lowest blocking level (BSM)');
  assert(progressOf(l).BSM.label === 'Silver: 3/4 completed (1: 2/2, 2: 1/2)', 'progress label (not-eligible scopes not counted)', progressOf(l).BSM.label);

  l.BSM.b = [done(11), done(12)];
  assert(lock(l, 'ASM') === null, "after B's last BSM -> ASM unlocked for both");
  assert(lock(l, 'RSM') === 'Platinum locked: 2 Gold scopes pending (Diamond 1: 1; Diamond 2: 1)', 'RSM locked by ASMs of both ZSMs', String(lock(l, 'RSM')));
  l.ASM.a = [done(101)];
  assert(lock(l, 'RSM') === 'Platinum locked: 1 Gold scope pending (Diamond 2: 1)', 'ZSM A ASM done, B pending -> RSM still locked for both', String(lock(l, 'RSM')));
  l.ASM.b = [done(111)];
  assert(lock(l, 'RSM') === null, "after B's last ASM -> RSM unlocked");
  assert(lock(l, 'ZSM') === 'Diamond locked: 2 Platinum scopes pending (Diamond 1: 1; Diamond 2: 1)', 'ZSM locked by RSMs', String(lock(l, 'ZSM')));
  l.RSM.a = [done(201)];
  l.RSM.b = [inProgress(211)];
  assert(lock(l, 'ZSM') === 'Diamond locked: 1 Platinum scope pending (Diamond 2: 1)', 'an IN_PROGRESS batch counts as pending', String(lock(l, 'ZSM')));
  l.RSM.b = [done(211)];
  assert(lock(l, 'ZSM') === null, 'all RSMs done -> ZSM draws unlocked');

  // Revert = the batch no longer counts (assembleDrawScopes ignores REVERTED): the scope is pending again
  l.BSM.a = [done(1), pending(2), notEligible(3)];
  assert(lock(l, 'ASM') === 'Gold locked: 1 Silver location pending (Diamond 1: 1)' && lock(l, 'RSM') !== null && lock(l, 'ZSM') !== null,
    'a reverted BSM re-locks ASM, RSM and ZSM');
  l.BSM.a = [done(1), done(2), notEligible(3)];

  // Allocation missing blocks and is named
  l.ASM.b = [pending(111, { allocation_missing: true }), notEligible(112)];
  assert(lock(l, 'RSM') === 'Platinum locked: 1 Gold scope pending (Diamond 2: 1, 1 allocation missing)', 'allocation-missing scope blocks with "allocation missing"', String(lock(l, 'RSM')));
  l.ASM.b = [done(111), notEligible(112)];
  assert(lock(l, 'RSM') === null, 'not-eligible scopes never block');

  // Never-started campaign: BSM needs at least one completed location
  const empty: Lists = { BSM: { a: [notEligible(1)], b: [] }, ASM: { a: [], b: [] }, RSM: { a: [], b: [] }, ZSM: { a: [], b: [] } };
  assert(lock(empty, 'ASM') === 'Gold locked: no Silver location has been completed yet', 'ASM stays locked until at least one BSM is completed');
  assert(isScopePending(pending(1)) && !isScopePending(done(1)) && !isScopePending(notEligible(1)) && isScopePending(inProgress(1)), 'isScopePending');
}

// ---------------------------------------------------------------- Part B: real gate on the test DB
const REQUIRED_DB = 'dhanlakshmi_local_test';

async function openTestPool(): Promise<any> {
  const url = String(process.env.DATABASE_URL || '').replace(/^"|"$/g, '');
  const u = new URL(url);
  if (u.pathname.replace(/^\//, '') !== REQUIRED_DB || !['127.0.0.1', 'localhost'].includes(u.hostname)) {
    throw new Error(`Refusing to run: DATABASE_URL must point to localhost/${REQUIRED_DB}`);
  }
  const pool: any = mysql.createPool({ uri: url, connectionLimit: 12 });
  const [[{ db }]]: any = await pool.query('SELECT DATABASE() AS db');
  if (db !== REQUIRED_DB) throw new Error(`Connected to ${db}, expected ${REQUIRED_DB}`);
  return pool;
}

const gateMsg = async (pool: any, level: DrawLevel, onlyZsmIds?: number[], zsmId?: number): Promise<string | null> => {
  try { await assertLevelUnlocked(pool, level, zsmId, undefined, onlyZsmIds); return null; } catch (e: any) { return String(e.message); }
};

/** B1: the real gate and status on the shared test DB (read-only; one draw attempt that must be refused). */
async function partB1(pool: any) {
  console.log('--- B1. real campaign on dhanlakshmi_local_test (every active ZSM) ---');
  const [zsms]: any = await pool.query("SELECT id FROM hierarchy_users WHERE role = 'ZSM' AND status = 'Active' ORDER BY id");
  const zsmIds = zsms.map((z: any) => Number(z.id));
  assert(zsmIds.includes(472) && zsmIds.includes(589), 'test DB has ZSM 472 and 589 active', JSON.stringify(zsmIds));

  const st: any = await getWorkflowStatus(pool, {}, { source: 'sql' });
  assert(st.zsmId === null && Array.isArray(st.zsms) && st.zsms.length === zsmIds.length, 'status is campaign-wide (no default ZSM)');
  const allItems = [...st.bsm.allLocations, ...st.asm.scopes, ...st.rsm.scopes, ...st.zsm.scopes];
  assert(allItems.every((it: any) => it.zsm_id && it.zsm_name), 'every list item carries zsm_id + zsm_name');
  assert(new Set(st.asm.scopes.map((s: any) => s.zsm_id)).size === 2, 'the ASM list holds the scopes of both ZSMs');
  assert(/^Silver: \d+\/\d+ completed \(472: \d+\/\d+, 589: \d+\/\d+\)$/.test(st.progress.BSM.label), 'progress label format', st.progress.BSM.label);

  // The draw paths use the campaign-wide gate (no zsmIds restriction): same reason for every ZSM
  const reason = await gateMsg(pool, 'ASM');
  const blocked = reason !== null;
  assert(!blocked || (await gateMsg(pool, 'ASM', undefined, 589)) === reason, 'the lock does not depend on the ZSM being drawn');
  if (blocked) {
    assert(st.asm.canAdvance === false && `Progression Blocked: ${st.asm.lockReason}` === reason, 'status ASM tab shows the same reason as the server gate', String(st.asm.lockReason));
    const asm589 = st.asm.scopes.find((s: any) => s.zsm_id === 589);
    let createErr = '';
    try { await createDrawBatch(pool, { drawLevel: 'ASM', zsmId: 589, scopeId: Number(asm589.scope_id), adminUserId: 1 }); } catch (e: any) { createErr = e.message; }
    assert(createErr === reason, 'createDrawBatch(ASM, ZSM 589) refused with the campaign-wide reason', createErr);
    let wfErr = '';
    try { await executeWorkflowDraw(pool, { operator: { id: 1, zsmId: null } as any, drawLevel: 'ASM', scopeId: Number(asm589.scope_id) }); } catch (e: any) { wfErr = e.message; }
    assert(wfErr === reason, 'workflow execute-draw refused with the campaign-wide reason (scope ZSM resolved, no default)', wfErr);
  } else {
    console.log('  (ASM is unlocked on the shared test DB right now: refusal checks run on the fixture campaign below)');
  }
}

/** B2: a two-ZSM fixture campaign; every level walked with the real gate restricted to the fixture ZSMs. */
async function partB2(pool: any) {
  console.log('--- B2. fixture campaign: ZSM A + ZSM B ---');
  process.env.LOAN_NUMBER_PATTERN = process.env.LOAN_NUMBER_PATTERN || '^(?:[A-Z]{2}[0-9]{9}|ZZT[0-9]+-[A-Z0-9-]+)$';
  const tag = `ZZT${Date.now().toString().slice(-7)}`;
  const ids: any = { hu: [] as number[], loc: [] as number[], ret: [] as number[], prize: [] as number[], cust: [] as number[], coupons: [] as string[], zsm: [] as number[] };
  let seq = 0;
  const phone = () => `8${tag.slice(3)}${String(++seq).padStart(2, '0')}`.slice(0, 10);
  const hu = async (role: string, parentId: number | null, parentPath: string, label: string) => {
    const [r]: any = await pool.query(
      `INSERT INTO hierarchy_users (role, parent_id, name, full_name, phone, password_hash, status) VALUES (?, ?, ?, ?, ?, 'x', 'Active')`,
      [role, parentId, `${tag}_${label}`, `${tag} ${label}`, phone()]
    );
    const id = Number(r.insertId);
    const path = `${parentPath}${id}/`;
    await pool.query('UPDATE hierarchy_users SET path = ? WHERE id = ?', [path, id]);
    ids.hu.push(id);
    return { id, path };
  };
  let batchSeq = 0;
  const fake = async (level: DrawLevel, zsmId: number, scopeId: number) => {
    const id = `${tag}_B${++batchSeq}`;
    await pool.query(
      `INSERT INTO draw_batches (batch_id, draw_level, zsm_id, scope_id, scope_name, total_winners_count, revealed_winners_count, status, completed_at)
       VALUES (?, ?, ?, ?, ?, 1, 1, 'COMPLETED', NOW())`,
      [id, level, zsmId, scopeId, tag]
    );
    return id;
  };

  try {
    // prizes: one per level + one prize that has NO allocation (used by ZSM B's ASM rule)
    const prize: Record<string, number> = {};
    for (const key of ['BSM', 'ASM', 'RSM', 'ZSM', 'NOALLOC']) {
      const [pr]: any = await pool.query('INSERT INTO prizes (name, tier, total_quantity, drawn_quantity) VALUES (?, 1, 100, 0)', [`${tag}_${key}_PRIZE`]);
      prize[key] = Number(pr.insertId); ids.prize.push(prize[key]);
    }

    const build = async (label: 'A' | 'B') => {
      const zsm = await hu('ZSM', null, '/', `ZSM_${label}`);
      ids.zsm.push(zsm.id);
      const rsm = await hu('RSM', zsm.id, zsm.path, `RSM_${label}`);
      const asm = await hu('ASM', rsm.id, rsm.path, `ASM_${label}`);
      const bsm = await hu('BSM', asm.id, asm.path, `BSM_${label}`);
      for (const lvl of ['BSM', 'ASM', 'RSM', 'ZSM'] as const) {
        const p = label === 'B' && lvl === 'ASM' ? prize.NOALLOC : prize[lvl];
        await pool.query(
          `INSERT INTO zsm_draw_rules (zsm_id, tier_level, min_coupons, max_coupons, condition_name, total_gifts, gift_breakdown)
           VALUES (?, ?, ?, NULL, ?, 1, ?)`,
          [zsm.id, lvl, lvl === 'BSM' ? 1 : 0, `${tag} ${lvl} rule`, JSON.stringify([{ prize_id: p, name: `${tag}_${lvl}_PRIZE`, quantity: 1, tier: 1 }])]
        );
        await pool.query('INSERT INTO zsm_prize_inventory (zsm_id, prize_id, allocated_quantity, drawn_quantity) VALUES (?, ?, 50, 0)', [zsm.id, prize[lvl]]);
      }
      const locs: number[] = [];
      for (let i = 1; i <= 2; i++) {
        const [lr]: any = await pool.query('INSERT INTO locations (zsm_id, location_name, base_name) VALUES (?, ?, ?)', [zsm.id, `${tag}_${label}_LOC${i}`, `${tag}_${label}_LOC${i}`]);
        const loc = Number(lr.insertId); ids.loc.push(loc); locs.push(loc);
        await pool.query('INSERT INTO bsm_locations (bsm_id, location_id) VALUES (?, ?)', [bsm.id, loc]);
        const [rr]: any = await pool.query(
          `INSERT INTO retailers (shop_name, owner_name, contact_no, role, payment_status, is_disqualified, bsm_id, location_id)
           VALUES (?, ?, ?, 'Retailer', 'Paid', 0, ?, ?)`,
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
      return { zsm: zsm.id, rsm: rsm.id, asm: asm.id, locs };
    };
    const A = await build('A');
    const B = await build('B');
    const only = [A.zsm, B.zsm];
    const gate = (lvl: DrawLevel, z?: number) => gateMsg(pool, lvl, only, z);
    const progress = async () => {
      const sc = await loadCampaignScopes(pool, ['BSM', 'ASM', 'RSM', 'ZSM'], undefined, only);
      const out: any = {};
      for (const l of ['BSM', 'ASM', 'RSM', 'ZSM'] as DrawLevel[]) out[l] = summarizeCampaignLevel(l, sc[l] || []);
      return out as Record<DrawLevel, CampaignLevelProgress>;
    };

    let p = await progress();
    assert(p.BSM.total === 4 && p.BSM.pending === 4 && p.ASM.total === 2 && p.RSM.total === 2 && p.ZSM.total === 2,
      'fixture: 2 eligible BSM locations per ZSM, 1 ASM / RSM / ZSM scope each', `${p.BSM.label} | ${p.ASM.label} | ${p.RSM.label} | ${p.ZSM.label}`);
    assert(p.ASM.by_zsm.find((z) => z.zsm_id === B.zsm)?.allocation_missing === 1 && p.ASM.by_zsm.find((z) => z.zsm_id === A.zsm)?.allocation_missing === 0,
      "ZSM B's ASM scope is eligible but has no prize allocation");
    assert((await gate('ASM')) === `Progression Blocked: Gold locked: 4 Silver locations pending (Diamond ${A.zsm}: 2; Diamond ${B.zsm}: 2)`, 'nothing drawn: ASM locked, both ZSMs listed', String(await gate('ASM')));

    // BSM: ZSM A complete, ZSM B one location pending -> ASM locked for BOTH
    await fake('BSM', A.zsm, A.locs[0]); await fake('BSM', A.zsm, A.locs[1]); await fake('BSM', B.zsm, B.locs[0]);
    const bsmLock = `Progression Blocked: Gold locked: 1 Silver location pending (Diamond ${B.zsm}: 1)`;
    assert((await gate('ASM', A.zsm)) === bsmLock && (await gate('ASM', B.zsm)) === bsmLock, 'ZSM A all BSM done + ZSM B 1 pending -> ASM locked for BOTH ZSMs');
    p = await progress();
    assert(p.BSM.label === `Silver: 3/4 completed (${A.zsm}: 2/2, ${B.zsm}: 1/2)`, 'progress label', p.BSM.label);
    await fake('BSM', B.zsm, B.locs[1]);
    assert((await gate('ASM', A.zsm)) === null && (await gate('ASM', B.zsm)) === null, "after ZSM B's last BSM -> ASM unlocked for both");

    // ASM: ZSM A done, ZSM B pending + allocation missing -> RSM locked, message names the allocation
    await fake('ASM', A.zsm, A.asm);
    const asmLock = `Progression Blocked: Platinum locked: 1 Gold scope pending (Diamond ${B.zsm}: 1, 1 allocation missing)`;
    assert((await gate('RSM', A.zsm)) === asmLock && (await gate('RSM', B.zsm)) === asmLock, 'allocation-blocked ASM of ZSM B locks RSM for both, message says "allocation missing"', String(await gate('RSM')));
    await fake('ASM', B.zsm, B.asm);
    assert((await gate('RSM')) === null, 'after the last ASM -> RSM unlocked');

    // RSM -> ZSM
    await fake('RSM', A.zsm, A.rsm);
    assert((await gate('ZSM', A.zsm)) === `Progression Blocked: Diamond locked: 1 Platinum scope pending (Diamond ${B.zsm}: 1)`, 'ZSM A RSM done, ZSM B pending -> ZSM draws locked for both', String(await gate('ZSM')));
    await fake('RSM', B.zsm, B.rsm);
    assert((await gate('ZSM', A.zsm)) === null && (await gate('ZSM', B.zsm)) === null, 'after the last RSM -> ZSM draws unlocked (one per ZSM)');

    // Revert one BSM batch -> ASM, RSM, ZSM locked again
    const [[firstA]]: any = await pool.query("SELECT batch_id FROM draw_batches WHERE zsm_id = ? AND draw_level = 'BSM' ORDER BY id LIMIT 1", [A.zsm]);
    await pool.query("UPDATE draw_batches SET status = 'REVERTED', reverted_at = NOW() WHERE batch_id = ?", [firstA.batch_id]);
    const relock = await Promise.all((['ASM', 'RSM', 'ZSM'] as DrawLevel[]).map((l) => gate(l)));
    const want = (l: DrawLevel) => `Progression Blocked: ${l === 'ASM' ? 'Gold' : l === 'RSM' ? 'Platinum' : 'Diamond'} locked: 1 Silver location pending (Diamond ${A.zsm}: 1)`;
    assert(relock[0] === want('ASM') && relock[1] === want('RSM') && relock[2] === want('ZSM'), 'a REVERTED BSM batch re-locks ASM, RSM and ZSM', relock.join(' | '));
  } finally {
    const q = (sql: string, prm: any[]) => pool.query(sql, prm).catch((e: any) => console.error('cleanup:', sql.slice(0, 60), e.message));
    if (ids.zsm.length) await q('DELETE FROM draw_batches WHERE zsm_id IN (?)', [ids.zsm]);
    if (ids.cust.length) await q('DELETE FROM customer_coupons WHERE customer_id IN (?)', [ids.cust]);
    if (ids.coupons.length) await q('DELETE FROM coupons WHERE id IN (?)', [ids.coupons]);
    if (ids.cust.length) await q('DELETE FROM customers WHERE id IN (?)', [ids.cust]);
    if (ids.prize.length) await q('DELETE FROM zsm_prize_inventory WHERE prize_id IN (?)', [ids.prize]);
    if (ids.zsm.length) await q('DELETE FROM zsm_draw_rules WHERE zsm_id IN (?)', [ids.zsm]);
    if (ids.ret.length) await q('DELETE FROM retailers WHERE id IN (?)', [ids.ret]);
    if (ids.loc.length) {
      await q('DELETE FROM bsm_locations WHERE location_id IN (?)', [ids.loc]);
      await q('DELETE FROM locations WHERE id IN (?)', [ids.loc]);
    }
    if (ids.prize.length) await q('DELETE FROM prizes WHERE id IN (?)', [ids.prize]);
    for (const id of [...ids.hu].reverse()) await q('DELETE FROM hierarchy_users WHERE id = ?', [id]);
    const [[left]]: any = await pool.query(
      `SELECT (SELECT COUNT(*) FROM hierarchy_users WHERE name LIKE ?) hu, (SELECT COUNT(*) FROM customers WHERE name LIKE ?) cust,
              (SELECT COUNT(*) FROM coupons WHERE id LIKE ?) cou, (SELECT COUNT(*) FROM draw_batches WHERE batch_id LIKE ?) b`,
      [`${tag}%`, `${tag}%`, `${tag}%`, `${tag}%`]
    );
    assert(Number(left.hu) + Number(left.cust) + Number(left.cou) + Number(left.b) === 0, 'cleanup: no fixture rows left', JSON.stringify(left));
  }
}

(async () => {
  partA();
  const pool = await openTestPool();
  try {
    await partB1(pool);
    await partB2(pool);
  } finally {
    await pool.end();
  }
  console.log(`\nRESULTS: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('❌ [FAIL] suite error:', e?.message || e);
  process.exit(1);
});
