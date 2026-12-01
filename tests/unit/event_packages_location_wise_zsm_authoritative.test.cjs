const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
const http = require('http');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';
const PORT = 5002;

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
  console.log(' STARTING TEST SUITE: Event Packages Location-Wise ZSM Authoritative');
  console.log('========================================================================\n');

  const pool = mysql.createPool(process.env.DATABASE_URL);
  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✅ [PASS] ${message}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${message}`);
      failed++;
    }
  }

  const adminToken = jwt.sign({ id: 1, role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });
  const retailerToken = jwt.sign({ id: 99, role: 'Retailer' }, JWT_SECRET, { expiresIn: '1h' });
  const zsm472Token = jwt.sign({ id: 472, role: 'ZSM' }, JWT_SECRET, { expiresIn: '1h' });
  const zsm589Token = jwt.sign({ id: 589, role: 'ZSM' }, JWT_SECRET, { expiresIn: '1h' });

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Database Ground Truth Verification
    // -------------------------------------------------------------------------
    console.log('--- Test 1: Authoritative Database Ground Truth ---');
    const [db472Locs] = await pool.query("SELECT COUNT(*) as cnt FROM locations WHERE status = 'active' AND zsm_id = 472");
    assert(db472Locs[0].cnt === 134, `Database has 134 active locations for ZSM 472 (found ${db472Locs[0].cnt})`);

    const [db589Locs] = await pool.query("SELECT COUNT(*) as cnt FROM locations WHERE status = 'active' AND zsm_id = 589");
    assert(db589Locs[0].cnt === 121, `Database has 121 active locations for ZSM 589 (found ${db589Locs[0].cnt})`);

    const [dbAllLocs] = await pool.query("SELECT COUNT(*) as cnt FROM locations WHERE status = 'active'");
    assert(dbAllLocs[0].cnt === 255, `Database has 255 active locations total (found ${dbAllLocs[0].cnt})`);

    const [db472Pkgs] = await pool.query(`
      SELECT COUNT(DISTINCT r.id) as pkg_cnt, COALESCE(SUM(ep.coupon_count), 0) as cpn_cnt
      FROM retailers r
      JOIN locations loc ON r.location_id = loc.id
      LEFT JOIN event_packages ep ON r.package_id = ep.id
      WHERE r.role = 'Retailer' AND r.package_id IS NOT NULL AND loc.zsm_id = 472
    `);
    assert(Number(db472Pkgs[0].pkg_cnt) === 688, `Database ZSM 472 package purchases: 688 (found ${db472Pkgs[0].pkg_cnt})`);
    assert(Number(db472Pkgs[0].cpn_cnt) === 115725, `Database ZSM 472 coupon allocation: 115,725 (found ${db472Pkgs[0].cpn_cnt})`);

    const [db589Pkgs] = await pool.query(`
      SELECT COUNT(DISTINCT r.id) as pkg_cnt, COALESCE(SUM(ep.coupon_count), 0) as cpn_cnt
      FROM retailers r
      JOIN locations loc ON r.location_id = loc.id
      LEFT JOIN event_packages ep ON r.package_id = ep.id
      WHERE r.role = 'Retailer' AND r.package_id IS NOT NULL AND loc.zsm_id = 589
    `);
    assert(Number(db589Pkgs[0].pkg_cnt) === 352, `Database ZSM 589 package purchases: 352 (found ${db589Pkgs[0].pkg_cnt})`);
    assert(Number(db589Pkgs[0].cpn_cnt) === 65575, `Database ZSM 589 coupon allocation: 65,575 (found ${db589Pkgs[0].cpn_cnt})`);

    const [dbAllPkgs] = await pool.query(`
      SELECT COUNT(DISTINCT r.id) as pkg_cnt, COALESCE(SUM(ep.coupon_count), 0) as cpn_cnt
      FROM retailers r
      LEFT JOIN event_packages ep ON r.package_id = ep.id
      WHERE r.role = 'Retailer' AND r.package_id IS NOT NULL
    `);
    assert(Number(dbAllPkgs[0].pkg_cnt) === 1040, `Database global package purchases: 1040 (found ${dbAllPkgs[0].pkg_cnt})`);
    assert(Number(dbAllPkgs[0].cpn_cnt) === 181300, `Database global coupon allocation: 181,300 (found ${dbAllPkgs[0].cpn_cnt})`);

    // -------------------------------------------------------------------------
    // TEST 2: Endpoint Scoping (Admin Token)
    // -------------------------------------------------------------------------
    console.log('\n--- Test 2: Admin Scoping via /api/admin/event-packages/location-summary ---');
    
    // 2.1 Global ALL scope
    const allRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?paginate=false',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(allRes.status === 200, 'Global ALL request returns 200 OK');
    assert(allRes.body.locations.length === 255, `Global ALL locations length is 255 (got ${allRes.body.locations.length})`);
    assert(allRes.body.totals.all_packages === 1040, `Global ALL all_packages is 1040 (got ${allRes.body.totals.all_packages})`);
    assert(allRes.body.totals.all_coupons === 181300, `Global ALL all_coupons is 181,300 (got ${allRes.body.totals.all_coupons})`);

    // 2.2 Scoped to ZSM 472 via query param
    const zsm472Res = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?paginate=false&zsm_id=472',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(zsm472Res.status === 200, 'Admin scoping zsm_id=472 returns 200 OK');
    assert(zsm472Res.body.locations.length === 134, `ZSM 472 locations length is 134 (got ${zsm472Res.body.locations.length})`);
    assert(zsm472Res.body.totals.all_packages === 688, `ZSM 472 all_packages is 688 (got ${zsm472Res.body.totals.all_packages})`);
    assert(zsm472Res.body.totals.all_coupons === 115725, `ZSM 472 all_coupons is 115,725 (got ${zsm472Res.body.totals.all_coupons})`);
    // Verify no locations from ZSM 589 leak into ZSM 472
    const leakedIn472 = zsm472Res.body.locations.filter(l => l.zsm_id !== 472);
    assert(leakedIn472.length === 0, `Zero cross-ZSM or unmapped locations leaked into ZSM 472 (found ${leakedIn472.length})`);

    // 2.3 Scoped to ZSM 589 via Header
    const zsm589Res = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?paginate=false',
      method: 'GET',
      headers: { 
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '589'
      }
    });
    assert(zsm589Res.status === 200, 'Admin scoping X-Diamond-Scope: 589 returns 200 OK');
    assert(zsm589Res.body.locations.length === 121, `ZSM 589 locations length is 121 (got ${zsm589Res.body.locations.length})`);
    assert(zsm589Res.body.totals.all_packages === 352, `ZSM 589 all_packages is 352 (got ${zsm589Res.body.totals.all_packages})`);
    assert(zsm589Res.body.totals.all_coupons === 65575, `ZSM 589 all_coupons is 65,575 (got ${zsm589Res.body.totals.all_coupons})`);
    const leakedIn589 = zsm589Res.body.locations.filter(l => l.zsm_id !== 589);
    assert(leakedIn589.length === 0, `Zero cross-ZSM or unmapped locations leaked into ZSM 589 (found ${leakedIn589.length})`);

    // 2.4 Additive consistency check
    assert(
      zsm472Res.body.locations.length + zsm589Res.body.locations.length === allRes.body.locations.length,
      `Location count sum: 134 + 121 === 255`
    );
    assert(
      zsm472Res.body.totals.all_packages + zsm589Res.body.totals.all_packages === allRes.body.totals.all_packages,
      `Package purchases sum: 688 + 352 === 1040`
    );
    assert(
      zsm472Res.body.totals.all_coupons + zsm589Res.body.totals.all_coupons === allRes.body.totals.all_coupons,
      `Coupon allocation sum: 115,725 + 65,575 === 181,300`
    );

    // -------------------------------------------------------------------------
    // TEST 3: Hierarchy ZSM User Scoping & Access Control
    // -------------------------------------------------------------------------
    console.log('\n--- Test 3: Hierarchy ZSM User Access Control ---');

    // 3.1 ZSM 472 calls endpoint without query: automatically scoped to 472
    const hier472AutoRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?paginate=false',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${zsm472Token}` }
    });
    assert(hier472AutoRes.status === 200, 'ZSM 472 user automatically scoped returns 200 OK');
    assert(hier472AutoRes.body.locations.length === 134, `ZSM 472 sees strictly 134 locations`);
    assert(hier472AutoRes.body.totals.all_packages === 688, `ZSM 472 sees strictly 688 packages`);

    // 3.2 ZSM 472 calls endpoint requesting zsm_id=ALL: denied with 403
    const hier472AllRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?zsm_id=ALL',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${zsm472Token}` }
    });
    assert(hier472AllRes.status === 403, `ZSM 472 denied global data with 403 (got ${hier472AllRes.status})`);

    // 3.3 ZSM 472 calls endpoint requesting cross-ZSM 589: denied with 403
    const hier472CrossRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?zsm_id=589',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${zsm472Token}` }
    });
    assert(hier472CrossRes.status === 403, `ZSM 472 denied cross-territory ZSM 589 with 403 (got ${hier472CrossRes.status})`);

    // 3.4 Retailer token calls endpoint: denied with 403
    const retRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${retailerToken}` }
    });
    assert(retRes.status === 403, `Retailer role denied with 403 (got ${retRes.status})`);

    // 3.5 Unauthenticated request: denied with 401
    const unauthRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary',
      method: 'GET'
    });
    assert(unauthRes.status === 401, `Unauthenticated request denied with 401 (got ${unauthRes.status})`);

    // -------------------------------------------------------------------------
    // TEST 4: Edge Cases - Unmapped Locations & Empty ZSM
    // -------------------------------------------------------------------------
    console.log('\n--- Test 4: Edge Cases (Unmapped Location & ZSM with No Locations) ---');

    // 4.1 Test ZSM with no mapped locations (insert dummy active ZSM, test, then clean up)
    const [dummyZsm] = await pool.query(`
      INSERT INTO hierarchy_users (name, full_name, phone, password_hash, role, status, path)
      VALUES ('TestEmptyZSM', 'Test Empty ZSM', '9999988888', '$2b$10$abcdefghijklmnopqrstuu', 'ZSM', 'Active', '/999999/')
    `);
    const emptyZsmId = dummyZsm.insertId;

    try {
      const emptyZsmRes = await httpRequest({
        host: '127.0.0.1',
        port: PORT,
        path: `/api/admin/event-packages/location-summary?paginate=false&zsm_id=${emptyZsmId}`,
        method: 'GET',
        headers: { 'Authorization': `Bearer ${adminToken}` }
      });
      assert(emptyZsmRes.status === 200, `ZSM with no mapped locations returns 200 OK`);
      assert(emptyZsmRes.body.locations.length === 0, `ZSM with no locations returns 0 locations`);
      assert(emptyZsmRes.body.totals.all_packages === 0, `ZSM with no locations returns 0 all_packages`);
      assert(emptyZsmRes.body.totals.all_coupons === 0, `ZSM with no locations returns 0 all_coupons`);
    } finally {
      await pool.query('DELETE FROM hierarchy_users WHERE id = ?', [emptyZsmId]);
    }

    // 4.2 Test unmapped location with zsm_id = NULL
    const [dummyLoc] = await pool.query(`
      INSERT INTO locations (location_name, base_name, status, display_order, zsm_id)
      VALUES ('Test Unmapped Territory X', 'Test Unmapped', 'active', 9999, NULL)
    `);
    const dummyLocId = dummyLoc.insertId;

    try {
      // Must NOT appear in ZSM 472
      const check472 = await httpRequest({
        host: '127.0.0.1',
        port: PORT,
        path: '/api/admin/event-packages/location-summary?paginate=false&zsm_id=472',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${adminToken}` }
      });
      const foundIn472 = check472.body.locations.find(l => l.location_id === dummyLocId);
      assert(!foundIn472, `Unmapped location (zsm_id=NULL) NEVER appears in ZSM 472`);

      // MUST appear in Global ALL scope as unmapped
      const checkAll = await httpRequest({
        host: '127.0.0.1',
        port: PORT,
        path: '/api/admin/event-packages/location-summary?paginate=false',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${adminToken}` }
      });
      const foundInAll = checkAll.body.locations.find(l => l.location_id === dummyLocId);
      assert(Boolean(foundInAll), `Unmapped location appears in Global Admin scope`);
      assert(foundInAll?.zsm_id === null, `Unmapped location has zsm_id: null in payload`);
      assert(foundInAll?.zsm_name === 'Unmapped', `Unmapped location clearly identified with zsm_name: 'Unmapped'`);
    } finally {
      await pool.query('DELETE FROM locations WHERE id = ?', [dummyLocId]);
    }

    // -------------------------------------------------------------------------
    // TEST 5: Preserved Features (Pagination, Search, Only Purchases, PDF)
    // -------------------------------------------------------------------------
    console.log('\n--- Test 5: Preserved Features (Pagination, Search, Only Purchases, PDF) ---');

    // 5.1 Pagination
    const page1Res = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?page=1&limit=25',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(page1Res.status === 200, 'Page 1 request returns 200 OK');
    assert(page1Res.body.locations.length === 25, `Page 1 has 25 locations (got ${page1Res.body.locations.length})`);
    assert(page1Res.body.pagination.total === 255, `Pagination total is 255`);
    assert(page1Res.body.pagination.totalPages === 11, `Pagination totalPages is 11 (ceil(255/25))`);
    assert(page1Res.body.totals.all_packages === 1040, `Totals represent full matching set (1040), not just page`);

    // 5.2 Search
    const searchRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?search=Barshi&paginate=false',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(searchRes.status === 200, 'Search Barshi returns 200 OK');
    const allBarshi = searchRes.body.locations.every(l => l.location_name.toLowerCase().includes('barshi'));
    assert(allBarshi, `All returned locations contain "Barshi"`);
    assert(searchRes.body.locations.length > 0, `Found matching Barshi locations (${searchRes.body.locations.length})`);

    // 5.3 Only Purchases filter
    const onlyPurchasesRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?only_purchases=true&paginate=false',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(onlyPurchasesRes.status === 200, 'only_purchases=true returns 200 OK');
    const allHavePurchases = onlyPurchasesRes.body.locations.every(l => l.all_packages > 0);
    assert(allHavePurchases, 'Every location returned with only_purchases=true has all_packages > 0');
    assert(
      onlyPurchasesRes.body.totals.all_packages === 1040,
      `Totals for all_packages remains 1040 when filtering to active purchase locations`
    );

    // 5.4 PDF Export Endpoint
    const pdfRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/pdf?zsm_id=472',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(pdfRes.status === 200, 'PDF download endpoint returns 200 OK');
    assert(pdfRes.headers['content-type'] === 'application/pdf', 'PDF endpoint Content-Type is application/pdf');

  } finally {
    await pool.end();
  }

  console.log('\n========================================================================');
  console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log('========================================================================');
  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch(err => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
