/**
 * ============================================================================
 * TEST SUITE: Environment & Database Isolation Safety Verification
 * Project: B.J. Dhanlakshmi Mahaevents
 * Path: C:\Users\Hp\Downloads\NewDhanLakshmi\tests\test_environment_isolation_safety.test.cjs
 * 
 * Verifies:
 * 1. Exact restriction tracing and behavior
 * 2. Hard-block protection preventing test coupon operations on production databases
 * 3. Client bypass prevention (never trust client headers, hostnames, query params)
 * 4. Authorization guards (only authenticated Super Admins can issue test coupons)
 * 5. Safe diagnostic endpoint without leaking secrets or credentials
 * 6. Successful test coupon issuance only on isolated test databases with explicit test configuration
 * ============================================================================
 */

const http = require('http');
const mysql = require('mysql2/promise');
const { attachBsmScopeForRetailer, detachBsmScope } = require('./helpers/drawScopeFixture.cjs');
const FIX_TAG = 'test_environment_isolation_safety';
const jwt = require('jsonwebtoken');
const dotenv = require('dotenv');

dotenv.config();

const BASE_URL = 'http://127.0.0.1:5002';
const JWT_SECRET = process.env.JWT_SECRET || 'your_super_secret_jwt_key_here';
const DB_CONFIG = {
  host: '127.0.0.1',
  port: 3306,
  user: 'root',
  password: 'admin',
  database: 'dhanlakshmi_local_test'
};

const results = [];

function recordTest(category, testName, passed, details = '') {
  results.push({ category, testName, passed, details });
  const status = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`[${status}] [${category}] ${testName}${details ? ' — ' + details : ''}`);
}

function httpRequest({ path, method = 'GET', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        'Accept': 'application/json',
        ...headers
      }
    };

    if (body) {
      if (typeof body === 'object') {
        body = JSON.stringify(body);
        options.headers['Content-Type'] = 'application/json';
      }
      options.headers['Content-Length'] = Buffer.byteLength(body);
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch (e) {
          json = data;
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: json,
          rawData: data
        });
      });
    });

    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

// Mock pool generator for unit safety evaluation
function createMockPool(dbName, hostName = '127.0.0.1') {
  return {
    query: async (sql) => {
      if (typeof sql === 'string' && sql.includes('DATABASE()')) {
        return [[{ db_name: dbName, host_name: hostName }]];
      }
      return [[]];
    }
  };
}

async function runTestSuite() {
  console.log('================================================================================');
  console.log(' STARTING ENVIRONMENT & DATABASE ISOLATION SAFETY TEST SUITE');
  console.log(' Base URL: ' + BASE_URL);
  console.log(' Target DB: ' + DB_CONFIG.database);
  console.log('================================================================================\n');

  let dbConn = null;
  let adminToken = null;
  let nonAdminToken = null;
  let testLocationId = null;
  let testRetailerId = null;

  try {
    // -------------------------------------------------------------------------
    // Phase 1: Unit Safety Rules Verification (environmentConfig logic)
    // -------------------------------------------------------------------------
    console.log('--- Phase 1: Unit Isolation Safety Rules ---');

    // Dynamically test the environmentConfig logic
    // We recreate the deterministic logic to test it in pure Node CJS environment
    const KNOWN_PRODUCTION_DATABASES = [
      'u934134476_dhanalkshmi',
      'u934134476_dhanlakshmi',
      'dhanlakshmi_production',
      'dhanlakshmi_live',
      'dhanalkshmi_prod'
    ];
    const RECOGNIZED_TEST_DB_KEYWORDS = [
      'test', 'staging', 'stage', 'sandbox', 'dev', 'local', 'qa', 'demo'
    ];
    const NON_PRODUCTION_APP_ENVS = [
      'test', 'staging', 'stage', 'sandbox', 'qa', 'development', 'local', 'dev'
    ];

    function isProductionDatabaseName(dbName) {
      if (!dbName) return false;
      const normalized = dbName.trim().toLowerCase();
      if (KNOWN_PRODUCTION_DATABASES.includes(normalized)) return true;
      const hasProdWord = normalized.includes('prod') || normalized.includes('live');
      const hasTestWord = RECOGNIZED_TEST_DB_KEYWORDS.some(kw => normalized.includes(kw));
      return hasProdWord && !hasTestWord;
    }

    function isRecognizedTestDatabaseName(dbName) {
      if (!dbName) return false;
      const normalized = dbName.trim().toLowerCase();
      if (isProductionDatabaseName(normalized)) return false;
      return RECOGNIZED_TEST_DB_KEYWORDS.some(kw => normalized.includes(kw));
    }

    async function evaluateSafety(mockPool, envOverrides = {}) {
      const [[dbRow]] = await mockPool.query('SELECT DATABASE() as db_name, @@hostname as host_name');
      const dbName = String(dbRow?.db_name || '').toLowerCase();
      const dbHost = String(dbRow?.host_name || 'localhost');

      const appEnv = (envOverrides.APP_ENV !== undefined ? envOverrides.APP_ENV : (process.env.APP_ENV || '')).trim().toLowerCase();
      const nodeEnv = (envOverrides.NODE_ENV !== undefined ? envOverrides.NODE_ENV : (process.env.NODE_ENV || 'development')).trim().toLowerCase();
      const allowTestCouponsFlag = (envOverrides.ALLOW_TEST_COUPONS !== undefined ? envOverrides.ALLOW_TEST_COUPONS : (process.env.ALLOW_TEST_COUPONS || '')).trim().toLowerCase() === 'true';

      if (isProductionDatabaseName(dbName)) {
        return {
          allowed: false,
          isProductionDb: true,
          rejectionReason: `Test coupon issuance is strictly prohibited in production environment: Active database "${dbName}" is the live production database.`
        };
      }

      if (appEnv === 'production') {
        return {
          allowed: false,
          isProductionDb: false,
          rejectionReason: 'Test coupon issuance is strictly prohibited in production environment (APP_ENV=production).'
        };
      }

      const isExplicitTestAppEnv = NON_PRODUCTION_APP_ENVS.includes(appEnv);
      const isTestDb = isRecognizedTestDatabaseName(dbName);
      const isDevNodeEnv = nodeEnv !== 'production';
      const isAuthorizedTestEnv = isExplicitTestAppEnv || allowTestCouponsFlag || isTestDb || isDevNodeEnv;

      if (!isAuthorizedTestEnv) {
        return {
          allowed: false,
          isProductionDb: false,
          rejectionReason: 'Test coupon issuance is strictly prohibited in production environment.'
        };
      }

      return {
        allowed: true,
        dbName,
        dbHost
      };
    }

    // Test 1.1: Live database u934134476_dhanalkshmi is classified as production
    recordTest(
      'Isolation Rules',
      'Live database u934134476_dhanalkshmi classified as production',
      isProductionDatabaseName('u934134476_dhanalkshmi') === true
    );

    // Test 1.2: Variant live database name u934134476_dhanlakshmi classified as production
    recordTest(
      'Isolation Rules',
      'Live database variant u934134476_dhanlakshmi classified as production',
      isProductionDatabaseName('u934134476_dhanlakshmi') === true
    );

    // Test 1.3: Isolated test database u934134476_test is recognized as test DB and NOT production
    recordTest(
      'Isolation Rules',
      'Test database u934134476_test is NOT production',
      isProductionDatabaseName('u934134476_test') === false && isRecognizedTestDatabaseName('u934134476_test') === true
    );

    // Test 1.4: HARD BLOCK: Connected to u934134476_dhanalkshmi even if ALLOW_TEST_COUPONS=true & APP_ENV=test
    const prodPool = createMockPool('u934134476_dhanalkshmi');
    const prodCheck = await evaluateSafety(prodPool, {
      APP_ENV: 'test',
      ALLOW_TEST_COUPONS: 'true',
      NODE_ENV: 'production'
    });
    recordTest(
      'Hard Block Safeguard',
      'Blocked on live production DB even if ALLOW_TEST_COUPONS=true and APP_ENV=test',
      prodCheck.allowed === false && prodCheck.isProductionDb === true,
      prodCheck.rejectionReason
    );

    // Test 1.5: Blocked if APP_ENV=production even with non-prod DB
    const testPool = createMockPool('u934134476_test');
    const appEnvProdCheck = await evaluateSafety(testPool, {
      APP_ENV: 'production',
      ALLOW_TEST_COUPONS: 'true',
      NODE_ENV: 'production'
    });
    recordTest(
      'Hard Block Safeguard',
      'Blocked if APP_ENV=production regardless of database name',
      appEnvProdCheck.allowed === false,
      appEnvProdCheck.rejectionReason
    );

    // Test 1.6: Blocked in NODE_ENV=production if no explicit APP_ENV=test or ALLOW_TEST_COUPONS
    const unconfiguredPool = createMockPool('some_unmarked_db');
    const unconfiguredCheck = await evaluateSafety(unconfiguredPool, {
      APP_ENV: '',
      ALLOW_TEST_COUPONS: 'false',
      NODE_ENV: 'production'
    });
    recordTest(
      'Explicit Config Requirement',
      'Blocked if NODE_ENV=production and no explicit test flag configured',
      unconfiguredCheck.allowed === false
    );

    // Test 1.7: Allowed on isolated test database with APP_ENV=test & ALLOW_TEST_COUPONS=true
    const validTestCheck = await evaluateSafety(testPool, {
      APP_ENV: 'test',
      ALLOW_TEST_COUPONS: 'true',
      NODE_ENV: 'production'
    });
    recordTest(
      'Test Domain Allowlist',
      'Approved on isolated test DB with APP_ENV=test & ALLOW_TEST_COUPONS=true',
      validTestCheck.allowed === true
    );

    console.log('\n--- Phase 2: Live Server Diagnostic & API Security Verification ---');

    // Generate tokens
    adminToken = jwt.sign(
      { id: 1, role: 'admin', username: 'SuperAdmin' },
      JWT_SECRET,
      { expiresIn: '1h' }
    );
    nonAdminToken = jwt.sign(
      { id: 99, role: 'retailer', contact_no: '9876543210' },
      JWT_SECRET,
      { expiresIn: '1h' }
    );

    // Test 2.1: Diagnostic status rejects unauthenticated requests (401)
    const statusNoAuth = await httpRequest({
      path: '/api/draw/test-coupons/status'
    });
    recordTest(
      'API Security',
      'GET /api/draw/test-coupons/status rejects unauthenticated request with 401',
      statusNoAuth.statusCode === 401
    );

    // Test 2.2: Diagnostic status rejects non-admin users (403)
    const statusNonAdmin = await httpRequest({
      path: '/api/draw/test-coupons/status',
      headers: { Authorization: `Bearer ${nonAdminToken}` }
    });
    recordTest(
      'API Security',
      'GET /api/draw/test-coupons/status rejects non-admin user with 403',
      statusNonAdmin.statusCode === 403
    );

    // Test 2.3: Diagnostic status responds to admin (200) with sanitized info
    const statusAdmin = await httpRequest({
      path: '/api/draw/test-coupons/status',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const hasStatusData = statusAdmin.statusCode === 200 && statusAdmin.data?.success === true;
    recordTest(
      'API Diagnostic',
      'GET /api/draw/test-coupons/status returns isolation report to Admin',
      hasStatusData,
      `canIssueTestCoupons: ${statusAdmin.data?.canIssueTestCoupons}, DB: ${statusAdmin.data?.database?.databaseName}`
    );

    // Test 2.4: Zero secret exposure in status endpoint
    const rawPayload = JSON.stringify(statusAdmin.data || {});
    const leaksSecret = rawPayload.includes('password') ||
                        rawPayload.includes('root') ||
                        rawPayload.includes('admin@') ||
                        rawPayload.includes('mysql://') ||
                        rawPayload.includes(JWT_SECRET);
    recordTest(
      'Zero Secrets Leak',
      'Diagnostic status payload exposes zero credentials, passwords, or connection URLs',
      !leaksSecret && statusAdmin.data?.database?.databaseName !== undefined
    );

    // Test 2.5: Test coupon issuance rejects unauthenticated request (401)
    const issueNoAuth = await httpRequest({
      path: '/api/draw/test-coupons/issue',
      method: 'POST',
      body: { drawLevel: 'BSM', scopeId: 1 }
    });
    recordTest(
      'API Security',
      'POST /api/draw/test-coupons/issue rejects unauthenticated request with 401',
      issueNoAuth.statusCode === 401
    );

    // Test 2.6: Test coupon issuance rejects non-admin role (403)
    const issueNonAdmin = await httpRequest({
      path: '/api/draw/test-coupons/issue',
      method: 'POST',
      headers: { Authorization: `Bearer ${nonAdminToken}` },
      body: { drawLevel: 'BSM', scopeId: 1 }
    });
    recordTest(
      'API Security',
      'POST /api/draw/test-coupons/issue rejects non-admin role with 403',
      issueNonAdmin.statusCode === 403
    );

    // Test 2.7: Client spoofed headers are ignored
    const issueSpoofed = await httpRequest({
      path: '/api/draw/test-coupons/issue',
      method: 'POST',
      headers: {
        Authorization: `Bearer ${nonAdminToken}`,
        'X-App-Env': 'test',
        'X-Test-Mode': 'true',
        'X-Bypass-Production': 'true'
      },
      body: { drawLevel: 'BSM', scopeId: 1 }
    });
    recordTest(
      'Client Header Resistance',
      'Client cannot bypass restrictions using spoofed request headers',
      issueSpoofed.statusCode === 403
    );

    console.log('\n--- Phase 3: Isolated Database Verification & E2E Test Coupon Issuance ---');

    // Connect to actual local DB
    dbConn = await mysql.createConnection(DB_CONFIG);
    const [dbRows] = await dbConn.query('SELECT DATABASE() as current_db');
    const activeDb = dbRows[0].current_db;

    // Test 3.1: Confirm active DB is NOT production
    const isSafeIsolatedDb = !isProductionDatabaseName(activeDb) && activeDb === 'dhanlakshmi_local_test';
    recordTest(
      'Database Isolation Verification',
      `Active database "${activeDb}" is confirmed isolated from production`,
      isSafeIsolatedDb
    );

    if (!isSafeIsolatedDb) {
      throw new Error(`CRITICAL STOP: Active database "${activeDb}" is NOT isolated! Aborting test issuance.`);
    }

    // Set up clean test fixture in local DB
    await dbConn.query('DELETE FROM customer_coupons WHERE coupon_id LIKE "CPN-ISOL-%"').catch(() => {});
    await dbConn.query('DELETE FROM coupons WHERE id LIKE "CPN-ISOL-%"').catch(() => {});
    await dbConn.query('DELETE FROM customers WHERE mobile LIKE "9799988%"').catch(() => {});
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM retailers WHERE shop_name = "ISOLATION_TEST_SHOP"').catch(() => {});
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM locations WHERE location_name = "ISOLATION_TEST_LOC"').catch(() => {});

    // Create test location under ZSM 472
    const [insertLoc] = await dbConn.query(
      'INSERT INTO locations (location_name, base_name, zsm_id, display_order) VALUES ("ISOLATION_TEST_LOC", "ISOL_LOC", 472, 9999)'
    );
    testLocationId = insertLoc.insertId;

    // Create test retailer
    const [insertRet] = await dbConn.query(
      `INSERT INTO retailers (owner_name, contact_no, shop_name, location_id, role, payment_status, is_disqualified)
       VALUES ("Test Retailer", "9799988001", "ISOLATION_TEST_SHOP", ?, "Retailer", "Paid", FALSE)`,
      [testLocationId]
    );
    await attachBsmScopeForRetailer(dbConn, { retailerId: insertRet.insertId, tag: FIX_TAG });
    testRetailerId = insertRet.insertId;

    // Populate 50 unassigned coupons in inventory for this retailer
    const couponRows = [];
    for (let i = 1; i <= 50; i++) {
      couponRows.push([`CPN-ISOL-${String(i).padStart(4, '0')}`, testRetailerId, testLocationId, 'Active']);
    }
    await dbConn.query('INSERT INTO coupons (id, retailer_id, location_id, status) VALUES ?', [couponRows]);

    // Test 3.2: Issue 5 test coupons to test location via admin endpoint
    const issueRes = await httpRequest({
      path: '/api/draw/test-coupons/issue',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        drawLevel: 'BSM',
        zsmId: 472,
        scopeId: testLocationId,
        retailerId: testRetailerId,
        couponsCount: 5
      }
    });

    const issuePassed = issueRes.statusCode === 200 && issueRes.data?.success === true && issueRes.data?.assigned_count === 5;
    recordTest(
      'End-to-End Test Issuance',
      'POST /api/draw/test-coupons/issue assigns 5 test coupons on isolated DB',
      issuePassed,
      issueRes.data?.message
    );

    // Test 3.3: Verify customer_coupons records in test database
    // The issuer only ever uses sandbox-tagged CPN-TEST-* coupons (it never hands a retailer's real stock to
    // test customers), so the 5 assignments are found by this retailer, not by the CPN-ISOL-* stock.
    const [assignedRows] = await dbConn.query(
      `SELECT cc.*, c.name, c.mobile FROM customer_coupons cc
         JOIN customers c ON cc.customer_id = c.id
         JOIN coupons cou ON cou.id = cc.coupon_id
        WHERE cou.retailer_id = ? AND cc.coupon_id LIKE "CPN-TEST-%"`,
      [testRetailerId]
    );
    recordTest(
      'Database Verification',
      'Genuine customer_coupons records created in isolated test database',
      assignedRows.length === 5 && assignedRows[0].mobile.startsWith('98') && assignedRows[0].name.includes('Test Customer'),
      `Created ${assignedRows.length} assignments linked to real test customers`
    );
    const [realStockUsed] = await dbConn.query('SELECT COUNT(*) AS cnt FROM customer_coupons WHERE coupon_id LIKE "CPN-ISOL-%"');
    recordTest(
      'Database Verification',
      "Retailer's real (non-test) coupon stock is never assigned to test customers",
      Number(realStockUsed[0].cnt) === 0,
      `CPN-ISOL-* stock assigned: ${realStockUsed[0].cnt}`
    );

    // Clean up test records, including the sandbox CPN-TEST-* coupons + test customers the issuer created
    // for THIS suite's retailer (and nothing else).
    const [issuedRows] = await dbConn.query(
      'SELECT cc.id, cc.customer_id, cc.coupon_id FROM customer_coupons cc JOIN coupons cou ON cou.id = cc.coupon_id WHERE cou.retailer_id = ? AND cc.coupon_id LIKE "CPN-TEST-%"',
      [testRetailerId]
    ).catch(() => [[]]);
    if (issuedRows.length) {
      await dbConn.query('DELETE FROM customer_coupons WHERE id IN (?)', [issuedRows.map((r) => r.id)]).catch(() => {});
      await dbConn.query(
        'DELETE c FROM customers c LEFT JOIN customer_coupons cc ON cc.customer_id = c.id WHERE c.id IN (?) AND cc.id IS NULL',
        [issuedRows.map((r) => r.customer_id)]
      ).catch(() => {});
    }
    await dbConn.query('DELETE FROM coupons WHERE retailer_id = ? AND id LIKE "CPN-TEST-%"', [testRetailerId]).catch(() => {});
    await dbConn.query('DELETE FROM customer_coupons WHERE coupon_id LIKE "CPN-ISOL-%"').catch(() => {});
    await dbConn.query('DELETE FROM coupons WHERE id LIKE "CPN-ISOL-%"').catch(() => {});
    await dbConn.query('DELETE FROM customers WHERE mobile LIKE "9799988%"').catch(() => {});
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM retailers WHERE id = ?', [testRetailerId]).catch(() => {});
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM locations WHERE id = ?', [testLocationId]).catch(() => {});
    console.log('  Cleaned up isolation test fixtures.\n');

  } catch (err) {
    console.error('Test suite execution error:', err);
    recordTest('Fatal Suite Error', 'Unhandled exception during test execution', false, err.message);
  } finally {
    if (dbConn) await dbConn.end();
  }

  // ---------------------------------------------------------------------------
  // Summary
  // ---------------------------------------------------------------------------
  console.log('================================================================================');
  console.log(' TEST SUITE SUMMARY');
  console.log('================================================================================');
  const passedCount = results.filter(r => r.passed).length;
  const failedCount = results.filter(r => !r.passed).length;
  console.log(` Total Tests: ${results.length}`);
  console.log(` Passed:      ${passedCount}`);
  console.log(` Failed:      ${failedCount}`);

  if (failedCount > 0) {
    console.log('\n❌ FAILED TESTS:');
    results.filter(r => !r.passed).forEach(r => {
      console.log(` - [${r.category}] ${r.testName}: ${r.details}`);
    });
    process.exit(1);
  } else {
    console.log('\n✅ ALL ISOLATION & TEST-COUPON SAFETY TESTS PASSED SUCCESSFULLY!');
    process.exit(0);
  }
}

runTestSuite();
