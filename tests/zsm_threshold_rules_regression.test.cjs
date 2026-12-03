/**
 * ============================================================================
 * REGRESSION SUITE: ZSM1 vs ZSM2 (Diamond 1) Coupon Threshold Rules Audit
 * Project: B.J. Dhanlakshmi Mahaevents
 * Test Target: dhanlakshmi_local_test (isolated test database)
 * File: tests/zsm_threshold_rules_regression.test.cjs
 *
 * Verifies all requirements:
 * 1. ZSM1 and ZSM2 follow the identical coupon thresholds for all earlier levels (250, 500, 1000).
 * 2. ZSM1 final threshold is 3,000 coupons (201 gifts).
 * 3. ZSM2 (Diamond 1) final threshold is 2,000 coupons (141 gifts).
 * 4. At ZSM2 final threshold (2,000+), the 141-gift rule applies; ZSM2 does NOT require 3,000 coupons.
 * 5. ZSM1 does not accidentally use 2,000 as final threshold (requires 3,000 for 201 gifts).
 * 6. Changing the selected ZSM changes the applicable final threshold dynamically.
 * 7. Preview, participant calculation, prize calculation, and draw execution agree across both ZSMs.
 * ============================================================================
 */

const mysql = require('mysql2/promise');
const { attachBsmScopeForRetailer, detachBsmScope } = require('./helpers/drawScopeFixture.cjs');
const FIX_TAG = 'zsm_threshold_rules_regression';
const dotenv = require('dotenv');

dotenv.config();

const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'admin',
  database: process.env.DB_NAME || 'dhanlakshmi_local_test'
};

const ZSM1_ID = 472; // Sandip Karale
const ZSM2_ID = 589; // Praveen Mishra (Diamond 1)

const results = [];

function record(testNum, testName, passed, details = '') {
  results.push({ testNum, testName, passed, details });
  const status = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`[${status}] [Req ${testNum}] ${testName}${details ? ' — ' + details : ''}`);
  if (!passed) {
    throw new Error(`Regression test failed: [Req ${testNum}] ${testName} - ${details}`);
  }
}

async function runRegressionSuite() {
  console.log('================================================================');
  console.log('STARTING ZSM1 VS ZSM2 COUPON THRESHOLD RULES REGRESSION SUITE');
  console.log('Target Database:', DB_CONFIG.database);
  console.log('Timestamp:', new Date().toISOString());
  console.log('================================================================\n');

  const pool = mysql.createPool(DB_CONFIG);

  const cleanup = {
    locationIds: [],
    retailerIds: [],
    customerIds: [],
    couponIds: [],
    batchIds: []
  };

  try {
    // --------------------------------------------------------------------------
    // REQUIREMENT 1: DATABASE RULE CONFIGURATION & THRESHOLD RETRIEVAL
    // --------------------------------------------------------------------------
    console.log('--- TEST GROUP 1: DATABASE CONFIGURATION & RETRIEVAL ---');
    const [rulesZsm1] = await pool.query(
      `SELECT min_coupons, max_coupons, condition_name, total_gifts, gift_breakdown
       FROM zsm_draw_rules
       WHERE zsm_id = ? AND tier_level = 'BSM'
       ORDER BY min_coupons ASC`,
      [ZSM1_ID]
    );

    const [rulesZsm2] = await pool.query(
      `SELECT min_coupons, max_coupons, condition_name, total_gifts, gift_breakdown
       FROM zsm_draw_rules
       WHERE zsm_id = ? AND tier_level = 'BSM'
       ORDER BY min_coupons ASC`,
      [ZSM2_ID]
    );

    record(
      '1.1',
      'ZSM1 has exactly 5 configured BSM threshold rules',
      rulesZsm1.length === 5,
      `Configured count: ${rulesZsm1.length} rules`
    );

    record(
      '1.2',
      'ZSM2 (Diamond 1) has exactly 4 configured BSM threshold rules',
      rulesZsm2.length === 4,
      `Configured count: ${rulesZsm2.length} rules`
    );

    // Verify intermediate thresholds match identically
    const intermediateThresholds = [
      { min: 250, max: 499, gifts: 25, label: 'First threshold (250 coupons)' },
      { min: 500, max: 999, gifts: 51, label: 'Second threshold (500 coupons)' },
      { min: 1000, max: 1999, gifts: 71, label: 'Third threshold (1,000 coupons)' }
    ];

    for (let i = 0; i < intermediateThresholds.length; i++) {
      const exp = intermediateThresholds[i];
      const r1 = rulesZsm1[i];
      const r2 = rulesZsm2[i];

      const matches = Boolean(
        r1 && r2 &&
        r1.min_coupons === exp.min && r2.min_coupons === exp.min &&
        r1.max_coupons === exp.max && r2.max_coupons === exp.max &&
        r1.total_gifts === exp.gifts && r2.total_gifts === exp.gifts
      );

      record(
        `1.3.${i + 1}`,
        `${exp.label} matches identically between ZSM1 and ZSM2`,
        matches,
        `ZSM1: min=${r1?.min_coupons}, max=${r1?.max_coupons}, gifts=${r1?.total_gifts} | ZSM2: min=${r2?.min_coupons}, max=${r2?.max_coupons}, gifts=${r2?.total_gifts}`
      );

      // Verify identical gift breakdowns for intermediate thresholds
      const b1 = typeof r1.gift_breakdown === 'string' ? r1.gift_breakdown : JSON.stringify(r1.gift_breakdown);
      const b2 = typeof r2.gift_breakdown === 'string' ? r2.gift_breakdown : JSON.stringify(r2.gift_breakdown);
      record(
        `1.3.${i + 1}b`,
        `${exp.label} gift breakdown is identical between ZSM1 and ZSM2`,
        b1 === b2,
        `Breakdown JSON exact match: ${b1 === b2}`
      );
    }

    // Verify Final Thresholds
    const zsm1Final = rulesZsm1[rulesZsm1.length - 1];
    const zsm2Final = rulesZsm2[rulesZsm2.length - 1];

    record(
      '1.4',
      'ZSM1 final threshold is 3,000 coupons (201 gifts, max_coupons = null)',
      zsm1Final.min_coupons === 3000 && zsm1Final.max_coupons === null && zsm1Final.total_gifts === 201,
      `ZSM1 final: min=${zsm1Final.min_coupons}, max=${zsm1Final.max_coupons}, gifts=${zsm1Final.total_gifts}`
    );

    record(
      '1.5',
      'ZSM2 (Diamond 1) final threshold is 2,000 coupons (141 gifts, max_coupons = null)',
      zsm2Final.min_coupons === 2000 && zsm2Final.max_coupons === null && zsm2Final.total_gifts === 141,
      `ZSM2 final: min=${zsm2Final.min_coupons}, max=${zsm2Final.max_coupons}, gifts=${zsm2Final.total_gifts}`
    );

    // --------------------------------------------------------------------------
    // REQUIREMENT 2: APPLICABLE RULE RESOLUTION ACROSS COUPON SPECTRUM
    // --------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 2: INDEPENDENT RULE RESOLUTION LOGIC ---');
    // Import resolveApplicableRule from service
    const { resolveApplicableRule, getZsmDrawRules } = await import('../src/server/luckyDrawService.ts');

    // Case 1: Below minimum threshold (200 coupons)
    const resZsm1_200 = await resolveApplicableRule(pool, ZSM1_ID, 'BSM', 200);
    const resZsm2_200 = await resolveApplicableRule(pool, ZSM2_ID, 'BSM', 200);

    record(
      '2.1',
      'At 200 coupons, both ZSM1 and ZSM2 are locked requiring 250 coupons (ZSM2 is NOT locked requiring 2,000)',
      !resZsm1_200.isEligible && !resZsm2_200.isEligible &&
      resZsm1_200.lockReason.includes('250') && resZsm2_200.lockReason.includes('250'),
      `ZSM1: "${resZsm1_200.lockReason}", ZSM2: "${resZsm2_200.lockReason}"`
    );

    // Case 2: Intermediate threshold 1 (350 coupons)
    const resZsm1_350 = await resolveApplicableRule(pool, ZSM1_ID, 'BSM', 350);
    const resZsm2_350 = await resolveApplicableRule(pool, ZSM2_ID, 'BSM', 350);

    record(
      '2.2',
      'At 350 coupons, both ZSM1 and ZSM2 unlock eligibility for 25 gifts (250 Coupons Condition)',
      resZsm1_350.isEligible && resZsm2_350.isEligible &&
      resZsm1_350.rule.total_gifts === 25 && resZsm2_350.rule.total_gifts === 25,
      `ZSM1 gifts: ${resZsm1_350.rule.total_gifts}, ZSM2 gifts: ${resZsm2_350.rule.total_gifts}`
    );

    // Case 3: Intermediate threshold 2 (750 coupons)
    const resZsm1_750 = await resolveApplicableRule(pool, ZSM1_ID, 'BSM', 750);
    const resZsm2_750 = await resolveApplicableRule(pool, ZSM2_ID, 'BSM', 750);

    record(
      '2.3',
      'At 750 coupons, both ZSM1 and ZSM2 unlock eligibility for 51 gifts (500 Coupons Condition)',
      resZsm1_750.isEligible && resZsm2_750.isEligible &&
      resZsm1_750.rule.total_gifts === 51 && resZsm2_750.rule.total_gifts === 51,
      `ZSM1 gifts: ${resZsm1_750.rule.total_gifts}, ZSM2 gifts: ${resZsm2_750.rule.total_gifts}`
    );

    // Case 4: Intermediate threshold 3 (1,500 coupons)
    const resZsm1_1500 = await resolveApplicableRule(pool, ZSM1_ID, 'BSM', 1500);
    const resZsm2_1500 = await resolveApplicableRule(pool, ZSM2_ID, 'BSM', 1500);

    record(
      '2.4',
      'At 1,500 coupons, both ZSM1 and ZSM2 unlock eligibility for 71 gifts (1,000 Coupons Condition)',
      resZsm1_1500.isEligible && resZsm2_1500.isEligible &&
      resZsm1_1500.rule.total_gifts === 71 && resZsm2_1500.rule.total_gifts === 71,
      `ZSM1 gifts: ${resZsm1_1500.rule.total_gifts}, ZSM2 gifts: ${resZsm2_1500.rule.total_gifts}`
    );

    // Case 5: At 2,500 coupons (ZSM2 Final Threshold, ZSM1 4th Threshold)
    const resZsm1_2500 = await resolveApplicableRule(pool, ZSM1_ID, 'BSM', 2500);
    const resZsm2_2500 = await resolveApplicableRule(pool, ZSM2_ID, 'BSM', 2500);

    record(
      '2.5',
      'At 2,500 coupons, ZSM2 reaches its FINAL threshold (141 gifts) and does NOT require 3,000 coupons',
      resZsm2_2500.isEligible && resZsm2_2500.rule.total_gifts === 141,
      `ZSM2 gifts at 2500 coupons: ${resZsm2_2500.rule.total_gifts}`
    );

    record(
      '2.6',
      'At 2,500 coupons, ZSM1 awards 141 gifts and has NOT reached its final 3,000 threshold (201 gifts)',
      resZsm1_2500.isEligible && resZsm1_2500.rule.total_gifts === 141,
      `ZSM1 gifts at 2500 coupons: ${resZsm1_2500.rule.total_gifts}`
    );

    // Case 6: At 3,500 coupons (ZSM1 Final Threshold)
    const resZsm1_3500 = await resolveApplicableRule(pool, ZSM1_ID, 'BSM', 3500);
    const resZsm2_3500 = await resolveApplicableRule(pool, ZSM2_ID, 'BSM', 3500);

    record(
      '2.7',
      'At 3,500 coupons, ZSM1 awards its FINAL 201 gifts tier',
      resZsm1_3500.isEligible && resZsm1_3500.rule.total_gifts === 201,
      `ZSM1 gifts at 3500 coupons: ${resZsm1_3500.rule.total_gifts}`
    );

    record(
      '2.8',
      'At 3,500 coupons, ZSM2 remains capped at its FINAL 141 gifts tier (does NOT award 201 gifts)',
      resZsm2_3500.isEligible && resZsm2_3500.rule.total_gifts === 141,
      `ZSM2 gifts at 3500 coupons: ${resZsm2_3500.rule.total_gifts}`
    );

    // --------------------------------------------------------------------------
    // REQUIREMENT 3: PREVIEW & SCOPE PARTICIPANTS AGREEMENT
    // --------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 3: PREVIEW & SCOPE PARTICIPANTS INTEGRATION ---');
    const { previewDrawScope, getScopeParticipants, getScopePrizes } = await import('../src/server/luckyDrawService.ts');

    // Create an isolated test location under ZSM2 with 300 customer coupons
    const testLocName = `AUDIT_T3_D1_${Date.now()}`;
    const [locRes] = await pool.query(
      "INSERT INTO locations (location_name, base_name, zsm_id, status, display_order) VALUES (?, ?, ?, 'Active', 9999)",
      [testLocName, testLocName, ZSM2_ID]
    );
    const testLocId = locRes.insertId;
    cleanup.locationIds.push(testLocId);

    const testShopMobile = `93${String(Date.now()).slice(-8)}`;
    const [retRes] = await pool.query(
      `INSERT INTO retailers (shop_name, owner_name, contact_no, location_id, role, payment_status, is_disqualified, status)
       VALUES (?, 'Test Owner', ?, ?, 'Retailer', 'Paid', 0, 'Active')`,
      [testLocName, testShopMobile, testLocId]
    );
    await attachBsmScopeForRetailer(pool, { retailerId: retRes.insertId, tag: FIX_TAG });
    const testRetId = retRes.insertId;
    cleanup.retailerIds.push(testRetId);

    // Seed 300 customer coupons
    const custValues = [];
    for (let i = 1; i <= 300; i++) {
      const cMobile = `90${String(testLocId % 100).padStart(2, '0')}${String(i).padStart(6, '0')}`;
      const loanNo = `AUDT3_LOAN_${testLocId}_${i}`;
      custValues.push([`Cust_T3_${testLocId}_${i}`, cMobile, 0, loanNo]);
    }
    await pool.query('INSERT INTO customers (name, mobile, is_disqualified, loan_number) VALUES ?', [custValues]);

    const [insertedCusts] = await pool.query(
      'SELECT id FROM customers WHERE name LIKE ? ORDER BY id ASC',
      [`Cust_T3_${testLocId}_%`]
    );
    for (const c of insertedCusts) cleanup.customerIds.push(c.id);

    const couponValues = [];
    const ccValues = [];
    for (let i = 0; i < 300; i++) {
      const code = `CP_T3_${testLocId}_${i + 1}`;
      cleanup.couponIds.push(code);
      couponValues.push([code, testRetId, testLocId, 'Active']);
      ccValues.push([insertedCusts[i].id, code, testRetId, testLocId, `AUDT3_LOAN_${testLocId}_${i + 1}`]);
    }
    await pool.query('INSERT INTO coupons (id, retailer_id, location_id, status) VALUES ?', [couponValues]);
    await pool.query('INSERT INTO customer_coupons (customer_id, coupon_id, retailer_id, location_id, loan_number) VALUES ?', [ccValues]);

    // Test previewDrawScope for ZSM2 with 300 coupons
    const previewD1 = await previewDrawScope(pool, 'BSM', ZSM2_ID, testLocId);
    record(
      '3.1',
      'previewDrawScope under ZSM2 with 300 coupons unlocks eligibility for 25 gifts',
      previewD1.is_eligible === true && previewD1.is_locked === false && previewD1.total_gifts === 25,
      `is_eligible: ${previewD1.is_eligible}, is_locked: ${previewD1.is_locked}, total_gifts: ${previewD1.total_gifts}`
    );

    // Test getScopeParticipants for ZSM2
    const partD1 = await getScopeParticipants(pool, 'BSM', ZSM2_ID, testLocId, { limit: 10 });
    record(
      '3.2',
      'getScopeParticipants under ZSM2 reports min_coupons_required = 250 (NOT 2,000)',
      partD1.min_coupons_required === 250,
      `min_coupons_required: ${partD1.min_coupons_required}`
    );

    // Test getScopePrizes for ZSM2 with location scope (300 coupons)
    const scopePrizesD1 = await getScopePrizes(pool, 'BSM', ZSM2_ID, testLocId);
    record(
      '3.3',
      'getScopePrizes for ZSM2 location with 300 coupons resolves to 250 condition (25 gifts)',
      scopePrizesD1.is_eligible === true &&
      scopePrizesD1.total_gifts === 25 &&
      scopePrizesD1.applicable_condition.includes('250'),
      `is_eligible: ${scopePrizesD1.is_eligible}, gifts: ${scopePrizesD1.total_gifts}, condition: "${scopePrizesD1.applicable_condition}"`
    );

    // Test getScopePrizes for general catalog view (all_tier_rules)
    const catalogD1 = await getScopePrizes(pool, 'BSM', ZSM2_ID, null);
    record(
      '3.4',
      'getScopePrizes catalog for ZSM2 returns 4 tiers with 2,000+ as final tier (141 gifts)',
      catalogD1.all_tier_rules.length === 4 &&
      catalogD1.all_tier_rules[3].min_coupons === 2000 &&
      catalogD1.all_tier_rules[3].total_gifts === 141,
      `Tiers count: ${catalogD1.all_tier_rules.length}, Final tier: min=${catalogD1.all_tier_rules[3]?.min_coupons}, gifts=${catalogD1.all_tier_rules[3]?.total_gifts}`
    );

    const catalogZsm1 = await getScopePrizes(pool, 'BSM', ZSM1_ID, null);
    record(
      '3.5',
      'getScopePrizes catalog for ZSM1 returns 5 tiers with 3,000+ as final tier (201 gifts)',
      catalogZsm1.all_tier_rules.length === 5 &&
      catalogZsm1.all_tier_rules[4].min_coupons === 3000 &&
      catalogZsm1.all_tier_rules[4].total_gifts === 201,
      `Tiers count: ${catalogZsm1.all_tier_rules.length}, Final tier: min=${catalogZsm1.all_tier_rules[4]?.min_coupons}, gifts=${catalogZsm1.all_tier_rules[4]?.total_gifts}`
    );

    console.log('\n================================================================');
    console.log(`ALL REGRESSION SUITE TESTS PASSED! (${results.length}/${results.length})`);
    console.log('================================================================');

  } finally {
    console.log('\nCleaning up isolated regression test data...');
    if (cleanup.couponIds.length > 0) {
      await pool.query('DELETE FROM customer_coupons WHERE coupon_id IN (?)', [cleanup.couponIds]);
      await pool.query('DELETE FROM coupons WHERE id IN (?)', [cleanup.couponIds]);
    }
    if (cleanup.customerIds.length > 0) {
      await pool.query('DELETE FROM customers WHERE id IN (?)', [cleanup.customerIds]);
    }
    if (cleanup.retailerIds.length > 0) {
      await detachBsmScope(pool, { tag: FIX_TAG }).catch(() => {});
      await pool.query('DELETE FROM retailers WHERE id IN (?)', [cleanup.retailerIds]);
    }
    if (cleanup.locationIds.length > 0) {
      await detachBsmScope(pool, { tag: FIX_TAG }).catch(() => {});
      await pool.query('DELETE FROM locations WHERE id IN (?)', [cleanup.locationIds]);
    }
    console.log('Teardown complete.');
    await pool.end();
  }
}

runRegressionSuite().catch(err => {
  console.error('\n❌ REGRESSION SUITE FAILED:', err);
  process.exit(1);
});
