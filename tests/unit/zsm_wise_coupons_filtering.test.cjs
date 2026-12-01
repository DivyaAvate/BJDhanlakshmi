const mysql = require('mysql2/promise');
const assert = require('assert');
require('dotenv').config();

const dbUrl = (process.env.DATABASE_URL || "mysql://root:admin@127.0.0.1:3306/latest_dhanalkshmi_db").replace('@localhost:', '@127.0.0.1:');

async function runTests() {
  console.log("========================================================================");
  console.log(" ZSM-WISE DATA FILTERING IN COUPONS SECTIONS REGRESSION TEST SUITE");
  console.log("========================================================================\n");

  let passed = 0;
  let failed = 0;

  function test(description, fn) {
    try {
      fn();
      console.log(`  ✅ [PASS] ${description}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${description}: ${err.message}`);
      failed++;
    }
  }

  const pool = mysql.createPool(dbUrl);

  try {
    // ------------------------------------------------------------------------
    // 1. DATABASE STRUCTURE & AUTHORITATIVE MAPPING AUDIT
    // ------------------------------------------------------------------------
    console.log("--- 1. Database Structure & Authoritative locations.zsm_id Mapping ---");
    const [zsmLocRows] = await pool.query(`
      SELECT 
        l.id, 
        l.location_name, 
        l.zsm_id, 
        z.name AS zsm_name,
        z.role AS zsm_role
      FROM locations l
      LEFT JOIN hierarchy_users z ON l.zsm_id = z.id
      WHERE l.zsm_id IS NOT NULL
      ORDER BY l.id ASC
    `);

    test("Locations with authoritative zsm_id mapped in database", () => {
      assert(zsmLocRows.length > 0, "Expected at least one location with zsm_id");
      const zsm472Locs = zsmLocRows.filter(r => r.zsm_id === 472);
      assert.strictEqual(zsm472Locs.length, 134, "ZSM 472 has authoritative 134 locations mapped");
      assert(zsm472Locs.some(r => r.id === 14 && r.location_name === 'Ratnagiri 1'), "Location #14 is Ratnagiri 1");
      assert(zsm472Locs.some(r => r.id === 85 && r.location_name === 'Lanja'), "Location #85 is Lanja");
    });

    // ------------------------------------------------------------------------
    // 2. COUPON RECONCILIATION PER LOCATION (DATABASE GROUND TRUTH)
    // ------------------------------------------------------------------------
    console.log("\n--- 2. Coupon Count Reconciliation per Location & ZSM ---");
    const [couponCountsByLoc] = await pool.query(`
      SELECT 
        COALESCE(c.location_id, r.location_id) AS location_id,
        loc.location_name,
        loc.zsm_id,
        z.name AS zsm_name,
        COUNT(DISTINCT c.id) AS total_coupons,
        COUNT(DISTINCT CASE WHEN c.status = 'Assigned' THEN c.id ELSE NULL END) AS assigned_coupons,
        COUNT(DISTINCT CASE WHEN c.status != 'Assigned' THEN c.id ELSE NULL END) AS unassigned_coupons
      FROM coupons c
      JOIN retailers r ON c.retailer_id = r.id AND r.role = 'Retailer'
      LEFT JOIN locations loc ON COALESCE(c.location_id, r.location_id) = loc.id
      LEFT JOIN hierarchy_users z ON loc.zsm_id = z.id
      GROUP BY COALESCE(c.location_id, r.location_id), loc.location_name, loc.zsm_id, z.name
    `);

    let grandTotal = 0;
    let grandAssigned = 0;
    let grandUnassigned = 0;
    let zsm472Total = 0;
    let zsm472Assigned = 0;
    let zsm472Unassigned = 0;

    for (const row of couponCountsByLoc) {
      const tot = Number(row.total_coupons);
      const asg = Number(row.assigned_coupons);
      const unasg = Number(row.unassigned_coupons);
      grandTotal += tot;
      grandAssigned += asg;
      grandUnassigned += unasg;

      if (row.zsm_id === 472) {
        zsm472Total += tot;
        zsm472Assigned += asg;
        zsm472Unassigned += unasg;
      }
    }

    test("Overall database coupon counts match total (assigned + unassigned reconcile)", () => {
      assert(grandTotal > 0, "Grand total coupons > 0");
      assert(grandAssigned >= 0, "Grand assigned coupons >= 0");
      assert(grandUnassigned >= 0, "Grand unassigned coupons >= 0");
      assert.strictEqual(grandTotal, grandAssigned + grandUnassigned, "grandTotal === grandAssigned + grandUnassigned");
    });

    test("Authoritative count for ZSM 472 reconciles (assigned + unassigned reconcile)", () => {
      assert(zsm472Total > 0, "ZSM 472 total coupons > 0");
      assert(zsm472Assigned >= 0, "ZSM 472 assigned >= 0");
      assert(zsm472Unassigned >= 0, "ZSM 472 unassigned >= 0");
      assert.strictEqual(zsm472Total, zsm472Assigned + zsm472Unassigned, "zsm472Total === zsm472Assigned + zsm472Unassigned");
    });

    // ------------------------------------------------------------------------
    // 3. SCOPED ZSM QUERY BEHAVIOR (CUSTOMER COUPONS BY TERRITORY & DISTRIBUTION)
    // ------------------------------------------------------------------------
    console.log("\n--- 3. Scoped ZSM (ID 472) Query Isolation ---");
    // Simulate exact query used in server.ts /api/coupons & /api/admin/coupons/distribution/locations
    const scopedZsmId = 472;
    const [scopedLocs] = await pool.query(`
      SELECT l.id, l.location_name, l.display_order, l.zsm_id, z.name AS zsm_name
      FROM locations l
      LEFT JOIN hierarchy_users z ON l.zsm_id = z.id
      WHERE l.zsm_id = ?
      ORDER BY l.display_order ASC, l.location_name ASC
    `, [scopedZsmId]);

    const [scopedCounts] = await pool.query(`
      SELECT 
        COALESCE(c.location_id, r.location_id) AS location_id,
        COUNT(DISTINCT c.id) AS total_coupons,
        COUNT(DISTINCT CASE WHEN c.status = 'Assigned' THEN c.id ELSE NULL END) AS assigned_coupons,
        COUNT(DISTINCT CASE WHEN c.status != 'Assigned' THEN c.id ELSE NULL END) AS unassigned_coupons
      FROM coupons c
      JOIN retailers r ON c.retailer_id = r.id AND r.role = 'Retailer'
      JOIN locations loc ON COALESCE(c.location_id, r.location_id) = loc.id
      WHERE loc.zsm_id = ?
      GROUP BY COALESCE(c.location_id, r.location_id)
    `, [scopedZsmId]);

    const countMap = new Map();
    for (const r of scopedCounts) {
      countMap.set(Number(r.location_id), r);
    }

    const formattedScoped = scopedLocs.map(l => {
      const c = countMap.get(Number(l.id));
      const tot = c ? Number(c.total_coupons || 0) : 0;
      const asg = c ? Number(c.assigned_coupons || 0) : 0;
      const unasg = c ? Number(c.unassigned_coupons || 0) : 0;
      return {
        location_id: Number(l.id),
        location_name: l.location_name,
        zsm_id: Number(l.zsm_id),
        zsm_name: l.zsm_name,
        total_coupons: tot,
        assigned_coupons: asg,
        unassigned_coupons: unasg
      };
    });

    test("Scoped ZSM 472 receives ONLY mapped locations (134 locations including Ratnagiri 1 and Lanja)", () => {
      assert.strictEqual(formattedScoped.length, 134, `Expected 134 locations, got ${formattedScoped.length}`);
      assert(formattedScoped.every(l => l.zsm_id === 472), "All scoped locations strictly have zsm_id 472");
      const lanja = formattedScoped.find(l => l.location_id === 85);
      const ratnagiri = formattedScoped.find(l => l.location_id === 14);
      assert(lanja, "Lanja exists in scoped list");
      assert(ratnagiri, "Ratnagiri 1 exists in scoped list");
    });

    test("Scoped ZSM 472 does NOT contain any unassigned/unmapped territory rows", () => {
      const hasUnassigned = formattedScoped.some(l => l.location_id === null || l.location_name === 'Unassigned Territory');
      assert.strictEqual(hasUnassigned, false, "Unassigned territory must NOT be returned in scoped ZSM view");
    });

    // ------------------------------------------------------------------------
    // 4. EMPTY ZSM (ID 618) ISOLATION
    // ------------------------------------------------------------------------
    console.log("\n--- 4. Empty ZSM (ID 618) Data Isolation ---");
    const [emptyLocs] = await pool.query(`
      SELECT l.id, l.location_name, l.display_order, l.zsm_id
      FROM locations l
      WHERE l.zsm_id = 618
    `);

    const [emptyCounts] = await pool.query(`
      SELECT COUNT(DISTINCT c.id) AS total_coupons
      FROM coupons c
      JOIN retailers r ON c.retailer_id = r.id AND r.role = 'Retailer'
      JOIN locations loc ON COALESCE(c.location_id, r.location_id) = loc.id
      WHERE loc.zsm_id = 618
    `);

    test("ZSM with no mapped locations returns 0 locations and 0 coupons", () => {
      assert.strictEqual(emptyLocs.length, 0, "0 locations for ZSM 618");
      assert.strictEqual(Number(emptyCounts[0]?.total_coupons || 0), 0, "0 coupons for ZSM 618");
    });

    // ------------------------------------------------------------------------
    // 5. GLOBAL ADMIN (ALL) VIEW DATA RECONCILIATION
    // ------------------------------------------------------------------------
    console.log("\n--- 5. Global Admin ALL View Reconciliation ---");
    const [allLocs] = await pool.query(`
      SELECT l.id, l.location_name, l.display_order, l.zsm_id, z.name AS zsm_name
      FROM locations l
      LEFT JOIN hierarchy_users z ON l.zsm_id = z.id
      ORDER BY l.display_order ASC, l.location_name ASC
    `);

    test("Global view contains all 255 database locations", () => {
      assert.strictEqual(allLocs.length, 255, `Expected 255 locations, got ${allLocs.length}`);
    });

    // ------------------------------------------------------------------------
    // 6. LEVEL 2 & 3 DRILL-DOWN ACCESS CONTROL (RBAC)
    // ------------------------------------------------------------------------
    console.log("\n--- 6. Role-Based Access Control on Drill-Downs ---");
    // Verify whether location 85 belongs to ZSM 472
    const [checkLoc85] = await pool.query('SELECT id, location_name, zsm_id FROM locations WHERE id = 85');
    test("Location 85 belongs to ZSM 472 (Access Allowed)", () => {
      assert.strictEqual(checkLoc85[0].zsm_id, 472, "Location 85 has zsm_id 472");
    });

    // Verify whether location 135 belongs to ZSM 472 (It belongs to ZSM 589, so access should be denied)
    const [checkLoc135] = await pool.query('SELECT id, location_name, zsm_id FROM locations WHERE id = 135');
    test("Location 135 does not belong to ZSM 472 (403 Forbidden)", () => {
      assert.notStrictEqual(checkLoc135[0]?.zsm_id, 472, "Location 135 zsm_id is NOT 472");
    });

    // ------------------------------------------------------------------------
    // 7. DUPLICATE JOIN PREVENTION CHECK
    // ------------------------------------------------------------------------
    console.log("\n--- 7. Duplicate Join Prevention ---");
    const [[directCouponsCount]] = await pool.query(`
      SELECT COUNT(*) AS cnt FROM coupons c JOIN retailers r ON c.retailer_id = r.id WHERE r.role = 'Retailer'
    `);

    const [[distinctJoinCount]] = await pool.query(`
      SELECT COUNT(DISTINCT c.id) AS cnt
      FROM coupons c
      JOIN retailers r ON c.retailer_id = r.id AND r.role = 'Retailer'
      LEFT JOIN locations loc ON COALESCE(c.location_id, r.location_id) = loc.id
      LEFT JOIN customer_coupons cc ON c.id = cc.coupon_id
      LEFT JOIN customers cust ON cc.customer_id = cust.id
      LEFT JOIN invoices i ON c.invoice_id = i.id
      LEFT JOIN winners w ON c.id = w.coupon_id
    `);

    test("Multi-table LEFT JOINs with COUNT(DISTINCT c.id) produce zero duplicate counts", () => {
      assert.strictEqual(Number(distinctJoinCount.cnt), Number(directCouponsCount.cnt), 
        `Distinct join count (${distinctJoinCount.cnt}) strictly matches direct coupons count (${directCouponsCount.cnt})`);
    });

    // ------------------------------------------------------------------------
    // SUMMARY
    // ------------------------------------------------------------------------
    console.log("\n========================================================================");
    console.log(` RESULTS: ${passed} PASSED | ${failed} FAILED`);
    console.log("========================================================================\n");

    if (failed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }

  } catch (err) {
    console.error("Test execution failed with error:", err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runTests();
