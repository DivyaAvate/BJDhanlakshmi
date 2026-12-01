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
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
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
  console.log(' STARTING TEST SUITE: Admin Event Packages Location-Wise Summary');
  console.log(' (Covering Live Data Refresh, 25-Row Server Pagination & Grand Totals)');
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
    // TEST 1: Database Packages & Locations Live Data Integrity
    // -------------------------------------------------------------------------
    console.log('--- Test 1: Authoritative Database Packages & Locations ---');
    const [dbPkgs] = await pool.query(
      'SELECT id, name, registration_base_fee, coupon_count, status FROM event_packages ORDER BY display_order ASC, id ASC'
    );
    assert(dbPkgs.length === 7, `Authoritative event packages count is 7 in live data (found ${dbPkgs.length})`);
    
    const expectedPkgNames = [
      'Starter Package',
      'Package',
      'Silver Package',
      'Gold Package',
      'Platinum Package',
      'Diamond Package',
      'Elite Unlimited Package'
    ];
    expectedPkgNames.forEach(name => {
      const found = dbPkgs.find(p => p.name === name);
      assert(Boolean(found), `Authoritative package "${name}" exists in database`);
    });

    const [dbLocs] = await pool.query(
      "SELECT id, location_name, status FROM locations WHERE status = 'active' ORDER BY display_order ASC, location_name ASC"
    );
    assert(dbLocs.length === 255, `Active territory locations count is 255 in live data (found ${dbLocs.length})`);

    // -------------------------------------------------------------------------
    // TEST 2: Security & Authentication Gates (401, 403, 200)
    // -------------------------------------------------------------------------
    console.log('\n--- Test 2: Security & Authentication Enforcement ---');
    
    // 2.1 Unauthenticated request returns 401
    const unauthRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary',
      method: 'GET'
    });
    assert(unauthRes.status === 401, `Unauthenticated request returns 401 Unauthorized (got ${unauthRes.status})`);
    assert(unauthRes.body?.error?.includes('Authentication token required'), '401 payload contains clear error message');

    // 2.2 Invalid token returns 403
    const invalidTokenRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary',
      method: 'GET',
      headers: { 'Authorization': 'Bearer invalid.fake.token' }
    });
    assert(invalidTokenRes.status === 403, `Invalid token returns 403 Forbidden (got ${invalidTokenRes.status})`);

    // 2.3 Non-admin/non-ZSM role (Retailer) returns 403
    const nonAdminRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${nonAdminToken}` }
    });
    assert(nonAdminRes.status === 403, `Retailer role returns 403 Forbidden (got ${nonAdminRes.status})`);
    assert(nonAdminRes.body?.error?.includes('Admin or ZSM role required'), 'Non-admin error indicates Admin or ZSM role required');

    // 2.4 Non-admin role (BSM) returns 403
    const bsmRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${bsmToken}` }
    });
    assert(bsmRes.status === 403, `BSM role returns 403 Forbidden (got ${bsmRes.status})`);

    // 2.5 Admin role returns 200 OK
    const adminRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?page=1&limit=25',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(adminRes.status === 200, `Admin request returned 200 OK (got ${adminRes.status})`);
    assert(adminRes.body?.success === true, 'Response contains success: true');

    // -------------------------------------------------------------------------
    // TEST 3: Server-Side Pagination (25 rows per page)
    // -------------------------------------------------------------------------
    console.log('\n--- Test 3: Server-Side Pagination (Exactly 25 Rows/Page) ---');
    assert(adminRes.body.locations.length === 25, `Page 1 returned exactly 25 locations (got ${adminRes.body.locations.length})`);
    assert(adminRes.body.pagination.page === 1, `Pagination page is 1 (got ${adminRes.body.pagination.page})`);
    assert(adminRes.body.pagination.limit === 25, `Pagination limit is 25 (got ${adminRes.body.pagination.limit})`);
    assert(adminRes.body.pagination.total === 255, `Pagination total is 255 locations (got ${adminRes.body.pagination.total})`);
    assert(adminRes.body.pagination.totalPages === 11, `Pagination totalPages is 11 for 255 locations (got ${adminRes.body.pagination.totalPages})`);
    assert(adminRes.body.pagination.startIndex === 1, `Pagination startIndex is 1 (got ${adminRes.body.pagination.startIndex})`);
    assert(adminRes.body.pagination.endIndex === 25, `Pagination endIndex is 25 (got ${adminRes.body.pagination.endIndex})`);

    // Page 2 request
    const page2Res = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?page=2&limit=25',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(page2Res.body.locations.length === 25, `Page 2 returned exactly 25 locations (got ${page2Res.body.locations.length})`);
    assert(page2Res.body.pagination.page === 2, `Page 2 pagination page is 2 (got ${page2Res.body.pagination.page})`);
    assert(page2Res.body.pagination.startIndex === 26, `Page 2 startIndex is 26 (got ${page2Res.body.pagination.startIndex})`);
    assert(page2Res.body.pagination.endIndex === 50, `Page 2 endIndex is 50 (got ${page2Res.body.pagination.endIndex})`);

    // Verify Page 1 and Page 2 contain distinct locations (no overlap)
    const page1Ids = new Set(adminRes.body.locations.map(l => l.location_id));
    const page2Ids = new Set(page2Res.body.locations.map(l => l.location_id));
    let hasOverlap = false;
    page2Ids.forEach(id => { if (page1Ids.has(id)) hasOverlap = true; });
    assert(!hasOverlap, 'Page 1 and Page 2 have zero overlapping locations');

    // Last Page request (Page 11)
    const page11Res = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?page=11&limit=25',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(page11Res.body.locations.length === 5, `Page 11 returned remaining 5 locations (255 - 250 = 5, got ${page11Res.body.locations.length})`);
    assert(page11Res.body.pagination.page === 11, `Page 11 pagination page is 11`);
    assert(page11Res.body.pagination.startIndex === 251, `Page 11 startIndex is 251`);
    assert(page11Res.body.pagination.endIndex === 255, `Page 11 endIndex is 255`);

    // Limit capping protection (?limit=10000 capped at 100)
    const cappedRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?limit=10000',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(cappedRes.body.pagination.limit === 100, `Requested limit 10000 is safely capped at 100 server-side (got ${cappedRes.body.pagination.limit})`);

    // -------------------------------------------------------------------------
    // TEST 4: Mathematical Aggregation & TOTAL Row
    // (TOTAL must represent the entire dataset, not only current 25 rows)
    // -------------------------------------------------------------------------
    console.log('\n--- Test 4: Mathematical Aggregation & Authoritative Totals ---');
    const totals = adminRes.body.totals;

    // Verify package counts in live data across ALL scope (total 1040 packages in full database)
    assert(totals.package_counts['1'] === 190, `Starter Package (ID 1) total count is 190 in ALL scope (got ${totals.package_counts['1']})`);
    assert(totals.package_counts['2'] === 262, `Silver Package (ID 2) total count is 262 (got ${totals.package_counts['2']})`);
    assert(totals.package_counts['3'] === 208, `Gold Package (ID 3) total count is 208 (got ${totals.package_counts['3']})`);
    assert(totals.package_counts['4'] === 77, `Platinum Package (ID 4) total count is 77 (got ${totals.package_counts['4']})`);
    assert(totals.package_counts['5'] === 58, `Diamond Package (ID 5) total count is 58 (got ${totals.package_counts['5']})`);
    assert(totals.package_counts['33'] === 245, `Package (ID 33) total count is 245 (got ${totals.package_counts['33']})`);
    assert(totals.package_counts['6'] === 0, `Elite Unlimited Package (ID 6) total count is 0 (got ${totals.package_counts['6']})`);

    // All Packages Total in ALL scope: 190 + 262 + 208 + 77 + 58 + 245 = 1040
    assert(totals.all_packages === 1040, `All Packages total is 1040 across entire dataset in ALL scope (got ${totals.all_packages})`);

    // All Coupons Total in ALL scope: 181,300
    const expectedAllCoupons = 181300;
    assert(totals.all_coupons === expectedAllCoupons, `All Coupons total is ${expectedAllCoupons} in ALL scope (got ${totals.all_coupons})`);

    // Verify Page 2 totals match identical grand totals (proves totals cover entire dataset)
    assert(page2Res.body.totals.all_packages === 1040, 'Page 2 response carries identical grand totals for All Packages');
    assert(page2Res.body.totals.all_coupons === expectedAllCoupons, 'Page 2 response carries identical grand totals for All Coupons');

    // 4.2 Distinguish Scoped Results from ALL Results: Diamond #472 Verification
    const scoped472Res = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?zsm_id=472&page=1&limit=25',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(scoped472Res.status === 200, 'Scoped Diamond #472 query returned 200 OK');
    const totals472 = scoped472Res.body.totals;
    assert(totals472.package_counts['1'] === 145, `Diamond #472 Starter Package is 145 (got ${totals472.package_counts['1']})`);
    assert(totals472.all_packages === 688, `Diamond #472 All Packages total is 688 (got ${totals472.all_packages})`);
    assert(totals472.all_coupons === 115725, `Diamond #472 All Coupons total is 115,725 (got ${totals472.all_coupons})`);

    // 4.3 Verify Scoped Page 2 carries identical scoped totals
    const scoped472Page2Res = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?zsm_id=472&page=2&limit=25',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(scoped472Page2Res.body.totals.all_packages === 688, 'Diamond #472 Page 2 carries identical grand totals (688)');
    assert(scoped472Page2Res.body.totals.all_coupons === 115725, 'Diamond #472 Page 2 carries identical coupon totals (115725)');

    // -------------------------------------------------------------------------
    // TEST 5: Only Purchases Filter (?only_purchases=true)
    // -------------------------------------------------------------------------
    console.log('\n--- Test 5: Only Purchases Filter Toggle ---');
    const onlyPurchasesRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?only_purchases=true&page=1&limit=25',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(onlyPurchasesRes.body.pagination.total === 207, `Only purchases total locations is 207 (got ${onlyPurchasesRes.body.pagination.total})`);
    assert(onlyPurchasesRes.body.pagination.totalPages === 9, `Only purchases total pages is 9 (got ${onlyPurchasesRes.body.pagination.totalPages})`);
    assert(onlyPurchasesRes.body.locations.length === 25, `Only purchases page 1 has 25 rows`);
    onlyPurchasesRes.body.locations.forEach(l => {
      assert(l.all_packages > 0, `Location "${l.location_name}" has package purchases (${l.all_packages})`);
    });
    assert(onlyPurchasesRes.body.totals.all_packages === 1040, `Totals remain 1040 in ALL scope when filtered to purchases only`);

    // Scoped Only Purchases for Diamond #472
    const scopedPurchases472 = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?only_purchases=true&zsm_id=472&page=1&limit=25',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(scopedPurchases472.body.totals.all_packages === 688, `Diamond #472 totals remain 688 when filtered to purchases only`);

    // -------------------------------------------------------------------------
    // TEST 6: Zero-Purchase Locations Preservation
    // -------------------------------------------------------------------------
    console.log('\n--- Test 6: Zero-Purchase Locations Preservation in Full View ---');
    // Fetch all locations to verify 0-purchase locations exist
    const allLocsRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?paginate=false',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const zeroLocations = allLocsRes.body.locations.filter(l => l.all_packages === 0);
    assert(zeroLocations.length === 48, `48 zero-purchase locations preserved in full view (255 - 207 = 48, got ${zeroLocations.length})`);
    const sampleZero = zeroLocations[0];
    assert(sampleZero.all_packages === 0 && sampleZero.all_coupons === 0, `Zero-purchase location "${sampleZero.location_name}" has 0 packages and 0 coupons`);

    // -------------------------------------------------------------------------
    // TEST 7: Search + Pagination Integration
    // -------------------------------------------------------------------------
    console.log('\n--- Test 7: Search Filtering & Pagination Recalculation ---');
    const searchRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages/location-summary?search=Barshi&page=1&limit=25',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(searchRes.status === 200, 'Search request returned 200 OK');
    assert(searchRes.body.pagination.total === 2, `Search "Barshi" matched exactly 2 locations (Barshi 1, Barshi 2)`);
    assert(searchRes.body.pagination.totalPages === 1, `Search "Barshi" totalPages is 1`);
    assert(searchRes.body.locations.length === 2, `Search "Barshi" returned 2 locations`);
    searchRes.body.locations.forEach(sl => {
      assert(sl.location_name.toLowerCase().includes('barshi'), `Matched location "${sl.location_name}" contains "Barshi"`);
    });

    // Verify search totals represent only the matching locations
    let barshiPkgSum = 0;
    let barshiCpnSum = 0;
    searchRes.body.locations.forEach(l => {
      barshiPkgSum += l.all_packages;
      barshiCpnSum += l.all_coupons;
    });
    assert(searchRes.body.totals.all_packages === barshiPkgSum, `Search totals.all_packages (${searchRes.body.totals.all_packages}) matches sum of Barshi locations (${barshiPkgSum})`);
    assert(searchRes.body.totals.all_coupons === barshiCpnSum, `Search totals.all_coupons (${searchRes.body.totals.all_coupons}) matches sum of Barshi coupons (${barshiCpnSum})`);

    // -------------------------------------------------------------------------
    // TEST 8: Regression Checks on Existing Endpoints
    // -------------------------------------------------------------------------
    console.log('\n--- Test 8: Regression Verification on Existing Endpoints ---');
    const publicPkgsRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/event-packages',
      method: 'GET'
    });
    assert(publicPkgsRes.status === 200, `Public GET /api/event-packages returned 200 OK (count: ${publicPkgsRes.body?.length})`);

    const adminPkgsRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/admin/event-packages',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(adminPkgsRes.status === 200, `Admin GET /api/admin/event-packages returned 200 OK (count: ${adminPkgsRes.body?.length})`);

    const couponsRes = await httpRequest({
      host: '127.0.0.1',
      port: PORT,
      path: '/api/coupons?page=1&limit=10',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert(couponsRes.status === 200, 'Admin GET /api/coupons returned 200 OK');
    assert(Boolean(couponsRes.body?.territoryStats?.locations), 'Coupons territoryStats remains intact and functional');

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
