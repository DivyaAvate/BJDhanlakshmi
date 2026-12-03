const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
const http = require('http');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';
const PORT = process.env.PORT || 5002;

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
  console.log('🧪 TEST SUITE: Manager Dashboard Profile Details (Silver, Gold, Platinum, Diamond)');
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

  try {
    // -------------------------------------------------------------------------
    // 1. VERIFY MANAGER FIXTURES IN DATABASE
    // -------------------------------------------------------------------------
    console.log('--- Step 1: Database Ground Truth Verification ---');

    const [zsmRows] = await pool.query('SELECT id, name, full_name, phone, role, status FROM hierarchy_users WHERE id = 472');
    assert(zsmRows.length > 0 && zsmRows[0].role === 'ZSM', 'ZSM ID 472 exists in DB with role ZSM');
    assert(zsmRows[0].full_name === 'Sandip karale', `ZSM 472 full_name is "Sandip karale" (got "${zsmRows[0]?.full_name}")`);
    assert(zsmRows[0].phone === '7679311111', `ZSM 472 phone is "7679311111" (got "${zsmRows[0]?.phone}")`);

    const [rsmRows] = await pool.query('SELECT id, name, full_name, phone, role, status FROM hierarchy_users WHERE id = 473');
    assert(rsmRows.length > 0 && rsmRows[0].role === 'RSM', 'RSM ID 473 exists in DB with role RSM');
    assert(rsmRows[0].full_name === 'Ashwath deshmukh', `RSM 473 full_name is "Ashwath deshmukh" (got "${rsmRows[0]?.full_name}")`);

    const [asmRows] = await pool.query('SELECT id, name, full_name, phone, role, status FROM hierarchy_users WHERE id = 474');
    assert(asmRows.length > 0 && asmRows[0].role === 'ASM', 'ASM ID 474 exists in DB with role ASM');
    assert(asmRows[0].full_name === 'Vaibhav chavan', `ASM 474 full_name is "Vaibhav chavan" (got "${asmRows[0]?.full_name}")`);

    const [bsmRows] = await pool.query('SELECT id, name, full_name, phone, role, status FROM hierarchy_users WHERE id = 475');
    assert(bsmRows.length > 0 && bsmRows[0].role === 'BSM', 'BSM ID 475 exists in DB with role BSM');
    assert(bsmRows[0].full_name === 'Dhanaji Manohar Pawar', `BSM 475 full_name is "Dhanaji Manohar Pawar" (got "${bsmRows[0]?.full_name}")`);

    // -------------------------------------------------------------------------
    // 2. JWT TOKEN GENERATION FOR ALL 4 ROLES
    // -------------------------------------------------------------------------
    console.log('\n--- Step 2: JWT Token Authentication Setup ---');
    const zsmToken = jwt.sign({ id: 472, role: 'ZSM' }, JWT_SECRET, { expiresIn: '1h' });
    const rsmToken = jwt.sign({ id: 473, role: 'RSM' }, JWT_SECRET, { expiresIn: '1h' });
    const asmToken = jwt.sign({ id: 474, role: 'ASM' }, JWT_SECRET, { expiresIn: '1h' });
    const bsmToken = jwt.sign({ id: 475, role: 'BSM' }, JWT_SECRET, { expiresIn: '1h' });

    // -------------------------------------------------------------------------
    // 3. DIAMOND (ZSM) PROFILE API VERIFICATION
    // -------------------------------------------------------------------------
    console.log('\n--- Step 3: Diamond Manager (ZSM #472) Profile Details & Territory ---');
    const zsmRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/hierarchy/me',
      method: 'GET',
      headers: { Authorization: `Bearer ${zsmToken}` }
    });

    assert(zsmRes.status === 200, `ZSM /api/hierarchy/me status is 200 (got ${zsmRes.status})`);
    assert(zsmRes.body && zsmRes.body.success === true, 'ZSM response success is true');
    const zsmUser = zsmRes.body?.user;
    assert(zsmUser?.id === 472, `ZSM ID is 472 (got ${zsmUser?.id})`);
    assert(zsmUser?.role === 'ZSM', `ZSM role is "ZSM" (got "${zsmUser?.role}")`);
    assert(zsmUser?.full_name === 'Sandip karale', `ZSM full_name is "Sandip karale" (got "${zsmUser?.full_name}")`);
    assert(zsmUser?.phone === '7679311111', `ZSM phone is "7679311111" (got "${zsmUser?.phone}")`);
    assert(zsmUser?.status === 'Active', `ZSM status is "Active" (got "${zsmUser?.status}")`);
    assert(Array.isArray(zsmUser?.locations), 'ZSM locations is an array');
    // ZSM territory = every ACTIVE location owned by the ZSM (locations.zsm_id). Derived from the DB instead of a
    // hard-coded snapshot (141 included 7 leftover AUTOTEST locations from an old suite).
    const [[{ expectedZsmLocations }]] = await pool.query("SELECT COUNT(*) AS expectedZsmLocations FROM locations WHERE zsm_id = 472 AND status = 'active'");
    assert(Number(expectedZsmLocations) > 0 && zsmUser?.locations?.length === Number(expectedZsmLocations),
      `ZSM territory locations count equals its ${expectedZsmLocations} active locations (got ${zsmUser?.locations?.length})`);

    // -------------------------------------------------------------------------
    // 4. PLATINUM (RSM) PROFILE API VERIFICATION
    // -------------------------------------------------------------------------
    console.log('\n--- Step 4: Platinum Manager (RSM #473) Profile Details & Territory ---');
    const rsmRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/hierarchy/me',
      method: 'GET',
      headers: { Authorization: `Bearer ${rsmToken}` }
    });

    assert(rsmRes.status === 200, `RSM /api/hierarchy/me status is 200 (got ${rsmRes.status})`);
    const rsmUser = rsmRes.body?.user;
    assert(rsmUser?.id === 473, `RSM ID is 473 (got ${rsmUser?.id})`);
    assert(rsmUser?.role === 'RSM', `RSM role is "RSM" (got "${rsmUser?.role}")`);
    assert(rsmUser?.full_name === 'Ashwath deshmukh', `RSM full_name is "Ashwath deshmukh" (got "${rsmUser?.full_name}")`);
    assert(rsmUser?.phone === '9595410888', `RSM phone is "9595410888" (got "${rsmUser?.phone}")`);
    assert(rsmUser?.status === 'Active', `RSM status is "Active" (got "${rsmUser?.status}")`);
    assert(Array.isArray(rsmUser?.locations), 'RSM locations is an array');
    assert(rsmUser?.locations?.length === 24, `RSM territory locations count is 24 (got ${rsmUser?.locations?.length})`);

    // -------------------------------------------------------------------------
    // 5. GOLD (ASM) PROFILE API VERIFICATION
    // -------------------------------------------------------------------------
    console.log('\n--- Step 5: Gold Manager (ASM #474) Profile Details & Territory ---');
    const asmRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/hierarchy/me',
      method: 'GET',
      headers: { Authorization: `Bearer ${asmToken}` }
    });

    assert(asmRes.status === 200, `ASM /api/hierarchy/me status is 200 (got ${asmRes.status})`);
    const asmUser = asmRes.body?.user;
    assert(asmUser?.id === 474, `ASM ID is 474 (got ${asmUser?.id})`);
    assert(asmUser?.role === 'ASM', `ASM role is "ASM" (got "${asmUser?.role}")`);
    assert(asmUser?.full_name === 'Vaibhav chavan', `ASM full_name is "Vaibhav chavan" (got "${asmUser?.full_name}")`);
    assert(asmUser?.phone === '9763161504', `ASM phone is "9763161504" (got "${asmUser?.phone}")`);
    assert(asmUser?.status === 'Active', `ASM status is "Active" (got "${asmUser?.status}")`);
    assert(Array.isArray(asmUser?.locations), 'ASM locations is an array');
    assert(asmUser?.locations?.length === 9, `ASM territory locations count is 9 (got ${asmUser?.locations?.length})`);

    // -------------------------------------------------------------------------
    // 6. SILVER (BSM) PROFILE API VERIFICATION
    // -------------------------------------------------------------------------
    console.log('\n--- Step 6: Silver Manager (BSM #475) Profile Details & Territory ---');
    const bsmRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/hierarchy/me',
      method: 'GET',
      headers: { Authorization: `Bearer ${bsmToken}` }
    });

    assert(bsmRes.status === 200, `BSM /api/hierarchy/me status is 200 (got ${bsmRes.status})`);
    const bsmUser = bsmRes.body?.user;
    assert(bsmUser?.id === 475, `BSM ID is 475 (got ${bsmUser?.id})`);
    assert(bsmUser?.role === 'BSM', `BSM role is "BSM" (got "${bsmUser?.role}")`);
    assert(bsmUser?.full_name === 'Dhanaji Manohar Pawar', `BSM full_name is "Dhanaji Manohar Pawar" (got "${bsmUser?.full_name}")`);
    assert(bsmUser?.phone === '7776806187', `BSM phone is "7776806187" (got "${bsmUser?.phone}")`);
    assert(bsmUser?.status === 'Active', `BSM status is "Active" (got "${bsmUser?.status}")`);
    assert(Array.isArray(bsmUser?.locations), 'BSM locations is an array');
    assert(bsmUser?.locations?.length === 1, `BSM territory locations count is 1 (got ${bsmUser?.locations?.length})`);

    // -------------------------------------------------------------------------
    // 7. SECURITY & PERIMETER ISOLATION VERIFICATION
    // -------------------------------------------------------------------------
    console.log('\n--- Step 7: Security & Tenant Isolation Tests ---');

    // Test 7a: Unauthenticated access rejected
    const unauthRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/hierarchy/me',
      method: 'GET'
    });
    assert(unauthRes.status === 401, `Unauthenticated request returned 401 (got ${unauthRes.status})`);

    // Test 7b: Invalid token rejected
    const invalidTokenRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/hierarchy/me',
      method: 'GET',
      headers: { Authorization: 'Bearer forged.invalid.token' }
    });
    assert(invalidTokenRes.status === 401, `Invalid token returned 401 (got ${invalidTokenRes.status})`);

    // Test 7c: Attempt to spoof identity via query param
    const spoofQueryRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/hierarchy/me?id=472&user_id=472&role=ZSM',
      method: 'GET',
      headers: { Authorization: `Bearer ${bsmToken}` }
    });
    assert(spoofQueryRes.status === 200, 'Spoof query attempt returned 200 (server ignored spoof params)');
    assert(spoofQueryRes.body?.user?.id === 475, `Spoof rejected: user ID remains authenticated caller 475 (got ${spoofQueryRes.body?.user?.id})`);
    assert(spoofQueryRes.body?.user?.role === 'BSM', `Spoof rejected: role remains authenticated caller BSM (got ${spoofQueryRes.body?.user?.role})`);

    // Test 7d: /api/profile/me alias parity
    const aliasRes = await httpRequest({
      hostname: '127.0.0.1',
      port: PORT,
      path: '/api/profile/me',
      method: 'GET',
      headers: { Authorization: `Bearer ${bsmToken}` }
    });
    assert(aliasRes.status === 200, `Profile alias /api/profile/me returned 200 (got ${aliasRes.status})`);
    assert(aliasRes.body?.user?.id === 475, `Profile alias returned identical user ID 475`);
    assert(aliasRes.body?.user?.full_name === 'Dhanaji Manohar Pawar', `Profile alias returned full_name`);

  } catch (err) {
    console.error('Unexpected test error:', err);
    failed++;
  } finally {
    await pool.end();
  }

  console.log('\n========================================================================');
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('========================================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTestSuite();
