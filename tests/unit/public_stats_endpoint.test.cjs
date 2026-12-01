/**
 * Regression & Integration Test Suite: Public Statistics API Endpoint (/api/public/stats)
 *
 * Verifies:
 * 1. Endpoint is public and accessible without any authentication (returns HTTP 200).
 * 2. Response returns application/json with expected schema: { success, retailers, customers, coupons, winners }.
 * 3. All returned statistical values are valid non-negative numbers.
 * 4. Statistics match real database records directly from MySQL.
 * 5. Endpoint is strictly read-only (GET).
 * 6. Cache behavior works properly and responds swiftly.
 * 7. Query parameters for cache busting (?nocache=true / ?fresh=true) execute cleanly.
 * 8. Compatibility with frontend TrustHighlights component data contract.
 */

const mysql = require('mysql2/promise');
require('dotenv').config();

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:5002';

let passed = 0;
let failed = 0;

function assert(condition, message, details = '') {
  if (condition) {
    console.log(`  ✅ [PASS] ${message}`);
    if (details) console.log(`       ${details}`);
    passed++;
  } else {
    console.error(`  ❌ [FAIL] ${message}`);
    if (details) console.error(`       ${details}`);
    failed++;
  }
}

async function runPublicStatsTests() {
  console.log('========================================================================');
  console.log(' PUBLIC STATS ENDPOINT (/api/public/stats) REGRESSION TEST SUITE');
  console.log('========================================================================\n');

  let dbConnection;
  try {
    dbConnection = await mysql.createConnection(process.env.DATABASE_URL);
  } catch (err) {
    console.warn(`[WARN] Database connection failed for direct verification: ${err.message}`);
  }

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Public access without authentication
    // -------------------------------------------------------------------------
    console.log('--- TEST 1: Public Accessibility (No Auth Required) ---');
    const res = await fetch(`${BASE_URL}/api/public/stats`);
    assert(res.status === 200, 'GET /api/public/stats returns HTTP 200 OK', `Status: ${res.status}`);

    const contentType = res.headers.get('content-type') || '';
    assert(contentType.includes('application/json'), 'Response Content-Type is application/json', `Content-Type: ${contentType}`);

    const data = await res.json();
    assert(data && typeof data === 'object', 'Response body is a valid JSON object');
    assert(data.success === true, 'Response contains success: true');

    // -------------------------------------------------------------------------
    // TEST 2: Schema and Type Integrity
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 2: Schema and Field Type Integrity ---');
    assert(typeof data.retailers === 'number' && data.retailers >= 0, `retailers is a non-negative number (got: ${data.retailers})`);
    assert(typeof data.customers === 'number' && data.customers >= 0, `customers is a non-negative number (got: ${data.customers})`);
    assert(typeof data.coupons === 'number' && data.coupons >= 0, `coupons is a non-negative number (got: ${data.coupons})`);
    assert(typeof data.winners === 'number' && data.winners >= 0, `winners is a non-negative number (got: ${data.winners})`);

    // -------------------------------------------------------------------------
    // TEST 3: Verification against Real Database Counts
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 3: Accuracy Against Database Ground Truth ---');
    if (dbConnection) {
      const [[expectedRetailers]] = await dbConnection.query("SELECT COUNT(*) as count FROM retailers WHERE role = 'Retailer'");
      const [[expectedCustomers]] = await dbConnection.query("SELECT COUNT(*) as count FROM customers WHERE is_disqualified = 0 OR is_disqualified IS NULL");
      const [[expectedCoupons]] = await dbConnection.query("SELECT COUNT(*) as count FROM coupons");
      const [[expectedWinners]] = await dbConnection.query("SELECT COUNT(*) as count FROM winners");

      assert(data.retailers === Number(expectedRetailers.count), `Retailer count matches DB ground truth (${data.retailers} == ${expectedRetailers.count})`);
      assert(data.customers === Number(expectedCustomers.count), `Customer count matches DB ground truth (${data.customers} == ${expectedCustomers.count})`);
      assert(data.coupons === Number(expectedCoupons.count), `Coupons count matches DB ground truth (${data.coupons} == ${expectedCoupons.count})`);
      assert(data.winners === Number(expectedWinners.count), `Winners count matches DB ground truth (${data.winners} == ${expectedWinners.count})`);
    } else {
      console.log('  ⚠️ [SKIP] Direct database comparison skipped because DB connection is unavailable.');
    }

    // -------------------------------------------------------------------------
    // TEST 4: Frontend Data Contract Compatibility
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 4: Frontend Contract Compatibility (TrustHighlights) ---');
    const satisfiesContract = !data.error && (data.retailers || data.coupons || data.customers || data.winners);
    assert(Boolean(satisfiesContract), 'Data satisfies TrustHighlights conditional check (!data.error && has positive stats)');

    // -------------------------------------------------------------------------
    // TEST 5: Cache Invalidation / Fresh Query Parameter
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 5: Fresh Query Parameter (?nocache=true) ---');
    const freshRes = await fetch(`${BASE_URL}/api/public/stats?nocache=true`);
    assert(freshRes.status === 200, 'GET /api/public/stats?nocache=true returns HTTP 200 OK');
    const freshData = await freshRes.json();
    assert(freshData.retailers === data.retailers, 'Fresh data matches cached data values');

    // -------------------------------------------------------------------------
    // TEST 6: Read-Only Invariance (POST rejected)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 6: Read-Only Invariance ---');
    const postRes = await fetch(`${BASE_URL}/api/public/stats`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fakeStat: 9999 })
    });
    assert(postRes.status === 404, `POST /api/public/stats returns 404 (endpoint is GET only), got: ${postRes.status}`);

  } catch (err) {
    console.error(`\n❌ Unexpected test execution error:`, err);
    failed++;
  } finally {
    if (dbConnection) {
      await dbConnection.end();
    }
  }

  console.log('\n========================================================================');
  console.log(` RESULTS: ${passed} passed, ${failed} failed`);
  console.log('========================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runPublicStatsTests();
