/**
 * Winners for hierarchy portals + admin Winners page + login on the shop customer lists.
 * (Test DB only: dhanlakshmi_local_test; fixture rows are tagged and removed at the end.)
 *
 *  1. Each level (Silver / Gold / Platinum / Diamond) sees only winners of shops in its own tree,
 *     never another branch's, even with forged shop_id / zsm_id / bsm_id params
 *  2. Only declared winners: IN_PROGRESS, REVERTED and unannounced rows are hidden
 *  3. Filters (prize multi, draw level, location, shop, date range) + search combine; summary follows
 *  4. Mobile masked for hierarchy users, full for admin; loan number on every row and in both exports
 *  5. Shop-wise grouping + filter options stay inside the scope
 *  6. /api/retailers/:id/customers and /api/customers?retailer_id=: no token 401, other shop 403,
 *     own shop / subtree / admin 200
 */
const http = require('http');
const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
const ExcelJS = require('exceljs');
require('dotenv').config();

const BASE_URL = 'http://127.0.0.1:5002';
const REQUIRED_DB = 'dhanlakshmi_local_test';

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log(`PASS  ${name}`); }
  else { failed++; console.log(`FAIL  ${name}${detail ? ' — ' + detail : ''}`); }
}

function get(path, token, binary = false) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const req = http.request({ hostname: url.hostname, port: url.port, path: url.pathname + url.search, method: 'GET', headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        if (binary) return resolve({ status: res.statusCode, buffer: buf });
        let data = null;
        try { data = JSON.parse(buf.toString('utf8')); } catch { data = buf.toString('utf8'); }
        resolve({ status: res.statusCode, data });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function sheetText(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const out = [];
  wb.worksheets[0].eachRow((row) => out.push(row.values.filter((v) => v !== undefined && v !== null).join('|')));
  return out.join('\n');
}

function istYmd(offsetDays) {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000 + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

async function run() {
  const dbUrl = String(process.env.DATABASE_URL || '').replace(/^"|"$/g, '');
  const u = new URL(dbUrl);
  const dbName = u.pathname.replace(/^\//, '');
  if (dbName !== REQUIRED_DB || !['127.0.0.1', 'localhost'].includes(u.hostname)) {
    throw new Error(`Refusing to run on non-test DB: ${u.hostname}/${dbName}`);
  }
  const secret = String(process.env.JWT_SECRET || '');
  if (secret.length < 32) throw new Error('JWT_SECRET missing or < 32 chars');

  const pool = mysql.createPool({ uri: dbUrl, connectionLimit: 4 });
  const tag = `ZZWS${Date.now().toString().slice(-6)}`;
  const dig = Date.now().toString().slice(-5);
  let phoneSeq = 0;
  const phone = () => `96${dig}${String(++phoneSeq).padStart(3, '0')}`;
  const ids = { hu: [], loc: [], ret: [], cust: [], coupons: [], batches: [], prizes: [] };

  try {
    // ---------------------------------------------------------------- hierarchy fixture
    const addUser = async (role, parent) => {
      const [r] = await pool.query(
        "INSERT INTO hierarchy_users (role, parent_id, name, full_name, phone, password_hash, status) VALUES (?, ?, ?, ?, ?, 'x', 'Active')",
        [role, parent ? parent.id : null, `${tag}_${role}${phoneSeq}`, `${tag} ${role} ${phoneSeq}`, phone()]
      );
      const id = Number(r.insertId);
      const path = `${parent ? parent.path : '/'}${id}/`;
      await pool.query('UPDATE hierarchy_users SET path = ? WHERE id = ?', [path, id]);
      ids.hu.unshift(id); // delete children first
      return { id, role, path, token: jwt.sign({ id, role }, secret, { expiresIn: '1h' }) };
    };
    const z1 = await addUser('ZSM', null);
    const r1 = await addUser('RSM', z1);
    const a1 = await addUser('ASM', r1);
    const b1 = await addUser('BSM', a1);
    const b2 = await addUser('BSM', a1);
    const a2 = await addUser('ASM', r1);
    const b3 = await addUser('BSM', a2);
    const z2 = await addUser('ZSM', null);
    const r2 = await addUser('RSM', z2);
    const a3 = await addUser('ASM', r2);
    const b4 = await addUser('BSM', a3);

    const addShop = async (label, bsm, zsm) => {
      const [l] = await pool.query('INSERT INTO locations (zsm_id, location_name, base_name) VALUES (?, ?, ?)', [zsm.id, `${tag}_LOC_${label}`, `${tag}_LOC_${label}`]);
      const locId = Number(l.insertId);
      ids.loc.push(locId);
      const contact = phone();
      const [r] = await pool.query(
        `INSERT INTO retailers (shop_name, owner_name, contact_no, pin, role, payment_status, is_disqualified, status, location_id, bsm_id)
         VALUES (?, ?, ?, '1234', 'Retailer', 'Paid', 0, 'Active', ?, ?)`,
        [`${tag}_Shop_${label}`, `${tag} Owner ${label}`, contact, locId, bsm.id]
      );
      const id = Number(r.insertId);
      ids.ret.push(id);
      return { id, locId, label, zsm, token: jwt.sign({ id, role: 'retailer', contact_no: contact, shop_name: `${tag}_Shop_${label}` }, secret, { expiresIn: '1h' }) };
    };
    const s1 = await addShop('S1', b1, z1);
    const s2 = await addShop('S2', b2, z1);
    const s3 = await addShop('S3', b3, z1);
    const s4 = await addShop('S4', b4, z2);

    const [p1r] = await pool.query("INSERT INTO prizes (name, tier, total_quantity, drawn_quantity) VALUES (?, 1, 50, 0)", [`${tag}_Cooler`]);
    const [p2r] = await pool.query("INSERT INTO prizes (name, tier, total_quantity, drawn_quantity) VALUES (?, 2, 50, 0)", [`${tag}_Cycle`]);
    const P1 = Number(p1r.insertId);
    const P2 = Number(p2r.insertId);
    ids.prizes.push(P1, P2);

    const batch = async (label, level, zsm, scopeLoc, status, completedAgo) => {
      const id = `BATCH_${tag}_${label}`;
      ids.batches.push(id);
      await pool.query(
        `INSERT INTO draw_batches (batch_id, draw_level, zsm_id, scope_id, scope_name, total_winners_count, revealed_winners_count, status, completed_at)
         VALUES (?, ?, ?, ?, ?, 5, 5, ?, ${completedAgo === null ? 'NULL' : 'DATE_SUB(NOW(), INTERVAL ? DAY)'})`,
        completedAgo === null ? [id, level, zsm.id, scopeLoc, `${tag}_${label}`, status] : [id, level, zsm.id, scopeLoc, `${tag}_${label}`, status, completedAgo]
      );
      return id;
    };
    const B1 = await batch('B1', 'BSM', z1, s1.locId, 'COMPLETED', 0);
    const B2 = await batch('B2', 'ASM', z1, s2.locId, 'COMPLETED', 0);
    const B3 = await batch('B3', 'RSM', z1, s3.locId, 'COMPLETED', 10);
    const B4 = await batch('B4', 'ZSM', z2, s4.locId, 'COMPLETED', 0);
    const BIP = await batch('BIP', 'BSM', z1, s1.locId, 'IN_PROGRESS', null);
    const BREV = await batch('BREV', 'BSM', z1, s1.locId, 'REVERTED', 1);

    let seq = 0;
    const W = {};
    const win = async (key, shop, prize, batchId, announced = 1) => {
      seq++;
      const mobile = `98${dig}${String(seq).padStart(3, '0')}`;
      const loan = `${tag}LN${String(seq).padStart(2, '0')}`;
      const name = `${tag} Cust ${key}`;
      const [c] = await pool.query('INSERT INTO customers (name, mobile, is_disqualified, loan_number) VALUES (?, ?, 0, ?)', [name, mobile, loan]);
      const custId = Number(c.insertId);
      ids.cust.push(custId);
      const code = `${tag}K${seq}`;
      ids.coupons.push(code);
      await pool.query("INSERT INTO coupons (id, serial_no, retailer_id, location_id, status) VALUES (?, ?, ?, ?, 'Used')", [code, `SN${tag}${seq}`, shop.id, shop.locId]);
      await pool.query('INSERT INTO customer_coupons (customer_id, coupon_id, loan_number) VALUES (?, ?, ?)', [custId, code, loan]);
      await pool.query(
        `INSERT INTO winners (customer_id, retailer_id, coupon_id, prize_id, loan_number, batch_id, reveal_order, announced, location_id, zsm_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [custId, shop.id, code, prize, loan, batchId, seq, announced, shop.locId, shop.zsm.id]
      );
      W[key] = { code, mobile, loan, name, shop };
    };
    await win('s1a', s1, P1, B1);
    await win('s1b', s1, P2, B1);
    await win('s2a', s2, P1, B2);
    await win('s3a', s3, P2, B3);
    await win('s4a', s4, P1, B4);
    await win('s1ip', s1, P1, BIP);
    await win('s1rev', s1, P1, BREV);
    await win('s1unann', s1, P2, B1, 0);
    const declaredKeys = ['s1a', 's1b', 's2a', 's3a', 's4a'];
    const hiddenCodes = [W.s1ip.code, W.s1rev.code, W.s1unann.code];

    const adminToken = jwt.sign({ id: 1, role: 'admin', isSuperAdmin: true }, secret, { expiresIn: '1h' });
    const codes = (r) => (r.data?.winners || []).map((w) => w.coupon_id).sort();
    const want = (...keys) => keys.map((k) => W[k].code).sort();
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const H = (qs, user) => get(`/api/hierarchy/winners?${/limit=/.test(qs) ? '' : 'limit=100&'}${qs}`, user.token);

    console.log('1. scope per level');
    const scopes = [
      ['Silver b1', b1, ['s1a', 's1b']],
      ['Silver b2', b2, ['s2a']],
      ['Gold a1', a1, ['s1a', 's1b', 's2a']],
      ['Gold a2', a2, ['s3a']],
      ['Platinum r1', r1, ['s1a', 's1b', 's2a', 's3a']],
      ['Diamond z1', z1, ['s1a', 's1b', 's2a', 's3a']],
      ['Diamond z2', z2, ['s4a']],
      ['Platinum r2', r2, ['s4a']],
    ];
    for (const [label, user, keys] of scopes) {
      const r = await H('', user);
      check(`${label}: sees exactly its tree (${keys.join(',')})`, r.status === 200 && same(codes(r), want(...keys)), JSON.stringify(codes(r)));
    }

    console.log('2. forged params never widen the scope');
    for (const qs of [`shop_id=${s4.id}`, `zsm_id=${z2.id}`, `bsm_id=${b4.id}&user_id=${z2.id}&retailer_id=${s4.id}`, `location_id=${s4.locId}`]) {
      const r = await H(qs, a1);
      check(`Gold a1 with ${qs.replace(/\d+/g, '<id>')}: no other-branch winners`, r.status === 200 && !codes(r).includes(W.s4a.code) && !codes(r).includes(W.s3a.code));
    }
    const forgedZ = await H(`zsm_id=${z2.id}`, z1);
    check('Diamond z1 with zsm_id=<other Diamond>: zsm_id ignored, own tree only', same(codes(forgedZ), want('s1a', 's1b', 's2a', 's3a')));
    check('no token -> 401', (await get('/api/hierarchy/winners')).status === 401);
    const retOnH = await get('/api/hierarchy/winners', s1.token);
    check('retailer token on hierarchy winners -> refused', [401, 403].includes(retOnH.status), String(retOnH.status));
    const admOnH = await get('/api/hierarchy/winners', adminToken);
    check('admin token on hierarchy winners -> refused', [401, 403].includes(admOnH.status), String(admOnH.status));

    console.log('3. only declared winners');
    const all1 = await H('', z1);
    check('IN_PROGRESS, REVERTED and unannounced hidden (hierarchy)', hiddenCodes.every((c) => !codes(all1).includes(c)));
    const adminAll = await get(`/api/admin/winners?page=1&limit=100&search=${tag}`, adminToken);
    check('admin paged: our 5 declared winners, hidden ones excluded', same(codes(adminAll), want(...declaredKeys)), JSON.stringify(codes(adminAll)));

    console.log('4. masking + loan number');
    const masked = all1.data.winners;
    check('hierarchy: mobile masked like 98XXXXXX21', masked.every((w) => /^\d{2}X+\d{2}$/.test(w.customer_mobile) && w.customer_mobile.length === 10));
    check('hierarchy: no full mobile in the response', !JSON.stringify(all1.data).includes(W.s1a.mobile));
    check('hierarchy: loan number on every row', masked.every((w) => w.loan_number && w.loan_number.startsWith(tag)));
    check('admin: full mobile', adminAll.data.winners.every((w) => /^\d{10}$/.test(w.customer_mobile)));
    check('admin: loan number on every row', adminAll.data.winners.every((w) => w.loan_number && w.loan_number.startsWith(tag)));
    check('each row has coupon, prize, level, location, shop, declared time',
      masked.every((w) => w.coupon_code && w.prize_name && w.draw_level && w.location_name && w.shop_name && w.declared_at_ist));

    console.log('5. filters + search + summary');
    let r = await H(`prize_ids=${P1}`, z1);
    check('prize filter (single)', same(codes(r), want('s1a', 's2a')));
    r = await H(`prize_ids=${P1},${P2}`, z1);
    check('prize filter (multi)', same(codes(r), want('s1a', 's1b', 's2a', 's3a')));
    r = await H('draw_level=ASM', z1);
    check('draw level filter', same(codes(r), want('s2a')));
    r = await H(`location_id=${s1.locId}`, z1);
    check('location filter', same(codes(r), want('s1a', 's1b')));
    r = await H(`shop_id=${s2.id}`, z1);
    check('shop filter', same(codes(r), want('s2a')));
    r = await H(`date_from=${istYmd(-3)}&date_to=${istYmd(1)}`, z1);
    check('date range excludes the batch declared 10 days ago', same(codes(r), want('s1a', 's1b', 's2a')), JSON.stringify(codes(r)));
    r = await H(`date_from=${istYmd(-12)}&date_to=${istYmd(-8)}`, z1);
    check('date range finds only the old batch', same(codes(r), want('s3a')));
    r = await H(`search=${encodeURIComponent('cust s1')}`, z1);
    check('search by name (partial, any case)', same(codes(r), want('s1a', 's1b')));
    r = await H(`search=${W.s2a.mobile.slice(-6)}`, z1);
    check('search by mobile digits (full number never returned)', same(codes(r), want('s2a')) && !JSON.stringify(r.data).includes(W.s2a.mobile));
    r = await H(`search=${W.s3a.loan.toLowerCase()}`, z1);
    check('search by loan number', same(codes(r), want('s3a')));
    r = await H(`search=${W.s1b.code.slice(-4)}`, b1);
    check('search by coupon code', codes(r).includes(W.s1b.code) && codes(r).every((c) => [W.s1a.code, W.s1b.code].includes(c)));
    r = await H(`prize_ids=${P1}&search=${encodeURIComponent(tag)}&location_id=${s1.locId}`, z1);
    check('filters + search combine', same(codes(r), want('s1a')));
    r = await H(`search=${encodeURIComponent('cust s4')}`, z1);
    check('search for another branch customer -> 0', r.status === 200 && r.data.pagination.total === 0);
    r = await H(`prize_ids=${P1}`, z1);
    const pc = r.data.summary.prize_counts;
    check('summary follows filters (total 2, only the selected prize)', r.data.summary.total_winners === 2 && pc.length === 1 && pc[0].prize_id === P1 && pc[0].count === 2);
    r = await H('', a1);
    const pcA = Object.fromEntries(r.data.summary.prize_counts.map((p) => [p.prize_id, p.count]));
    check('summary per prize for Gold a1 (Cooler 2, Cycle 1)', r.data.summary.total_winners === 3 && pcA[P1] === 2 && pcA[P2] === 1);
    r = await H('limit=1&page=2', a1);
    check('pagination: page 2 of 3 with limit 1', r.data.pagination.total === 3 && r.data.pagination.total_pages === 3 && codes(r).length === 1);
    r = await H('date_from=2026-13-40', z1);
    check('bad date is ignored (no 500)', r.status === 200);

    console.log('6. shop view + options');
    const shops = await get('/api/hierarchy/winners/shops', a1.token);
    const shopMap = Object.fromEntries((shops.data.shops || []).map((s) => [s.shop_id, s.winner_count]));
    check('shops grouped with counts (S1 2, S2 1), no other branch', shops.status === 200 && shopMap[s1.id] === 2 && shopMap[s2.id] === 1 && !shopMap[s3.id] && !shopMap[s4.id], JSON.stringify(shopMap));
    check('shop rows carry name + location', (shops.data.shops || []).every((s) => s.shop_name && s.location_name));
    const opts = await get('/api/hierarchy/winners/options', z2.token);
    check('options stay in scope (Diamond z2 sees only S4)', opts.status === 200 && opts.data.shops.map((s) => s.id).join() === String(s4.id) && opts.data.zsms.length === 0);

    console.log('7. exports');
    const hx = await get(`/api/hierarchy/winners/export?prize_ids=${P1}`, z1.token, true);
    const hText = await sheetText(hx.buffer);
    check('hierarchy export: filtered rows, loan numbers, masked mobiles, no other branch',
      hx.status === 200 && hText.includes(W.s1a.loan) && hText.includes(W.s2a.loan) && !hText.includes(W.s1b.loan) && !hText.includes(W.s4a.loan)
      && !hText.includes(W.s1a.mobile) && hText.includes(W.s1a.mobile.slice(0, 2) + 'XXXXXX' + W.s1a.mobile.slice(-2)));
    const ax = await get(`/api/admin/winners/export?zsm_id=${z2.id}`, adminToken, true);
    const aText = await sheetText(ax.buffer);
    check('admin export follows the Diamond filter, full mobile + loan number',
      ax.status === 200 && aText.includes(W.s4a.mobile) && aText.includes(W.s4a.loan) && !aText.includes(W.s1a.loan));
    check('export without token -> 401', (await get('/api/hierarchy/winners/export')).status === 401);

    console.log('8. admin filters');
    const A = (qs) => get(`/api/admin/winners?page=1&limit=100&search=${tag}&${qs}`, adminToken);
    check('admin Diamond filter', same(codes(await A(`zsm_id=${z2.id}`)), want('s4a')));
    check('admin shop filter', same(codes(await A(`shop_id=${s2.id}`)), want('s2a')));
    check('admin location + prize filter', same(codes(await A(`location_id=${s1.locId}&prize_ids=${P2}`)), want('s1b')));
    check('admin draw level filter', same(codes(await A('draw_level=RSM')), want('s3a')));
    const aSum = (await A(`prize_ids=${P1}`)).data.summary;
    check('admin summary follows filters', aSum.total_winners === 3 && aSum.prize_counts.length === 1);
    const legacy = await get(`/api/admin/winners?search=${tag}`, adminToken);
    check('admin legacy call (no page) still returns an array with loan numbers', Array.isArray(legacy.data) && legacy.data.length > 0 && legacy.data.every((w) => w.loan_number));
    check('admin options include Diamonds', (await get('/api/admin/winners/options', adminToken)).data.zsms.some((z) => z.id === z1.id));
    check('admin endpoints refuse hierarchy tokens', (await get('/api/admin/winners?page=1', z1.token)).status === 403);

    console.log('9. shop customer lists need a login');
    const C = (shop, token) => get(`/api/retailers/${shop.id}/customers`, token);
    const C2 = (shop, token) => get(`/api/customers?retailer_id=${shop.id}`, token);
    check('no token -> 401 (both endpoints)', (await C(s1)).status === 401 && (await C2(s1)).status === 401);
    const own = await C(s1, s1.token);
    check('retailer: own shop -> 200', own.status === 200 && Array.isArray(own.data) && own.data.length >= 3);
    check('retailer: other shop -> 403 (both endpoints)', (await C(s2, s1.token)).status === 403 && (await C2(s2, s1.token)).status === 403);
    check('Silver b1: own shop 200, sibling shop 403', (await C(s1, b1.token)).status === 200 && (await C(s2, b1.token)).status === 403);
    check('Gold a1: shops in subtree 200, other Gold 403', (await C2(s2, a1.token)).status === 200 && (await C2(s3, a1.token)).status === 403);
    check('Diamond z2: other Diamond shop 403', (await C(s1, z2.token)).status === 403);
    check('admin: any shop 200', (await C(s4, adminToken)).status === 200 && (await C2(s1, adminToken)).status === 200);
    check('bad token -> 401', (await C(s1, 'not-a-token')).status === 401);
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
