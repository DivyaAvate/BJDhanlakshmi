/**
 * Automated Verification Suite: Admin Retailer Registration Complete Address Fields
 * 
 * Tests:
 * 1. Missing Street Address -> Rejected with 400
 * 2. Missing State -> Rejected with 400
 * 3. Missing District -> Rejected with 400
 * 4. Cross-State Mismatch (State: Maharashtra, District: Jaipur) -> Rejected with 400
 * 5. Cross-District Mismatch (State: Maharashtra, District: Satara, Taluka: Haveli) -> Rejected with 400
 * 6. Valid Full Address Submission -> Accepted with 200/201
 * 7. Database Verification: Retailers record has all 6 address fields persisted accurately
 * 8. API Verification: GET /api/retailers returns the saved address data
 * 9. Separation of Concerns: Territory Location (location_id) remains unaffected and separate
 */

const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const path = require('path');
const assert = require('assert');

dotenv.config({ path: path.join(__dirname, '../../.env') });

const API_BASE = 'http://localhost:5002';

async function run() {
  console.log('================================================================');
  console.log('STARTING ADMIN RETAILER REGISTRATION ADDRESS SUITE');
  console.log('================================================================\n');

  const pool = mysql.createPool(process.env.DATABASE_URL);

  try {
    // 0. Fetch active Silver and active package for registration tests
    const [bsms] = await pool.query("SELECT id, name FROM hierarchy_users WHERE role = 'BSM' AND status = 'Active' LIMIT 1");
    if (!bsms || bsms.length === 0) {
      throw new Error("No active Silver (BSM) found in database.");
    }
    const testBsmId = bsms[0].id;

    const [pkgs] = await pool.query("SELECT id, name FROM event_packages WHERE status = 'Active' LIMIT 1");
    if (!pkgs || pkgs.length === 0) {
      throw new Error("No active event package found in database.");
    }
    const testPackageId = pkgs[0].id;

    const [locs] = await pool.query(
      `SELECT l.id, l.location_name 
       FROM locations l 
       JOIN bsm_locations bl ON l.id = bl.location_id 
       WHERE bl.bsm_id = ? LIMIT 1`,
      [testBsmId]
    );
    let testLocationId = locs && locs.length > 0 ? locs[0].id : null;
    if (!testLocationId) {
      const [anyLoc] = await pool.query("SELECT id FROM locations LIMIT 1");
      testLocationId = anyLoc[0].id;
      // ensure junction exists
      await pool.query("INSERT IGNORE INTO bsm_locations (bsm_id, location_id) VALUES (?, ?)", [testBsmId, testLocationId]);
    }

    console.log(`Test Context: Silver ID = ${testBsmId}, Package ID = ${testPackageId}, Territory Location ID = ${testLocationId}\n`);

    const basePayload = {
      shop_name: 'Address Test Shop',
      owner_name: 'Address Proprietor',
      pin: '1234',
      category: 'Gold Shop',
      package_id: testPackageId,
      location_id: testLocationId,
      bsm_id: testBsmId,
      transaction_id: `UTR_ADDR_${Date.now()}`,
      payment_proof: '/uploads/payment_proofs/test_address.png',
      country: 'India',
    };

    // ── TEST 1: Missing Street Address ──
    console.log('Test 1: Missing Street Address should return 400...');
    const res1 = await fetch(`${API_BASE}/api/retailer/manual-register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...basePayload,
        contact_no: `911${Math.floor(1000000 + Math.random() * 9000000)}`,
        address: '',
        state: 'Maharashtra',
        district: 'Pune',
      }),
    });
    const data1 = await res1.json();
    assert.strictEqual(res1.status, 400, `Expected 400, got ${res1.status}`);
    assert.ok(data1.error?.toLowerCase().includes('street address'), `Expected street address error, got: ${data1.error}`);
    console.log('  [PASS] Missing street address correctly rejected:', data1.error);

    // ── TEST 2: Missing State ──
    console.log('Test 2: Missing State should return 400...');
    const res2 = await fetch(`${API_BASE}/api/retailer/manual-register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...basePayload,
        contact_no: `912${Math.floor(1000000 + Math.random() * 9000000)}`,
        address: 'Shop 101, Market Road',
        state: '',
        district: 'Pune',
      }),
    });
    const data2 = await res2.json();
    assert.strictEqual(res2.status, 400, `Expected 400, got ${res2.status}`);
    assert.ok(data2.error?.toLowerCase().includes('state'), `Expected state error, got: ${data2.error}`);
    console.log('  [PASS] Missing state correctly rejected:', data2.error);

    // ── TEST 3: Missing District ──
    console.log('Test 3: Missing District should return 400...');
    const res3 = await fetch(`${API_BASE}/api/retailer/manual-register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...basePayload,
        contact_no: `913${Math.floor(1000000 + Math.random() * 9000000)}`,
        address: 'Shop 101, Market Road',
        state: 'Maharashtra',
        district: '',
      }),
    });
    const data3 = await res3.json();
    assert.strictEqual(res3.status, 400, `Expected 400, got ${res3.status}`);
    assert.ok(data3.error?.toLowerCase().includes('district'), `Expected district error, got: ${data3.error}`);
    console.log('  [PASS] Missing district correctly rejected:', data3.error);

    // ── TEST 4: Cross-State Mismatch (State: Maharashtra, District: Jaipur) ──
    console.log('Test 4: State "Maharashtra" with District "Jaipur" should return 400...');
    const res4 = await fetch(`${API_BASE}/api/retailer/manual-register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...basePayload,
        contact_no: `914${Math.floor(1000000 + Math.random() * 9000000)}`,
        address: 'Shop 101, Market Road',
        state: 'Maharashtra',
        district: 'Jaipur',
      }),
    });
    const data4 = await res4.json();
    assert.strictEqual(res4.status, 400, `Expected 400, got ${res4.status}`);
    assert.ok(data4.error?.toLowerCase().includes('does not belong to state'), `Expected relationship error, got: ${data4.error}`);
    console.log('  [PASS] Cross-state mismatch correctly rejected:', data4.error);

    // ── TEST 5: Cross-District Mismatch (District: Satara, Taluka: Haveli) ──
    console.log('Test 5: District "Satara" with Taluka "Haveli" should return 400...');
    const res5 = await fetch(`${API_BASE}/api/retailer/manual-register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...basePayload,
        contact_no: `915${Math.floor(1000000 + Math.random() * 9000000)}`,
        address: 'Shop 101, Market Road',
        state: 'Maharashtra',
        district: 'Satara',
        taluka: 'Haveli',
        city: 'Koregaon',
      }),
    });
    const data5 = await res5.json();
    assert.strictEqual(res5.status, 400, `Expected 400, got ${res5.status}`);
    assert.ok(data5.error?.toLowerCase().includes('does not belong to district'), `Expected relationship error, got: ${data5.error}`);
    console.log('  [PASS] Cross-district mismatch correctly rejected:', data5.error);

    // ── TEST 5A: Missing Taluka/Tehsil ──
    console.log('Test 5A: Missing Taluka/Tehsil should return 400...');
    const res5a = await fetch(`${API_BASE}/api/retailer/manual-register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...basePayload,
        contact_no: `916${Math.floor(1000000 + Math.random() * 9000000)}`,
        address: 'Shop 101, Market Road',
        state: 'Maharashtra',
        district: 'Pune',
        taluka: '',
        city: 'Hadapsar',
      }),
    });
    const data5a = await res5a.json();
    assert.strictEqual(res5a.status, 400, `Expected 400, got ${res5a.status}`);
    assert.ok(data5a.error?.toLowerCase().includes('taluka'), `Expected taluka error, got: ${data5a.error}`);
    console.log('  [PASS] Missing taluka correctly rejected:', data5a.error);

    // ── TEST 5B: Missing Village/City ──
    console.log('Test 5B: Missing Village/City should return 400...');
    const res5b = await fetch(`${API_BASE}/api/retailer/manual-register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...basePayload,
        contact_no: `917${Math.floor(1000000 + Math.random() * 9000000)}`,
        address: 'Shop 101, Market Road',
        state: 'Maharashtra',
        district: 'Pune',
        taluka: 'Haveli',
        city: '',
      }),
    });
    const data5b = await res5b.json();
    assert.strictEqual(res5b.status, 400, `Expected 400, got ${res5b.status}`);
    assert.ok(data5b.error?.toLowerCase().includes('village') || data5b.error?.toLowerCase().includes('city'), `Expected village/city error, got: ${data5b.error}`);
    console.log('  [PASS] Missing village/city correctly rejected:', data5b.error);

    // ── TEST 6: Valid Submission with Complete 6 Address Fields ──
    console.log('Test 6: Valid submission with all 6 address fields...');
    const validContact = `918${Math.floor(1000000 + Math.random() * 9000000)}`;
    const validAddressPayload = {
      ...basePayload,
      shop_name: 'Dhanlakshmi Royal Jewellers',
      contact_no: validContact,
      address: 'Shop 42, Laxmi Complex, MG Road',
      state: 'Maharashtra',
      district: 'Pune',
      taluka: 'Haveli',
      city: 'Hadapsar',
      country: 'India',
    };

    const res6 = await fetch(`${API_BASE}/api/retailer/manual-register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validAddressPayload),
    });
    const data6 = await res6.json();
    assert.strictEqual(res6.status, 201, `Expected 201, got ${res6.status}: ${JSON.stringify(data6)}`);
    assert.strictEqual(data6.success, true);
    const createdRetailerId = data6.retailer_id || data6.retailerId;
    console.log(`  [PASS] Registration succeeded! Retailer ID = ${createdRetailerId}`);

    // ── TEST 7: Database Persistence Audit ──
    console.log('Test 7: Direct Database Audit of saved retailer columns...');
    const [dbRows] = await pool.query(
      `SELECT id, shop_name, address, state, district, taluka, city, country, location_id, bsm_id 
       FROM retailers WHERE id = ?`,
      [createdRetailerId]
    );
    assert.strictEqual(dbRows.length, 1, 'Retailer record not found in DB.');
    const saved = dbRows[0];
    console.log('  Saved DB Record:', JSON.stringify(saved, null, 2));

    assert.strictEqual(saved.address, 'Shop 42, Laxmi Complex, MG Road');
    assert.strictEqual(saved.state, 'Maharashtra');
    assert.strictEqual(saved.district, 'Pune');
    assert.strictEqual(saved.taluka, 'Haveli');
    assert.strictEqual(saved.city, 'Hadapsar');
    assert.strictEqual(saved.country, 'India');
    assert.strictEqual(saved.location_id, testLocationId);
    console.log('  [PASS] All 6 address fields and territory location_id match expected values exactly.');

    // ── TEST 8: GET /api/retailers API Audit ──
    console.log('Test 8: GET /api/retailers returns all address fields...');
    const getRes = await fetch(`${API_BASE}/api/retailers?search=${validContact}`);
    const getList = await getRes.json();
    assert.ok(Array.isArray(getList) && getList.length > 0, 'GET /api/retailers did not return the retailer.');
    const apiRetailer = getList.find(r => r.id === createdRetailerId);
    assert.ok(apiRetailer, `Retailer ${createdRetailerId} not in search results.`);

    assert.strictEqual(apiRetailer.address, 'Shop 42, Laxmi Complex, MG Road');
    assert.strictEqual(apiRetailer.state, 'Maharashtra');
    assert.strictEqual(apiRetailer.district, 'Pune');
    assert.strictEqual(apiRetailer.taluka, 'Haveli');
    assert.strictEqual(apiRetailer.city, 'Hadapsar');
    assert.strictEqual(apiRetailer.country, 'India');
    console.log('  [PASS] GET /api/retailers returned accurate address fields.');

    // ── TEST 9: Territory Separation Audit ──
    console.log('Test 9: Territory Location vs Physical Address separation audit...');
    assert.notStrictEqual(apiRetailer.location_id, null, 'Territory location_id must not be null');
    assert.strictEqual(apiRetailer.location_id, testLocationId, 'Territory location_id must remain unchanged');
    console.log(`  [PASS] Territory Location (location_id: ${apiRetailer.location_id}) is distinct and uncorrupted.`);

    console.log('\n================================================================');
    console.log('ALL 9 VERIFICATION CHECKS PASSED SUCCESSFULLY!');
    console.log('================================================================');

  } finally {
    await pool.end();
  }
}

run().catch((err) => {
  console.error('\n[FAIL] Test suite encountered an error:', err);
  process.exit(1);
});
