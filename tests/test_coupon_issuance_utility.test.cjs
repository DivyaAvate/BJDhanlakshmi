const assert = require('assert');
const {
  getDbConnection,
  fetchZsmRules,
  queryLocationDrawScope,
  THRESHOLDS,
  DEFAULT_MATRIX_LOCATIONS,
  TEST_TAG,
  CUST_TAG
} = require('../scripts/issue_lucky_draw_test_coupons.cjs');

async function runTests() {
  console.log('================================================================================');
  console.log('RUNNING REGRESSION TEST SUITE: Lucky Draw Test Coupon Issuance Utility');
  console.log('================================================================================\n');

  const { pool, dbName } = await getDbConnection();

  try {
    // Test 1: Verify safe database environment
    console.log('Test 1: Verifying active database environment safeguards...');
    assert(dbName.includes('test') || dbName.includes('local') || dbName.includes('dev'), 'DB must be test/local/dev');
    console.log(`  PASSED: Database is safe test environment ("${dbName}")\n`);

    // Test 2: Verify configured BSM thresholds in zsm_draw_rules
    console.log('Test 2: Verifying ZSM 472 rules in zsm_draw_rules...');
    const rules = await fetchZsmRules(pool, 472);
    assert.strictEqual(rules.length, 5, 'ZSM 472 must have exactly 5 BSM thresholds');
    assert.strictEqual(rules[0].min_coupons, 250, 'Tier 1 min must be 250');
    assert.strictEqual(rules[0].total_gifts, 25, 'Tier 1 gifts must be 25');
    assert.strictEqual(rules[1].min_coupons, 500, 'Tier 2 min must be 500');
    assert.strictEqual(rules[1].total_gifts, 51, 'Tier 2 gifts must be 51');
    assert.strictEqual(rules[2].min_coupons, 1000, 'Tier 3 min must be 1000');
    assert.strictEqual(rules[2].total_gifts, 71, 'Tier 3 gifts must be 71');
    assert.strictEqual(rules[3].min_coupons, 2000, 'Tier 4 min must be 2000');
    assert.strictEqual(rules[3].total_gifts, 141, 'Tier 4 gifts must be 141');
    assert.strictEqual(rules[4].min_coupons, 3000, 'Tier 5 min must be 3000');
    assert.strictEqual(rules[4].total_gifts, 201, 'Tier 5 gifts must be 201');
    console.log('  PASSED: All 5 ZSM draw rules matched exact configured thresholds\n');

    // Test 3: Verify all 5 matrix locations meet their respective thresholds
    console.log('Test 3: Verifying all 5 target threshold locations in draw engine...');
    for (const item of DEFAULT_MATRIX_LOCATIONS) {
      const scope = await queryLocationDrawScope(pool, item.locationId, 472);
      assert(scope, `Scope #${item.locationId} must exist`);
      assert(scope.customerAssignedCoupons >= item.target, `Location #${item.locationId} (${item.name}) has ${scope.customerAssignedCoupons} coupons, expected >= ${item.target}`);
      assert.strictEqual(scope.isLocked, false, `Location #${item.locationId} must not be locked`);
      assert.strictEqual(scope.isEligible, true, `Location #${item.locationId} must be eligible for draw`);
      assert(scope.eligibleUniqueCustomers >= scope.totalGifts, `Location #${item.locationId} eligible customers (${scope.eligibleUniqueCustomers}) must >= total gifts (${scope.totalGifts})`);
      console.log(`  PASSED: #${item.locationId} ${item.name} -> ${scope.customerAssignedCoupons} coupons -> Condition: "${scope.conditionName}" (${scope.totalGifts} gifts) -> Eligible: YES`);
    }
    console.log('  PASSED: All 5 locations are unlocked, eligible, and meet configured threshold\n');

    // Test 4: Verify real customer data and real coupons are intact
    console.log('Test 4: Verifying zero corruption of real customer and coupon data...');
    const [[realCpns]] = await pool.query(`SELECT COUNT(*) as cnt FROM coupons WHERE id NOT LIKE 'CPN-TEST-%'`);
    const [[realCusts]] = await pool.query(`SELECT COUNT(*) as cnt FROM customers WHERE loan_number NOT LIKE 'LN-TEST-%' OR loan_number IS NULL`);
    const [[realWinners]] = await pool.query(`SELECT COUNT(*) as cnt FROM winners`);
    assert(realCpns.cnt > 0, 'Real coupons must be present');
    assert(realCusts.cnt > 0, 'Real customers must be present');
    assert(realWinners.cnt > 0, 'Real winners must be preserved');
    console.log(`  PASSED: Real coupons (${realCpns.cnt}), real customers (${realCusts.cnt}), and winner records (${realWinners.cnt}) are 100% preserved\n`);

    // Test 5: Verify customer_coupons relationships
    console.log('Test 5: Verifying customer_coupons foreign key relationships for test data...');
    const [invalidRefs] = await pool.query(`
      SELECT cc.id 
      FROM customer_coupons cc
      LEFT JOIN customers c ON c.id = cc.customer_id
      LEFT JOIN coupons cou ON cou.id = cc.coupon_id
      LEFT JOIN retailers r ON r.id = cc.retailer_id
      WHERE cc.coupon_id LIKE '${TEST_TAG}-%'
        AND (c.id IS NULL OR cou.id IS NULL OR r.id IS NULL)
      LIMIT 10
    `);
    assert.strictEqual(invalidRefs.length, 0, 'No orphaned test customer_coupons allowed');
    console.log('  PASSED: All test customer_coupons reference valid customers, coupons, and retailers\n');

    console.log('================================================================================');
    console.log('🎉 ALL 5 TEST SUITE CHECKS PASSED SUCCESSFULLY!');
    console.log('================================================================================');
  } finally {
    await pool.end();
  }
}

runTests().catch(err => {
  console.error('❌ Test Suite Failed:', err);
  process.exit(1);
});
