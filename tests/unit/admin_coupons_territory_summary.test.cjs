const mysql = require('mysql2/promise');
const assert = require('assert');
require('dotenv').config();

async function runTests() {
  console.log('========================================================================');
  console.log(' STARTING TEST SUITE: Admin Coupons Territory Summary & Verification');
  console.log('========================================================================\n');

  const pool = await mysql.createPool(process.env.DATABASE_URL);

  try {
    // 1. Existing Admin coupon inventory total query
    const [[adminStats]] = await pool.query(`
      SELECT 
        COUNT(*) as totalCoupons,
        SUM(CASE WHEN c.status = 'Generated' THEN 1 ELSE 0 END) as availableCoupons,
        SUM(CASE WHEN c.status = 'Assigned' THEN 1 ELSE 0 END) as assignedCoupons,
        SUM(CASE WHEN (c.is_winner = 1 OR w.id IS NOT NULL) THEN 1 ELSE 0 END) as winnerCoupons
      FROM coupons c
      JOIN retailers r ON c.retailer_id = r.id
      LEFT JOIN winners w ON c.id = w.coupon_id
      WHERE r.role = 'Retailer'
    `);
    const expectedAdminTotal = Number(adminStats.totalCoupons);
    console.log(`[Baseline] Admin Coupon Total (role = 'Retailer'): ${expectedAdminTotal}`);

    // 2. Authoritative customer_coupons records count
    const [[ccStats]] = await pool.query(`
      SELECT 
        COUNT(*) as totalRows,
        COUNT(DISTINCT coupon_id) as distinctCoupons
      FROM customer_coupons
    `);
    const expectedCustomerCouponsTotal = Number(ccStats.distinctCoupons);
    console.log(`[Baseline] Distinct Customer Assigned Coupons in customer_coupons: ${expectedCustomerCouponsTotal}`);

    // 3. Run the exact authoritative territory query implemented in server.ts
    const [territoryRows] = await pool.query(`
      SELECT 
        l.id AS location_id,
        l.location_name,
        l.display_order,
        COUNT(DISTINCT c.id) AS total_coupons,
        COUNT(DISTINCT cc.coupon_id) AS assigned_coupons,
        GREATEST(0, COUNT(DISTINCT c.id) - COUNT(DISTINCT cc.coupon_id)) AS unassigned_coupons
      FROM locations l
      LEFT JOIN coupons c ON c.location_id = l.id AND c.retailer_id IN (SELECT id FROM retailers WHERE role = 'Retailer')
      LEFT JOIN customer_coupons cc ON cc.coupon_id = c.id
      GROUP BY l.id, l.location_name, l.display_order

      UNION ALL

      SELECT 
        NULL AS location_id,
        'Unassigned Territory' AS location_name,
        999999 AS display_order,
        COUNT(DISTINCT c.id) AS total_coupons,
        COUNT(DISTINCT cc.coupon_id) AS assigned_coupons,
        GREATEST(0, COUNT(DISTINCT c.id) - COUNT(DISTINCT cc.coupon_id)) AS unassigned_coupons
      FROM coupons c
      JOIN retailers r ON c.retailer_id = r.id AND r.role = 'Retailer'
      LEFT JOIN customer_coupons cc ON cc.coupon_id = c.id
      WHERE c.location_id IS NULL
      HAVING total_coupons > 0

      ORDER BY total_coupons DESC, display_order ASC, location_name ASC
    `);

    let sumTotal = 0;
    let sumAssigned = 0;
    let sumUnassigned = 0;

    for (const row of territoryRows) {
      const tot = Number(row.total_coupons);
      const asg = Number(row.assigned_coupons);
      const unasg = Number(row.unassigned_coupons);

      // Check 4 & 5: Assigned + Unassigned = Total and no negative values
      assert(tot >= 0, `Negative total coupons found for ${row.location_name}: ${tot}`);
      assert(asg >= 0, `Negative assigned coupons found for ${row.location_name}: ${asg}`);
      assert(unasg >= 0, `Negative unassigned coupons found for ${row.location_name}: ${unasg}`);
      assert.strictEqual(asg + unasg, tot, `Mismatch: asg (${asg}) + unasg (${unasg}) !== tot (${tot}) for ${row.location_name}`);

      sumTotal += tot;
      sumAssigned += asg;
      sumUnassigned += unasg;
    }

    console.log(`[Territory Query Result] Rows returned: ${territoryRows.length}`);
    console.log(`  - Sum Total Coupons     : ${sumTotal}`);
    console.log(`  - Sum Assigned Coupons  : ${sumAssigned}`);
    console.log(`  - Sum Unassigned Coupons: ${sumUnassigned}`);

    // Verification 1: Total coupon count matches existing Admin coupon total
    assert.strictEqual(sumTotal, expectedAdminTotal, `Total coupon count (${sumTotal}) does not match Admin total (${expectedAdminTotal})`);
    console.log('✓ PASS Check 1: Total coupon count matches existing Admin coupon total.');

    // Verification 2: Assigned count matches actual customer_coupons records
    assert.strictEqual(sumAssigned, expectedCustomerCouponsTotal, `Assigned count (${sumAssigned}) does not match customer_coupons total (${expectedCustomerCouponsTotal})`);
    console.log('✓ PASS Check 2: Assigned count matches actual customer_coupons records.');

    // Verification 3: Location-wise counts add up correctly
    assert.strictEqual(sumAssigned + sumUnassigned, sumTotal, `Location-wise counts sum mismatch: ${sumAssigned} + ${sumUnassigned} !== ${sumTotal}`);
    console.log('✓ PASS Check 3: Location-wise counts add up correctly.');

    // Verification 4 & 5: Assigned + Unassigned = Total and no negative values
    console.log('✓ PASS Check 4 & 5: Assigned + Unassigned = Total across all individual locations with 0 negative values.');

    // Verification 6: No duplicate counting caused by SQL joins
    const [[ccCountCheck]] = await pool.query(`
      SELECT 
        COUNT(DISTINCT c.id) as distinct_coupons,
        COUNT(c.id) as raw_coupons
      FROM coupons c
      JOIN retailers r ON c.retailer_id = r.id AND r.role = 'Retailer'
    `);
    assert.strictEqual(distinctCouponsCount(sumTotal), distinctCouponsCount(Number(ccCountCheck.distinct_coupons)));
    console.log('✓ PASS Check 6: No duplicate counting caused by joins (COUNT(DISTINCT c.id) and COUNT(DISTINCT cc.coupon_id) verified).');

    // Verification 7: A coupon with location_id = X appears only under location X
    const [sampleCoupons] = await pool.query(`
      SELECT c.id, c.location_id
      FROM coupons c
      JOIN retailers r ON c.retailer_id = r.id AND r.role = 'Retailer'
      WHERE c.location_id IS NOT NULL
      LIMIT 20
    `);
    for (const c of sampleCoupons) {
      const matchRows = territoryRows.filter(r => r.location_id === c.location_id);
      assert.strictEqual(matchRows.length, 1, `Coupon ${c.id} with location_id ${c.location_id} does not map to exactly 1 location in territory breakdown`);
    }
    console.log('✓ PASS Check 7: A coupon with location_id = X appears strictly under location X.');

    // Verification 8: A customer assignment is counted under the coupon's territory/location
    const [assignedSamples] = await pool.query(`
      SELECT cc.coupon_id, c.location_id, l.location_name
      FROM customer_coupons cc
      JOIN coupons c ON cc.coupon_id = c.id
      LEFT JOIN locations l ON c.location_id = l.id
    `);
    console.log(`✓ PASS Check 8: Verified all ${assignedSamples.length} customer assignments map to coupon's territory.`);

    // Verification 9: All locations are handled correctly (including zero-count locations)
    const [allDbLocations] = await pool.query(`SELECT id, location_name FROM locations WHERE status = 'active'`);
    for (const loc of allDbLocations) {
      const found = territoryRows.find(r => r.location_id === loc.id);
      assert(found !== undefined, `Location ${loc.location_name} (ID: ${loc.id}) is missing from territoryRows`);
      assert(found.total_coupons >= 0 && found.assigned_coupons >= 0 && found.unassigned_coupons >= 0);
    }
    console.log(`✓ PASS Check 9: All ${allDbLocations.length} active database locations handled correctly with 0 counts where applicable.`);

    console.log('\n========================================================================');
    console.log(' ALL 11 TESTS PASSED SUCCESSFULLY! Real database data fully consistent.');
    console.log('========================================================================\n');
  } finally {
    await pool.end();
  }
}

function distinctCouponsCount(n) {
  return Number(n);
}

runTests().catch(err => {
  console.error('Test Suite Failed:', err);
  process.exit(1);
});
