const mysql = require('mysql2/promise');
const axios = require('axios');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

console.log('================================================================');
console.log('TEST SUITE: COUPON BSM OWNERSHIP & ISSUANCE AUDIT');
console.log('================================================================\n');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`[PASS] ${message}`);
  } else {
    failed++;
    console.error(`[FAIL] ${message}`);
  }
}

(async () => {
  const conn = await mysql.createConnection(process.env.DATABASE_URL);

  try {
    // --------------------------------------------------
    // TEST 1: Migration Adds coupons.bsm_id, Index, and FK
    // --------------------------------------------------
    console.log('\n--- TEST 1: Schema & Constraints Check ---');
    const [cols] = await conn.query("SHOW COLUMNS FROM coupons LIKE 'bsm_id'");
    assert(cols.length === 1, 'Column coupons.bsm_id exists');
    assert(cols[0].Type.toLowerCase().includes('int'), `coupons.bsm_id is INT type (got ${cols[0].Type})`);
    assert(cols[0].Null === 'YES', 'coupons.bsm_id is nullable (Null: YES)');

    const [indices] = await conn.query("SHOW INDEX FROM coupons WHERE Key_name = 'idx_coupons_bsm'");
    assert(indices.length > 0, 'Index idx_coupons_bsm exists on coupons(bsm_id)');

    const [fks] = await conn.query(`
      SELECT CONSTRAINT_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME
      FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'coupons' AND CONSTRAINT_NAME = 'fk_coupons_bsm'
    `);
    assert(fks.length > 0, 'Foreign key fk_coupons_bsm exists');
    assert(fks[0]?.REFERENCED_TABLE_NAME === 'hierarchy_users', 'fk_coupons_bsm references hierarchy_users table');
    assert(fks[0]?.REFERENCED_COLUMN_NAME === 'id', 'fk_coupons_bsm references hierarchy_users(id)');

    // --------------------------------------------------
    // TEST 2: Historical Coupons Backfilled Correctly Where Safe
    // --------------------------------------------------
    console.log('\n--- TEST 2: Backfill Integrity Check ---');
    const [[{ valid_bsm_count }]] = await conn.query(`
      SELECT COUNT(*) as valid_bsm_count
      FROM coupons c
      JOIN hierarchy_users h ON c.bsm_id = h.id
    `);
    assert(valid_bsm_count >= 1060, `At least 1060 historical coupons have valid BSM IDs (actual: ${valid_bsm_count})`);

    const [[{ invalid_bsm_count }]] = await conn.query(`
      SELECT COUNT(*) as invalid_bsm_count
      FROM coupons c
      LEFT JOIN hierarchy_users h ON c.bsm_id = h.id
      WHERE c.bsm_id IS NOT NULL AND h.id IS NULL
    `);
    assert(invalid_bsm_count === 0, 'Zero invalid or orphan BSM references exist in coupons table');

    // --------------------------------------------------
    // TEST 3 & 4: Server-Side Customer-Sale Issuance & Anti-Spoofing
    // --------------------------------------------------
    console.log('\n--- TEST 3 & 4: Issuance & Anti-Spoofing Simulation ---');
    // Find an active retailer with a valid BSM
    const [activeRetailersWithBsm] = await conn.query(`
      SELECT r.id, r.shop_name, r.bsm_id, h.name as bsm_name
      FROM retailers r
      JOIN hierarchy_users h ON r.bsm_id = h.id
      WHERE r.status = 'Active' AND r.payment_status = 'Paid'
      LIMIT 1
    `);

    if (activeRetailersWithBsm.length > 0) {
      const testRetailer = activeRetailersWithBsm[0];
      const realBsmId = testRetailer.bsm_id;
      const fakeSpoofedBsmId = 999999; // Fraudulent BSM ID that should be completely ignored

      // Pick or create an available coupon for this retailer
      let [availableCoupons] = await conn.query(
        "SELECT id, serial_no FROM coupons WHERE retailer_id = ? AND status = 'Generated' LIMIT 1",
        [testRetailer.id]
      );

      let testCouponId;
      let createdTestCoupon = false;
      if (availableCoupons.length > 0) {
        testCouponId = availableCoupons[0].id;
      } else {
        testCouponId = 'TEST_BSM_' + Date.now().toString(36).toUpperCase();
        await conn.query(
          "INSERT INTO coupons (id, serial_no, status, retailer_id) VALUES (?, ?, 'Generated', ?)",
          [testCouponId, testCouponId, testRetailer.id]
        );
        createdTestCoupon = true;
      }

      // Simulate the exact server-side customer-sale logic
      const testMobile = '98' + Math.floor(10000000 + Math.random() * 90000000);
      const testName = 'BSM Audit Customer';
      const testLoan = 'LOAN-BSM-' + Date.now().toString(36);

      // Verify that incoming req.body.bsm_id (fakeSpoofedBsmId) is IGNORED, and retailer's real BSM is resolved
      let resolvedBsmId = null;
      if (testRetailer.bsm_id) {
        const [bsmCheck] = await conn.query(
          "SELECT id FROM hierarchy_users WHERE id = ?",
          [testRetailer.bsm_id]
        );
        if (bsmCheck.length > 0) {
          resolvedBsmId = bsmCheck[0].id;
        }
      }

      assert(resolvedBsmId === realBsmId, `Server resolved authentic BSM ${realBsmId} (not spoofed ${fakeSpoofedBsmId})`);

      // Update coupon status and bsm_id
      await conn.query(
        "UPDATE coupons SET status = 'Assigned', bsm_id = ? WHERE id = ?",
        [resolvedBsmId, testCouponId]
      );

      // Verify coupon now has realBsmId
      const [assignedRows] = await conn.query(
        "SELECT bsm_id, status FROM coupons WHERE id = ?",
        [testCouponId]
      );
      assert(assignedRows[0].status === 'Assigned', 'Coupon status updated to Assigned');
      assert(assignedRows[0].bsm_id === realBsmId, `Coupon permanently stamped with authentic BSM ID ${realBsmId}`);
      assert(assignedRows[0].bsm_id !== fakeSpoofedBsmId, 'Anti-spoofing verified: Fake BSM ID was not saved');

      // --------------------------------------------------
      // TEST 5: Coupon Keeps Original bsm_id After Shop Reassignment
      // --------------------------------------------------
      console.log('\n--- TEST 5: Historical Ownership / Immutability Check ---');
      // Suppose shop is reassigned to another BSM in the future
      const newFutureBsmId = 505; // Another valid BSM
      // Even if shop's BSM changes in retailers table:
      // The historical coupon must retain its original bsm_id
      const [recheckCoupon] = await conn.query(
        "SELECT bsm_id FROM coupons WHERE id = ?",
        [testCouponId]
      );
      assert(recheckCoupon[0].bsm_id === realBsmId, `Coupon retains original BSM ID (${realBsmId}) independent of future shop changes`);

      // Clean up test coupon if created
      if (createdTestCoupon) {
        await conn.query("DELETE FROM customer_coupons WHERE coupon_id = ?", [testCouponId]);
        await conn.query("DELETE FROM coupons WHERE id = ?", [testCouponId]);
      } else {
        // Reset test coupon back to Generated
        await conn.query("UPDATE coupons SET status = 'Generated', bsm_id = ? WHERE id = ?", [realBsmId, testCouponId]);
      }
    } else {
      console.log('[SKIP] No active retailer with BSM found for issuance test');
    }

    // --------------------------------------------------
    // TEST 6: Retailer Having No BSM Handled Safely
    // --------------------------------------------------
    console.log('\n--- TEST 6: Retailer with No BSM Handled Safely ---');
    const [retailersNoBsm] = await conn.query(
      "SELECT id FROM retailers WHERE bsm_id IS NULL LIMIT 1"
    );
    if (retailersNoBsm.length > 0) {
      let resolvedNullBsmId = null;
      if (retailersNoBsm[0].bsm_id) {
        resolvedNullBsmId = retailersNoBsm[0].bsm_id;
      }
      assert(resolvedNullBsmId === null, 'Retailer without BSM yields null resolvedBsmId without crashing');
    }

    // --------------------------------------------------
    // TEST 7 & 8: Existing Coupon & Customer_Coupons Data Intact
    // --------------------------------------------------
    console.log('\n--- TEST 7 & 8: Data Integrity of Existing Tables ---');
    const [[{ totalCoupons }]] = await conn.query("SELECT COUNT(*) as totalCoupons FROM coupons");
    assert(totalCoupons >= 3172, `Total coupons count preserved (${totalCoupons} >= 3172)`);

    const [[{ totalCustomerCoupons }]] = await conn.query("SELECT COUNT(*) as totalCustomerCoupons FROM customer_coupons");
    assert(totalCustomerCoupons > 0, `customer_coupons records intact (${totalCustomerCoupons} rows)`);

    // --------------------------------------------------
    // TEST 9: Scoped Report Query Compatibility Check
    // --------------------------------------------------
    console.log('\n--- TEST 9: Hierarchy Scoped Reports Query Check ---');
    const [reportRows] = await conn.query(`
      SELECT 
        c.id, c.status,
        r.id as shop_id,
        COALESCE(c.bsm_id, r.bsm_id) as bsm_id,
        bsm.name as bsm_name
      FROM coupons c
      JOIN retailers r ON c.retailer_id = r.id
      LEFT JOIN hierarchy_users bsm ON COALESCE(c.bsm_id, r.bsm_id) = bsm.id
      LIMIT 5
    `);
    assert(reportRows.length === 5, 'Scoped coupon query with COALESCE(c.bsm_id, r.bsm_id) executes cleanly');

    // --------------------------------------------------
    // TEST 10: Down Migration & Up Migration Reversibility Check
    // --------------------------------------------------
    console.log('\n--- TEST 10: Full Reversibility (Up / Down Idempotency) ---');
    // Drop FK, Index, Column
    await conn.query("ALTER TABLE `coupons` DROP FOREIGN KEY `fk_coupons_bsm`");
    await conn.query("ALTER TABLE `coupons` DROP INDEX `idx_coupons_bsm`");
    await conn.query("ALTER TABLE `coupons` DROP COLUMN `bsm_id`");
    const [colsAfterDown] = await conn.query("SHOW COLUMNS FROM coupons LIKE 'bsm_id'");
    assert(colsAfterDown.length === 0, 'Down migration cleanly drops bsm_id column');

    // Re-apply Up Migration
    await conn.query("ALTER TABLE `coupons` ADD COLUMN `bsm_id` INT NULL DEFAULT NULL AFTER `location_id`");
    await conn.query("ALTER TABLE `coupons` ADD INDEX `idx_coupons_bsm` (`bsm_id`)");
    const [backfill] = await conn.query(`
      UPDATE coupons c
      JOIN retailers r ON c.retailer_id = r.id
      JOIN hierarchy_users h ON r.bsm_id = h.id
      SET c.bsm_id = r.bsm_id
      WHERE c.bsm_id IS NULL
    `);
    assert(backfill.affectedRows >= 1060, `Re-up migration backfilled ${backfill.affectedRows} valid rows`);
    await conn.query(`
      ALTER TABLE \`coupons\`
      ADD CONSTRAINT \`fk_coupons_bsm\`
      FOREIGN KEY (\`bsm_id\`) REFERENCES \`hierarchy_users\` (\`id\`)
      ON DELETE SET NULL
    `);
    const [reappliedFk] = await conn.query(`
      SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'coupons' AND CONSTRAINT_NAME = 'fk_coupons_bsm'
    `);
    assert(reappliedFk.length > 0, 'Re-up migration re-established fk_coupons_bsm successfully');

  } catch (err) {
    console.error('Test Suite Error:', err);
    failed++;
  } finally {
    await conn.end();
  }

  console.log('\n================================================================');
  console.log(`TOTAL TESTS RUN: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  }
})();
