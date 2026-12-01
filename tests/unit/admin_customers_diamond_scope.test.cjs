const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
const http = require('http');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';

function httpRequest(options, body = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function runTestSuite() {
  console.log('========================================================================');
  console.log(' STARTING TEST SUITE: Customers Global Diamond Scope');
  console.log(' (Verifying ALL, #472, #618, #619, Query & Header Scoping, Pagination, Search & Security)');
  console.log('========================================================================\n');

  const pool = mysql.createPool(process.env.DATABASE_URL || {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: Number(process.env.DB_PORT) || 3306
  });

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failed++;
    }
  }

  const PORT = 5002;
  const adminToken = jwt.sign({ id: 1, role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });
  const nonAdminToken = jwt.sign({ id: 99, role: 'Retailer' }, JWT_SECRET, { expiresIn: '1h' });
  const bsmToken = jwt.sign({ id: 10, role: 'BSM' }, JWT_SECRET, { expiresIn: '1h' });

  try {
    // -------------------------------------------------------------------------
    // Phase 1: Database Baseline Checks (Read-Only)
    // -------------------------------------------------------------------------
    console.log('--- Phase 1: Database Baseline Audits ---');

    const [totalRows] = await pool.query('SELECT COUNT(*) as cnt FROM customer_coupons');
    const dbTotalCustomers = Number(totalRows[0].cnt);
    assert(dbTotalCustomers > 0, `Database has customer coupon records (found ${dbTotalCustomers})`);

    const [initialRetailers] = await pool.query('SELECT COUNT(*) as cnt FROM retailers');
    const dbInitialRetailers = Number(initialRetailers[0].cnt);

    const [initialZsms] = await pool.query("SELECT COUNT(*) as cnt FROM hierarchy_users WHERE role = 'ZSM'");
    const dbInitialZsms = Number(initialZsms[0].cnt);

    const [z472Count] = await pool.query(`
      SELECT COUNT(*) as cnt
      FROM customer_coupons cc
      JOIN coupons cp ON cc.coupon_id = cp.id
      JOIN retailers r ON cp.retailer_id = r.id
      JOIN hierarchy_users bsm ON r.bsm_id = bsm.id
      WHERE bsm.path LIKE '/472/%'
    `);
    const db472Count = Number(z472Count[0].cnt);
    assert(db472Count === dbTotalCustomers, `Diamond #472 owns all existing customers (${db472Count}/${dbTotalCustomers})`);

    const [z618Count] = await pool.query(`
      SELECT COUNT(*) as cnt
      FROM customer_coupons cc
      JOIN coupons cp ON cc.coupon_id = cp.id
      JOIN retailers r ON cp.retailer_id = r.id
      JOIN hierarchy_users bsm ON r.bsm_id = bsm.id
      WHERE bsm.path LIKE '/618/%'
    `);
    assert(Number(z618Count[0].cnt) === 0, 'Diamond #618 has exactly 0 customers in database');

    const [z619Count] = await pool.query(`
      SELECT COUNT(*) as cnt
      FROM customer_coupons cc
      JOIN coupons cp ON cc.coupon_id = cp.id
      JOIN retailers r ON cp.retailer_id = r.id
      JOIN hierarchy_users bsm ON r.bsm_id = bsm.id
      WHERE bsm.path LIKE '/619/%'
    `);
    assert(Number(z619Count[0].cnt) === 0, 'Diamond #619 has exactly 0 customers in database');

    // -------------------------------------------------------------------------
    // Phase 2: GET /api/admin/customers - ALL Scope (Unscoped / Global)
    // -------------------------------------------------------------------------
    console.log('\n--- Phase 2: GET /api/admin/customers - ALL Diamonds ---');

    // 2.1 Unscoped without parameters
    const resAllDefault = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(resAllDefault.status === 200, 'ALL scope (no zsm_id) returns HTTP 200');
    assert(resAllDefault.body.success === true, 'ALL scope returns success: true');
    assert(resAllDefault.body.pagination?.total === dbTotalCustomers, `ALL scope total matches DB total (${dbTotalCustomers})`);
    assert(resAllDefault.body.customers?.length === 25, 'ALL scope returns 25 items on page 1');

    // 2.2 Explicit zsm_id=ALL in query
    const resAllExplicit = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25&zsm_id=ALL',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(resAllExplicit.status === 200, 'Explicit zsm_id=ALL query returns HTTP 200');
    assert(resAllExplicit.body.pagination?.total === dbTotalCustomers, `Explicit zsm_id=ALL returns total ${dbTotalCustomers}`);

    // 2.3 Explicit X-Diamond-Scope: ALL in header
    const resAllHeader = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25',
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': 'ALL'
      }
    });
    assert(resAllHeader.status === 200, 'Explicit X-Diamond-Scope: ALL header returns HTTP 200');
    assert(resAllHeader.body.pagination?.total === dbTotalCustomers, `X-Diamond-Scope: ALL returns total ${dbTotalCustomers}`);

    // -------------------------------------------------------------------------
    // Phase 3: GET /api/admin/customers - Scoped to Diamond #472
    // -------------------------------------------------------------------------
    console.log('\n--- Phase 3: GET /api/admin/customers - Diamond #472 Scope ---');

    // 3.1 Via query parameter zsm_id=472
    const res472Query = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25&zsm_id=472',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(res472Query.status === 200, 'Diamond #472 via query param returns HTTP 200');
    assert(res472Query.body.success === true, 'Diamond #472 returns success: true');
    assert(res472Query.body.pagination?.total === db472Count, `Diamond #472 total matches DB count (${db472Count})`);
    assert(res472Query.body.customers?.length === 25, 'Diamond #472 returns 25 items for page 1');

    // 3.2 Via header X-Diamond-Scope: 472
    const res472Header = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25',
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '472'
      }
    });
    assert(res472Header.status === 200, 'Diamond #472 via X-Diamond-Scope header returns HTTP 200');
    assert(res472Header.body.pagination?.total === db472Count, `Diamond #472 via header returns total ${db472Count}`);

    // -------------------------------------------------------------------------
    // Phase 4: GET /api/admin/customers - Scoped to Diamond #618 & #619 (Zero Customers)
    // -------------------------------------------------------------------------
    console.log('\n--- Phase 4: GET /api/admin/customers - Diamonds #618 & #619 (Zero Scope) ---');

    // 4.1 Diamond #618 via query param
    const res618Query = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25&zsm_id=618',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(res618Query.status === 200, 'Diamond #618 query returns HTTP 200');
    assert(res618Query.body.pagination?.total === 0, 'Diamond #618 reports total: 0 customers');
    assert(Array.isArray(res618Query.body.customers) && res618Query.body.customers.length === 0, 'Diamond #618 returns empty customers array');
    assert(res618Query.body.pagination?.totalPages === 1, 'Diamond #618 reports totalPages: 1');

    // 4.2 Diamond #618 via header
    const res618Header = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25',
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '618'
      }
    });
    assert(res618Header.status === 200, 'Diamond #618 header returns HTTP 200');
    assert(res618Header.body.pagination?.total === 0, 'Diamond #618 header reports total: 0');

    // 4.3 Diamond #619 via query param
    const res619Query = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25&zsm_id=619',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(res619Query.status === 200, 'Diamond #619 query returns HTTP 200');
    assert(res619Query.body.pagination?.total === 0, 'Diamond #619 reports total: 0 customers');
    assert(Array.isArray(res619Query.body.customers) && res619Query.body.customers.length === 0, 'Diamond #619 returns empty customers array');

    // 4.4 Diamond #619 via header
    const res619Header = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25',
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '619'
      }
    });
    assert(res619Header.status === 200, 'Diamond #619 header returns HTTP 200');
    assert(res619Header.body.pagination?.total === 0, 'Diamond #619 header reports total: 0');

    // -------------------------------------------------------------------------
    // Phase 5: Pagination & Precedence Scoping
    // -------------------------------------------------------------------------
    console.log('\n--- Phase 5: Pagination, Search & Precedence ---');

    // 5.1 Pagination on Diamond #472
    const resPage2 = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=2&limit=10&zsm_id=472',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(resPage2.status === 200, 'Page 2 with limit 10 returns HTTP 200');
    assert(resPage2.body.pagination?.page === 2, 'Page 2 confirmed in pagination object');
    assert(resPage2.body.pagination?.limit === 10, 'Limit 10 confirmed in pagination object');
    assert(resPage2.body.customers?.length === 10, '10 items returned on page 2');
    assert(resPage2.body.pagination?.totalPages === Math.ceil(db472Count / 10), 'Total pages matches ceil(total/10)');

    // 5.2 Search on Diamond #472
    const firstCustomerName = res472Query.body.customers[0]?.name;
    const searchTerm = firstCustomerName ? encodeURIComponent(firstCustomerName.substring(0, 4)) : 'test';
    const resSearch472 = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: `/api/admin/customers?page=1&limit=25&zsm_id=472&search=${searchTerm}`,
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(resSearch472.status === 200, 'Search under Diamond #472 returns HTTP 200');
    assert(resSearch472.body.pagination?.total > 0, `Search returns matching customers (${resSearch472.body.pagination?.total})`);

    // 5.3 Search under Diamond #618 returns 0 even with the same search term
    const resSearch618 = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: `/api/admin/customers?page=1&limit=25&zsm_id=618&search=${searchTerm}`,
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(resSearch618.status === 200, 'Search under Diamond #618 returns HTTP 200');
    assert(resSearch618.body.pagination?.total === 0, 'Search under Diamond #618 yields 0 results');

    // 5.4 Query param takes precedence over Header (Query #618 overrides Header 472)
    const resPrecedence = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25&zsm_id=618',
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '472'
      }
    });
    assert(resPrecedence.status === 200, 'Query precedence check returns HTTP 200');
    assert(resPrecedence.body.pagination?.total === 0, 'Query param (?zsm_id=618) takes precedence over header (X-Diamond-Scope: 472)');

    // -------------------------------------------------------------------------
    // Phase 6: Security, Auth & Negative Gates
    // -------------------------------------------------------------------------
    console.log('\n--- Phase 6: Security, Auth & Negative Gates ---');

    // 6.1 Scoped request without token -> 401
    const resNoToken = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25&zsm_id=472',
      method: 'GET'
    });
    assert(resNoToken.status === 401, 'Scoped request with missing token is rejected with HTTP 401');
    assert(resNoToken.body.error !== undefined, 'Rejection includes descriptive error message');

    // 6.2 Scoped request with invalid token -> 401
    const resBadToken = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25&zsm_id=472',
      method: 'GET',
      headers: { 'Authorization': 'Bearer invalid_token_xyz' }
    });
    assert(resBadToken.status === 401, 'Scoped request with invalid token is rejected with HTTP 401');

    // 6.3 Scoped request with non-admin token (Retailer) -> 403
    const resRetailerToken = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25&zsm_id=472',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${nonAdminToken}` }
    });
    assert(resRetailerToken.status === 403, 'Scoped request with non-admin token (Retailer) is rejected with HTTP 403');

    // 6.4 Scoped request with non-admin token (BSM) -> 403
    const resBsmToken = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25&zsm_id=472',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${bsmToken}` }
    });
    assert(resBsmToken.status === 403, 'Scoped request with non-admin token (BSM) is rejected with HTTP 403');

    // 6.5 Invalid Diamond ID (string/NaN) -> 400
    const resNanDiamond = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25&zsm_id=invalid_abc',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(resNanDiamond.status === 400, 'Invalid Diamond ID (string "invalid_abc") rejected with HTTP 400');
    assert(resNanDiamond.body.error?.toLowerCase().includes('invalid diamond id'), 'Error mentions invalid Diamond ID');

    // 6.6 Negative Diamond ID -> 400
    const resNegDiamond = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25&zsm_id=-99',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(resNegDiamond.status === 400, 'Negative Diamond ID (-99) rejected with HTTP 400');

    // 6.7 Non-existent Diamond ID -> 404
    const resNonExistent = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/customers?page=1&limit=25&zsm_id=999999',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(resNonExistent.status === 404, 'Non-existent Diamond ID (999999) rejected with HTTP 404');
    assert(resNonExistent.body.error?.toLowerCase().includes('not found'), 'Error mentions manager not found');

    // 6.8 Non-ZSM hierarchy user ID (e.g. RSM/ASM/BSM) -> 404
    const [bsmRow] = await pool.query("SELECT id FROM hierarchy_users WHERE role = 'BSM' LIMIT 1");
    if (bsmRow.length > 0) {
      const bsmId = bsmRow[0].id;
      const resBsmRole = await httpRequest({
        hostname: 'localhost',
        port: PORT,
        path: `/api/admin/customers?page=1&limit=25&zsm_id=${bsmId}`,
        method: 'GET',
        headers: { 'Authorization': `Bearer ${adminToken}` }
      });
      assert(resBsmRole.status === 404, `Hierarchy user with non-ZSM role (ID ${bsmId}) rejected with HTTP 404`);
    }

    // -------------------------------------------------------------------------
    // Phase 7: GET /api/admin/recent-customer-sales Scope Verification
    // -------------------------------------------------------------------------
    console.log('\n--- Phase 7: GET /api/admin/recent-customer-sales Scope ---');

    // 7.1 Unscoped
    const resRecentAll = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/recent-customer-sales',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(resRecentAll.status === 200, 'recent-customer-sales unscoped returns HTTP 200');
    assert(Array.isArray(resRecentAll.body) && resRecentAll.body.length > 0, `recent-customer-sales returns records (${resRecentAll.body.length})`);

    // 7.2 Scoped to #472
    const resRecent472 = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/recent-customer-sales?zsm_id=472',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(resRecent472.status === 200, 'recent-customer-sales scoped to #472 returns HTTP 200');
    assert(Array.isArray(resRecent472.body) && resRecent472.body.length > 0, `recent-customer-sales for #472 has records (${resRecent472.body.length})`);

    // 7.3 Scoped to #618
    const resRecent618 = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/recent-customer-sales?zsm_id=618',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(resRecent618.status === 200, 'recent-customer-sales scoped to #618 returns HTTP 200');
    assert(Array.isArray(resRecent618.body) && resRecent618.body.length === 0, 'recent-customer-sales for #618 has 0 records');

    // 7.4 Negative gate on recent-customer-sales
    const resRecentBad = await httpRequest({
      hostname: 'localhost',
      port: PORT,
      path: '/api/admin/recent-customer-sales?zsm_id=abc',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(resRecentBad.status === 400, 'recent-customer-sales with invalid scope rejected with HTTP 400');

    // -------------------------------------------------------------------------
    // Phase 8: Database Immutability Check
    // -------------------------------------------------------------------------
    console.log('\n--- Phase 8: Database Immutability Verification ---');

    const [finalTotalRows] = await pool.query('SELECT COUNT(*) as cnt FROM customer_coupons');
    assert(Number(finalTotalRows[0].cnt) === dbTotalCustomers, `Database customer count unchanged (${finalTotalRows[0].cnt} === ${dbTotalCustomers})`);

    const [finalRetailers] = await pool.query('SELECT COUNT(*) as cnt FROM retailers');
    assert(Number(finalRetailers[0].cnt) === dbInitialRetailers, `Retailer count remained unchanged at ${dbInitialRetailers}`);

    const [finalZsms] = await pool.query("SELECT COUNT(*) as cnt FROM hierarchy_users WHERE role = 'ZSM'");
    assert(Number(finalZsms[0].cnt) === dbInitialZsms, `ZSM count remained unchanged at ${dbInitialZsms}`);

  } finally {
    await pool.end();
  }

  console.log('\n========================================================================');
  console.log(` TEST SUMMARY: ${passed} Passed, ${failed} Failed`);
  console.log('========================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch(err => {
  console.error('Fatal error during test suite execution:', err);
  process.exit(1);
});
