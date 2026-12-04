/**
 * Retailer Winners Endpoint & Isolation Test Suite (Test DB only: dhanlakshmi_local_test)
 *
 * Verifies:
 *  1. Unauthenticated / missing Bearer token -> 401 (both JSON & Excel export)
 *  2. Query/header retailer_id fallback without Bearer token -> 401 (strict JWT-only)
 *  3. Non-retailer role token -> 403
 *  4. Inactive retailer token -> 403
 *  5. Retailer A sees ONLY their own declared winners (announced=1, batch status=COMPLETED)
 *  6. Spoofing ?retailer_id=B / ?id=B / ?retailerId=B with Retailer A token NEVER returns Retailer B winners
 *  7. IN_PROGRESS batches, REVERTED batches, winners_reverted, and announced=0 rows are excluded
 *  8. Full unmasked mobile, loan number, coupon code, prize + image, draw_level, location_name, IST date,
 *     newest-first order, search, pagination (limit clamped max 100), total + per-prize counts
 *  9. Excel export returns valid .xlsx workbook scoped strictly to token retailer ID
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
  if (ok) {
    passed++;
    console.log(`PASS  ${name}${detail ? ' — ' + detail : ''}`);
  } else {
    failed++;
    console.log(`FAIL  ${name}${detail ? ' — ' + detail : ''}`);
  }
}

function httpGet(path, headers = {}, binary = false) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method: 'GET',
        headers,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          if (binary) {
            return resolve({ status: res.statusCode, headers: res.headers, buffer: buf });
          }
          const raw = buf.toString('utf8');
          let data = null;
          try { data = JSON.parse(raw); } catch { data = raw; }
          resolve({ status: res.statusCode, headers: res.headers, data, raw });
        });
      }
    );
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
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('JWT_SECRET missing or < 32 chars');
  }

  const pool = mysql.createPool({ uri: dbUrl, connectionLimit: 6 });
  const tag = `ZZRW${Date.now().toString().slice(-6)}`;
  const ids = { hu: [], loc: [], ret: [], cust: [], coupons: [], batches: [], prizes: [] };
  let pSeq = 0;
  const mobile = () => `99${tag.slice(-5)}${String(++pSeq).padStart(3, '0')}`;

  try {
    // Verify existing hierarchy/location or create isolated fixture
    const [zsmRes] = await pool.query(
      "INSERT INTO hierarchy_users (role, parent_id, name, full_name, phone, password_hash, status) VALUES ('ZSM', NULL, ?, ?, ?, 'x', 'Active')",
      [`${tag}_ZSM`, `${tag} ZSM`, mobile()]
    );
    const zsmId = Number(zsmRes.insertId);
    ids.hu.push(zsmId);
    await pool.query('UPDATE hierarchy_users SET path = ? WHERE id = ?', [`/${zsmId}/`, zsmId]);

    const [locRes] = await pool.query(
      'INSERT INTO locations (zsm_id, location_name, base_name) VALUES (?, ?, ?)',
      [zsmId, `${tag}_LOC`, `${tag}_LOC`]
    );
    const locId = Number(locRes.insertId);
    ids.loc.push(locId);

    const makeRetailer = async (label, status = 'Active') => {
      const m = mobile();
      const [r] = await pool.query(
        `INSERT INTO retailers (shop_name, owner_name, contact_no, pin, role, payment_status, is_disqualified, status, location_id)
         VALUES (?, ?, ?, '1234', 'Retailer', 'Paid', 0, ?, ?)`,
        [`${tag}_${label}_Shop`, `${tag} ${label}`, m, status, locId]
      );
      const id = Number(r.insertId);
      ids.ret.push(id);
      return { id, contact_no: m, shop_name: `${tag}_${label}_Shop` };
    };

    const retA = await makeRetailer('A', 'Active');
    const retB = await makeRetailer('B', 'Active');
    const retInactive = await makeRetailer('INACT', 'Inactive');

    const [p1Res] = await pool.query(
      "INSERT INTO prizes (name, image_url, tier, total_quantity, drawn_quantity) VALUES (?, '/uploads/test_p1.png', 2, 10, 0)",
      [`${tag}_PrizeOne`]
    );
    const [p2Res] = await pool.query(
      "INSERT INTO prizes (name, image_url, tier, total_quantity, drawn_quantity) VALUES (?, '/uploads/test_p2.png', 1, 10, 0)",
      [`${tag}_PrizeTwo`]
    );
    const prize1 = Number(p1Res.insertId);
    const prize2 = Number(p2Res.insertId);
    ids.prizes.push(prize1, prize2);

    const makeCust = async (name, mob, loan) => {
      const [c] = await pool.query(
        'INSERT INTO customers (name, mobile, is_disqualified, loan_number) VALUES (?, ?, 0, ?)',
        [name, mob, loan]
      );
      const id = Number(c.insertId);
      ids.cust.push(id);
      return id;
    };

    const mobA1 = '9876500001';
    const mobA2 = '9876500002';
    const mobAUnann = '9876500003';
    const mobAInProg = '9876500004';
    const mobARev = '9876500005';
    const mobB1 = '9876500099';

    // Ensure unique mobiles for any leftovers
    const randSuffix = String(Date.now()).slice(-4);
    const cA1 = await makeCust(`${tag} Winner A Older`, mobA1, `${tag}LN01`);
    const cA2 = await makeCust(`${tag} Winner A Newer`, mobA2, `${tag}LN02`);
    const cAUnann = await makeCust(`${tag} Unannounced A`, mobAUnann, `${tag}LN03`);
    const cAInProg = await makeCust(`${tag} InProgress A`, mobAInProg, `${tag}LN04`);
    const cARev = await makeCust(`${tag} Reverted A`, mobARev, `${tag}LN05`);
    const cB1 = await makeCust(`${tag} Winner B`, mobB1, `${tag}LN06`);

    const makeCoupon = async (custId, retId, loan, suffix) => {
      const code = `${tag}C${suffix}${randSuffix}`.slice(0, 20);
      ids.coupons.push(code);
      await pool.query("INSERT INTO coupons (id, retailer_id, location_id, status) VALUES (?, ?, ?, 'Used')", [code, retId, locId]);
      await pool.query('INSERT INTO customer_coupons (customer_id, coupon_id, loan_number) VALUES (?, ?, ?)', [custId, code, loan]);
      return code;
    };

    const cpA1 = await makeCoupon(cA1, retA.id, `${tag}LN01`, 'A1');
    const cpA2 = await makeCoupon(cA2, retA.id, `${tag}LN02`, 'A2');
    const cpAUnann = await makeCoupon(cAUnann, retA.id, `${tag}LN03`, 'AU');
    const cpAInProg = await makeCoupon(cAInProg, retA.id, `${tag}LN04`, 'AI');
    const cpARev = await makeCoupon(cARev, retA.id, `${tag}LN05`, 'AR');
    const cpB1 = await makeCoupon(cB1, retB.id, `${tag}LN06`, 'B1');

    const bComp1 = `BATCH_${tag}_COMP1`;
    const bComp2 = `BATCH_${tag}_COMP2`;
    const bInProg = `BATCH_${tag}_INPROG`;
    const bRev = `BATCH_${tag}_REV`;
    const bBComp = `BATCH_${tag}_BCOMP`;
    ids.batches.push(bComp1, bComp2, bInProg, bRev, bBComp);

    await pool.query(
      `INSERT INTO draw_batches (batch_id, draw_level, zsm_id, scope_id, scope_name, total_winners_count, revealed_winners_count, status, completed_at)
       VALUES
         (?, 'BSM', ?, ?, ?, 1, 1, 'COMPLETED', DATE_SUB(NOW(), INTERVAL 2 HOUR)),
         (?, 'ASM', ?, ?, ?, 2, 1, 'COMPLETED', DATE_SUB(NOW(), INTERVAL 5 MINUTE)),
         (?, 'BSM', ?, ?, ?, 1, 1, 'IN_PROGRESS', NULL),
         (?, 'BSM', ?, ?, ?, 1, 1, 'REVERTED', DATE_SUB(NOW(), INTERVAL 3 HOUR)),
         (?, 'BSM', ?, ?, ?, 1, 1, 'COMPLETED', DATE_SUB(NOW(), INTERVAL 1 HOUR))`,
      [
        bComp1, zsmId, locId, `${tag}_LOC`,
        bComp2, zsmId, locId, `${tag}_LOC`,
        bInProg, zsmId, locId, `${tag}_LOC`,
        bRev, zsmId, locId, `${tag}_LOC`,
        bBComp, zsmId, locId, `${tag}_LOC`,
      ]
    );

    await pool.query(
      `INSERT INTO winners (customer_id, retailer_id, coupon_id, prize_id, loan_number, batch_id, reveal_order, announced, location_id, zsm_id)
       VALUES
         (?, ?, ?, ?, ?, ?, 1, 1, ?, ?),
         (?, ?, ?, ?, ?, ?, 1, 1, ?, ?),
         (?, ?, ?, ?, ?, ?, 2, 0, ?, ?),
         (?, ?, ?, ?, ?, ?, 1, 1, ?, ?),
         (?, ?, ?, ?, ?, ?, 1, 1, ?, ?),
         (?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`,
      [
        cA1, retA.id, cpA1, prize1, `${tag}LN01`, bComp1, locId, zsmId,
        cA2, retA.id, cpA2, prize2, `${tag}LN02`, bComp2, locId, zsmId,
        cAUnann, retA.id, cpAUnann, prize1, `${tag}LN03`, bComp2, locId, zsmId,
        cAInProg, retA.id, cpAInProg, prize1, `${tag}LN04`, bInProg, locId, zsmId,
        cB1, retB.id, cpB1, prize1, `${tag}LN06`, bBComp, locId, zsmId,
        cARev, retA.id, cpARev, prize1, `${tag}LN05`, bRev, locId, zsmId,
      ]
    );

    // Also add a winners_reverted record matching reverted customer
    await pool.query(
      `INSERT INTO winners_reverted (id, customer_id, retailer_id, coupon_id, loan_number, prize_id, announced, batch_id, reveal_order, location_id, zsm_id)
       VALUES (9999991, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)`,
      [cARev, retA.id, cpARev, `${tag}LN05`, prize1, bRev, locId, zsmId]
    );

    const tokenA = jwt.sign({ id: retA.id, role: 'retailer', contact_no: retA.contact_no, shop_name: retA.shop_name }, jwtSecret, { expiresIn: '1h' });
    const tokenB = jwt.sign({ id: retB.id, role: 'retailer', contact_no: retB.contact_no, shop_name: retB.shop_name }, jwtSecret, { expiresIn: '1h' });
    const tokenInact = jwt.sign({ id: retInactive.id, role: 'retailer', contact_no: retInactive.contact_no, shop_name: retInactive.shop_name }, jwtSecret, { expiresIn: '1h' });
    const adminToken = jwt.sign({ id: 1, role: 'admin', isSuperAdmin: true }, jwtSecret, { expiresIn: '1h' });

    // 1. Auth enforcement
    const noTok = await httpGet('/api/retailer/winners');
    check('GET /api/retailer/winners without token returns 401', noTok.status === 401, `status=${noTok.status}`);

    const noTokExp = await httpGet('/api/retailer/winners/export');
    check('GET /api/retailer/winners/export without token returns 401', noTokExp.status === 401, `status=${noTokExp.status}`);

    const bypassAttempt = await httpGet(`/api/retailer/winners?retailer_id=${retA.id}`, {
      'x-retailer-id': String(retA.id),
      'x-retailer-contact': retA.contact_no,
      'x-retailer-pin': '1234',
    });
    check('Fallback x-retailer-id/contact/pin headers without Bearer token rejected (401)', bypassAttempt.status === 401, `status=${bypassAttempt.status}`);

    const adminAttempt = await httpGet('/api/retailer/winners', { Authorization: `Bearer ${adminToken}` });
    check('Admin JWT rejected on retailer winners endpoint (403)', adminAttempt.status === 403, `status=${adminAttempt.status}`);

    const inactAttempt = await httpGet('/api/retailer/winners', { Authorization: `Bearer ${tokenInact}` });
    check('Inactive retailer JWT rejected (403)', inactAttempt.status === 403, `status=${inactAttempt.status}`);

    // 2. Retailer A strict isolation + declared filtering + order + fields
    const resA = await httpGet(`/api/retailer/winners?retailer_id=${retB.id}&id=${retB.id}&retailerId=${retB.id}`, {
      Authorization: `Bearer ${tokenA}`,
    });
    const listA = resA.data?.winners || [];
    check('Retailer A returns 200 with exactly 2 declared winners (ignores spoofed retailer_id=B)', resA.status === 200 && resA.data?.success === true && listA.length === 2, `len=${listA.length}`);
    check('Sorted newest first (ASM COMP2 before BSM COMP1)', listA[0]?.batch_id === bComp2 && listA[1]?.batch_id === bComp1);
    check('Full customer mobiles returned (not masked)', listA[0]?.customer_mobile === mobA2 && listA[1]?.customer_mobile === mobA1);
    check('Excludes Retailer B, IN_PROGRESS, REVERTED, and announced=0', !listA.some((w) => [cB1, cAInProg, cARev, cAUnann].includes(w.customer_id)));
    check('All required fields present (loan, coupon, prize, image, level, location, batch, IST date)',
      listA[0]?.loan_number === `${tag}LN02` &&
      listA[0]?.coupon_code === cpA2 &&
      listA[0]?.prize_name === `${tag}_PrizeTwo` &&
      listA[0]?.prize_image === '/uploads/test_p2.png' &&
      listA[0]?.draw_level === 'ASM' &&
      listA[0]?.location_name === `${tag}_LOC` &&
      Boolean(listA[0]?.declared_at_ist)
    );
    check('Summary returns total_winners=2 and count per prize',
      resA.data?.summary?.total_winners === 2 &&
      resA.data?.summary?.prize_counts?.length === 2 &&
      resA.data?.summary?.prize_counts?.every((p) => p.count === 1)
    );

    // 3. Pagination & limit clamp & search
    const page1 = await httpGet('/api/retailer/winners?page=1&limit=1', { Authorization: `Bearer ${tokenA}` });
    const page2 = await httpGet('/api/retailer/winners?page=2&limit=1', { Authorization: `Bearer ${tokenA}` });
    const maxLimit = await httpGet('/api/retailer/winners?limit=999', { Authorization: `Bearer ${tokenA}` });
    check('Pagination page=1 & page=2 work cleanly', page1.data?.winners?.length === 1 && page2.data?.winners?.length === 1 && page1.data?.winners[0]?.id !== page2.data?.winners[0]?.id && page1.data?.pagination?.total_pages === 2);
    check('Limit parameter clamped max 100', maxLimit.data?.pagination?.limit === 100);

    const searchLoan = await httpGet(`/api/retailer/winners?search=${encodeURIComponent(`${tag}LN01`)}`, { Authorization: `Bearer ${tokenA}` });
    check('Search by loan number narrows winners while preserving summary.total_winners', searchLoan.data?.winners?.length === 1 && searchLoan.data?.winners[0]?.coupon_code === cpA1 && searchLoan.data?.summary?.total_winners === 2);

    // 4. Retailer B isolation
    const resB = await httpGet(`/api/retailer/winners?retailer_id=${retA.id}`, { Authorization: `Bearer ${tokenB}` });
    check('Retailer B sees ONLY Retailer B declared winner', resB.status === 200 && resB.data?.winners?.length === 1 && resB.data?.winners[0]?.customer_mobile === mobB1);

    // 5. Excel export strict isolation
    const expA = await httpGet(`/api/retailer/winners/export?retailer_id=${retB.id}`, { Authorization: `Bearer ${tokenA}` }, true);
    check('GET /api/retailer/winners/export returns 200 xlsx', expA.status === 200 && String(expA.headers['content-type'] || '').includes('spreadsheetml'));
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(expA.buffer);
    const sheet = wb.worksheets[0];
    const sheetText = [];
    sheet.eachRow((row) => sheetText.push(row.values.filter(Boolean).join('|')));
    const joined = sheetText.join('\n');
    check('Excel export contains Retailer A winners and excludes Retailer B / reverted / in-progress',
      joined.includes(mobA1) && joined.includes(mobA2) && !joined.includes(mobB1) && !joined.includes(mobARev) && !joined.includes(mobAInProg)
    );
  } finally {
    const q = (sql, params) => pool.query(sql, params).catch(() => {});
    if (ids.batches.length) {
      await q('DELETE FROM winners_reverted WHERE batch_id IN (?)', [ids.batches]);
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

run().catch((e) => {
  console.error('FATAL:', e);
  process.exit(1);
});
