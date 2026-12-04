/**
 * Each Diamond (ZSM) has its OWN prize stock; prizes.total_quantity is only the sum of all Diamonds'
 * allocations and must never block one Diamond because of the other.
 *
 * 1. planZsmStock (importer rules): per-Diamond "allocated >= drawn", total raised to the sum, never lowered.
 * 2. Draw preview (test DB): with the GLOBAL prizes stock exhausted (total = drawn), a Diamond's
 *    preview still reads only its own zsm_prize_inventory — no shortage from global totals.
 * 3. getScopePrizes fails closed: if the Diamond's inventory can't be read it shows 0 / missing,
 *    never the global prizes stock.
 * 4. Source guard: the draw execution path checks and locks zsm_prize_inventory only.
 *
 * Test DB only (refuses anything but localhost/dhanlakshmi_local_test). Every global value it changes
 * is restored in finally.
 */
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import { planZsmStock } from '../src/server/zsmStockPlan';
import { previewDrawScope, getScopePrizes } from '../src/server/luckyDrawService';

let passed = 0;
let failed = 0;
function check(cond: boolean, name: string, detail = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${detail ? ' — ' + detail : ''}`); }
}

async function main() {
  // ---------------------------------------------------------------- 1. planZsmStock
  console.log('1. planZsmStock (importer stock rules)');
  {
    const prizes = [{ id: 44, name: 'Alto', total_quantity: 6 }, { id: 49, name: 'Wall Clock', total_quantity: 4020 }];
    const current = [
      { zsm_id: 472, prize_id: 44, allocated_quantity: 6, drawn_quantity: 6 }, // 472 used ALL global Alto stock
      { zsm_id: 472, prize_id: 49, allocated_quantity: 2156, drawn_quantity: 395 },
    ];
    const r = planZsmStock(current, [{ line: 2, zsm_id: 589, prize_id: 44, qty: 5 }, { line: 3, zsm_id: 589, prize_id: 49, qty: 1281 }], prizes);
    check(r.errors.length === 0, "589 import is not rejected because of 472's allocation/draws", r.errors.join('; '));
    check(r.totalRaises.length === 1 && r.totalRaises[0].prize_id === 44 && r.totalRaises[0].from === 6 && r.totalRaises[0].to === 11,
      'Alto total raised 6 -> 11 (sum of both Diamonds)', JSON.stringify(r.totalRaises));
    check(!r.totalRaises.some((t) => t.prize_id === 49), 'Wall Clock total (4020 >= 3437) is not lowered or changed');
    check(r.finalAlloc.get('472:44') === 6 && r.finalAlloc.get('589:44') === 5, "472's allocation is untouched");

    const below = planZsmStock([{ zsm_id: 589, prize_id: 44, allocated_quantity: 5, drawn_quantity: 3 }], [{ line: 2, zsm_id: 589, prize_id: 44, qty: 2 }], prizes);
    check(below.errors.length === 1 && /below the 3 already drawn for ZSM 589/.test(below.errors[0]), "allocation below THIS Diamond's drawn is rejected");

    const otherDrawn = planZsmStock([{ zsm_id: 472, prize_id: 44, allocated_quantity: 6, drawn_quantity: 6 }], [{ line: 2, zsm_id: 589, prize_id: 44, qty: 0 }], prizes);
    check(otherDrawn.errors.length === 0, "the other Diamond's drawn quantity plays no part");
  }

  // ---------------------------------------------------------------- DB parts (test DB only)
  const url = String(process.env.DATABASE_URL || '').replace(/^"|"$/g, '');
  const u = new URL(url);
  if (!['localhost', '127.0.0.1'].includes(u.hostname) || u.pathname.replace(/^\//, '') !== 'dhanlakshmi_local_test') {
    throw new Error(`Refusing: DATABASE_URL must be localhost/dhanlakshmi_local_test (got ${u.hostname}${u.pathname})`);
  }
  const pool = mysql.createPool({ uri: url, connectionLimit: 4 });
  try {
    // A Diamond with inventory rows and a ZSM-level rule in the test DB.
    const [zRows]: any = await pool.query(
      `SELECT i.zsm_id FROM zsm_prize_inventory i JOIN zsm_draw_rules r ON r.zsm_id = i.zsm_id AND r.tier_level = 'ZSM'
        GROUP BY i.zsm_id ORDER BY i.zsm_id LIMIT 1`
    );
    if (!zRows.length) throw new Error('test DB has no Diamond with inventory + ZSM rule');
    const zsmId = Number(zRows[0].zsm_id);

    // ---------------------------------------------------------------- 2. preview ignores global totals
    console.log(`2. Draw preview for Diamond ${zsmId} with the GLOBAL prizes stock exhausted`);
    const base = await previewDrawScope(pool as any, 'ZSM', zsmId, zsmId);
    const ids: number[] = (base.inventory_status || []).map((s: any) => Number(s.prize_id));
    check(ids.length > 0, 'preview lists the Diamond gift breakdown', `inventory_status=${JSON.stringify(base.inventory_status)?.slice(0, 200)}`);
    const [saved]: any = ids.length ? await pool.query('SELECT id, total_quantity FROM prizes WHERE id IN (?)', [ids]) : [[]];
    try {
      if (ids.length) await pool.query('UPDATE prizes SET total_quantity = drawn_quantity WHERE id IN (?)', [ids]); // global remaining = 0
      const squeezed = await previewDrawScope(pool as any, 'ZSM', zsmId, zsmId);
      check(squeezed.has_inventory_shortage === base.has_inventory_shortage,
        'global stock at 0 does not change the shortage result', `before=${base.has_inventory_shortage} after=${squeezed.has_inventory_shortage}`);
      const [own]: any = await pool.query(
        'SELECT prize_id, GREATEST(0, allocated_quantity - drawn_quantity) AS rem FROM zsm_prize_inventory WHERE zsm_id = ?', [zsmId]);
      const remOwn = new Map<number, number>(own.map((r: any) => [Number(r.prize_id), Number(r.rem)]));
      const mismatch = (squeezed.inventory_status || []).filter((s: any) => Number(s.available_quantity) !== (remOwn.get(Number(s.prize_id)) ?? 0));
      check(mismatch.length === 0, "available quantity = this Diamond's own remaining stock", JSON.stringify(mismatch).slice(0, 200));

    } finally {
      for (const s of saved) await pool.query('UPDATE prizes SET total_quantity = ? WHERE id = ?', [s.total_quantity, s.id]);
    }
    const [after]: any = ids.length ? await pool.query('SELECT id, total_quantity FROM prizes WHERE id IN (?)', [ids]) : [[]];
    const notRestored = after.filter((a: any) => Number(saved.find((s: any) => s.id === a.id)?.total_quantity) !== Number(a.total_quantity));
    check(notRestored.length === 0, 'global prizes.total_quantity restored');

    // precondition: with the real global stock, some listed prize HAS global stock left, so a leak would show
    // ---------------------------------------------------------------- 3. getScopePrizes fails closed
    console.log('3. getScopePrizes fails closed when the Diamond inventory read fails');
    const failing: any = new Proxy(pool, {
      get(target: any, prop) {
        if (prop === 'query') {
          return (sql: any, params?: any) => {
            const text = typeof sql === 'string' ? sql : sql?.sql || '';
            if (/FROM zsm_prize_inventory WHERE zsm_id = \?/.test(text.replace(/\s+/g, ' '))) {
              return Promise.reject(new Error('simulated zsm_prize_inventory failure'));
            }
            return target.query(sql, params);
          };
        }
        const v = target[prop];
        return typeof v === 'function' ? v.bind(target) : v;
      },
    });
    const origError = console.error;
    console.error = () => {};
    let res: any;
    try { res = await getScopePrizes(failing, 'ZSM', zsmId, null); } finally { console.error = origError; }
    const list: any[] = [...(res?.prizes || []), ...(res?.catalog || [])];
    const listIds = list.map((p: any) => Number(p.prize_id || p.id)).filter(Boolean);
    const [glob]: any = listIds.length ? await pool.query('SELECT COUNT(*) AS n FROM prizes WHERE id IN (?) AND total_quantity > drawn_quantity', [listIds]) : [[{ n: 0 }]];
    check(Number(glob[0].n) > 0, 'precondition: listed prizes have global stock left (a leak would be visible)');
    const leaking = list.filter((p: any) => Number(p.remaining_quantity || p.available_quantity || 0) > 0);
    check(list.length > 0, 'getScopePrizes still returns its prize list');
    check(leaking.length === 0, 'no prize shows global stock when the Diamond inventory is unreadable',
      JSON.stringify(leaking.slice(0, 3)).slice(0, 200));
  } finally {
    await pool.end();
  }

  // ---------------------------------------------------------------- 4. source guard on execution
  console.log('4. Draw execution reads/locks only the Diamond inventory');
  const src = fs.readFileSync(path.join(process.cwd(), 'src/server/luckyDrawService.ts'), 'utf8');
  const start = src.indexOf('async function executePoolSelectionAndInsert(');
  const end = src.indexOf('export async function createDrawBatch(');
  const exec = src.slice(start, end);
  check(start > 0 && end > start, 'execution function located');
  check(/FROM zsm_prize_inventory\s+WHERE zsm_id = \? AND prize_id IN \(\?\) FOR UPDATE/.test(exec), 'locks zsm_prize_inventory rows of this Diamond');
  check(!/total_quantity/.test(exec) && !/FROM prizes/.test(exec), 'never reads prizes.total_quantity / global stock');
  check(/UPDATE prizes SET drawn_quantity = drawn_quantity \+ \? WHERE id = \?/.test(exec), 'global drawn_quantity is only a counter (no WHERE on stock)');

  console.log(`\nRESULTS: ${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}

main().catch((e) => { console.error('ERROR', e?.message || e); process.exit(1); });
