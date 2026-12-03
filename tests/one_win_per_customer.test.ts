/**
 * One-win-per-customer integration test (TEST DB ONLY).
 *
 * Run:  npx tsx tests/one_win_per_customer.test.ts
 *
 * Builds an isolated, tagged fixture (own ZSM -> RSM -> ASM -> BSM tree, locations, retailers,
 * prizes, rules, inventory, customers, coupons) in dhanlakshmi_local_test, runs the checks and
 * removes every fixture row in `finally`. Refuses to run against any other database.
 *
 * Checks:
 *  1. A customer who won at BSM is absent from the ASM, RSM, ZSM (and other BSM) pools.
 *  2. A customer with 2 loans who won via one loan: the other loan is excluded too, including when
 *     that other loan is held by a different customer_id.
 *  3. The DB key uq_winners_customer rejects a second win; insertWinnerRowsOrFail turns it into a
 *     clear error and the transaction rolls back completely.
 *  4. Two BSM draws fired in parallel on locations sharing a customer never produce a duplicate win.
 *  5. Reverting the batch makes the customer eligible again (and keeps winners_reverted history).
 */
import 'dotenv/config';
process.env.LOAN_NUMBER_PATTERN =
  process.env.LOAN_NUMBER_PATTERN || '^(?:[A-Z]{2}[0-9]{9}|ZZT[0-9]+-[A-Z0-9-]+)$';
import mysql from 'mysql2/promise';
import {
  getScopeParticipants,
  executeCompleteDrawBatch,
  revertDrawBatch,
  insertWinnerRowsOrFail,
} from '../src/server/luckyDrawService';

const REQUIRED_DB = 'dhanlakshmi_local_test';
let failures = 0;
const results: string[] = [];
function check(name: string, ok: boolean, detail = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

async function main() {
  const url = process.env.DATABASE_URL || '';
  const dbName = new URL(url.replace(/^"|"$/g, '')).pathname.replace(/^\//, '');
  const host = new URL(url.replace(/^"|"$/g, '')).hostname;
  if (dbName !== REQUIRED_DB || !['127.0.0.1', 'localhost'].includes(host)) {
    throw new Error(`Refusing to run: DATABASE_URL must point to localhost/${REQUIRED_DB} (got ${host}/${dbName}).`);
  }
  const pool = mysql.createPool({ uri: url.replace(/^"|"$/g, ''), connectionLimit: 12 });
  const [[{ db }]]: any = await pool.query('SELECT DATABASE() AS db');
  if (db !== REQUIRED_DB) throw new Error(`Connected to ${db}, expected ${REQUIRED_DB}`);

  const tag = `ZZT${Date.now().toString().slice(-7)}`;
  const ids: any = { hu: [] as number[], loc: [] as number[], ret: [] as number[], prize: [] as number[], cust: [] as number[], coupons: [] as string[], batches: [] as string[] };
  let phoneSeq = 0;
  const phone = () => `9${tag.slice(3)}${String(++phoneSeq).padStart(2, '0')}`.slice(0, 10);

  async function hu(role: string, parentId: number | null, parentPath: string) {
    const [r]: any = await pool.query(
      `INSERT INTO hierarchy_users (role, parent_id, name, full_name, phone, password_hash, status) VALUES (?, ?, ?, ?, ?, 'x', 'Active')`,
      [role, parentId, `${tag}_${role}_${ids.hu.length}`, `${tag} ${role}`, phone()]
    );
    const id = Number(r.insertId);
    const path = `${parentPath}${id}/`;
    await pool.query('UPDATE hierarchy_users SET path = ? WHERE id = ?', [path, id]);
    ids.hu.push(id);
    return { id, path };
  }

  try {
    // ---------- fixture: hierarchy ----------
    const zsm = await hu('ZSM', null, '/');
    const rsm = await hu('RSM', zsm.id, zsm.path);
    const asm = await hu('ASM', rsm.id, rsm.path);
    const bsms = [await hu('BSM', asm.id, asm.path), await hu('BSM', asm.id, asm.path), await hu('BSM', asm.id, asm.path), await hu('BSM', asm.id, asm.path)];

    // 4 locations, each with its own BSM and paid retailer
    const L: { loc: number; bsm: number; ret: number }[] = [];
    for (let i = 0; i < 4; i++) {
      const [lr]: any = await pool.query(
        'INSERT INTO locations (zsm_id, location_name, base_name) VALUES (?, ?, ?)',
        [zsm.id, `${tag}_LOC${i + 1}`, `${tag}_LOC${i + 1}`]
      );
      const loc = Number(lr.insertId); ids.loc.push(loc);
      await pool.query('INSERT INTO bsm_locations (bsm_id, location_id) VALUES (?, ?)', [bsms[i].id, loc]);
      const [rr]: any = await pool.query(
        `INSERT INTO retailers (shop_name, owner_name, contact_no, role, payment_status, is_disqualified, bsm_id, location_id)
         VALUES (?, ?, ?, 'Retailer', 'Paid', 0, ?, ?)`,
        [`${tag}_SHOP${i + 1}`, `${tag} owner`, phone(), bsms[i].id, loc]
      );
      const ret = Number(rr.insertId); ids.ret.push(ret);
      L.push({ loc, bsm: bsms[i].id, ret });
    }

    // prizes + rules + inventory (BSM: 2 gifts per location; ASM/RSM/ZSM: 1 gift)
    const prize: Record<string, number> = {};
    for (const [lvl, tier] of [['BSM', 3], ['ASM', 1], ['RSM', 1], ['ZSM', 1]] as const) {
      const [pr]: any = await pool.query(
        'INSERT INTO prizes (name, tier, total_quantity, drawn_quantity) VALUES (?, ?, 100, 0)',
        [`${tag}_${lvl}_PRIZE`, tier]
      );
      prize[lvl] = Number(pr.insertId); ids.prize.push(prize[lvl]);
      const qty = lvl === 'BSM' ? 2 : 1;
      await pool.query(
        `INSERT INTO zsm_draw_rules (zsm_id, tier_level, min_coupons, max_coupons, condition_name, total_gifts, gift_breakdown)
         VALUES (?, ?, ?, NULL, ?, ?, ?)`,
        [zsm.id, lvl, lvl === 'BSM' ? 1 : 0, `${tag} ${lvl} rule`, qty,
         JSON.stringify([{ prize_id: prize[lvl], name: `${tag}_${lvl}_PRIZE`, quantity: qty, tier }])]
      );
      await pool.query(
        'INSERT INTO zsm_prize_inventory (zsm_id, prize_id, allocated_quantity, drawn_quantity) VALUES (?, ?, 50, 0)',
        [zsm.id, prize[lvl]]
      );
    }

    // customers + coupons
    let couponSeq = 0;
    async function customer(label: string, customerLoan: string | null) {
      const [cr]: any = await pool.query(
        'INSERT INTO customers (name, mobile, is_disqualified, loan_number) VALUES (?, ?, 0, ?)',
        [`${tag}_${label}`, phone(), customerLoan]
      );
      const id = Number(cr.insertId); ids.cust.push(id); return id;
    }
    async function coupon(customerId: number, locIdx: number, ccLoan: string) {
      const code = `${tag}C${String(++couponSeq).padStart(3, '0')}`;
      const t = L[locIdx];
      await pool.query(
        `INSERT INTO coupons (id, serial_no, status, retailer_id, location_id, bsm_id, zsm_id, rsm_id, asm_id, is_winner)
         VALUES (?, ?, 'Assigned', ?, ?, ?, ?, ?, ?, 0)`,
        [code, code, t.ret, t.loc, t.bsm, zsm.id, rsm.id, asm.id]
      );
      await pool.query(
        `INSERT INTO customer_coupons (customer_id, coupon_id, amount, loan_number, retailer_id, location_id, bsm_id, asm_id, rsm_id, zsm_id)
         VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`,
        [customerId, code, ccLoan, t.ret, t.loc, t.bsm, asm.id, rsm.id, zsm.id]
      );
      ids.coupons.push(code); return code;
    }

    // Parallel-draw fixture: X shared by LOC1 and LOC2 (via separate branch loans); A only in LOC1; B only in LOC2.
    const X = await customer('X', `${tag}-LX1`);
    const A = await customer('A', `${tag}-LA`);
    const B = await customer('B', `${tag}-LB`);
    const cX1 = await coupon(X, 0, `${tag}-LX1`);
    await coupon(X, 1, `${tag}-LX2`);
    await coupon(A, 0, `${tag}-LA`);
    await coupon(B, 1, `${tag}-LB`);

    // Two-loan fixture: Y holds LY1 (customer record + coupon) and LY2 (second coupon, LOC4).
    // W is a DIFFERENT customer_id whose own customer record carries LY2.
    const Y = await customer('Y', `${tag}-LY1`);
    const W = await customer('W', `${tag}-LY2`);
    const cY1 = await coupon(Y, 2, `${tag}-LY1`);
    await coupon(Y, 3, `${tag}-LY2`);
    await coupon(W, 3, `${tag}-LY2-W`);

    const pool_ = async (lvl: 'BSM' | 'ASM' | 'RSM' | 'ZSM', scope: number) =>
      (await getScopeParticipants(pool as any, lvl, zsm.id, scope, { limit: 10000 })).participants.map((p) => Number(p.customer_id));
    const scopes = { ASM: asm.id, RSM: rsm.id, ZSM: zsm.id } as const;

    // ---------- Test 1: BSM winner absent from ASM/RSM/ZSM pools ----------
    for (const lvl of ['ASM', 'RSM', 'ZSM'] as const) {
      check(`T1 pre: X present in ${lvl} pool`, (await pool_(lvl, scopes[lvl])).includes(X));
    }
    const [w1]: any = await pool.query(
      'INSERT INTO winners (customer_id, retailer_id, coupon_id, prize_id, loan_number, announced) VALUES (?, ?, ?, ?, ?, 1)',
      [X, L[0].ret, cX1, prize.BSM, `${tag}-LX`]
    );
    for (const lvl of ['ASM', 'RSM', 'ZSM'] as const) {
      check(`T1: BSM winner X absent from ${lvl} pool`, !(await pool_(lvl, scopes[lvl])).includes(X));
    }
    check('T1: X absent from the other BSM location pool (LOC2)', !(await pool_('BSM', L[1].loc)).includes(X));
    await pool.query('DELETE FROM winners WHERE id = ?', [w1.insertId]);

    // ---------- Test 2: customer with 2 loans won via one loan ----------
    check('T2 pre: W present in ZSM pool', (await pool_('ZSM', zsm.id)).includes(W));
    const [w2]: any = await pool.query(
      'INSERT INTO winners (customer_id, retailer_id, coupon_id, prize_id, loan_number, announced) VALUES (?, ?, ?, ?, ?, 1)',
      [Y, L[2].ret, cY1, prize.BSM, `${tag}-LY1`]
    );
    const zPoolAfterY = await pool_('ZSM', zsm.id);
    check('T2: Y absent via second loan LY2 (LOC4 pool)', !(await pool_('BSM', L[3].loc)).includes(Y));
    check('T2: Y absent from ZSM pool', !zPoolAfterY.includes(Y));
    check('T2: W (other customer_id holding Y\'s loan LY2) absent from ZSM pool', !zPoolAfterY.includes(W));

    // ---------- Test 3: DB key + clear error + full rollback ----------
    const conn = await pool.getConnection();
    let t3Error = '';
    try {
      await conn.beginTransaction();
      await insertWinnerRowsOrFail(
        conn,
        'INSERT INTO winners (customer_id, retailer_id, coupon_id, prize_id, loan_number, announced) VALUES ?',
        [
          [A, L[0].ret, ids.coupons[2], prize.BSM, `${tag}-LA`, 0],   // valid row first
          [Y, L[3].ret, ids.coupons[5], prize.BSM, `${tag}-LY2`, 0],  // Y already won -> duplicate customer
        ]
      );
      await conn.commit();
    } catch (e: any) {
      t3Error = String(e.message);
      await conn.rollback();
    } finally {
      conn.release();
    }
    check('T3: second win for same customer rejected with clear error', /already won in this campaign/.test(t3Error) && /uq_winners_customer/.test(t3Error), t3Error.slice(0, 90));
    const [[{ aRows }]]: any = await pool.query('SELECT COUNT(*) aRows FROM winners WHERE customer_id = ?', [A]);
    check('T3: whole batch rolled back (valid row in same insert not saved)', Number(aRows) === 0);
    await pool.query('DELETE FROM winners WHERE id = ?', [w2.insertId]);

    // ---------- Test 4: parallel BSM draws sharing customer X ----------
    const outcomes = await Promise.allSettled([
      executeCompleteDrawBatch(pool as any, { drawLevel: 'BSM', zsmId: zsm.id, scopeId: L[0].loc, adminUserId: 1 }),
      executeCompleteDrawBatch(pool as any, { drawLevel: 'BSM', zsmId: zsm.id, scopeId: L[1].loc, adminUserId: 1 }),
    ]);
    for (const o of outcomes) if (o.status === 'fulfilled') ids.batches.push(o.value.batch_id);
    const [[{ xWins }]]: any = await pool.query('SELECT COUNT(*) xWins FROM winners WHERE customer_id = ?', [X]);
    const [dupRows]: any = await pool.query(
      `SELECT customer_id, COUNT(*) n FROM winners WHERE customer_id IN (?) GROUP BY customer_id HAVING n > 1`, [ids.cust]
    );
    const summary = outcomes.map((o) => (o.status === 'fulfilled' ? `ok:${o.value.total_winners_count}` : `err:${String((o as any).reason?.message).slice(0, 60)}`)).join(' | ');
    check('T4: parallel draws -> X won exactly once', Number(xWins) === 1, summary);
    check('T4: no duplicate customer among fixture winners', dupRows.length === 0);
    check('T4: exactly one parallel draw succeeded; the other failed loudly (pool too small without X)',
      outcomes.filter((o) => o.status === 'fulfilled').length === 1 &&
      outcomes.some((o) => o.status === 'rejected' && /Insufficient eligible/i.test(String((o as any).reason?.message))));

    // ---------- Test 5: revert makes the customer eligible again ----------
    const okBatch = ids.batches[0];
    if (okBatch) {
      check('T5 pre: X absent from ZSM pool after winning', !(await pool_('ZSM', zsm.id)).includes(X));
      await revertDrawBatch(pool as any, okBatch, 1, '127.0.0.1', `${tag} test revert`);
      check('T5: after revert X is eligible again (ZSM pool)', (await pool_('ZSM', zsm.id)).includes(X));
      const [[{ rev }]]: any = await pool.query('SELECT COUNT(*) rev FROM winners_reverted WHERE batch_id = ?', [okBatch]);
      check('T5: reverted winners kept in winners_reverted', Number(rev) === 2);
      const [[{ st }]]: any = await pool.query('SELECT status st FROM draw_batches WHERE batch_id = ?', [okBatch]);
      check('T5: batch marked REVERTED', st === 'REVERTED');
    } else {
      check('T5: revert test (needs a successful batch from T4)', false);
    }
  } finally {
    // ---------- cleanup: remove every fixture row ----------
    const q = (sql: string, p: any[]) => pool.query(sql, p).catch((e) => console.error('cleanup:', sql.slice(0, 60), e.message));
    const zsmId = ids.hu[0];
    if (zsmId) {
      const [b]: any = await pool.query('SELECT batch_id FROM draw_batches WHERE zsm_id = ?', [zsmId]);
      const batchIds = b.map((r: any) => r.batch_id);
      if (batchIds.length) {
        await q('DELETE FROM winners_reverted WHERE batch_id IN (?)', [batchIds]);
        await q('DELETE FROM draw_batch_proofs WHERE batch_id IN (?)', [batchIds]);
        await q('DELETE FROM draw_revert_audit_logs WHERE batch_id IN (?)', [batchIds]);
        await q('DELETE FROM draw_audits WHERE draw_hash IN (?)', [batchIds]);
      }
      await q('DELETE FROM draw_batches WHERE zsm_id = ?', [zsmId]);
    }
    if (ids.cust.length) {
      await q('DELETE FROM winners WHERE customer_id IN (?)', [ids.cust]);
      await q('DELETE FROM winners_reverted WHERE customer_id IN (?)', [ids.cust]);
      await q('DELETE FROM customer_coupons WHERE customer_id IN (?)', [ids.cust]);
    }
    if (ids.coupons.length) await q('DELETE FROM coupons WHERE id IN (?)', [ids.coupons]);
    if (ids.cust.length) await q('DELETE FROM customers WHERE id IN (?)', [ids.cust]);
    if (ids.prize.length) {
      await q('DELETE FROM draw_audits WHERE prize_id IN (?)', [ids.prize]);
      await q('DELETE FROM zsm_prize_inventory WHERE prize_id IN (?)', [ids.prize]);
    }
    if (zsmId) await q('DELETE FROM zsm_draw_rules WHERE zsm_id = ?', [zsmId]);
    if (ids.ret.length) await q('DELETE FROM retailers WHERE id IN (?)', [ids.ret]);
    if (ids.loc.length) {
      await q('DELETE FROM bsm_locations WHERE location_id IN (?)', [ids.loc]);
      await q('DELETE FROM locations WHERE id IN (?)', [ids.loc]);
    }
    if (ids.prize.length) await q('DELETE FROM prizes WHERE id IN (?)', [ids.prize]);
    for (const id of [...ids.hu].reverse()) await q('DELETE FROM hierarchy_users WHERE id = ?', [id]);
    const [[left]]: any = await pool.query(
      `SELECT (SELECT COUNT(*) FROM hierarchy_users WHERE name LIKE ?) hu, (SELECT COUNT(*) FROM customers WHERE name LIKE ?) cust,
              (SELECT COUNT(*) FROM coupons WHERE id LIKE ?) cou, (SELECT COUNT(*) FROM prizes WHERE name LIKE ?) pr`,
      [`${tag}%`, `${tag}%`, `${tag}%`, `${tag}%`]
    );
    results.push(`cleanup: leftover fixture rows hu=${left.hu} customers=${left.cust} coupons=${left.cou} prizes=${left.pr}`);
    await pool.end();
  }
}

main()
  .then(() => {
    console.log(results.join('\n'));
    console.log(failures === 0 ? '\nALL PASSED' : `\n${failures} FAILED`);
    process.exit(failures === 0 ? 0 : 1);
  })
  .catch((e) => {
    console.log(results.join('\n'));
    console.error('FATAL:', e?.message || e);
    process.exit(1);
  });
