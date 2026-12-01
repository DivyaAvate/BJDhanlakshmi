const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
const http = require('http');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';

function httpRequest(options, body = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      const isPdf = res.headers['content-type']?.includes('application/pdf');
      if (isPdf) {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => {
          const buffer = Buffer.concat(chunks);
          resolve({
            status: res.statusCode,
            headers: res.headers,
            buffer,
            isPdf: buffer.slice(0, 4).toString() === '%PDF'
          });
        });
      } else {
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) });
          } catch (e) {
            resolve({ status: res.statusCode, headers: res.headers, raw: data });
          }
        });
      }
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
  console.log(' STARTING TEST SUITE: Event Packages Global Diamond Scope');
  console.log(' (Verifying ALL, #472, #618, #619, Query & Header Scoping, PDF & Security)');
  console.log('========================================================================\n');

  const pool = mysql.createPool(process.env.DATABASE_URL);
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
    // TEST 1: Direct Database Authoritative Cross-Check
    // -------------------------------------------------------------------------
    console.log('--- Test 1: Authoritative Database Cross-Check ---');
    
    // Verify Diamond ZSMs exist
    const [zsmRows] = await pool.query(
      `SELECT id, name, role, path FROM hierarchy_users WHERE id IN (472, 589) AND role = 'ZSM'`
    );
    assert(zsmRows.length === 2, `Both authoritative Diamond ZSMs (472, 589) exist in hierarchy_users table`);

    // Verify packages under each Diamond directly in MySQL using authoritative locations.zsm_id
    async function getDbDiamondPackageTotals(zsmId) {
      const [res] = await pool.query(`
        SELECT 
          COUNT(DISTINCT r.id) AS total_pkgs,
          COALESCE(SUM(ep.coupon_count), 0) AS total_cpns
        FROM retailers r
        JOIN locations loc ON r.location_id = loc.id
        LEFT JOIN event_packages ep ON r.package_id = ep.id
        WHERE loc.zsm_id = ?
          AND r.role = 'Retailer'
          AND r.package_id IS NOT NULL
      `, [zsmId]);

      return {
        pkgCount: Number(res[0].total_pkgs),
        cpnCount: Number(res[0].total_cpns)
      };
    }

    const db472 = await getDbDiamondPackageTotals(472);
    const db589 = await getDbDiamondPackageTotals(589);

    console.log(`  Authoritative DB counts:`);
    console.log(`    Diamond #472: ${db472.pkgCount} packages, ${db472.cpnCount} coupons`);
    console.log(`    Diamond #589: ${db589.pkgCount} packages, ${db589.cpnCount} coupons`);

    assert(db472.pkgCount === 688, `DB Diamond #472 has 688 packages`);
    assert(db472.cpnCount === 115725, `DB Diamond #472 has 115,725 coupons`);
    assert(db589.pkgCount === 352, `DB Diamond #589 has 352 packages`);
    assert(db589.cpnCount === 65575, `DB Diamond #589 has 65,575 coupons`);

    const dbTotalPkgs = db472.pkgCount + db589.pkgCount;
    const dbTotalCpns = db472.cpnCount + db589.cpnCount;
    assert(dbTotalPkgs === 1040, `DB total across all Diamonds is 1,040 packages`);
    assert(dbTotalCpns === 181300, `DB total across all Diamonds is 181,300 coupons`);

    // -------------------------------------------------------------------------
    // TEST 2: ALL Diamond Scope via Endpoint
    // -------------------------------------------------------------------------
    console.log('\n--- Test 2: ALL Diamond Scope via /api/admin/event-packages/location-summary ---');

    // 2.1 Default (no query, no header)
    const allResDefault = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?paginate=false',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(allResDefault.status === 200, 'Default request returns 200 OK');
    assert(allResDefault.body.totals.all_packages === 1040, `Default ALL scope all_packages is 1040 (got ${allResDefault.body.totals.all_packages})`);
    assert(allResDefault.body.totals.all_coupons === 181300, `Default ALL scope all_coupons is 181,300 (got ${allResDefault.body.totals.all_coupons})`);

    // 2.2 Explicit query zsm_id=ALL
    const allResQuery = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?paginate=false&zsm_id=ALL',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(allResQuery.status === 200, 'Explicit zsm_id=ALL returns 200 OK');
    assert(allResQuery.body.totals.all_packages === 1040, `zsm_id=ALL all_packages is 1040`);
    assert(allResQuery.body.totals.all_coupons === 181300, `zsm_id=ALL all_coupons is 181,300`);

    // 2.3 Explicit header X-Diamond-Scope: ALL
    const allResHeader = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?paginate=false',
      method: 'GET',
      headers: { 
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': 'ALL'
      }
    });
    assert(allResHeader.status === 200, 'Header X-Diamond-Scope: ALL returns 200 OK');
    assert(allResHeader.body.totals.all_packages === 1040, `Header ALL all_packages is 1040`);
    assert(allResHeader.body.totals.all_coupons === 181300, `Header ALL all_coupons is 181,300`);

    // -------------------------------------------------------------------------
    // TEST 3: Scoped Diamond Requests: #472 and #589
    // -------------------------------------------------------------------------
    console.log('\n--- Test 3: Scoped Diamond Requests (#472, #589) ---');

    // 3.1 Diamond #472 via Query Parameter
    const res472Query = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?paginate=false&zsm_id=472',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(res472Query.status === 200, 'Query zsm_id=472 returns 200 OK');
    assert(res472Query.body.totals.all_packages === 688, `Diamond #472 packages matches DB (688)`);
    assert(res472Query.body.totals.all_coupons === 115725, `Diamond #472 coupons matches DB (115,725)`);
    assert(res472Query.body.totals.package_counts['1'] === 145, `Diamond #472 Starter Package count is 145`);

    // 3.2 Diamond #472 via Header
    const res472Header = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?paginate=false',
      method: 'GET',
      headers: { 
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '472'
      }
    });
    assert(res472Header.status === 200, 'Header X-Diamond-Scope: 472 returns 200 OK');
    assert(res472Header.body.totals.all_packages === 688, `Header 472 packages is 688`);
    assert(res472Header.body.totals.all_coupons === 115725, `Header 472 coupons is 115,725`);

    // 3.3 Diamond #589 via Query Parameter
    const res589Query = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?paginate=false&zsm_id=589',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(res589Query.status === 200, 'Query zsm_id=589 returns 200 OK');
    assert(res589Query.body.totals.all_packages === 352, `Diamond #589 packages matches DB (352)`);
    assert(res589Query.body.totals.all_coupons === 65575, `Diamond #589 coupons matches DB (65,575)`);
    assert(res589Query.body.totals.package_counts['1'] === 45, `Diamond #589 Starter Package count is 45`);

    // 3.4 Diamond #589 via Header
    const res589Header = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?paginate=false',
      method: 'GET',
      headers: { 
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '589'
      }
    });
    assert(res589Header.status === 200, 'Header X-Diamond-Scope: 589 returns 200 OK');
    assert(res589Header.body.totals.all_packages === 352, `Header 589 packages is 352`);
    assert(res589Header.body.totals.all_coupons === 65575, `Header 589 coupons is 65,575`);

    // 3.5 Precedence: Query parameter takes precedence over header
    const conflictRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?paginate=false&zsm_id=589',
      method: 'GET',
      headers: { 
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '472'
      }
    });
    assert(conflictRes.status === 200, 'Query + Header conflict request returns 200 OK');
    assert(conflictRes.body.totals.all_packages === 352, `Query param precedence honored (got 352 from zsm_id=589, not 688 from header 472)`);

    // 3.6 Math Consistency: Sum of individual location rows matches totals for Diamond #589
    let sum589Pkgs = 0;
    let sum589Cpns = 0;
    res589Query.body.locations.forEach(loc => {
      sum589Pkgs += loc.all_packages;
      sum589Cpns += loc.all_coupons;
    });
    assert(sum589Pkgs === 352, `Sum of location package counts (${sum589Pkgs}) equals grand total 352`);
    assert(sum589Cpns === 65575, `Sum of location coupon counts (${sum589Cpns}) equals grand total 65,575`);

    // -------------------------------------------------------------------------
    // TEST 4: Security, Authentication, & Error Handling
    // -------------------------------------------------------------------------
    console.log('\n--- Test 4: Security, Authentication & Invalid Scope Handling ---');

    // 4.1 Unauthenticated request returns 401
    const unauth = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary',
      method: 'GET'
    });
    assert(unauth.status === 401, 'Unauthenticated request returns 401 Unauthorized');

    // 4.2 Non-admin role (Retailer) returns 403
    const forbiddenRetailer = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${nonAdminToken}` }
    });
    assert(forbiddenRetailer.status === 403, 'Retailer token returns 403 Forbidden');

    // 4.3 Non-admin role (BSM) returns 403
    const forbiddenBsm = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${bsmToken}` }
    });
    assert(forbiddenBsm.status === 403, 'BSM token returns 403 Forbidden');

    // 4.4 Nonexistent Diamond ID via query parameter returns 404 (NEVER falls back to ALL)
    const nonexistentQuery = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?zsm_id=99999',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(nonexistentQuery.status === 404, 'Nonexistent Diamond ID ?zsm_id=99999 returns 404 Not Found');
    assert(nonexistentQuery.body.error?.includes('Diamond manager not found') || nonexistentQuery.body.message?.includes('Diamond manager not found'), '404 message indicates Diamond manager not found');

    // 4.5 Nonexistent Diamond ID via Header returns 404
    const nonexistentHeader = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary',
      method: 'GET',
      headers: { 
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '99999'
      }
    });
    assert(nonexistentHeader.status === 404, 'Nonexistent Diamond Header X-Diamond-Scope: 99999 returns 404 Not Found');

    // 4.6 Malformed Diamond ID via query parameter returns 400 (NEVER falls back to ALL)
    const malformedQuery = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?zsm_id=malicious_sqli_test',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(malformedQuery.status === 400, 'Malformed query ?zsm_id=malicious_sqli_test returns 400 Bad Request');
    assert(malformedQuery.body.error?.includes('Invalid Diamond ID') || malformedQuery.body.message?.includes('Invalid Diamond ID'), '400 message indicates Invalid Diamond ID');

    // 4.7 Malformed Diamond ID via header returns 400
    const malformedHeader = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary',
      method: 'GET',
      headers: { 
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': 'invalid_scope'
      }
    });
    assert(malformedHeader.status === 400, 'Malformed header X-Diamond-Scope: invalid_scope returns 400 Bad Request');

    // -------------------------------------------------------------------------
    // TEST 5: PDF Export Endpoint Scoping & Boundaries
    // -------------------------------------------------------------------------
    console.log('\n--- Test 5: PDF Export Scoping & Error Handling ---');

    // 5.1 ALL Scope PDF
    const allPdfRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/pdf',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(allPdfRes.status === 200, 'ALL scope PDF export returns 200 OK');
    assert(allPdfRes.isPdf === true, 'Response is valid PDF format (starts with %PDF)');
    assert(allPdfRes.headers['content-type']?.includes('application/pdf'), 'Content-Type header is application/pdf');

    // 5.2 Scoped Diamond #472 PDF
    const pdf472Res = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/pdf?zsm_id=472',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(pdf472Res.status === 200, 'Diamond #472 PDF export returns 200 OK');
    assert(pdf472Res.isPdf === true, 'Diamond #472 PDF is valid PDF format');

    // 5.3 Scoped Diamond #619 PDF via Header
    const pdf619HeaderRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/pdf',
      method: 'GET',
      headers: { 
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '589'
      }
    });
    assert(pdf619HeaderRes.status === 200, 'Diamond #589 PDF export via header returns 200 OK');
    assert(pdf619HeaderRes.isPdf === true, 'Diamond #589 PDF is valid PDF format');

    // 5.4 PDF Export with Nonexistent Diamond ID returns 404
    const pdf404Res = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/pdf?zsm_id=99999',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(pdf404Res.status === 404, 'PDF export with nonexistent Diamond ID 99999 returns 404 Not Found');

    // 5.5 PDF Export with Malformed Diamond ID returns 400
    const pdf400Res = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/pdf?zsm_id=invalid_id',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(pdf400Res.status === 400, 'PDF export with malformed Diamond ID returns 400 Bad Request');

    // 5.6 PDF Export Unauthenticated returns 401
    const pdf401Res = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/pdf',
      method: 'GET'
    });
    assert(pdf401Res.status === 401, 'PDF export without token returns 401 Unauthorized');

    // 5.7 PDF Export Unauthorized (non-admin) returns 403
    const pdf403Res = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/pdf',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${nonAdminToken}` }
    });
    assert(pdf403Res.status === 403, 'PDF export with non-admin token returns 403 Forbidden');

  } catch (err) {
    console.error('Test Suite encountered an unexpected error:', err);
    failed++;
  } finally {
    await pool.end();
  }

  console.log('\n========================================================================');
  console.log(` TEST SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log('========================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite();
