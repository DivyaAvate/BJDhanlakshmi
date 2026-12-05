/**
 * Retailer portal search: Issued Coupons (/api/retailer/sales) + Winners (/api/retailer/winners)
 * (Test DB only: dhanlakshmi_local_test; fixture rows are tagged and removed at the end.)
 *
 *  1. No token -> 401; ?retailer_id= without a token -> 401 (retailer id only from the token)
 *  2. A retailer finds their own coupon by coupon code / name (partial, any case) / mobile (partial digits) / loan no.
 *  3. A search never returns another retailer's records, even with forged retailer_id / id / header params
 *  4. Empty or too-short search (1 char, 2 digits) returns the normal list
 *  5. %, _ and ' are matched literally and never break the query
 *  6. Search + pagination work together
 */
const http = require('http');
const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const BASE_URL = 'http://127.0.0.1:5002';
const REQUIRED_DB = 'dhanlakshmi_local_test';

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log(`PASS  ${name}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? ' — ' + detail : ''}`); }
}

function get(path, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const req = http.request({ hostname: url.hostname, port: url.port, path: url.pathname + url.search, method: 'GET', headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        let data = null;
        try { data = JSON.parse(raw); } catch { data = raw; }
        resolve({ status: res.statusCode, data });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function run() {
  const dbUrl = String(process.env.DATABASE_URL || '').replace(/^"|"$/g, '');
  const u = new URL(dbUrl);
  const dbName = u.pathname.replace(/^\//, '');
  if (dbName !== REQUIRED_DB || !['127.0.0.1', 'localhost'].includes(u.hostname)) {
    throw new Error(`Refusing to run on non-test DB: ${u.hostname}/${dbName}`);
  }
  const jwtSecret = String(process.env.JWT_SECRET || '');
  if (jwtSecret.length < 32) throw new Error('JWT_SECRET missing or < 32 chars');

  const pool = mysql.createPool({ uri: dbUrl, connectionLimit: 4 });
  const tag = `ZZRS${Date.now().toString().slice(-6)}`;
  const digits = Date.now().toString().slice(-5);
  const ids = { hu: [], loc: [], ret: [], cust: [], coupons: [], batches: [], prizes: [] };

  try {
    const [zsm] = await pool.query(
      "INSERT INTO hierarchy_users (role, parent_id, name, full_name, phone, password_hash, status) VALUES ('ZSM', NULL, ?, ?, ?, 'x', 'Active')",
      [`${tag}_ZSM`, `${tag} ZSM`, `97${digits}000`]
    );
    const zsmId = Number(zsm.insertId);
    ids.hu.push(zsmId);
    const [loc] = await pool.query('INSERT INTO locations (zsm_id, location_name, base_name) VALUES (?, ?, ?)', [zsmId, `${tag}_LOC`, `${tag}_LOC`]);
    const locId = Number(loc.insertId);
    ids.loc.push(locId);

    const makeRetailer = async (label, phone) => {
      const [r] = await pool.query(
        `INSERT INTO retailers (shop_name, owner_name, contact_no, pin, role, payment_status, is_disqualified, status, location_id)
         VALUES (?, ?, ?, '1234', 'Retailer', 'Paid', 0, 'Active', ?)`,
        [`${tag}_${label}_Shop`, `${tag} ${label}`, phone, locId]
      );
      const id = Number(r.insertId);
      ids.ret.push(id);
      return { id, contact_no: phone, shop_name: `${tag}_${label}_Shop` };
    };
    const retA = await makeRetailer('A', `97${digits}001`);
    const retB = await makeRetailer('B', `97${digits}002`);

    let seq = 0;
    const issue = async (ret, name, mobile, loan) => {
      const [c] = await pool.query('INSERT INTO customers (name, mobile, is_disqualified, loan_number) VALUES (?, ?, 0, ?)', [name, mobile, loan]);
      const custId = Number(c.insertId);
      ids.cust.push(custId);
      const code = `${tag}Q${++seq}`;
      ids.coupons.push(code);
      await pool.query("INSERT INTO coupons (id, serial_no, retailer_id, location_id, status) VALUES (?, ?, ?, ?, 'Used')", [code, `SN${tag}${seq}`, ret.id, locId]);
      await pool.query('INSERT INTO customer_coupons (customer_id, coupon_id, loan_number, assigned_at) VALUES (?, ?, ?, DATE_SUB(NOW(), INTERVAL ? MINUTE))', [custId, code, loan, seq]);
      return { custId, code, mobile, loan, name };
    };
    const a1 = await issue(retA, `${tag} Ramesh 50%Kumar`, `98${digits}101`, `${tag}N_01`);
    const a2 = await issue(retA, `${tag} Suresh O'Brien`, `98${digits}202`, `${tag}NX02`);
    const a3 = await issue(retA, `${tag} Anita Patil`, `98${digits}303`, `${tag}NY03`);
    const b1 = await issue(retB, `${tag} Bhavana Secret`, `98${digits}909`, `${tag}NZ99`);

    const tokenA = jwt.sign({ id: retA.id, role: 'retailer', contact_no: retA.contact_no, shop_name: retA.shop_name }, jwtSecret, { expiresIn: '1h' });
    const auth = { Authorization: `Bearer ${tokenA}` };
    const aCodes = new Set([a1.code, a2.code, a3.code]);

    // Winners fixture: one declared winner each for A (a1) and B (b1)
    const [p] = await pool.query("INSERT INTO prizes (name, tier, total_quantity, drawn_quantity) VALUES (?, 1, 5, 0)", [`${tag}_Prize`]);
    const prizeId = Number(p.insertId);
    ids.prizes.push(prizeId);
    const batch = `BATCH_${tag}`;
    ids.batches.push(batch);
    await pool.query(
      `INSERT INTO draw_batches (batch_id, draw_level, zsm_id, scope_id, scope_name, total_winners_count, revealed_winners_count, status, completed_at)
       VALUES (?, 'BSM', ?, ?, ?, 2, 2, 'COMPLETED', NOW())`,
      [batch, zsmId, locId, `${tag}_LOC`]
    );
    await pool.query(
      `INSERT INTO winners (customer_id, retailer_id, coupon_id, prize_id, loan_number, batch_id, reveal_order, announced, location_id, zsm_id)
       VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?), (?, ?, ?, ?, ?, ?, 2, 1, ?, ?)`,
      [a1.custId, retA.id, a1.code, prizeId, a1.loan, batch, locId, zsmId,
       b1.custId, retB.id, b1.code, prizeId, b1.loan, batch, locId, zsmId]
    );

    const sales = async (qs, headers = auth) => get(`/api/retailer/sales?${qs}`, headers);
    const winners = async (qs, headers = auth) => get(`/api/retailer/winners?${qs}`, headers);
    const codesOf = (r) => (r.data?.rows || []).map((x) => x.coupon_id);
    const winnerCodes = (r) => (r.data?.winners || []).map((x) => x.coupon_id);
    const enc = encodeURIComponent;

    console.log('1. auth');
    check('issued coupons: no token -> 401', (await get('/api/retailer/sales')).status === 401);
    check('issued coupons: ?retailer_id= without a token -> 401', (await get(`/api/retailer/sales?retailer_id=${retA.id}`)).status === 401);
    check('winners: no token -> 401', (await get(`/api/retailer/winners?search=${enc(a1.name)}`)).status === 401);

    console.log('2. own records by code / name / mobile / loan');
    const all = await sales('page=1&limit=20');
    check('no search: only own issued coupons (3)', all.status === 200 && all.data.pagination.total === 3 && codesOf(all).every((c) => aCodes.has(c)),
      JSON.stringify(all.data?.pagination));
    const byCode = await sales(`search=${enc(a2.code.slice(-6))}`);
    check('by coupon code (partial)', codesOf(byCode).join() === a2.code, codesOf(byCode).join());
    const byName = await sales(`search=${enc('suresh o')}`);
    check('by name (partial, other case)', codesOf(byName).join() === a2.code, codesOf(byName).join());
    const byMobile = await sales(`search=${enc(a3.mobile.slice(-6))}`);
    check('by mobile (partial digits)', codesOf(byMobile).join() === a3.code, codesOf(byMobile).join());
    const byLoan = await sales(`search=${enc(a3.loan.toLowerCase())}`);
    check('by loan number', codesOf(byLoan).join() === a3.code, codesOf(byLoan).join());
    const wByName = await winners(`search=${enc('ramesh')}`);
    check('winners: by name finds own winner', winnerCodes(wByName).join() === a1.code, JSON.stringify(wByName.data?.pagination));
    const wByMobile = await winners(`search=${enc(a1.mobile.slice(-5))}`);
    check('winners: by mobile digits, full mobile returned', winnerCodes(wByMobile).join() === a1.code && wByMobile.data.winners[0].customer_mobile === a1.mobile);

    console.log("3. never another retailer's records");
    for (const qs of [
      `search=${enc('Bhavana')}`,
      `search=${enc('Bhavana')}&retailer_id=${retB.id}`,
      `search=${enc('Bhavana')}&id=${retB.id}&retailerId=${retB.id}`,
      `search=${enc(b1.code)}&retailer_id=${retB.id}`,
      `search=${enc(b1.mobile)}`,
    ]) {
      const r = await sales(qs, { ...auth, 'x-retailer-id': String(retB.id) });
      check(`issued coupons: ${qs.replace(/=\d{3,}/g, '=<id>')} -> no B rows`, r.status === 200 && r.data.pagination.total === 0 && !codesOf(r).includes(b1.code));
      const w = await winners(qs, { ...auth, 'x-retailer-id': String(retB.id) });
      check(`winners: ${qs.replace(/=\d{3,}/g, '=<id>')} -> no B rows`, w.status === 200 && !winnerCodes(w).includes(b1.code));
    }
    const forgedAll = await sales(`retailer_id=${retB.id}`);
    check('forged retailer_id with A token still lists A only', codesOf(forgedAll).length === 3 && codesOf(forgedAll).every((c) => aCodes.has(c)));

    console.log('4. empty / too short');
    for (const qs of ['search=', 'search=%20%20', 'search=a', 'search=98']) {
      const r = await sales(qs);
      check(`"${decodeURIComponent(qs.slice(7))}" -> normal list`, r.status === 200 && r.data.pagination.total === 3);
    }
    const wEmpty = await winners('search=');
    check('winners: empty search -> normal list', wEmpty.status === 200 && winnerCodes(wEmpty).join() === a1.code);

    console.log("5. special characters (%, _, ')");
    const pct = await sales(`search=${enc('%%')}`);
    check('"%%" matched literally -> 0 rows, no error', pct.status === 200 && pct.data.pagination.total === 0);
    const pctName = await sales(`search=${enc('50%K')}`);
    check('"50%K" finds the name containing it', codesOf(pctName).join() === a1.code, codesOf(pctName).join());
    const under = await sales(`search=${enc(tag + 'N_0')}`);
    check('"_" is literal (N_0 matches N_01 only, not NX02 / NY03)', codesOf(under).join() === a1.code, codesOf(under).join());
    const usOnly = await sales(`search=${enc('__')}`);
    check('"__" -> 0 rows (not a wildcard)', usOnly.status === 200 && usOnly.data.pagination.total === 0);
    const quote = await sales(`search=${enc("O'Brien")}`);
    check('"O\'Brien" works', quote.status === 200 && codesOf(quote).join() === a2.code);
    for (const s of ["' OR 1=1 --", 'a\\b','%_\\\'"', ');DROP TABLE x;--']) {
      const r = await sales(`search=${enc(s)}`);
      const w = await winners(`search=${enc(s)}`);
      check(`${JSON.stringify(s)} -> 200, 0 rows (sales + winners)`, r.status === 200 && r.data.pagination.total === 0 && w.status === 200 && winnerCodes(w).length === 0);
    }
    const wPct = await winners(`search=${enc('%%')}`);
    check('winners: "%%" -> 0 rows', wPct.status === 200 && winnerCodes(wPct).length === 0);

    console.log('6. search + pagination');
    const p1 = await sales(`search=${enc(tag)}&page=1&limit=2`);
    const p2 = await sales(`search=${enc(tag)}&page=2&limit=2`);
    check('page 1 of 2 (2 rows), page 2 (1 row), same search, no overlap',
      p1.data.pagination.total === 3 && p1.data.pagination.total_pages === 2 && codesOf(p1).length === 2 && codesOf(p2).length === 1 && !codesOf(p1).includes(codesOf(p2)[0]));
    check('newest first', codesOf(all)[0] === a1.code && codesOf(all)[2] === a3.code);
  } finally {
    const q = (sql, params) => pool.query(sql, params).catch(() => {});
    if (ids.batches.length) {
      await q('DELETE FROM winners WHERE batch_id IN (?)', [ids.batches]);
      await q('DELETE FROM draw_batches WHERE batch_id IN (?)', [ids.batches]);
    }
    if (ids.cust.length) await q('DELETE FROM customer_coupons WHERE customer_id IN (?)', [ids.cust]);
    if (ids.coupons.length) await q('DELETE FROM coupons WHERE id IN (?)', [ids.coupons]);
    if (ids.cust.length) await q('DELETE FROM customers WHERE id IN (?)', [ids.cust]);
    if (ids.prizes.length) await q('DELETE FROM prizes WHERE id IN (?)', [ids.prizes]);
    if (ids.ret.length) await q('DELETE FROM retailers WHERE id IN (?)', [ids.ret]);
    if (ids.loc.length) await q('DELETE FROM locations WHERE id IN (?)', [ids.loc]);
    for (const id of ids.hu) await q('DELETE FROM hierarchy_users WHERE id = ?', [id]);
    await pool.end();
  }
  console.log(`\nPassed: ${passed}, Failed: ${failed}`);
  if (failed > 0) process.exit(1);
}

run().catch((e) => { console.error('FATAL:', e); process.exit(1); });
