/**
 * Test Suite: Location Filtering When Creating a BSM from an ASM
 * Dhanlakshmi Mahaevents
 * 
 * Verifies:
 * 1. Locations belonging to the selected ASM's parent ZSM are returned in GET /api/locations?asm_id=<id>
 * 2. Locations belonging to another ZSM are excluded
 * 3. Locations with NULL zsm_id are excluded
 * 4. GET /api/locations?zsm_id=<id> strictly returns matching locations with zsm_id IS NOT NULL
 * 5. POST /api/hierarchy/children: Submitting a location belonging to another ZSM is rejected (HTTP 400)
 * 6. POST /api/hierarchy/children: Submitting a location with NULL zsm_id is rejected (HTTP 400)
 * 7. POST /api/hierarchy/children: Valid BSM creation with locations belonging to ASM's ZSM succeeds (HTTP 201)
 * 8. Dynamic ZSM resolution: Resolves ZSM ID dynamically from ASM hierarchy (no hardcoded IDs)
 */

const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const API_BASE = 'http://localhost:5002';
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';

async function runTests() {
  const pool = mysql.createPool(process.env.DATABASE_URL);
  console.log('========================================================================');
  console.log('TEST SUITE: ASM -> BSM CREATION LOCATION FILTERING BY ZSM HIERARCHY');
  console.log('========================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✓ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${message}`);
      failed++;
    }
  }

  // Track created entities for clean teardown
  const cleanupLocationIds = [];
  const cleanupUserIds = [];

  try {
    // 0. Setup: Identify or create Admin, 2 ZSMs, and an ASM under each ZSM
    const [admins] = await pool.query("SELECT id, username FROM admins LIMIT 1");
    const adminId = admins[0]?.id || 1;
    const adminToken = jwt.sign({ id: adminId, role: 'admin' }, JWT_SECRET);

    // Pick 2 active ZSMs
    const [zsms] = await pool.query("SELECT id, name, role, path FROM hierarchy_users WHERE role = 'ZSM' ORDER BY id ASC LIMIT 2");
    if (zsms.length < 2) {
      throw new Error("Expected at least 2 ZSMs in hierarchy_users");
    }
    const zsmA = zsms[0]; // e.g. 472
    const zsmB = zsms[1]; // e.g. 618

    // Pick an ASM under ZSM A
    const [asmsA] = await pool.query(
      "SELECT id, name, role, parent_id, path FROM hierarchy_users WHERE role = 'ASM' AND (path LIKE ? OR path LIKE ?) LIMIT 1",
      [`/${zsmA.id}/%`, `${zsmA.id}/%`]
    );
    if (asmsA.length === 0) {
      throw new Error(`Could not find an ASM under ZSM A (#${zsmA.id})`);
    }
    const asmA = asmsA[0];

    // Pick or create an ASM under ZSM B
    let [asmsB] = await pool.query(
      "SELECT id, name, role, parent_id, path FROM hierarchy_users WHERE role = 'ASM' AND (path LIKE ? OR path LIKE ?) LIMIT 1",
      [`/${zsmB.id}/%`, `${zsmB.id}/%`]
    );
    let asmB;
    if (asmsB.length > 0) {
      asmB = asmsB[0];
    } else {
      // Find RSM under ZSM B or create test RSM
      const [rsmsB] = await pool.query("SELECT id, path FROM hierarchy_users WHERE role = 'RSM' AND path LIKE ? LIMIT 1", [`/${zsmB.id}/%`]);
      let rsmBId;
      let rsmBPath;
      if (rsmsB.length > 0) {
        rsmBId = rsmsB[0].id;
        rsmBPath = rsmsB[0].path;
      } else {
        const [rsmIns] = await pool.query(
          "INSERT INTO hierarchy_users (role, parent_id, name, full_name, phone, status, path) VALUES ('RSM', ?, 'TestPlatinumB', 'Test RSM B', '9899990001', 'Active', '')",
          [zsmB.id]
        );
        rsmBId = rsmIns.insertId;
        rsmBPath = `/${zsmB.id}/${rsmBId}/`;
        await pool.query("UPDATE hierarchy_users SET path = ? WHERE id = ?", [rsmBPath, rsmBId]);
        cleanupUserIds.push(rsmBId);
      }
      const [asmIns] = await pool.query(
        "INSERT INTO hierarchy_users (role, parent_id, name, full_name, phone, status, path) VALUES ('ASM', ?, 'TestGoldB', 'Test ASM B', '9899990002', 'Active', '')",
        [rsmBId]
      );
      const asmBId = asmIns.insertId;
      const asmBPath = `${rsmBPath}${asmBId}/`;
      await pool.query("UPDATE hierarchy_users SET path = ? WHERE id = ?", [asmBPath, asmBId]);
      cleanupUserIds.push(asmBId);
      asmB = { id: asmBId, name: 'TestGoldB', role: 'ASM', parent_id: rsmBId, path: asmBPath };
    }

    console.log(`[SETUP] ZSM A (#${zsmA.id}) -> ASM A (#${asmA.id}, path: ${asmA.path})`);
    console.log(`[SETUP] ZSM B (#${zsmB.id}) -> ASM B (#${asmB.id}, path: ${asmB.path})\n`);

    // Create tokens for ASM A and ASM B
    const asmA_Token = jwt.sign({ id: asmA.id, role: 'ASM', name: asmA.name }, JWT_SECRET);
    const asmB_Token = jwt.sign({ id: asmB.id, role: 'ASM', name: asmB.name }, JWT_SECRET);

    // 1. Create distinct test locations:
    // Loc 1: assigned to ZSM A
    // Loc 2: assigned to ZSM B
    // Loc 3: zsm_id is NULL
    const timestamp = Date.now();
    const [loc1Res] = await pool.query(
      "INSERT INTO locations (location_name, base_name, status, display_order, zsm_id) VALUES (?, ?, 'active', 10, ?)",
      [`TestLoc_ZsmA_${timestamp}`, `TestLocA_${timestamp}`, zsmA.id]
    );
    const locA_Id = loc1Res.insertId;
    cleanupLocationIds.push(locA_Id);

    const [loc2Res] = await pool.query(
      "INSERT INTO locations (location_name, base_name, status, display_order, zsm_id) VALUES (?, ?, 'active', 20, ?)",
      [`TestLoc_ZsmB_${timestamp}`, `TestLocB_${timestamp}`, zsmB.id]
    );
    const locB_Id = loc2Res.insertId;
    cleanupLocationIds.push(locB_Id);

    const [loc3Res] = await pool.query(
      "INSERT INTO locations (location_name, base_name, status, display_order, zsm_id) VALUES (?, ?, 'active', 30, NULL)",
      [`TestLoc_NullZsm_${timestamp}`, `TestLocNull_${timestamp}`]
    );
    const locNull_Id = loc3Res.insertId;
    cleanupLocationIds.push(locNull_Id);

    console.log(`[SETUP] Test Location for ZSM A: #${locA_Id} (zsm_id=${zsmA.id})`);
    console.log(`[SETUP] Test Location for ZSM B: #${locB_Id} (zsm_id=${zsmB.id})`);
    console.log(`[SETUP] Test Location with NULL: #${locNull_Id} (zsm_id=NULL)\n`);

    // =========================================================================
    // TEST 1: GET /api/locations?asm_id=<asmA.id>
    // Must return locA, and EXCLUDE locB and locNull
    // =========================================================================
    console.log('--- TEST 1: Location Filtering by asm_id for ASM A ---');
    const resAsmA = await fetch(`${API_BASE}/api/locations?asm_id=${asmA.id}`);
    const dataAsmA = await resAsmA.json();
    assert(resAsmA.status === 200 && dataAsmA.success === true, "GET /api/locations?asm_id returns 200 with success: true");
    assert(Number(dataAsmA.zsm_id) === zsmA.id, `Resolved zsm_id dynamically matches ASM A's parent ZSM (#${zsmA.id})`);

    const locIdsAsmA = (dataAsmA.locations || []).map(l => l.id);
    assert(locIdsAsmA.includes(locA_Id), `Locations for ASM A includes TestLoc_ZsmA (#${locA_Id})`);
    assert(!locIdsAsmA.includes(locB_Id), `Locations for ASM A strictly EXCLUDES TestLoc_ZsmB (#${locB_Id})`);
    assert(!locIdsAsmA.includes(locNull_Id), `Locations for ASM A strictly EXCLUDES TestLoc_NullZsm (#${locNull_Id})`);

    // Verify all returned locations have non-null matching zsm_id
    const anyMismatchedZsmA = (dataAsmA.locations || []).some(l => l.zsm_id !== zsmA.id);
    assert(!anyMismatchedZsmA, `Every location returned for ASM A has zsm_id === ${zsmA.id}`);

    // =========================================================================
    // TEST 2: GET /api/locations?asm_id=<asmB.id>
    // Must return locB, and EXCLUDE locA and locNull
    // =========================================================================
    console.log('\n--- TEST 2: Dynamic Resolution & Location Filtering for ASM B ---');
    const resAsmB = await fetch(`${API_BASE}/api/locations?asm_id=${asmB.id}`);
    const dataAsmB = await resAsmB.json();
    assert(resAsmB.status === 200 && dataAsmB.success === true, "GET /api/locations?asm_id=asmB returns 200 with success: true");
    assert(Number(dataAsmB.zsm_id) === zsmB.id, `Resolved zsm_id dynamically matches ASM B's parent ZSM (#${zsmB.id})`);

    const locIdsAsmB = (dataAsmB.locations || []).map(l => l.id);
    assert(locIdsAsmB.includes(locB_Id), `Locations for ASM B includes TestLoc_ZsmB (#${locB_Id})`);
    assert(!locIdsAsmB.includes(locA_Id), `Locations for ASM B strictly EXCLUDES TestLoc_ZsmA (#${locA_Id})`);
    assert(!locIdsAsmB.includes(locNull_Id), `Locations for ASM B strictly EXCLUDES TestLoc_NullZsm (#${locNull_Id})`);

    // =========================================================================
    // TEST 3: GET /api/locations?zsm_id=<zsmA.id>
    // Direct ZSM query strictly returns only locations where zsm_id matches and IS NOT NULL
    // =========================================================================
    console.log('\n--- TEST 3: Direct GET /api/locations?zsm_id=<id> ---');
    const resZsmA = await fetch(`${API_BASE}/api/locations?zsm_id=${zsmA.id}`);
    const dataZsmA = await resZsmA.json();
    assert(resZsmA.status === 200 && dataZsmA.success === true, "GET /api/locations?zsm_id returns 200");
    const locIdsZsmA = (dataZsmA.locations || []).map(l => l.id);
    assert(locIdsZsmA.includes(locA_Id), `Direct ZSM query includes TestLoc_ZsmA (#${locA_Id})`);
    assert(!locIdsZsmA.includes(locB_Id), `Direct ZSM query strictly EXCLUDES TestLoc_ZsmB (#${locB_Id})`);
    assert(!locIdsZsmA.includes(locNull_Id), `Direct ZSM query strictly EXCLUDES NULL zsm_id (#${locNull_Id})`);

    // =========================================================================
    // TEST 4: BACKEND VALIDATION — REJECT LOCATION FROM ANOTHER ZSM
    // ASM A creates BSM, but passes location from ZSM B (#locB_Id) -> REJECT 400
    // =========================================================================
    console.log('\n--- TEST 4: Backend Rejection of Cross-ZSM Location Submission ---');
    const crossZsmPayload = {
      role: 'BSM',
      full_name: 'Cross ZSM Test Silver',
      mobile: `98${Math.floor(10000000 + Math.random() * 90000000)}`,
      pin: '1234',
      location_ids: [locB_Id] // Belongs to ZSM B!
    };

    const resRejectCross = await fetch(`${API_BASE}/api/hierarchy/children`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${asmA_Token}`
      },
      body: JSON.stringify(crossZsmPayload)
    });
    const dataRejectCross = await resRejectCross.json();
    assert(resRejectCross.status === 400, `POST /api/hierarchy/children with cross-ZSM location rejected with 400 (Got: ${resRejectCross.status})`);
    assert(dataRejectCross.success === false, "Response returns success: false");
    console.log(`    Message: "${dataRejectCross.message}"`);

    // =========================================================================
    // TEST 5: BACKEND VALIDATION — REJECT LOCATION WITH NULL zsm_id
    // ASM A creates BSM, passes location with NULL zsm_id (#locNull_Id) -> REJECT 400
    // =========================================================================
    console.log('\n--- TEST 5: Backend Rejection of NULL zsm_id Location Submission ---');
    const nullZsmPayload = {
      role: 'BSM',
      full_name: 'Null ZSM Test Silver',
      mobile: `98${Math.floor(10000000 + Math.random() * 90000000)}`,
      pin: '1234',
      location_ids: [locNull_Id] // Has NULL zsm_id!
    };

    const resRejectNull = await fetch(`${API_BASE}/api/hierarchy/children`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${asmA_Token}`
      },
      body: JSON.stringify(nullZsmPayload)
    });
    const dataRejectNull = await resRejectNull.json();
    assert(resRejectNull.status === 400, `POST /api/hierarchy/children with NULL zsm_id location rejected with 400 (Got: ${resRejectNull.status})`);
    assert(dataRejectNull.success === false, "Response returns success: false");
    console.log(`    Message: "${dataRejectNull.message}"`);

    // =========================================================================
    // TEST 6: BACKEND VALIDATION — ADMIN CREATING BSM UNDER ASM REJECTS CROSS-ZSM
    // Admin creates BSM with parent_id: asmA.id, but location from ZSM B -> REJECT 400
    // =========================================================================
    console.log('\n--- TEST 6: Admin Creating BSM Under ASM Rejects Cross-ZSM Location ---');
    const adminCrossPayload = {
      role: 'BSM',
      parent_id: asmA.id,
      full_name: 'Admin Created Cross Silver',
      mobile: `98${Math.floor(10000000 + Math.random() * 90000000)}`,
      pin: '1234',
      location_ids: [locB_Id] // Belongs to ZSM B!
    };

    const resAdminReject = await fetch(`${API_BASE}/api/hierarchy/children`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      },
      body: JSON.stringify(adminCrossPayload)
    });
    const dataAdminReject = await resAdminReject.json();
    assert(resAdminReject.status === 400, `Admin creating BSM under ASM with cross-ZSM location rejected with 400 (Got: ${resAdminReject.status})`);
    assert(dataAdminReject.success === false, "Admin rejection returns success: false");

    // =========================================================================
    // TEST 7: SUCCESSFUL BSM CREATION WITH MATCHING ZSM LOCATION
    // ASM A creates BSM with locA_Id -> SUCCESS (201)
    // =========================================================================
    console.log('\n--- TEST 7: Successful BSM Creation With Valid Matching Location ---');
    const validMobile = `98${Math.floor(10000000 + Math.random() * 90000000)}`;
    const validPayload = {
      role: 'BSM',
      full_name: 'Authorized Test Silver A',
      mobile: validMobile,
      pin: '5678',
      location_ids: [locA_Id] // Belongs to ZSM A!
    };

    const resValidCreate = await fetch(`${API_BASE}/api/hierarchy/children`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${asmA_Token}`
      },
      body: JSON.stringify(validPayload)
    });
    const dataValidCreate = await resValidCreate.json();
    assert(resValidCreate.status === 201 && dataValidCreate.success === true, `POST /api/hierarchy/children succeeded with 201 (Got: ${resValidCreate.status})`);
    
    if (dataValidCreate.data?.user || dataValidCreate.user) {
      const createdUser = dataValidCreate.data?.user || dataValidCreate.user;
      cleanupUserIds.push(createdUser.id);
      assert(createdUser.role === 'BSM', `Created user has role === 'BSM'`);
      assert(Number(createdUser.parent_id) === asmA.id, `Created user has parent_id === ASM A (#${asmA.id})`);

      // Verify path preserves ZSM hierarchy
      const [dbUserRows] = await pool.query("SELECT id, parent_id, path FROM hierarchy_users WHERE id = ?", [createdUser.id]);
      const dbUser = dbUserRows[0];
      assert(dbUser && dbUser.path.startsWith(`/${zsmA.id}/`), `Created BSM path (${dbUser?.path}) correctly starts with ZSM A (/${zsmA.id}/)`);

      // Verify junction table bsm_locations assignment
      const [bsmLocRows] = await pool.query("SELECT location_id FROM bsm_locations WHERE bsm_id = ?", [createdUser.id]);
      const assignedLocIds = bsmLocRows.map(r => r.location_id);
      assert(assignedLocIds.includes(locA_Id), `Location #${locA_Id} correctly recorded in bsm_locations for new Silver`);

      // Verify GET /api/locations?bsm_id returns the assigned location
      const resBsmLocs = await fetch(`${API_BASE}/api/locations?bsm_id=${createdUser.id}`);
      const dataBsmLocs = await resBsmLocs.json();
      assert(resBsmLocs.status === 200, "GET /api/locations?bsm_id returns 200");
      const assignedIds = (dataBsmLocs.locations || []).map(l => l.id);
      assert(assignedIds.includes(locA_Id), `Assigned location is returned by GET /api/locations?bsm_id`);
    }

    // =========================================================================
    // TEST 8: ADMIN CREATING BSM UNDER ASM WITH VALID LOCATION SUCCEEDS
    // =========================================================================
    console.log('\n--- TEST 8: Admin Creating BSM Under ASM With Valid Location ---');
    const adminValidMobile = `98${Math.floor(10000000 + Math.random() * 90000000)}`;
    const adminValidPayload = {
      role: 'BSM',
      parent_id: asmA.id,
      full_name: 'Admin Authorized Silver A',
      mobile: adminValidMobile,
      pin: '5678',
      location_ids: [locA_Id]
    };

    const resAdminValid = await fetch(`${API_BASE}/api/hierarchy/children`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      },
      body: JSON.stringify(adminValidPayload)
    });
    const dataAdminValid = await resAdminValid.json();
    assert(resAdminValid.status === 201 && dataAdminValid.success === true, `Admin BSM creation under ASM succeeded with 201 (Got: ${resAdminValid.status})`);
    if (dataAdminValid.data?.user || dataAdminValid.user) {
      const createdAdminUser = dataAdminValid.data?.user || dataAdminValid.user;
      cleanupUserIds.push(createdAdminUser.id);
      assert(Number(createdAdminUser.parent_id) === asmA.id, `Admin-created BSM has parent_id === ASM A (#${asmA.id})`);
    }

  } catch (err) {
    console.error('Test execution error:', err);
    failed++;
  } finally {
    // Teardown: Clean up test locations and created users
    console.log('\n--- CLEANUP ---');
    if (cleanupUserIds.length > 0) {
      await pool.query("DELETE FROM bsm_locations WHERE bsm_id IN (?)", [cleanupUserIds]);
      await pool.query("DELETE FROM hierarchy_users WHERE id IN (?)", [cleanupUserIds]);
      console.log(`Cleaned up ${cleanupUserIds.length} test hierarchy user(s) and their bsm_locations.`);
    }
    if (cleanupLocationIds.length > 0) {
      await pool.query("DELETE FROM bsm_locations WHERE location_id IN (?)", [cleanupLocationIds]);
      await pool.query("DELETE FROM locations WHERE id IN (?)", [cleanupLocationIds]);
      console.log(`Cleaned up ${cleanupLocationIds.length} test location(s).`);
    }
    await pool.end();

    console.log('\n========================================================================');
    console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
    console.log('========================================================================\n');

    process.exit(failed > 0 ? 1 : 0);
  }
}

runTests();
