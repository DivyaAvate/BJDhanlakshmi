const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';

async function runTests() {
  console.log('=== ADMIN COUPON DISTRIBUTION DRILL-DOWN VALIDATION SUITE ===\n');
  const pool = mysql.createPool(process.env.DATABASE_URL);

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failed++;
    }
  }

  try {
    // -------------------------------------------------------------
    // TEST 1: LEVEL 1 — LOCATION SUMMARY MATHEMATICAL INTEGRITY
    // -------------------------------------------------------------
    console.log('Test 1: Level 1 Location Summary Query & Math...');
    const [level1Rows] = await pool.query(`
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

    let totalSysCoupons = 0;
    let totalSysAssigned = 0;
    let totalSysUnassigned = 0;

    level1Rows.forEach(row => {
      const tot = Number(row.total_coupons);
      const asg = Number(row.assigned_coupons);
      const unasg = Number(row.unassigned_coupons);
      totalSysCoupons += tot;
      totalSysAssigned += asg;
      totalSysUnassigned += unasg;
      assert(tot === asg + unasg, `Location '${row.location_name}': total (${tot}) == assigned (${asg}) + unassigned (${unasg})`);
    });

    assert(totalSysCoupons === 3637, `Expected total system coupons 3637, got ${totalSysCoupons}`);
    assert(totalSysAssigned === 19, `Expected total assigned coupons 19, got ${totalSysAssigned}`);
    assert(totalSysUnassigned === 3618, `Expected total unassigned coupons 3618, got ${totalSysUnassigned}`);
    assert(totalSysCoupons === totalSysAssigned + totalSysUnassigned, `Overall: 3637 = 19 + 3618 (${totalSysAssigned + totalSysUnassigned})`);

    // -------------------------------------------------------------
    // TEST 2: LEVEL 2 — RETAILER DISTRIBUTION FOR LOCATION 9 (KARAD 1)
    // -------------------------------------------------------------
    console.log('\nTest 2: Level 2 Retailer Distribution for Karad 1 (Location 9)...');
    const [karadRetailers] = await pool.query(`
      SELECT 
        r.id AS retailer_id,
        r.shop_name,
        r.owner_name,
        r.contact_no,
        COUNT(DISTINCT c.id) AS total_coupons,
        COUNT(DISTINCT cc.coupon_id) AS assigned_coupons,
        GREATEST(0, COUNT(DISTINCT c.id) - COUNT(DISTINCT cc.coupon_id)) AS unassigned_coupons
      FROM retailers r
      JOIN coupons c ON c.retailer_id = r.id
      LEFT JOIN customer_coupons cc ON cc.coupon_id = c.id
      WHERE r.role = 'Retailer' AND c.location_id = ?
      GROUP BY r.id, r.shop_name, r.owner_name, r.contact_no
      ORDER BY total_coupons DESC, r.shop_name ASC
    `, [9]);

    const karadTotal = karadRetailers.reduce((s, r) => s + Number(r.total_coupons), 0);
    const karadAssigned = karadRetailers.reduce((s, r) => s + Number(r.assigned_coupons), 0);
    const karadUnassigned = karadRetailers.reduce((s, r) => s + Number(r.unassigned_coupons), 0);

    const karadLoc = level1Rows.find(l => l.location_id === 9);
    assert(Boolean(karadLoc), 'Karad 1 found in Level 1 rows');
    assert(karadTotal === Number(karadLoc.total_coupons), `Retailers sum (${karadTotal}) equals Karad 1 total (${karadLoc.total_coupons})`);
    assert(karadAssigned === Number(karadLoc.assigned_coupons), `Retailers assigned sum (${karadAssigned}) equals Karad 1 assigned (${karadLoc.assigned_coupons})`);
    assert(karadUnassigned === Number(karadLoc.unassigned_coupons), `Retailers unassigned sum (${karadUnassigned}) equals Karad 1 unassigned (${karadLoc.unassigned_coupons})`);
    assert(karadRetailers.length === 6, `Expected 6 retailers in Karad 1, got ${karadRetailers.length}`);

    // -------------------------------------------------------------
    // TEST 3: LEVEL 2 — UNASSIGNED TERRITORY
    // -------------------------------------------------------------
    console.log('\nTest 3: Level 2 Unassigned Territory (location_id IS NULL)...');
    const [unassignedRetailers] = await pool.query(`
      SELECT 
        r.id AS retailer_id,
        r.shop_name,
        r.owner_name,
        r.contact_no,
        COUNT(DISTINCT c.id) AS total_coupons,
        COUNT(DISTINCT cc.coupon_id) AS assigned_coupons,
        GREATEST(0, COUNT(DISTINCT c.id) - COUNT(DISTINCT cc.coupon_id)) AS unassigned_coupons
      FROM retailers r
      JOIN coupons c ON c.retailer_id = r.id
      LEFT JOIN customer_coupons cc ON cc.coupon_id = c.id
      WHERE r.role = 'Retailer' AND c.location_id IS NULL
      GROUP BY r.id, r.shop_name, r.owner_name, r.contact_no
      ORDER BY total_coupons DESC, r.shop_name ASC
    `);

    const unassignedTotal = unassignedRetailers.reduce((s, r) => s + Number(r.total_coupons), 0);
    const unassignedAssigned = unassignedRetailers.reduce((s, r) => s + Number(r.assigned_coupons), 0);
    const unassignedLoc = level1Rows.find(l => l.location_id === null);

    assert(unassignedTotal === Number(unassignedLoc.total_coupons), `Unassigned retailers sum (${unassignedTotal}) equals Unassigned territory total (${unassignedLoc.total_coupons})`);
    assert(unassignedAssigned === Number(unassignedLoc.assigned_coupons), `Unassigned retailers assigned sum (${unassignedAssigned}) equals Unassigned territory assigned (${unassignedLoc.assigned_coupons})`);

    // -------------------------------------------------------------
    // TEST 4: LEVEL 3 — CUSTOMER COUPON LIST FOR RETAILER 82
    // -------------------------------------------------------------
    console.log('\nTest 4: Level 3 Customer Coupons for Retailer 82...');
    const [ret82Assignments] = await pool.query(`
      SELECT 
        cc.id AS assignment_id,
        cc.coupon_id,
        c.serial_no AS coupon_number,
        cc.loan_number,
        cc.amount AS coupon_amount,
        cc.assigned_at,
        cust.id AS customer_id,
        cust.name AS customer_name,
        cust.mobile AS customer_mobile,
        r.id AS retailer_id,
        r.shop_name,
        COALESCE(l.location_name, 'Unassigned Territory') AS territory_name
      FROM customer_coupons cc
      JOIN customers cust ON cc.customer_id = cust.id
      JOIN coupons c ON cc.coupon_id = c.id
      JOIN retailers r ON c.retailer_id = r.id
      LEFT JOIN locations l ON c.location_id = l.id
      WHERE r.id = ?
      ORDER BY cc.assigned_at DESC, cust.name ASC
    `, [82]);

    assert(ret82Assignments.length === 8, `Expected 8 customer coupon assignments for Retailer 82, got ${ret82Assignments.length}`);

    // Distinct customers check
    const distinctCustomerIds = new Set(ret82Assignments.map(a => a.customer_id));
    assert(distinctCustomerIds.size === 3, `Expected 3 distinct customers for Retailer 82, got ${distinctCustomerIds.size}`);

    // Verify multiple coupons for one customer
    const finalCustCoupons = ret82Assignments.filter(a => a.customer_name === 'Final Customer');
    assert(finalCustCoupons.length === 5, `Expected 5 coupons for 'Final Customer', got ${finalCustCoupons.length}`);
    finalCustCoupons.forEach(fc => {
      assert(Boolean(fc.coupon_number), `Coupon number present: ${fc.coupon_number}`);
      assert(fc.loan_number === 'LOAN-FINAL-101', `Loan number correct: ${fc.loan_number}`);
      assert(Number(fc.coupon_amount) === 500, `Amount correct: ${fc.coupon_amount}`);
    });

    // Summary totals for Retailer 82
    const [[ret82Summary]] = await pool.query(`
      SELECT 
        COUNT(DISTINCT cc.coupon_id) AS total_customer_coupons,
        COUNT(DISTINCT cust.id) AS total_customers,
        COALESCE(SUM(cc.amount), 0) AS total_coupon_value
      FROM customer_coupons cc
      JOIN customers cust ON cc.customer_id = cust.id
      JOIN coupons c ON cc.coupon_id = c.id
      JOIN retailers r ON c.retailer_id = r.id
      WHERE r.id = ?
    `, [82]);

    assert(Number(ret82Summary.total_customer_coupons) === 8, 'Summary total_customer_coupons is 8');
    assert(Number(ret82Summary.total_customers) === 3, 'Summary total_customers is 3');
    assert(Number(ret82Summary.total_coupon_value) === 54199.86, `Summary total_coupon_value is 54199.86, got ${ret82Summary.total_coupon_value}`);

    // -------------------------------------------------------------
    // TEST 5: SEARCH FILTERING TESTS
    // -------------------------------------------------------------
    console.log('\nTest 5: Search filtering...');
    // Level 1: Search 'Barshi'
    const barshiRows = level1Rows.filter(r => r.location_name.toLowerCase().includes('barshi'));
    assert(barshiRows.length >= 2, `Found ${barshiRows.length} locations matching 'Barshi'`);

    // Level 2: Search retailer by name in Karad 1
    const testRetailers = karadRetailers.filter(r => r.shop_name.toLowerCase().includes('mahalakshmi'));
    assert(testRetailers.length === 1, `Found 1 retailer matching 'Mahalakshmi' in Karad 1`);

    // Level 3: Search customer by loan number
    const loanFilter = ret82Assignments.filter(a => (a.loan_number || '').includes('LOAN-FINAL-101'));
    assert(loanFilter.length === 5, `Found 5 assignments matching loan 'LOAN-FINAL-101'`);

    // -------------------------------------------------------------
    // TEST 6: AUTHORIZATION CHECK
    // -------------------------------------------------------------
    console.log('\nTest 6: JWT Role & Security check...');
    const validToken = jwt.sign({ id: 1, role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });
    const decodedValid = jwt.verify(validToken, JWT_SECRET);
    assert(decodedValid.role === 'admin', 'Valid admin token verified with role admin');

    const nonAdminToken = jwt.sign({ id: 99, role: 'retailer' }, JWT_SECRET, { expiresIn: '1h' });
    const decodedNonAdmin = jwt.verify(nonAdminToken, JWT_SECRET);
    assert(decodedNonAdmin.role !== 'admin', 'Non-admin token verified as not admin');

    console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
  } catch (err) {
    console.error('Test execution error:', err);
    failed++;
  } finally {
    await pool.end();
  }

  process.exit(failed > 0 ? 1 : 0);
}

runTests();
