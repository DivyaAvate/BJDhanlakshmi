/**
 * Automated Verification Suite: Hierarchy Reassignment Coupon & Dashboard Scoping
 * 
 * Verifies that when a Shop is reassigned from Silver A (under Diamond A)
 * to Silver B (under Diamond B):
 * 1. Current operational dashboards (ZSM, RSM, ASM, BSM) follow CURRENT hierarchy ownership (retailers.bsm_id).
 * 2. Old hierarchy (Diamond A, Platinum A, Gold A, Silver A) no longer counts the Shop, its coupons, or customers.
 * 3. New hierarchy (Diamond B, Platinum B, Gold B, Silver B) immediately counts the Shop, its coupons, and customers.
 * 4. Available stock (status = 'Generated') and Assigned coupons (status = 'Assigned') are correctly calculated.
 * 5. Scoped coupon reports (/api/hierarchy/reports/coupons) reflect current hierarchy scoping.
 * 6. Historical coupons.bsm_id and audit logs remain intact and untouched.
 * 7. Security / IDOR: Old hierarchy users cannot access the reassigned Shop or its coupons.
 */

const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
const path = require('path');
const assert = require('assert');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const API_BASE = 'http://localhost:5002';
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';

let passed = 0;
let failed = 0;

function check(condition, message) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

async function run() {
  console.log('========================================================================');
  console.log('STARTING HIERARCHY REASSIGNMENT COUPON & DASHBOARD SCOPING SUITE');
  console.log('========================================================================\n');

  const pool = mysql.createPool(process.env.DATABASE_URL);

  let testShopId = null;
  let testCustomerId = null;
  const testCouponIds = [];

  try {
    // -------------------------------------------------------------
    // 0. Resolve Hierarchy A (Diamond 575 -> Platinum 576 -> Gold 577 -> Silver 578)
    //    and Hierarchy B (Diamond 654 -> Platinum 655 -> Gold 656 -> Silver 657)
    // -------------------------------------------------------------
    console.log('--- STEP 0: Resolving Hierarchy Trees ---');
    const [hUsers] = await pool.query(
      `SELECT id, name, role, path FROM hierarchy_users WHERE id IN (575, 576, 577, 578, 654, 655, 656, 657)`
    );

    const userMap = new Map();
    for (const u of hUsers) {
      userMap.set(u.id, u);
    }

    const diamondA = userMap.get(575);
    const platinumA = userMap.get(576);
    const goldA = userMap.get(577);
    const silverA = userMap.get(578);

    const diamondB = userMap.get(654);
    const platinumB = userMap.get(655);
    const goldB = userMap.get(656);
    const silverB = userMap.get(657);

    check(diamondA && platinumA && goldA && silverA, 'Hierarchy Branch A (575 -> 576 -> 577 -> 578) verified in DB');
    check(diamondB && platinumB && goldB && silverB, 'Hierarchy Branch B (654 -> 655 -> 656 -> 657) verified in DB');

    // Resolve assigned locations for Silver A and Silver B
    const [locRowsA] = await pool.query(
      `SELECT l.id, l.location_name FROM locations l JOIN bsm_locations bl ON l.id = bl.location_id WHERE bl.bsm_id = ? AND l.status = 'active'`,
      [silverA.id]
    );
    let locAId = locRowsA.length > 0 ? locRowsA[0].id : null;
    if (!locAId) {
      const [anyLoc] = await pool.query("SELECT id FROM locations WHERE status = 'active' LIMIT 1");
      locAId = anyLoc[0].id;
      await pool.query("INSERT IGNORE INTO bsm_locations (bsm_id, location_id) VALUES (?, ?)", [silverA.id, locAId]);
    }

    const [locRowsB] = await pool.query(
      `SELECT l.id, l.location_name FROM locations l JOIN bsm_locations bl ON l.id = bl.location_id WHERE bl.bsm_id = ? AND l.status = 'active'`,
      [silverB.id]
    );
    let locBId = locRowsB.length > 0 ? locRowsB[0].id : null;
    if (!locBId) {
      // Find or assign a distinct location for Silver B
      const [otherLoc] = await pool.query("SELECT id FROM locations WHERE status = 'active' AND id != ? LIMIT 1", [locAId]);
      locBId = otherLoc[0].id;
      await pool.query("INSERT IGNORE INTO bsm_locations (bsm_id, location_id) VALUES (?, ?)", [silverB.id, locBId]);
    }

    console.log(`  Silver A (578) Location ID = ${locAId}`);
    console.log(`  Silver B (657) Location ID = ${locBId}\n`);

    // Generate JWT Tokens for all roles
    const tokenDiamondA = jwt.sign({ id: diamondA.id, role: diamondA.role }, JWT_SECRET);
    const tokenPlatinumA = jwt.sign({ id: platinumA.id, role: platinumA.role }, JWT_SECRET);
    const tokenGoldA = jwt.sign({ id: goldA.id, role: goldA.role }, JWT_SECRET);
    const tokenSilverA = jwt.sign({ id: silverA.id, role: silverA.role }, JWT_SECRET);

    const tokenDiamondB = jwt.sign({ id: diamondB.id, role: diamondB.role }, JWT_SECRET);
    const tokenPlatinumB = jwt.sign({ id: platinumB.id, role: platinumB.role }, JWT_SECRET);
    const tokenGoldB = jwt.sign({ id: goldB.id, role: goldB.role }, JWT_SECRET);
    const tokenSilverB = jwt.sign({ id: silverB.id, role: silverB.role }, JWT_SECRET);

    const [admins] = await pool.query("SELECT id FROM admins LIMIT 1");
    const adminId = admins[0]?.id || 1;
    const tokenAdmin = jwt.sign({ id: adminId, role: 'admin' }, JWT_SECRET);

    // -------------------------------------------------------------
    // 1. Setup Isolated Controlled Shop X with 40 Coupons under Silver A
    // -------------------------------------------------------------
    console.log('--- STEP 1: Creating Isolated Test Shop X under Silver A ---');
    const [shopResult] = await pool.query(
      `INSERT INTO retailers 
        (shop_name, owner_name, contact_no, pin, role, status, payment_status, bsm_id, location_id, category, address, state, district, country)
       VALUES (?, ?, ?, '1234', 'Retailer', 'Active', 'Paid', ?, ?, 'Gold Shop', '101 Market St', 'Maharashtra', 'Pune', 'India')`,
      [`Test Shop Scoping ${Date.now()}`, 'Scoping Owner', `977${Math.floor(1000000 + Math.random() * 9000000)}`, silverA.id, locAId]
    );
    testShopId = shopResult.insertId;

    // Create 1 customer
    const [custResult] = await pool.query(
      `INSERT INTO customers (name, mobile) VALUES (?, ?)`,
      ['Test Customer Scoping', `988${Math.floor(1000000 + Math.random() * 9000000)}`]
    );
    testCustomerId = custResult.insertId;

    // Generate 40 coupons for Test Shop X:
    // 39 Available (Generated), 1 Assigned to Test Customer
    // All initially stamped with historical bsm_id = silverA.id
    const couponBatch = [];
    const ts = Date.now().toString(36).toUpperCase();
    for (let i = 1; i <= 40; i++) {
      const cId = `TST_${ts}_${i.toString().padStart(3, '0')}`;
      testCouponIds.push(cId);
      const cStatus = i === 1 ? 'Assigned' : 'Generated';
      couponBatch.push([cId, cId, '2027-12-31', cStatus, testShopId, locAId, silverA.id]);
    }

    await pool.query(
      `INSERT INTO coupons (id, serial_no, expiry, status, retailer_id, location_id, bsm_id) VALUES ?`,
      [couponBatch]
    );

    // Link coupon 1 to Test Customer
    await pool.query(
      `INSERT INTO customer_coupons (customer_id, coupon_id, assigned_at, amount, loan_number) VALUES (?, ?, NOW(), 5000, 'LN-1001')`,
      [testCustomerId, testCouponIds[0]]
    );

    console.log(`  Created Shop ID = ${testShopId} with 40 coupons (39 Generated, 1 Assigned) and 1 Customer under Silver A (578)\n`);

    // Helper: query /api/hierarchy/reports/overview
    async function getOverview(token) {
      const res = await fetch(`${API_BASE}/api/hierarchy/reports/overview`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      return { status: res.status, data };
    }

    // Helper: query /api/hierarchy/reports/coupons
    async function getScopedCoupons(token, query = '') {
      const res = await fetch(`${API_BASE}/api/hierarchy/reports/coupons${query}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      return { status: res.status, data };
    }

    // -------------------------------------------------------------
    // 2. BEFORE REASSIGNMENT: Verify Dashboard Scoping for Hierarchy A vs B
    // -------------------------------------------------------------
    console.log('--- STEP 2: Baseline Dashboard Verification (Before Reassignment) ---');

    const ovDiamondA_before = await getOverview(tokenDiamondA);
    const ovPlatinumA_before = await getOverview(tokenPlatinumA);
    const ovGoldA_before = await getOverview(tokenGoldA);
    const ovSilverA_before = await getOverview(tokenSilverA);

    const ovDiamondB_before = await getOverview(tokenDiamondB);
    const ovPlatinumB_before = await getOverview(tokenPlatinumB);
    const ovGoldB_before = await getOverview(tokenGoldB);
    const ovSilverB_before = await getOverview(tokenSilverB);

    check(ovDiamondA_before.status === 200, 'Diamond A dashboard overview returns 200');
    check(ovSilverA_before.status === 200, 'Silver A dashboard overview returns 200');
    check(ovDiamondB_before.status === 200, 'Diamond B dashboard overview returns 200');
    check(ovSilverB_before.status === 200, 'Silver B dashboard overview returns 200');

    // Baseline counts for Hierarchy A must include the 40 coupons
    const cDiamondA_pre = ovDiamondA_before.data?.overview?.coupons?.total || 0;
    const cSilverA_pre = ovSilverA_before.data?.overview?.coupons?.total || 0;
    const cDiamondB_pre = ovDiamondB_before.data?.overview?.coupons?.total || 0;
    const cSilverB_pre = ovSilverB_before.data?.overview?.coupons?.total || 0;

    console.log(`  Initial Coupons Total: Diamond A = ${cDiamondA_pre}, Silver A = ${cSilverA_pre} | Diamond B = ${cDiamondB_pre}, Silver B = ${cSilverB_pre}`);

    // Verify scoped coupons for Shop X under Hierarchy A
    const scShopA_pre = await getScopedCoupons(tokenDiamondA, `?shop_id=${testShopId}`);
    check(scShopA_pre.status === 200 && scShopA_pre.data?.summary?.total === 40, 'Diamond A sees all 40 coupons for Shop X before reassignment');
    check(scShopA_pre.data?.summary?.available === 39, 'Diamond A sees 39 available coupons (Ready in shop inventory)');
    check(scShopA_pre.data?.summary?.assigned === 1, 'Diamond A sees 1 assigned coupon (Issued to customer)');

    // Verify Hierarchy B cannot see Shop X before reassignment
    const scShopB_pre = await getScopedCoupons(tokenDiamondB, `?shop_id=${testShopId}`);
    check(scShopB_pre.data?.summary?.total === 0, 'Diamond B sees 0 coupons for Shop X before reassignment');

    // -------------------------------------------------------------
    // 3. REASSIGN SHOP X: Admin moves Shop X from Silver A to Silver B
    // -------------------------------------------------------------
    console.log('\n--- STEP 3: Executing Reassignment via Admin API ---');
    const reassignRes = await fetch(`${API_BASE}/api/admin/shops/${testShopId}/assign-bsm`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenAdmin}`
      },
      body: JSON.stringify({
        bsm_id: silverB.id,
        location_id: locBId
      })
    });
    const reassignData = await reassignRes.json();
    check(reassignRes.status === 200, `Admin reassign shop returns 200 (got ${reassignRes.status})`);
    check(reassignData.success === true, 'Admin reassign response has success = true');
    check(reassignData.shop?.bsm_id === silverB.id, `retailers.bsm_id successfully updated to Silver B (${silverB.id})`);
    check(reassignData.shop?.location_id === locBId, `retailers.location_id successfully updated to Silver B location (${locBId})`);

    // Verify DB state
    const [recheckRet] = await pool.query(
      "SELECT id, bsm_id, location_id FROM retailers WHERE id = ?",
      [testShopId]
    );
    check(recheckRet[0].bsm_id === silverB.id, `DB verified: Shop X bsm_id = ${silverB.id}`);
    check(recheckRet[0].location_id === locBId, `DB verified: Shop X location_id = ${locBId}`);

    // -------------------------------------------------------------
    // 4. AFTER REASSIGNMENT: Dashboard Scoping Across All 8 Hierarchy Users
    // -------------------------------------------------------------
    console.log('\n--- STEP 4: Dashboard Scoping Verification (After Reassignment) ---');

    const ovDiamondA_post = await getOverview(tokenDiamondA);
    const ovPlatinumA_post = await getOverview(tokenPlatinumA);
    const ovGoldA_post = await getOverview(tokenGoldA);
    const ovSilverA_post = await getOverview(tokenSilverA);

    const ovDiamondB_post = await getOverview(tokenDiamondB);
    const ovPlatinumB_post = await getOverview(tokenPlatinumB);
    const ovGoldB_post = await getOverview(tokenGoldB);
    const ovSilverB_post = await getOverview(tokenSilverB);

    const cDiamondA_post = ovDiamondA_post.data?.overview?.coupons?.total || 0;
    const cPlatinumA_post = ovPlatinumA_post.data?.overview?.coupons?.total || 0;
    const cGoldA_post = ovGoldA_post.data?.overview?.coupons?.total || 0;
    const cSilverA_post = ovSilverA_post.data?.overview?.coupons?.total || 0;

    const cDiamondB_post = ovDiamondB_post.data?.overview?.coupons?.total || 0;
    const cPlatinumB_post = ovPlatinumB_post.data?.overview?.coupons?.total || 0;
    const cGoldB_post = ovGoldB_post.data?.overview?.coupons?.total || 0;
    const cSilverB_post = ovSilverB_post.data?.overview?.coupons?.total || 0;

    console.log(`  Post-Reassignment Coupons Total:`);
    console.log(`    Diamond A:  ${cDiamondA_pre} -> ${cDiamondA_post} (Δ = ${cDiamondA_post - cDiamondA_pre})`);
    console.log(`    Silver A:   ${cSilverA_pre} -> ${cSilverA_post} (Δ = ${cSilverA_post - cSilverA_pre})`);
    console.log(`    Diamond B:  ${cDiamondB_pre} -> ${cDiamondB_post} (Δ = ${cDiamondB_post - cDiamondB_pre})`);
    console.log(`    Silver B:   ${cSilverB_pre} -> ${cSilverB_post} (Δ = ${cSilverB_post - cSilverB_pre})`);

    // Verify decrement from Hierarchy A
    check(cDiamondA_post === cDiamondA_pre - 40, 'Diamond A coupons count DECREASED by exactly 40');
    check(cSilverA_post === cSilverA_pre - 40, 'Silver A coupons count DECREASED by exactly 40');

    // Verify increment into Hierarchy B
    check(cDiamondB_post === cDiamondB_pre + 40, 'Diamond B coupons count INCREASED by exactly 40');
    check(cSilverB_post === cSilverB_pre + 40, 'Silver B coupons count INCREASED by exactly 40');

    // Check intermediate tiers (Platinum and Gold)
    check(cPlatinumA_post === (ovPlatinumA_before.data?.overview?.coupons?.total || 0) - 40, 'Platinum A coupons count decreased by 40');
    check(cGoldA_post === (ovGoldA_before.data?.overview?.coupons?.total || 0) - 40, 'Gold A coupons count decreased by 40');
    check(cPlatinumB_post === (ovPlatinumB_before.data?.overview?.coupons?.total || 0) + 40, 'Platinum B coupons count increased by 40');
    check(cGoldB_post === (ovGoldB_before.data?.overview?.coupons?.total || 0) + 40, 'Gold B coupons count increased by 40');

    // Verify Available Stock and Assigned Coupons on Diamond B
    const availB_pre = ovDiamondB_before.data?.overview?.coupons?.available || 0;
    const availB_post = ovDiamondB_post.data?.overview?.coupons?.available || 0;
    const assignedB_pre = ovDiamondB_before.data?.overview?.coupons?.assigned || 0;
    const assignedB_post = ovDiamondB_post.data?.overview?.coupons?.assigned || 0;

    check(availB_post === availB_pre + 39, 'Diamond B Available Stock increased by exactly 39 (Ready in shop inventory)');
    check(assignedB_post === assignedB_pre + 1, 'Diamond B Assigned Coupons increased by exactly 1 (Issued to customer)');

    // -------------------------------------------------------------
    // 5. SCOPED COUPON REPORT VERIFICATION
    // -------------------------------------------------------------
    console.log('\n--- STEP 5: Scoped Coupon Reports Filter Check ---');
    const scShopA_post = await getScopedCoupons(tokenDiamondA, `?shop_id=${testShopId}`);
    check(scShopA_post.data?.summary?.total === 0, 'Diamond A sees 0 coupons for Shop X after reassignment');
    check((scShopA_post.data?.coupons || []).length === 0, 'Diamond A receives empty coupon array for Shop X');

    const scShopB_post = await getScopedCoupons(tokenDiamondB, `?shop_id=${testShopId}`);
    check(scShopB_post.data?.summary?.total === 40, 'Diamond B now sees all 40 coupons for Shop X');
    check(scShopB_post.data?.summary?.available === 39, 'Diamond B sees 39 available stock for Shop X');
    check(scShopB_post.data?.summary?.assigned === 1, 'Diamond B sees 1 assigned coupon for Shop X');
    check((scShopB_post.data?.coupons || []).length > 0, 'Diamond B receives populated coupon array for Shop X');

    // -------------------------------------------------------------
    // 6. IDOR / PERMISSION BOUNDARY SECURITY VERIFICATION
    // -------------------------------------------------------------
    console.log('\n--- STEP 6: IDOR & Security Enforcement Audit ---');

    // Diamond A tries to access Shop X detail -> Expect 403
    const shopDetailDiamondA = await fetch(`${API_BASE}/api/hierarchy/reports/shops/${testShopId}`, {
      headers: { Authorization: `Bearer ${tokenDiamondA}` }
    });
    check(shopDetailDiamondA.status === 403, `Diamond A blocked from Shop X detail with 403 (got ${shopDetailDiamondA.status})`);

    // Silver A tries to access Shop X detail -> Expect 403
    const shopDetailSilverA = await fetch(`${API_BASE}/api/hierarchy/reports/shops/${testShopId}`, {
      headers: { Authorization: `Bearer ${tokenSilverA}` }
    });
    check(shopDetailSilverA.status === 403, `Silver A blocked from Shop X detail with 403 (got ${shopDetailSilverA.status})`);

    // Diamond B accesses Shop X detail -> Expect 200
    const shopDetailDiamondB = await fetch(`${API_BASE}/api/hierarchy/reports/shops/${testShopId}`, {
      headers: { Authorization: `Bearer ${tokenDiamondB}` }
    });
    check(shopDetailDiamondB.status === 200, `Diamond B authorized to access Shop X detail (got 200)`);

    // Silver B accesses Shop X detail -> Expect 200
    const shopDetailSilverB = await fetch(`${API_BASE}/api/hierarchy/reports/shops/${testShopId}`, {
      headers: { Authorization: `Bearer ${tokenSilverB}` }
    });
    check(shopDetailSilverB.status === 200, `Silver B authorized to access Shop X detail (got 200)`);

    // -------------------------------------------------------------
    // 7. HISTORICAL DATA SAFETY AUDIT
    // -------------------------------------------------------------
    console.log('\n--- STEP 7: Historical Data Integrity Audit ---');

    // Verify coupons.bsm_id still retains historical Silver A (578)
    const [couponDbRows] = await pool.query(
      "SELECT id, bsm_id FROM coupons WHERE retailer_id = ?",
      [testShopId]
    );
    const untouchedHistoricalCount = couponDbRows.filter(c => c.bsm_id === silverA.id).length;
    check(untouchedHistoricalCount === 40, `All 40 coupons retained their historical bsm_id (${silverA.id}) in coupons table`);

    // Verify shop_assignment_audits record
    const [auditRows] = await pool.query(
      `SELECT * FROM shop_assignment_audits WHERE retailer_id = ? ORDER BY id DESC LIMIT 1`,
      [testShopId]
    );
    check(auditRows.length === 1, 'Audit record exists in shop_assignment_audits');
    check(auditRows[0].previous_bsm_id === silverA.id, `Audit previous_bsm_id recorded accurately as Silver A (${silverA.id})`);
    check(auditRows[0].new_bsm_id === silverB.id, `Audit new_bsm_id recorded accurately as Silver B (${silverB.id})`);
    check(auditRows[0].action === 'REASSIGN', 'Audit action is REASSIGN');

    console.log('\n========================================================================');
    console.log(`SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log('========================================================================\n');

    if (failed > 0) {
      process.exit(1);
    }
  } finally {
    // Clean up test records
    console.log('--- Cleaning Up Test Fixtures ---');
    if (testShopId) {
      await pool.query("DELETE FROM customer_coupons WHERE coupon_id IN (SELECT id FROM coupons WHERE retailer_id = ?)", [testShopId]);
      await pool.query("DELETE FROM coupons WHERE retailer_id = ?", [testShopId]);
      await pool.query("DELETE FROM shop_assignment_audits WHERE retailer_id = ?", [testShopId]);
      await pool.query("DELETE FROM retailers WHERE id = ?", [testShopId]);
    }
    if (testCustomerId) {
      await pool.query("DELETE FROM customers WHERE id = ?", [testCustomerId]);
    }
    console.log('  Cleaned up test shop, test coupons, test customer, and audits.\n');
    await pool.end();
  }
}

run().catch((err) => {
  console.error('\n[FATAL ERROR] Test suite failed:', err);
  process.exit(1);
});
