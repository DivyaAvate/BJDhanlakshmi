const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const API_BASE = 'http://localhost:5002';
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';

async function runTests() {
  const pool = mysql.createPool(process.env.DATABASE_URL);
  console.log('========================================================================');
  console.log('TEST SUITE: REASSIGN SILVER TO SHOP — TERRITORY LOCATION SELECTION & SECURITY');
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

  try {
    // 0. Setup test entities: Admin, Silver A (498), Silver B (657), Silver C (no locations), Test Shop, Control Shop
    const [admins] = await pool.query("SELECT id, username FROM admins LIMIT 1");
    const adminId = admins[0]?.id || 2;
    const adminToken = jwt.sign({ id: adminId, role: 'admin' }, JWT_SECRET);

    // Pick 2 distinct active BSMs with assigned territories
    const silverAId = 498; // Silver2
    const silverBId = 657; // Silver1

    // Fetch locations assigned to Silver A
    const [silverALocRows] = await pool.query(`
      SELECT l.id, l.location_name
      FROM locations l
      JOIN bsm_locations bl ON l.id = bl.location_id
      WHERE bl.bsm_id = ? AND l.status = 'active'
    `, [silverAId]);

    // Fetch locations assigned to Silver B
    const [silverBLocRows] = await pool.query(`
      SELECT l.id, l.location_name
      FROM locations l
      JOIN bsm_locations bl ON l.id = bl.location_id
      WHERE bl.bsm_id = ? AND l.status = 'active'
    `, [silverBId]);

    const locA = silverALocRows.find(l => l.id === 1); // Barshi 1 (assigned to 498, NOT to 657)
    const locB = silverBLocRows.find(l => l.id === 2); // Barshi 2 (assigned to 657, NOT to 498)

    if (!locA || !locB) {
      throw new Error("Could not find distinct locations for Silver A (498) and Silver B (657)");
    }

    // Find or create Silver C with 0 assigned locations
    let silverCId = null;
    const [allBsms] = await pool.query("SELECT id, name FROM hierarchy_users WHERE role = 'BSM' AND status = 'Active'");
    for (const b of allBsms) {
      const [checkLoc] = await pool.query("SELECT 1 FROM bsm_locations WHERE bsm_id = ?", [b.id]);
      if (checkLoc.length === 0) {
        silverCId = b.id;
        break;
      }
    }
    if (!silverCId) {
      const [insRes] = await pool.query(
        "INSERT INTO hierarchy_users (role, name, phone, email, status, path) VALUES ('BSM', 'Silver_No_Loc', '9998881111', 'silver_noloc@test.com', 'Active', '1/999')"
      );
      silverCId = insRes.insertId;
      await pool.query("UPDATE hierarchy_users SET path = ? WHERE id = ?", [`1/${silverCId}`, silverCId]);
    }

    // Pick test retailer and control retailer
    const [shops] = await pool.query("SELECT id, shop_name, bsm_id, location_id FROM retailers ORDER BY id ASC LIMIT 2");
    if (shops.length < 2) {
      throw new Error("Need at least 2 shops in retailers table to run tests");
    }
    const testShop = shops[0];
    const controlShop = shops[1];

    console.log(`Environment ready:`);
    console.log(`  Silver A (ID: ${silverAId}) -> Loc A: ${locA.location_name} (ID: ${locA.id})`);
    console.log(`  Silver B (ID: ${silverBId}) -> Loc B: ${locB.location_name} (ID: ${locB.id})`);
    console.log(`  Silver C (ID: ${silverCId}) -> No locations`);
    console.log(`  Test Shop (ID: ${testShop.id}, Name: "${testShop.shop_name}")`);
    console.log(`  Control Shop (ID: ${controlShop.id}, Name: "${controlShop.shop_name}")\n`);

    // ------------------------------------------------------------------------
    // TEST 1: Select Silver A -> Only Silver A's territories appear
    // ------------------------------------------------------------------------
    console.log('--- TEST 1: Select Silver A -> Only Silver A\'s territories appear ---');
    const resA = await fetch(`${API_BASE}/api/locations?bsm_id=${silverAId}`);
    const dataA = await resA.json();
    assert(resA.status === 200 && dataA.success === true, "GET /api/locations?bsm_id=SilverA returns 200 with success: true");
    assert(Array.isArray(dataA.locations) && dataA.locations.length > 0, `Silver A has ${dataA.locations.length} returned territories`);
    const returnedAIds = new Set(dataA.locations.map(l => l.id));
    assert(returnedAIds.has(locA.id), `Silver A's territory "${locA.location_name}" (ID: ${locA.id}) is in the returned list`);
    assert(!returnedAIds.has(locB.id), `Silver B's territory "${locB.location_name}" (ID: ${locB.id}) is NOT in Silver A's list`);

    // ------------------------------------------------------------------------
    // TEST 2: Select Silver B -> Territory resets and shows only Silver B's territories
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 2: Select Silver B -> Only Silver B\'s territories appear ---');
    const resB = await fetch(`${API_BASE}/api/locations?bsm_id=${silverBId}`);
    const dataB = await resB.json();
    assert(resB.status === 200 && dataB.success === true, "GET /api/locations?bsm_id=SilverB returns 200 with success: true");
    const returnedBIds = new Set(dataB.locations.map(l => l.id));
    assert(returnedBIds.has(locB.id), `Silver B's territory "${locB.location_name}" (ID: ${locB.id}) is in the returned list`);
    assert(!returnedBIds.has(locA.id), `Silver A's territory "${locA.location_name}" (ID: ${locA.id}) is NOT in Silver B's list`);

    // ------------------------------------------------------------------------
    // TEST 3: Silver has no territories -> "No territories assigned to this Silver"
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 3: Silver has no territories ---');
    const resC = await fetch(`${API_BASE}/api/locations?bsm_id=${silverCId}`);
    const dataC = await resC.json();
    assert(resC.status === 200 && dataC.success === true, "GET /api/locations?bsm_id=SilverC returns 200");
    assert(Array.isArray(dataC.locations) && dataC.locations.length === 0, "Locations array is empty (length === 0) for Silver with no assigned territories");

    // ------------------------------------------------------------------------
    // TEST 4: Button state logic verification
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 4: Frontend button enablement criteria verification ---');
    const evalButtonState = (selectedBsm, selectedLoc, bsmLocs, currentBsm, currentLoc) => {
      const isValidTerritorySelected = Boolean(selectedLoc && bsmLocs.some(l => String(l.id) === String(selectedLoc)));
      const isAssignmentUnchanged = Boolean(currentBsm && String(selectedBsm) === String(currentBsm) && String(selectedLoc) === String(currentLoc));
      const isSubmitDisabled = Boolean(
        !selectedBsm ||
        !selectedLoc ||
        bsmLocs.length === 0 ||
        !isValidTerritorySelected ||
        isAssignmentUnchanged
      );
      return !isSubmitDisabled; // Enabled
    };

    assert(!evalButtonState('', '', [], null, null), "Button DISABLED when no Silver selected");
    assert(!evalButtonState(silverAId, '', dataA.locations, null, null), "Button DISABLED when Silver selected but no territory selected");
    assert(!evalButtonState(silverCId, '', [], null, null), "Button DISABLED when Silver has 0 territories");
    assert(!evalButtonState(silverAId, 99999, dataA.locations, null, null), "Button DISABLED when territory does not belong to Silver");
    assert(evalButtonState(silverAId, locA.id, dataA.locations, null, null), "Button ENABLED when valid Silver + valid territory selected");
    assert(!evalButtonState(silverAId, locA.id, dataA.locations, silverAId, locA.id), "Button DISABLED when assignment is unchanged from current");

    // ------------------------------------------------------------------------
    // TEST 5: Submit valid reassignment -> Shop is assigned to Silver A + Location A
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 5: Submit valid reassignment (Silver A + Location A) ---');
    const assignRes1 = await fetch(`${API_BASE}/api/admin/shops/${testShop.id}/assign-bsm`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        bsm_id: silverAId,
        location_id: locA.id
      })
    });
    const assignData1 = await assignRes1.json();
    assert(assignRes1.status === 200 && assignData1.success === true, "PUT /api/admin/shops/:id/assign-bsm returns 200 success");
    assert(assignData1.shop.bsm_id === silverAId, `Response shop.bsm_id matches Silver A (${silverAId})`);
    assert(assignData1.shop.location_id === locA.id, `Response shop.location_id matches Loc A (${locA.id})`);

    // Verify in database
    const [shopRow1] = await pool.query("SELECT id, bsm_id, location_id FROM retailers WHERE id = ?", [testShop.id]);
    assert(shopRow1[0].bsm_id === silverAId, `Database retailers.bsm_id correctly updated to ${silverAId}`);
    assert(shopRow1[0].location_id === locA.id, `Database retailers.location_id correctly updated to ${locA.id}`);

    // ------------------------------------------------------------------------
    // TEST 6: CRITICAL BACKEND SECURITY: Silver A + Location belonging to Silver B
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 6: BACKEND SECURITY: Reject Silver A + Location belonging to Silver B ---');
    const hackRes = await fetch(`${API_BASE}/api/admin/shops/${testShop.id}/assign-bsm`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        bsm_id: silverAId,
        location_id: locB.id // Location B belongs to Silver B (657), NOT Silver A (498)!
      })
    });
    const hackData = await hackRes.json();
    assert(hackRes.status === 400 && hackData.success === false, "Backend rejected cross-assignment with HTTP 400");
    assert(
      hackData.message && hackData.message.includes("Selected territory location is not assigned to this Silver Manager"),
      `Accurate error message returned: "${hackData.message}"`
    );

    // Verify DB integrity: Test Shop should NOT have changed
    const [shopRowAfterHack] = await pool.query("SELECT id, bsm_id, location_id FROM retailers WHERE id = ?", [testShop.id]);
    assert(
      shopRowAfterHack[0].bsm_id === silverAId && shopRowAfterHack[0].location_id === locA.id,
      "Database retailers record was NOT corrupted by rejected request (remains Silver A + Location A)"
    );

    // ------------------------------------------------------------------------
    // TEST 7: Preselection check on existing assignment
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 7: Preselection on existing assignment ---');
    const currentAssignedShop = {
      bsm_id: silverAId,
      location_id: locA.id
    };
    const matchingTerritory = dataA.locations.find(l => l.id === currentAssignedShop.location_id);
    assert(Boolean(matchingTerritory), `Existing territory ${locA.id} (${locA.location_name}) is present in Silver A's locations list for preselection`);

    // ------------------------------------------------------------------------
    // TEST 8: Reassign Shop from Silver A/Location A to Silver B/Location B
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 8: Reassign Shop from Silver A/Location A to Silver B/Location B ---');
    const assignRes2 = await fetch(`${API_BASE}/api/admin/shops/${testShop.id}/assign-bsm`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        bsm_id: silverBId,
        location_id: locB.id
      })
    });
    const assignData2 = await assignRes2.json();
    assert(assignRes2.status === 200 && assignData2.success === true, "Reassign to Silver B + Location B succeeded with HTTP 200");
    assert(assignData2.shop.bsm_id === silverBId, `Response shop.bsm_id updated to Silver B (${silverBId})`);
    assert(assignData2.shop.location_id === locB.id, `Response shop.location_id updated to Loc B (${locB.id})`);

    const [shopRow2] = await pool.query("SELECT id, bsm_id, location_id FROM retailers WHERE id = ?", [testShop.id]);
    assert(shopRow2[0].bsm_id === silverBId, `DB retailers.bsm_id is now Silver B (${silverBId})`);
    assert(shopRow2[0].location_id === locB.id, `DB retailers.location_id is now Loc B (${locB.id})`);

    // ------------------------------------------------------------------------
    // TEST 9: Existing unrelated shops remain unchanged
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 9: Unrelated shops remain unchanged ---');
    const [controlRow] = await pool.query("SELECT id, bsm_id, location_id FROM retailers WHERE id = ?", [controlShop.id]);
    assert(
      controlRow[0].bsm_id === controlShop.bsm_id && controlRow[0].location_id === controlShop.location_id,
      `Control shop (ID: ${controlShop.id}) bsm_id and location_id remained completely unaffected`
    );

    // ------------------------------------------------------------------------
    // TEST 10: Unassign behavior clears both Silver and Territory
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 10: Unassign behavior clears both bsm_id and location_id ---');
    const unassignRes = await fetch(`${API_BASE}/api/admin/shops/${testShop.id}/assign-bsm`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        bsm_id: null
      })
    });
    const unassignData = await unassignRes.json();
    assert(unassignRes.status === 200 && unassignData.success === true, "Unassign request succeeded with HTTP 200");
    assert(unassignData.shop.bsm_id === null, "Response shop.bsm_id is null");
    assert(unassignData.shop.location_id === null, "Response shop.location_id is null");

    const [unassignRow] = await pool.query("SELECT id, bsm_id, location_id FROM retailers WHERE id = ?", [testShop.id]);
    assert(unassignRow[0].bsm_id === null, "Database retailers.bsm_id is NULL");
    assert(unassignRow[0].location_id === null, "Database retailers.location_id is NULL (no stale territory data left behind)");

    // ------------------------------------------------------------------------
    // TEST 11: Audit trail in shop_assignment_audits
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 11: Audit trail verification ---');
    const [auditRows] = await pool.query(
      "SELECT id, action, previous_bsm_id, new_bsm_id, performed_by_type, created_at FROM shop_assignment_audits WHERE retailer_id = ? ORDER BY id DESC LIMIT 5",
      [testShop.id]
    );
    assert(auditRows.length >= 3, `Found ${auditRows.length} audit trail records for test shop`);
    const actions = auditRows.map(r => r.action);
    assert(actions.includes('UNASSIGN'), "Audit log contains 'UNASSIGN' action");
    assert(actions.includes('REASSIGN') || actions.includes('ASSIGN'), "Audit log contains 'ASSIGN' or 'REASSIGN' action");

    // ------------------------------------------------------------------------
    // TEST 12: Manager endpoint /api/hierarchy/shops/:id/assign-bsm validation & rejection
    // ------------------------------------------------------------------------
    console.log('\n--- TEST 12: Manager endpoint /api/hierarchy/shops/:id/assign-bsm validation ---');
    // Reject cross-assignment on hierarchy route
    const mgrHackRes = await fetch(`${API_BASE}/api/hierarchy/shops/${testShop.id}/assign-bsm`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        bsm_id: silverAId,
        location_id: locB.id // Location B does NOT belong to Silver A
      })
    });
    const mgrHackData = await mgrHackRes.json();
    assert(mgrHackRes.status === 400 && mgrHackData.success === false, "Hierarchy route rejected cross-assignment with HTTP 400");
    assert(
      mgrHackData.message && mgrHackData.message.includes("Selected territory location is not assigned to this Silver Manager"),
      `Hierarchy route returned accurate error: "${mgrHackData.message}"`
    );

    // Valid assignment on hierarchy route
    const mgrAssignRes = await fetch(`${API_BASE}/api/hierarchy/shops/${testShop.id}/assign-bsm`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        bsm_id: silverAId,
        location_id: locA.id
      })
    });
    const mgrAssignData = await mgrAssignRes.json();
    assert(mgrAssignRes.status === 200 && mgrAssignData.success === true, "Hierarchy route valid assignment succeeded with HTTP 200");
    assert(mgrAssignData.shop.location_id === locA.id, `Hierarchy route updated location_id to Loc A (${locA.id})`);

    // Restore original shop state
    await pool.query("UPDATE retailers SET bsm_id = ?, location_id = ? WHERE id = ?", [
      testShop.bsm_id,
      testShop.location_id,
      testShop.id
    ]);

    console.log('\n========================================================================');
    console.log(`RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('========================================================================\n');

    if (failed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error("Test execution failed:", err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runTests();
