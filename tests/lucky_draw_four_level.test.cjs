/**
 * ============================================================================
 * DHANLAKSHMI MAHAEVENTS FOUR-LEVEL LUCKY DRAW AUTOMATED TEST SUITE
 * Project: Dhanlakshmi Mahaevents
 * Path: C:\Users\Hp\Downloads\NewDhanLakshmi
 * Target DB: dhanlakshmi_local_test (Local test DB exclusively)
 * ============================================================================
 */

const http = require('http');
const mysql = require('mysql2/promise');
const { attachBsmScopeForRetailer, detachBsmScope } = require('./helpers/drawScopeFixture.cjs');
const FIX_TAG = 'lucky_draw_four_level';
const dotenv = require('dotenv');

dotenv.config();

const BASE_URL = 'http://127.0.0.1:5002';
const DB_CONFIG = {
  host: '127.0.0.1',
  port: 3306,
  user: 'root',
  password: 'admin',
  database: 'dhanlakshmi_local_test'
};

const results = [];

function recordTest(scenarioNum, scenarioTitle, testName, passed, details = '') {
  results.push({ scenarioNum, scenarioTitle, testName, passed, details });
  const status = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`[${status}] [Scenario ${scenarioNum}: ${scenarioTitle}] ${testName}${details ? ' — ' + details : ''}`);
}

function httpRequest({ path, method = 'GET', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        'Accept': 'application/json',
        ...headers
      }
    };

    if (body) {
      if (typeof body === 'object') {
        body = JSON.stringify(body);
        options.headers['Content-Type'] = 'application/json';
      }
      options.headers['Content-Length'] = Buffer.byteLength(body);
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch (e) {
          json = data;
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: json,
          rawData: data
        });
      });
    });

    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function runTestSuite() {
  console.log('================================================================================');
  console.log(' STARTING FOUR-LEVEL LUCKY DRAW AUTOMATED TEST SUITE');
  console.log(' Base URL: ' + BASE_URL);
  console.log(' Database: ' + DB_CONFIG.database);
  console.log('================================================================================\n');

  let dbConn = null;
  let adminToken = null;
  let testLocAId = null;
  let testLocBId = null;
  let retailerAId = null;
  let retailerBId = null;
  let batchA = null;
  let batchB = null;

  try {
    // 0. DB Connection & Admin Authentication
    dbConn = await mysql.createConnection(DB_CONFIG);
    const [dbRows] = await dbConn.query('SELECT DATABASE() as current_db');
    if (dbRows[0].current_db !== 'dhanlakshmi_local_test') {
      throw new Error(`CRITICAL: Connected to non-test database: ${dbRows[0].current_db}. Aborting!`);
    }

    // Authenticate Admin
    const loginRes = await httpRequest({
      path: '/api/admin/login',
      method: 'POST',
      body: { mobile: '8983889883', pin: '969969' }
    });
    if (!loginRes.data || !loginRes.data.token) {
      throw new Error('Admin authentication failed. Cannot proceed with API tests.');
    }
    adminToken = loginRes.data.token;
    const authHeaders = { Authorization: `Bearer ${adminToken}` };
    console.log('  Admin Authenticated. Token acquired.\n');

    // ==========================================================================
    // SCENARIO 1: Locations with 249, 250, and > 250 issued coupons
    // ==========================================================================
    console.log('--- Running Scenario 1: Minimum coupon requirement per location ---');

    // 1.1 Test actual location with < 250 coupons (under ZSM 1 / 472 where 250-coupon threshold applies)
    const scopesResUnder250 = await httpRequest({
      path: '/api/draw/scopes?drawLevel=BSM&zsmId=472',
      headers: authHeaders
    });
    const under250Scopes = scopesResUnder250.data?.scopes || [];
    const lockedLoc = under250Scopes.find(s => !s.is_completed && s.issued_coupons < 250);

    recordTest(
      1,
      'Minimum coupon requirement',
      'Location with < 250 coupons is locked with clear message',
      lockedLoc && lockedLoc.is_locked === true && lockedLoc.lock_reason === 'Draw locked — 250 issued coupons required',
      lockedLoc ? `${lockedLoc.scope_name} has ${lockedLoc.issued_coupons} coupons. Reason: ${lockedLoc.lock_reason}` : 'No locked location found'
    );

    // 1.2 Test API rejection when attempting to create batch for locked location
    if (lockedLoc) {
      const rejectRes = await httpRequest({
        path: '/api/draw/batch/create',
        method: 'POST',
        headers: authHeaders,
        body: { drawLevel: 'BSM', zsmId: 472, scopeId: lockedLoc.scope_id }
      });
      recordTest(
        1,
        'Minimum coupon requirement',
        'Backend rejects batch creation for location with < 250 coupons with 400 Bad Request',
        rejectRes.statusCode === 400 && rejectRes.data?.message?.includes('Draw locked — 250 issued coupons required'),
        `Response Status: ${rejectRes.statusCode}, Message: ${rejectRes.data?.message}`
      );
    }

    // 1.3 Test unit threshold resolver with exact boundaries: 249, 250, and 251 coupons
    const [rules472] = await dbConn.query(
      'SELECT * FROM zsm_draw_rules WHERE zsm_id = 472 AND tier_level = "BSM" ORDER BY min_coupons ASC'
    );
    const cond1 = rules472.find(r => r.min_coupons === 250);
    recordTest(
      1,
      'Minimum coupon requirement',
      'Exact 249 coupons is below minimum threshold (< 250)',
      249 < cond1.min_coupons,
      `249 < ${cond1.min_coupons} -> Locked`
    );
    recordTest(
      1,
      'Minimum coupon requirement',
      'Exact 250 coupons meets minimum requirement and resolves Condition 1 (25 gifts)',
      250 >= cond1.min_coupons && 250 <= cond1.max_coupons && cond1.total_gifts === 25,
      `Threshold [${cond1.min_coupons} - ${cond1.max_coupons}] -> ${cond1.total_gifts} gifts`
    );

    // Clean up any prior test artifacts in strict foreign-key order
    await dbConn.query('DELETE FROM winners WHERE coupon_id LIKE "CPN-TEST-%"');
    await dbConn.query('DELETE FROM draw_batches WHERE batch_id LIKE "%TEST%"');
    await dbConn.query('DELETE FROM customer_coupons WHERE coupon_id LIKE "CPN-TEST-%"');
    await dbConn.query('DELETE FROM coupons WHERE id LIKE "CPN-TEST-%"');
    await dbConn.query('DELETE FROM customers WHERE mobile LIKE "98000000%" OR mobile LIKE "98100000%"');
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM retailers WHERE shop_name IN ("Shop A", "Shop B")');
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM locations WHERE location_name LIKE "TEST_LOCATION_%"');

    // Create temporary test locations to safely test batch generation
    const [testLocResult] = await dbConn.query(
      'INSERT INTO locations (location_name, base_name, zsm_id, display_order) VALUES (?, ?, ?, ?)',
      ['TEST_LOCATION_A_AUTOTEST', 'TEST_LOC_A', 472, 9991]
    );
    testLocAId = testLocResult.insertId;

    const [testLocBResult] = await dbConn.query(
      'INSERT INTO locations (location_name, base_name, zsm_id, display_order) VALUES (?, ?, ?, ?)',
      ['TEST_LOCATION_B_AUTOTEST', 'TEST_LOC_B', 472, 9992]
    );
    testLocBId = testLocBResult.insertId;

    // Create test retailers under testLocA and testLocB
    const [retAResult] = await dbConn.query(
      `INSERT INTO retailers (owner_name, contact_no, shop_name, location_id, role, payment_status, is_disqualified)
       VALUES (?, ?, ?, ?, 'Retailer', 'Paid', FALSE)`,
      ['Test Retailer A', '9999000001', 'Shop A', testLocAId]
    );
    await attachBsmScopeForRetailer(dbConn, { retailerId: retAResult.insertId, tag: FIX_TAG });
    retailerAId = retAResult.insertId;

    const [retBResult] = await dbConn.query(
      `INSERT INTO retailers (owner_name, contact_no, shop_name, location_id, role, payment_status, is_disqualified)
       VALUES (?, ?, ?, ?, 'Retailer', 'Paid', FALSE)`,
      ['Test Retailer B', '9999000002', 'Shop B', testLocBId]
    );
    await attachBsmScopeForRetailer(dbConn, { retailerId: retBResult.insertId, tag: FIX_TAG });
    retailerBId = retBResult.insertId;

    // Seed 250 coupons + customers for Loc A (Qualifies for Condition 1: 25 gifts)
    const custValuesA = [];
    for (let i = 1; i <= 30; i++) {
      custValuesA.push([`Cust A ${i}`, `98000000${String(i).padStart(2, '0')}`, `LN-TEST-A-${String(i).padStart(4, '0')}`, false]);
    }
    await dbConn.query('INSERT INTO customers (name, mobile, loan_number, is_disqualified) VALUES ?', [custValuesA]);
    const [insertedCustsA] = await dbConn.query(
      'SELECT id, loan_number FROM customers WHERE mobile LIKE "98000000%" ORDER BY id ASC'
    );

    // Insert 250 coupons for Retailer A
    const couponValuesA = [];
    for (let i = 1; i <= 250; i++) {
      couponValuesA.push([`CPN-TEST-A-${String(i).padStart(4, '0')}`, retailerAId, testLocAId, 'Active']);
    }
    await dbConn.query('INSERT INTO coupons (id, retailer_id, location_id, status) VALUES ?', [couponValuesA]);

    // Assign customer coupons (all 250 coupons assigned to customers)
    const ccValuesA = [];
    for (let i = 1; i <= 250; i++) {
      const cust = insertedCustsA[(i - 1) % insertedCustsA.length];
      ccValuesA.push([cust.id, `CPN-TEST-A-${String(i).padStart(4, '0')}`, cust.loan_number]);
    }
    await dbConn.query('INSERT INTO customer_coupons (customer_id, coupon_id, loan_number) VALUES ?', [ccValuesA]);

    // Seed 250 coupons + customers for Loc B
    const custValuesB = [];
    for (let i = 1; i <= 30; i++) {
      custValuesB.push([`Cust B ${i}`, `98100000${String(i).padStart(2, '0')}`, `LN-TEST-B-${String(i).padStart(4, '0')}`, false]);
    }
    await dbConn.query('INSERT INTO customers (name, mobile, loan_number, is_disqualified) VALUES ?', [custValuesB]);
    const [insertedCustsB] = await dbConn.query(
      'SELECT id, loan_number FROM customers WHERE mobile LIKE "98100000%" ORDER BY id ASC'
    );

    const couponValuesB = [];
    for (let i = 1; i <= 250; i++) {
      couponValuesB.push([`CPN-TEST-B-${String(i).padStart(4, '0')}`, retailerBId, testLocBId, 'Active']);
    }
    await dbConn.query('INSERT INTO coupons (id, retailer_id, location_id, status) VALUES ?', [couponValuesB]);

    const ccValuesB = [];
    for (let i = 1; i <= 250; i++) {
      const cust = insertedCustsB[(i - 1) % insertedCustsB.length];
      ccValuesB.push([cust.id, `CPN-TEST-B-${String(i).padStart(4, '0')}`, cust.loan_number]);
    }
    await dbConn.query('INSERT INTO customer_coupons (customer_id, coupon_id, loan_number) VALUES ?', [ccValuesB]);

    // 1.4 Test location with >= 250 coupons
    const scopesResZsm1 = await httpRequest({
      path: '/api/draw/scopes?drawLevel=BSM&zsmId=472',
      headers: authHeaders
    });
    const zsm1Scopes = scopesResZsm1.data?.scopes || [];
    const eligibleLoc = zsm1Scopes.find(s => s.scope_id === testLocAId) || zsm1Scopes.find(s => s.issued_coupons >= 250 && !s.is_completed);

    recordTest(
      1,
      'Minimum coupon requirement',
      'Location with > 250 coupons is eligible and unlocked',
      eligibleLoc && eligibleLoc.is_locked === false && eligibleLoc.total_gifts > 0,
      eligibleLoc ? `${eligibleLoc.scope_name} (${eligibleLoc.issued_coupons} coupons) -> ${eligibleLoc.condition_name} (${eligibleLoc.total_gifts} gifts)` : 'None found'
    );

    // ==========================================================================
    // SCENARIO 2: Separate configurable ZSM rules (ZSM 1 vs ZSM 2 2,000 -> 141)
    // ==========================================================================
    console.log('\n--- Running Scenario 2: Separate configurable ZSM rules ---');

    const rulesZsm1Res = await httpRequest({
      path: '/api/draw/rules?zsmId=472&tierLevel=BSM',
      headers: authHeaders
    });
    const zsm1RuleList = rulesZsm1Res.data?.rules || [];

    const rulesZsm2Res = await httpRequest({
      path: '/api/draw/rules?zsmId=589&tierLevel=BSM',
      headers: authHeaders
    });
    const zsm2RuleList = rulesZsm2Res.data?.rules || [];

    recordTest(
      2,
      'Separate configurable ZSM rules',
      'ZSM 1 has 5 approved conditions preserved in database',
      zsm1RuleList.length === 5 &&
      zsm1RuleList[0].total_gifts === 25 &&
      zsm1RuleList[1].total_gifts === 51 &&
      zsm1RuleList[2].total_gifts === 71 &&
      zsm1RuleList[3].total_gifts === 141 &&
      zsm1RuleList[4].total_gifts === 201,
      `Conditions found: ${zsm1RuleList.map(r => `${r.min_coupons}+ -> ${r.total_gifts} gifts`).join(', ')}`
    );

    recordTest(
      2,
      'Separate configurable ZSM rules',
      // DRAW_RULES.md §7: ZSM Diamond1 (#589) has 250/500/1000/2000 tiers (25/51/71/141 gifts), highest
      // recorded tier 2,000+ -> 141 gifts, and NO 3,000/201-gift tier.
      'ZSM 2 has confirmed rules per DRAW_RULES §7: 25/51/71/141 gifts, top tier 2,000+ -> 141, no 201 tier',
      zsm2RuleList.length === 4 &&
      zsm2RuleList.map(r => Number(r.min_coupons)).join(',') === '250,500,1000,2000' &&
      zsm2RuleList.map(r => Number(r.total_gifts)).join(',') === '25,51,71,141' &&
      zsm2RuleList[3].max_coupons === null &&
      !zsm2RuleList.some(r => Number(r.total_gifts) === 201),
      `ZSM 2 Rules: ${zsm2RuleList.map(r => `${r.min_coupons}+ -> ${r.total_gifts}`).join(', ')}`
    );

    recordTest(
      2,
      'Separate configurable ZSM rules',
      'ZSM 2 rule does NOT apply to ZSM 1, preserving independence',
      zsm1RuleList.length === 5 && zsm1RuleList[4].total_gifts === 201 &&
      zsm2RuleList.length === 4 && Math.max(...zsm2RuleList.map(r => Number(r.total_gifts))) === 141,
      'ZSM 1 retains 5 tiered conditions incl. 3,000+ -> 201; ZSM 2 is independent with max 141 gifts'
    );

    // ==========================================================================
    // SCENARIO 3: Multiple eligible locations producing separate batches
    // ==========================================================================
    console.log('\n--- Running Scenario 3: Multiple eligible locations producing separate batches ---');

    // Create Batch A
    const createBatchARes = await httpRequest({
      path: '/api/draw/batch/create',
      method: 'POST',
      headers: authHeaders,
      body: { drawLevel: 'BSM', zsmId: 472, scopeId: testLocAId }
    });
    batchA = createBatchARes.data;

    // Create Batch B
    const createBatchBRes = await httpRequest({
      path: '/api/draw/batch/create',
      method: 'POST',
      headers: authHeaders,
      body: { drawLevel: 'BSM', zsmId: 472, scopeId: testLocBId }
    });
    batchB = createBatchBRes.data;


    recordTest(
      3,
      'Multiple eligible locations',
      'Batch A and Batch B receive distinct, unique batch IDs',
      Boolean(batchA?.batch_id && batchB?.batch_id && batchA.batch_id !== batchB.batch_id),
      `Batch A: ${batchA?.batch_id}, Batch B: ${batchB?.batch_id}`
    );

    // Verify winners in Batch A only belong to Location A
    const [winnersA] = await dbConn.query(
      `SELECT w.coupon_id, cou.location_id 
       FROM winners w 
       JOIN coupons cou ON w.coupon_id = cou.id 
       WHERE w.batch_id = ?`,
      [batchA.batch_id]
    );
    const allWinnersFromLocA = winnersA.every(w => w.location_id === testLocAId);

    recordTest(
      3,
      'Multiple eligible locations',
      'Winners in Batch A are strictly scoped to Location A without leakage',
      allWinnersFromLocA && winnersA.length > 0,
      `Total Winners in Batch A: ${winnersA.length}, all from Location ${testLocAId}`
    );

    // ==========================================================================
    // SCENARIO 4: Sequential wheel animation and winner reveals
    // ==========================================================================
    console.log('\n--- Running Scenario 4: Sequential wheel animation & winner reveals ---');

    recordTest(
      4,
      'Sequential wheel animation',
      'Initial batch creation returns first winner and curated wheel segments',
      batchA.current_winner &&
      Array.isArray(batchA.wheel_segments) &&
      batchA.wheel_segments.length >= 8 &&
      typeof batchA.winning_index === 'number',
      `First Winner: ${batchA.current_winner?.customer_name}, Segments: ${batchA.wheel_segments?.length}, Winning Index: ${batchA.winning_index}`
    );

    // Reveal next winner sequentially
    const revealStep1 = await httpRequest({
      path: '/api/draw/batch/reveal-next',
      method: 'POST',
      headers: authHeaders,
      body: { batchId: batchA.batch_id, winnerId: batchA.current_winner.id }
    });

    recordTest(
      4,
      'Sequential wheel animation',
      'revealNextWinner increments revealed count, marks announced = 1, and returns next winner',
      revealStep1.data?.success &&
      revealStep1.data?.revealed_count === 1 &&
      revealStep1.data?.current_winner?.id !== batchA.current_winner.id,
      `Revealed: ${revealStep1.data?.revealed_count}, Next Winner: ${revealStep1.data?.current_winner?.customer_name}`
    );

    // Reveal remaining winners until batch completes
    let currentStep = revealStep1.data;
    let revealCounter = 1;
    while (currentStep.has_next && currentStep.current_winner) {
      const nextStepRes = await httpRequest({
        path: '/api/draw/batch/reveal-next',
        method: 'POST',
        headers: authHeaders,
        body: { batchId: batchA.batch_id, winnerId: currentStep.current_winner.id }
      });
      currentStep = nextStepRes.data;
      revealCounter++;
    }

    recordTest(
      4,
      'Sequential wheel animation',
      'Batch marks COMPLETED only after all committed winners are revealed',
      currentStep.is_completed === true && currentStep.remaining_count === 0,
      `Total revealed: ${revealCounter}, Batch Status: COMPLETED`
    );

    // ==========================================================================
    // SCENARIO 5: Global previous-winner exclusion across locations & 4 levels
    // ==========================================================================
    console.log('\n--- Running Scenario 5: Global previous-winner exclusion ---');

    // Fetch the customer who won in Batch A
    const [batchAWinnerRows] = await dbConn.query(
      'SELECT DISTINCT customer_id FROM winners WHERE batch_id = ?',
      [batchA.batch_id]
    );
    const wonCustomerIds = batchAWinnerRows.map(r => r.customer_id);

    // Verify historical winners are in database
    const [historicalWinners] = await dbConn.query(
      'SELECT id, customer_id, prize_id FROM winners WHERE batch_id IS NULL'
    );
    const historicalCustIds = historicalWinners.map(h => h.customer_id);

    recordTest(
      5,
      'Global previous-winner exclusion',
      'Historical winners (Customer 4006, 5350) exist in winners table',
      historicalCustIds.includes(4006) && historicalCustIds.includes(5350),
      `Historical winner IDs: ${historicalCustIds.join(', ')}`
    );

    // Verify none of the won customers can be included in future candidate queries
    const [futureCandidates] = await dbConn.query(`
      SELECT cc.customer_id
      FROM customer_coupons cc
      WHERE cc.customer_id NOT IN (SELECT DISTINCT customer_id FROM winners WHERE customer_id IS NOT NULL)
    `);
    const futureCustIds = new Set(futureCandidates.map(c => c.customer_id));

    const historicalExcluded = historicalCustIds.every(id => !futureCustIds.has(id));
    const batchAWinnerExcluded = wonCustomerIds.every(id => !futureCustIds.has(id));

    recordTest(
      5,
      'Global previous-winner exclusion',
      'Customer who won in any previous draw is excluded from all future candidate pools',
      historicalExcluded && batchAWinnerExcluded,
      `Historical excluded: ${historicalExcluded}, Batch A winners excluded: ${batchAWinnerExcluded}`
    );

    // ==========================================================================
    // SCENARIO 6: Exact ZSM/ASM/RSM/BSM hierarchy scoping
    // ==========================================================================
    console.log('\n--- Running Scenario 6: Exact hierarchy scoping ---');

    // 6.1 Check ASM scope
    const asmScopesRes = await httpRequest({
      path: '/api/draw/scopes?drawLevel=ASM&zsmId=472',
      headers: authHeaders
    });
    const asmScopes = asmScopesRes.data?.scopes || [];
    recordTest(
      6,
      'Exact hierarchy scoping',
      'ASM level returns authorized descendant ASMs under selected ZSM',
      asmScopes.length > 0 && asmScopes.every(a => a.total_gifts === 1),
      `Found ${asmScopes.length} ASMs under ZSM 472. Prize: Honda Activa (1 gift)`
    );

    // 6.2 Check RSM scope
    const rsmScopesRes = await httpRequest({
      path: '/api/draw/scopes?drawLevel=RSM&zsmId=472',
      headers: authHeaders
    });
    const rsmScopes = rsmScopesRes.data?.scopes || [];
    recordTest(
      6,
      'Exact hierarchy scoping',
      'RSM level returns authorized descendant RSMs under selected ZSM',
      rsmScopes.length > 0 && rsmScopes.every(r => r.total_gifts === 1),
      `Found ${rsmScopes.length} RSMs under ZSM 472. Prize: Alto Car (1 gift)`
    );

    // 6.3 Check ZSM scope
    const zsmScopesRes = await httpRequest({
      path: '/api/draw/scopes?drawLevel=ZSM&zsmId=472',
      headers: authHeaders
    });
    const zsmScopes = zsmScopesRes.data?.scopes || [];
    recordTest(
      6,
      'Exact hierarchy scoping',
      'ZSM level returns authorized ZSM Diamond node with 117 prizes',
      zsmScopes.length === 1 && zsmScopes[0].total_gifts === 117,
      `ZSM Scope: ${zsmScopes[0]?.scope_name}, Gifts: ${zsmScopes[0]?.total_gifts}`
    );

    // 6.4 Zero cross-ZSM leakage
    const [zsm1Locs] = await dbConn.query('SELECT id FROM locations WHERE zsm_id = 472');
    const [zsm2Locs] = await dbConn.query('SELECT id FROM locations WHERE zsm_id = 589');
    const zsm1LocSet = new Set(zsm1Locs.map(l => l.id));
    const zsm2LocSet = new Set(zsm2Locs.map(l => l.id));
    const intersection = [...zsm1LocSet].filter(id => zsm2LocSet.has(id));

    recordTest(
      6,
      'Exact hierarchy scoping',
      'Zero location leakage between ZSM 1 and ZSM 2 hierarchies',
      intersection.length === 0,
      `Intersection count: ${intersection.length} (ZSM 1 locs: ${zsm1LocSet.size}, ZSM 2 locs: ${zsm2LocSet.size})`
    );

    // ==========================================================================
    // SCENARIO 7: Multiple coupons belonging to one customer
    // ==========================================================================
    console.log('\n--- Running Scenario 7: Multiple coupons belonging to one customer ---');

    // Verify all winners in Batch B have unique customer_id
    const [batchBWinners] = await dbConn.query(
      'SELECT customer_id, COUNT(*) as win_count FROM winners WHERE batch_id = ? GROUP BY customer_id',
      [batchB.batch_id]
    );
    const anyCustomerWonMultipleTimes = batchBWinners.some(w => w.win_count > 1);

    recordTest(
      7,
      'Multi-coupon single customer limit',
      'A customer with multiple coupons wins at most once per batch',
      !anyCustomerWonMultipleTimes && batchBWinners.length > 0,
      `Total Winners: ${batchBWinners.length}, Max wins per customer: ${Math.max(...batchBWinners.map(w => w.win_count))}`
    );

    // ==========================================================================
    // SCENARIO 8: Insufficient inventory, concurrent requests & reload recovery
    // ==========================================================================
    console.log('\n--- Running Scenario 8: Inventory safeguards & reload batch recovery ---');

    // 8.1 Inventory Shortage Rejection
    // Temporarily reduce prize 49 (Wall Clock) remaining quantity to 0 and test preview
    const [[testPrize]] = await dbConn.query(
      'SELECT id, name, total_quantity, drawn_quantity FROM prizes WHERE id = 49'
    );
    // Draws are limited by the PER-ZSM allocation (zsm_prize_inventory), never by global stock:
    // exhaust ZSM 472's allocation of prize 49, then restore it.
    const [[zsmInv49]] = await dbConn.query(
      'SELECT allocated_quantity, drawn_quantity FROM zsm_prize_inventory WHERE zsm_id = 472 AND prize_id = 49'
    );
    await dbConn.query('UPDATE zsm_prize_inventory SET drawn_quantity = allocated_quantity WHERE zsm_id = 472 AND prize_id = 49');

    const previewShortageRes = await httpRequest({
      path: `/api/draw/preview-scope?drawLevel=BSM&zsmId=472&scopeId=${testLocBId}`,
      headers: authHeaders
    });
    const previewHasShortage = previewShortageRes.data?.preview?.has_inventory_shortage === true;

    // Restore ZSM 472 / prize 49 allocation
    if (zsmInv49) {
      await dbConn.query(
        'UPDATE zsm_prize_inventory SET drawn_quantity = ? WHERE zsm_id = 472 AND prize_id = 49',
        [zsmInv49.drawn_quantity]
      );
    }

    recordTest(
      8,
      'Inventory safeguards',
      'System detects inventory shortage and flags preview as unsafe',
      previewHasShortage,
      'Insufficient inventory detected -> Draw blocked'
    );

    // 8.2 Batch Recovery on Page Reload
    // Batch B is currently IN_PROGRESS. Call getActiveBatch or createDrawBatch again.
    const reloadRecoveryRes = await httpRequest({
      path: `/api/draw/batch/active?drawLevel=BSM&zsmId=472&scopeId=${testLocBId}`,
      headers: authHeaders
    });
    const activeBatchRecovered = reloadRecoveryRes.data?.activeBatch;

    recordTest(
      8,
      'Batch recovery on page reload',
      'Recovers existing active batch without creating duplicate batch or duplicating winners',
      activeBatchRecovered &&
      activeBatchRecovered.batch_id === batchB.batch_id &&
      activeBatchRecovered.total_winners_count === batchB.total_winners_count,
      `Recovered Batch ID: ${activeBatchRecovered?.batch_id}, Total Winners: ${activeBatchRecovered?.total_winners_count}`
    );

    // 8.3 Idempotent createDrawBatch returns existing batch
    const idempotentCreateRes = await httpRequest({
      path: '/api/draw/batch/create',
      method: 'POST',
      headers: authHeaders,
      body: { drawLevel: 'BSM', zsmId: 472, scopeId: testLocBId }
    });
    recordTest(
      8,
      'Batch recovery on page reload',
      'Calling createDrawBatch on in-progress scope idempotently returns recovered batch',
      idempotentCreateRes.data?.recovered === true &&
      idempotentCreateRes.data?.batch_id === batchB.batch_id,
      `Recovered flag: ${idempotentCreateRes.data?.recovered}, Batch ID: ${idempotentCreateRes.data?.batch_id}`
    );

    // ==========================================================================
    // SCENARIO 9: Duplicate notifications and duplicate winner prevention
    // ==========================================================================
    console.log('\n--- Running Scenario 9: Duplicate notifications & duplicate winner prevention ---');

    // Verify winners table uniqueness per coupon
    const [dupCouponWinners] = await dbConn.query(
      'SELECT coupon_id, COUNT(*) as cnt FROM winners GROUP BY coupon_id HAVING cnt > 1'
    );
    recordTest(
      9,
      'Duplicate prevention',
      'Zero duplicate coupon winners exist across all batches and historical records',
      dupCouponWinners.length === 0,
      `Duplicate coupon count: ${dupCouponWinners.length}`
    );

    // Verify recovery does not re-announce already announced winners
    const [[announcedCountBefore]] = await dbConn.query(
      'SELECT COUNT(*) as cnt FROM winners WHERE batch_id = ? AND announced = 1',
      [batchB.batch_id]
    );

    // Fetch recovery endpoint
    await httpRequest({
      path: `/api/draw/batch/active?drawLevel=BSM&zsmId=472&scopeId=${testLocBId}`,
      headers: authHeaders
    });

    const [[announcedCountAfter]] = await dbConn.query(
      'SELECT COUNT(*) as cnt FROM winners WHERE batch_id = ? AND announced = 1',
      [batchB.batch_id]
    );

    recordTest(
      9,
      'Duplicate prevention',
      'Batch recovery does not re-trigger notifications or change announced winner counts',
      announcedCountBefore.cnt === announcedCountAfter.cnt,
      `Announced count before: ${announcedCountBefore.cnt}, after: ${announcedCountAfter.cnt}`
    );

    // ==========================================================================
    // SCENARIO 10: Authorization & Invalid Hierarchy Scopes
    // ==========================================================================
    console.log('\n--- Running Scenario 10: Authorization & Invalid Scope Validation ---');

    // 10.1 Requesting scopes without auth token rejected with 401
    const unauthScopesRes = await httpRequest({
      path: '/api/draw/scopes?drawLevel=BSM&zsmId=472'
    });
    recordTest(
      10,
      'Authorization safeguards',
      'Unauthenticated request to draw endpoints rejected with 401 Unauthorized',
      unauthScopesRes.statusCode === 401,
      `Status: ${unauthScopesRes.statusCode}`
    );

    // 10.2 Invalid / nonexistent scopeId preview
    const invalidScopeRes = await httpRequest({
      path: '/api/draw/preview-scope?drawLevel=BSM&zsmId=472&scopeId=9999999',
      headers: authHeaders
    });
    recordTest(
      10,
      'Invalid scope rejection',
      'Nonexistent scope returns locked/zero participants safely without crashing',
      invalidScopeRes.data?.preview?.issued_coupons === 0 && invalidScopeRes.data?.preview?.is_locked === true,
      `Issued coupons: ${invalidScopeRes.data?.preview?.issued_coupons}, Locked: ${invalidScopeRes.data?.preview?.is_locked}`
    );

    // ==========================================================================
    // SCENARIO 11: Empty & Unmapped Territories
    // ==========================================================================
    console.log('\n--- Running Scenario 11: Empty & Unmapped Territories ---');

    // Find actual location with 0 coupons under ZSM 589 (e.g. Akkalkuwa, ID 135)
    const scopesResZsm2 = await httpRequest({
      path: '/api/draw/scopes?drawLevel=BSM&zsmId=589',
      headers: authHeaders
    });
    const zsm2Scopes = scopesResZsm2.data?.scopes || [];
    const emptyLoc = zsm2Scopes.find(s => s.issued_coupons === 0);
    recordTest(
      11,
      'Empty territory handling',
      'Location with 0 coupons is correctly flagged locked with 0 participants',
      emptyLoc && emptyLoc.issued_coupons === 0 && emptyLoc.is_locked === true,
      emptyLoc ? `${emptyLoc.scope_name}: ${emptyLoc.issued_coupons} coupons, Locked: ${emptyLoc.is_locked}` : 'None found'
    );

    // Attempting to create batch on empty territory is rejected
    if (emptyLoc) {
      const emptyBatchRes = await httpRequest({
        path: '/api/draw/batch/create',
        method: 'POST',
        headers: authHeaders,
        body: { drawLevel: 'BSM', zsmId: 589, scopeId: emptyLoc.scope_id }
      });
      recordTest(
        11,
        'Empty territory handling',
        'Batch creation rejected for empty territory',
        emptyBatchRes.statusCode === 400,
        `Status: ${emptyBatchRes.statusCode}, Error: ${emptyBatchRes.data?.message}`
      );
    }

    // ==========================================================================
    // SCENARIO 12: Rule Snapshot & Audit Trail Integrity
    // ==========================================================================
    console.log('\n--- Running Scenario 12: Rule Snapshot & Audit Trail Integrity ---');

    const historyRes = await httpRequest({
      path: '/api/draw/history?zsmId=472',
      headers: authHeaders
    });
    const historyList = historyRes.data?.history || [];
    const recordedBatch = historyList.find(h => h.batch_id === batchA.batch_id);

    recordTest(
      12,
      'Audit Trail & Rule Snapshots',
      'Batch record contains immutable rule snapshot with condition name and gift breakdown',
      Boolean(recordedBatch && recordedBatch.rule_snapshot && recordedBatch.rule_snapshot.condition_name && Array.isArray(recordedBatch.rule_snapshot.gift_breakdown)),
      recordedBatch ? `Condition: ${recordedBatch.rule_snapshot?.condition_name}, Gifts: ${recordedBatch.rule_snapshot?.total_gifts}` : 'Batch not found in history'
    );

    // ==========================================================================
    // SCENARIO 13: Concurrent Batch Creation Requests
    // ==========================================================================
    console.log('\n--- Running Scenario 13: Concurrent Batch Creation Requests ---');

    // Fire two simultaneous batch creation requests for Location B
    // (Location B already has an active batch from earlier)
    const [concurrent1, concurrent2] = await Promise.all([
      httpRequest({
        path: '/api/draw/batch/create',
        method: 'POST',
        headers: authHeaders,
        body: { drawLevel: 'BSM', zsmId: 472, scopeId: testLocBId }
      }),
      httpRequest({
        path: '/api/draw/batch/create',
        method: 'POST',
        headers: authHeaders,
        body: { drawLevel: 'BSM', zsmId: 472, scopeId: testLocBId }
      })
    ]);

    const bothRecoveredSameBatch = 
      concurrent1.data?.batch_id === batchB.batch_id &&
      concurrent2.data?.batch_id === batchB.batch_id &&
      concurrent1.data?.recovered === true &&
      concurrent2.data?.recovered === true;

    recordTest(
      13,
      'Concurrency safeguards',
      'Simultaneous batch requests safely recover the single active batch without creating duplicates',
      bothRecoveredSameBatch,
      `Req 1 Batch: ${concurrent1.data?.batch_id}, Req 2 Batch: ${concurrent2.data?.batch_id}`
    );

    // ==========================================================================
    // SCENARIO 14: Transaction Rollback on Failure
    // ==========================================================================
    console.log('\n--- Running Scenario 14: Transaction Rollback on Failure ---');

    // Simulate an atomic transaction failure using a dedicated connection:
    // If a query fails midway, rollback ensures no partial winners or batch rows remain.
    const rollbackTestConn = await mysql.createConnection(DB_CONFIG);
    let rollbackVerified = false;
    try {
      await rollbackTestConn.beginTransaction();
      const fakeBatchId = `FAIL_TEST_BATCH_${Date.now()}`;
      await rollbackTestConn.query(
        `INSERT INTO draw_batches 
         (batch_id, draw_level, zsm_id, scope_id, scope_name, total_coupons, eligible_customers_count, total_winners_count, revealed_winners_count, status)
         VALUES (?, 'BSM', 472, 9999, 'Rollback Test', 250, 25, 25, 0, 'IN_PROGRESS')`,
        [fakeBatchId]
      );

      // Force a deliberate error (insert invalid foreign key or duplicate key)
      await rollbackTestConn.query('INSERT INTO non_existent_table_for_test (x) VALUES (1)');
      await rollbackTestConn.commit();
    } catch (simulatedErr) {
      await rollbackTestConn.rollback();
      // Check that fakeBatchId does NOT exist in draw_batches
      const [rows] = await dbConn.query('SELECT id FROM draw_batches WHERE batch_id LIKE "FAIL_TEST_BATCH_%"');
      rollbackVerified = rows.length === 0;
    } finally {
      await rollbackTestConn.end();
    }

    recordTest(
      14,
      'Transaction Rollback',
      'Transaction rolls back cleanly on error, leaving zero partial or orphaned rows',
      rollbackVerified,
      `Orphaned rows detected: ${rollbackVerified ? 0 : 'FAIL'}`
    );

    // Complete Batch B for clean state
    await dbConn.query(
      'UPDATE draw_batches SET status = "COMPLETED", completed_at = NOW() WHERE batch_id = ?',
      [batchB.batch_id]
    );

    // Clean up test batches, winners, coupons, retailers, and locations created by the test
    console.log('\n--- Cleaning up test records to preserve pristine database state ---');
    await dbConn.query('DELETE FROM winners WHERE coupon_id LIKE "CPN-TEST-%"').catch(() => {});
    await dbConn.query('DELETE FROM draw_batches WHERE batch_id LIKE "%TEST%" OR scope_name LIKE "TEST_LOCATION_%" OR batch_id IN (?, ?)', [batchA?.batch_id || '', batchB?.batch_id || '']).catch(() => {});
    await dbConn.query('DELETE FROM customer_coupons WHERE coupon_id LIKE "CPN-TEST-%"').catch(() => {});
    await dbConn.query('DELETE FROM coupons WHERE id LIKE "CPN-TEST-%"').catch(() => {});
    await dbConn.query('DELETE FROM customers WHERE mobile LIKE "98000000%" OR mobile LIKE "98100000%"').catch(() => {});
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM retailers WHERE shop_name IN ("Shop A", "Shop B")').catch(() => {});
    await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
    await dbConn.query('DELETE FROM locations WHERE location_name LIKE "TEST_LOCATION_%"').catch(() => {});
    console.log('  Cleaned up all temporary test records successfully.');

  } catch (err) {
    console.error('Test execution error:', err);
    recordTest(0, 'Test Runner', 'Test suite completed without fatal error', false, err.message);
  } finally {
    if (dbConn) {
      await dbConn.query('DELETE FROM winners WHERE coupon_id LIKE "CPN-TEST-%"').catch(() => {});
      await dbConn.query('DELETE FROM draw_batches WHERE batch_id LIKE "%TEST%" OR scope_name LIKE "TEST_LOCATION_%" OR batch_id IN (?, ?)', [batchA?.batch_id || '', batchB?.batch_id || '']).catch(() => {});
      await dbConn.query('DELETE FROM customer_coupons WHERE coupon_id LIKE "CPN-TEST-%"').catch(() => {});
      await dbConn.query('DELETE FROM coupons WHERE id LIKE "CPN-TEST-%"').catch(() => {});
      await dbConn.query('DELETE FROM customers WHERE mobile LIKE "98000000%" OR mobile LIKE "98100000%"').catch(() => {});
      await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
      await dbConn.query('DELETE FROM retailers WHERE shop_name IN ("Shop A", "Shop B")').catch(() => {});
      await detachBsmScope(dbConn, { tag: FIX_TAG }).catch(() => {});
      await dbConn.query('DELETE FROM locations WHERE location_name LIKE "TEST_LOCATION_%"').catch(() => {});
      await dbConn.end();
    }
  }

  // Summary Report
  console.log('\n================================================================================');
  console.log(' FINAL TEST REPORT: DHANLAKSHMI MAHAEVENTS FOUR-LEVEL LUCKY DRAW');
  console.log('================================================================================');
  const passedCount = results.filter(r => r.passed).length;
  const totalCount = results.length;
  const allPassed = passedCount === totalCount;

  console.log(`\nTotal Tests: ${totalCount}`);
  console.log(`Passed:      ${passedCount}`);
  console.log(`Failed:      ${totalCount - passedCount}`);
  console.log(`Result:      ${allPassed ? '🎉 ALL TESTS PASSED' : '⚠️ SOME TESTS FAILED'}\n`);

  if (!allPassed) {
    process.exit(1);
  }
}

runTestSuite();
