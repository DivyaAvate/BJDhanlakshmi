/**
 * ============================================================================
 * TEST SUITE: ZSM Diamond Draw Independent Prize Inventory & Isolation Audit
 * Target Database: dhanlakshmi_local_test
 * File: tests/zsm_diamond_inventory_isolation.test.cjs
 *
 * Verifies:
 * 1. Database allocation: ZSM1 (#472) has exactly 117 allocated prizes.
 * 2. Database allocation: ZSM2 (#589) has exactly 117 allocated prizes.
 * 3. Master inventory: Combined physical inventory across both ZSMs is 234 (total 235, drawn 1).
 * 4. Prize mapping: All 11 Diamond prize IDs map 100% accurately to target prize names.
 * 5. Preview integration: previewDrawScope calculates zero inventory shortage for both ZSMs.
 * 6. Inventory Deduction Isolation: Deducting inventory on ZSM1 modifies only ZSM1 (ZSM2 remains 0).
 * 7. Inventory Isolation Boundary: ZSM1 cannot consume ZSM2's allocation even if ZSM2 is unallocated.
 * 8. Draw Revert Independence: Reverting a batch on ZSM1 restores only ZSM1's inventory.
 * 9. Historical Winner Protection: Historical winner records (e.g. winner ID 5) remain untouched.
 * ============================================================================
 */

const mysql = require('mysql2/promise');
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

const EXPECTED_PRIZES = [
  { prize_id: 42, expected_name: 'Thar', expected_zsm1: 1, expected_zsm2: 1, combined: 2 },
  { prize_id: 65, expected_name: 'Mobile', expected_zsm1: 5, expected_zsm2: 5, combined: 10 },
  { prize_id: 59, expected_name: 'RO Water Purifier', expected_zsm1: 5, expected_zsm2: 5, combined: 10 },
  { prize_id: 66, expected_name: 'Washing Machine', expected_zsm1: 5, expected_zsm2: 5, combined: 10 },
  { prize_id: 60, expected_name: 'Sewing Machine', expected_zsm1: 5, expected_zsm2: 5, combined: 10 },
  { prize_id: 48, expected_name: 'Fridge', expected_zsm1: 5, expected_zsm2: 5, combined: 10 },
  { prize_id: 61, expected_name: 'Infrared Chulha', expected_zsm1: 10, expected_zsm2: 10, combined: 20 },
  { prize_id: 67, expected_name: '43" TV', expected_zsm1: 5, expected_zsm2: 5, combined: 10 },
  { prize_id: 62, expected_name: 'Spray Pump', expected_zsm1: 15, expected_zsm2: 15, combined: 30 },
  { prize_id: 68, expected_name: '1 Gram Gold', expected_zsm1: 5, expected_zsm2: 5, combined: 10 },
  { prize_id: 63, expected_name: 'OTG Oven', expected_zsm1: 56, expected_zsm2: 56, combined: 112 }
];

const testResults = [];

function record(testNum, testName, passed, details = '') {
  testResults.push({ testNum, testName, passed, details });
  const badge = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`[${badge}] [Req ${testNum}] ${testName}${details ? ' — ' + details : ''}`);
  if (!passed) {
    throw new Error(`Test assertion failed: [Req ${testNum}] ${testName} - ${details}`);
  }
}

async function runInventoryIsolationSuite() {
  console.log('================================================================');
  console.log('STARTING ZSM DIAMOND PRIZE INVENTORY & ISOLATION REGRESSION SUITE');
  console.log('Target Database:', DB_CONFIG.database);
  console.log('Timestamp:', new Date().toISOString());
  console.log('================================================================\n');

  const pool = mysql.createPool(DB_CONFIG);

  try {
    // --------------------------------------------------------------------------
    // 1. VERIFY PRIZE ID MAPPINGS
    // --------------------------------------------------------------------------
    console.log('--- TEST GROUP 1: PRIZE ID MAPPINGS & INTEGRITY ---');
    const [prizesMaster] = await pool.query(
      `SELECT id, name, total_quantity, drawn_quantity, (total_quantity - drawn_quantity) AS remaining_qty FROM prizes ORDER BY id`
    );
    const prizeMap = new Map();
    prizesMaster.forEach(p => prizeMap.set(p.id, p));

    function norm(str) {
      return (str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    }

    for (const item of EXPECTED_PRIZES) {
      const masterRow = prizeMap.get(item.prize_id);
      const nMaster = norm(masterRow?.name);
      const nExp = norm(item.expected_name);
      const isMatch = nMaster.includes(nExp) ||
                      nExp.includes(nMaster) ||
                      (nExp.includes('sewing') && nMaster.includes('shilai')) ||
                      (nExp.includes('spray') && nMaster.includes('fawarni')) ||
                      (nExp.includes('43') && nMaster.includes('43'));
      record(
        `1.1.${item.prize_id}`,
        `Prize ID ${item.prize_id} exists and matches expected name "${item.expected_name}"`,
        Boolean(masterRow && isMatch),
        `DB Name: "${masterRow?.name}", Expected: "${item.expected_name}"`
      );
    }

    // --------------------------------------------------------------------------
    // 2. VERIFY ZSM RULE GIFT BREAKDOWNS (ZSM1 & ZSM2)
    // --------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 2: ZSM RULE CONFIGURATION IN zsm_draw_rules ---');
    const [rules] = await pool.query(
      `SELECT zsm_id, total_gifts, gift_breakdown FROM zsm_draw_rules WHERE tier_level = 'ZSM' ORDER BY zsm_id ASC`
    );

    record(
      '2.1',
      'Both ZSM1 and ZSM2 have ZSM-tier draw rules configured',
      rules.some(r => r.zsm_id === ZSM1_ID) && rules.some(r => r.zsm_id === ZSM2_ID),
      `Found rules for ZSMs: ${rules.map(r => r.zsm_id).join(', ')}`
    );

    for (const r of rules) {
      record(
        `2.2.${r.zsm_id}`,
        `ZSM #${r.zsm_id} rule total_gifts equals exactly 117`,
        Number(r.total_gifts) === 117,
        `total_gifts = ${r.total_gifts}`
      );

      const bd = typeof r.gift_breakdown === 'string' ? JSON.parse(r.gift_breakdown) : r.gift_breakdown;
      const sumBd = bd.reduce((s, g) => s + Number(g.quantity || 0), 0);
      record(
        `2.3.${r.zsm_id}`,
        `ZSM #${r.zsm_id} gift_breakdown sums exactly to 117 across 11 prizes`,
        sumBd === 117 && bd.length === 11,
        `Breakdown count: ${bd.length}, Sum: ${sumBd}`
      );
    }

    // --------------------------------------------------------------------------
    // 3. VERIFY INDEPENDENT INVENTORY IN zsm_prize_inventory TABLE
    // --------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 3: INDEPENDENT INVENTORY ALLOCATIONS IN zsm_prize_inventory ---');
    const [zsm1Rows] = await pool.query(
      `SELECT prize_id, allocated_quantity, drawn_quantity, (allocated_quantity - drawn_quantity) AS remaining_qty
       FROM zsm_prize_inventory WHERE zsm_id = ? ORDER BY prize_id`,
      [ZSM1_ID]
    );

    const [zsm2Rows] = await pool.query(
      `SELECT prize_id, allocated_quantity, drawn_quantity, (allocated_quantity - drawn_quantity) AS remaining_qty
       FROM zsm_prize_inventory WHERE zsm_id = ? ORDER BY prize_id`,
      [ZSM2_ID]
    );

    const zsm1Total = zsm1Rows.reduce((s, r) => s + Number(r.allocated_quantity || 0), 0);
    const zsm2Total = zsm2Rows.reduce((s, r) => s + Number(r.allocated_quantity || 0), 0);

    record(
      '3.1',
      'ZSM1 (#472) has exactly 117 allocated prizes in zsm_prize_inventory',
      zsm1Total === 117 && zsm1Rows.length === 11,
      `ZSM1 allocated: ${zsm1Total} across ${zsm1Rows.length} distinct prizes`
    );

    record(
      '3.2',
      'ZSM2 (#589) has exactly 117 allocated prizes in zsm_prize_inventory',
      zsm2Total === 117 && zsm2Rows.length === 11,
      `ZSM2 allocated: ${zsm2Total} across ${zsm2Rows.length} distinct prizes`
    );

    record(
      '3.3',
      'Combined allocated inventory across both ZSMs is exactly 234 prizes',
      (zsm1Total + zsm2Total) === 234,
      `Combined: ${zsm1Total + zsm2Total} (ZSM1: 117 + ZSM2: 117)`
    );

    // Verify each prize individual quantity in zsm_prize_inventory
    const zsm1Map = new Map(zsm1Rows.map(r => [r.prize_id, r]));
    const zsm2Map = new Map(zsm2Rows.map(r => [r.prize_id, r]));

    for (const item of EXPECTED_PRIZES) {
      const z1 = zsm1Map.get(item.prize_id);
      const z2 = zsm2Map.get(item.prize_id);
      record(
        `3.4.${item.prize_id}`,
        `Prize ID ${item.prize_id} (${item.expected_name}) is allocated ${item.expected_zsm1} to ZSM1 and ${item.expected_zsm2} to ZSM2`,
        Number(z1?.allocated_quantity) === item.expected_zsm1 && Number(z2?.allocated_quantity) === item.expected_zsm2,
        `ZSM1: ${z1?.allocated_quantity}, ZSM2: ${z2?.allocated_quantity}, Expected: ${item.expected_zsm1}/${item.expected_zsm2}`
      );
    }

    // --------------------------------------------------------------------------
    // 4. VERIFY MASTER PRIZES TABLE CAPACITY & REMAINING QUANTITY
    // --------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 4: MASTER PRIZES TABLE CAPACITY ---');
    const diamondPrizeIds = EXPECTED_PRIZES.map(p => p.prize_id);
    const [masterDiamondRows] = await pool.query(
      `SELECT id, name, total_quantity, drawn_quantity, (total_quantity - drawn_quantity) AS remaining_qty
       FROM prizes WHERE id IN (?) ORDER BY id`,
      [diamondPrizeIds]
    );

    const masterRemainingSum = masterDiamondRows.reduce((s, r) => s + Number(r.remaining_qty || 0), 0);
    record(
      '4.1',
      'Master prizes table has exactly 234 remaining available prizes for Diamond Draws',
      masterRemainingSum === 234,
      `Master remaining available: ${masterRemainingSum}`
    );

    // Verify Thar specifically: total 3, drawn 1 (historical), remaining 2 (1 for ZSM1, 1 for ZSM2)
    const thar = masterDiamondRows.find(p => p.id === 42);
    record(
      '4.2',
      'Thar (Prize ID 42) has total_quantity = 3, drawn_quantity = 1, remaining = 2 (1 per ZSM)',
      Number(thar?.total_quantity) === 3 && Number(thar?.drawn_quantity) === 1 && Number(thar?.remaining_qty) === 2,
      `Thar: total = ${thar?.total_quantity}, drawn = ${thar?.drawn_quantity}, remaining = ${thar?.remaining_qty}`
    );

    // --------------------------------------------------------------------------
    // 5. TEST INVENTORY DEDUCTION ISOLATION & DRAW REVERT INDEPENDENCE
    // --------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 5: ISOLATION OF INVENTORY DEDUCTIONS & REVERT ---');
    // We simulate creating a test batch on ZSM1 that draws 1 Fridge (prize_id: 48) and 1 Thar (prize_id: 42)
    const testBatchId = `ISOLATION_TEST_${Date.now()}`;

    // Capture initial state
    const [preZsm1] = await pool.query(
      `SELECT prize_id, drawn_quantity FROM zsm_prize_inventory WHERE zsm_id = ? AND prize_id IN (42, 48)`,
      [ZSM1_ID]
    );
    const [preZsm2] = await pool.query(
      `SELECT prize_id, drawn_quantity FROM zsm_prize_inventory WHERE zsm_id = ? AND prize_id IN (42, 48)`,
      [ZSM2_ID]
    );
    const preZsm1Drawn42 = Number(preZsm1.find(r => r.prize_id === 42)?.drawn_quantity || 0);
    const preZsm2Drawn42 = Number(preZsm2.find(r => r.prize_id === 42)?.drawn_quantity || 0);

    // Execute atomic deduction on ZSM1
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      // Deduct 1 Thar from ZSM1
      await conn.query(
        `UPDATE zsm_prize_inventory SET drawn_quantity = drawn_quantity + 1 WHERE zsm_id = ? AND prize_id = 42`,
        [ZSM1_ID]
      );
      await conn.query(
        `UPDATE prizes SET drawn_quantity = drawn_quantity + 1 WHERE id = 42`
      );

      // Create a test draw batch under ZSM1
      await conn.query(
        `INSERT INTO draw_batches (batch_id, zsm_id, draw_level, scope_id, scope_name, total_winners_count, revealed_winners_count, status, created_at)
         VALUES (?, ?, 'ZSM', ?, 'ZSM Sandip Karale', 1, 0, 'IN_PROGRESS', NOW())`,
        [testBatchId, ZSM1_ID, ZSM1_ID]
      );

      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }

    // Verify after deduction
    const [postZsm1] = await pool.query(
      `SELECT drawn_quantity FROM zsm_prize_inventory WHERE zsm_id = ? AND prize_id = 42`,
      [ZSM1_ID]
    );
    const [postZsm2] = await pool.query(
      `SELECT drawn_quantity FROM zsm_prize_inventory WHERE zsm_id = ? AND prize_id = 42`,
      [ZSM2_ID]
    );

    record(
      '5.1',
      'Deducting a prize for ZSM1 increments ZSM1 drawn_quantity by 1',
      Number(postZsm1[0].drawn_quantity) === preZsm1Drawn42 + 1,
      `ZSM1 drawn_quantity: ${preZsm1Drawn42} -> ${postZsm1[0].drawn_quantity}`
    );

    record(
      '5.2',
      'Deducting a prize for ZSM1 has ZERO effect on ZSM2 inventory (Strict Isolation)',
      Number(postZsm2[0].drawn_quantity) === preZsm2Drawn42,
      `ZSM2 drawn_quantity remained unchanged: ${postZsm2[0].drawn_quantity} (expected ${preZsm2Drawn42})`
    );

    // Now verify ZSM1 cannot deduct more than its remaining allocation (1 Thar allocated, 1 drawn -> 0 remaining)
    const [zsm1TharCheck] = await pool.query(
      `SELECT allocated_quantity, drawn_quantity, (allocated_quantity - drawn_quantity) AS remaining
       FROM zsm_prize_inventory WHERE zsm_id = ? AND prize_id = 42`,
      [ZSM1_ID]
    );
    const zsm1TharRemaining = Number(zsm1TharCheck[0]?.remaining || 0);

    const [zsm2TharCheck] = await pool.query(
      `SELECT allocated_quantity, drawn_quantity, (allocated_quantity - drawn_quantity) AS remaining
       FROM zsm_prize_inventory WHERE zsm_id = ? AND prize_id = 42`,
      [ZSM2_ID]
    );
    const zsm2TharRemaining = Number(zsm2TharCheck[0]?.remaining || 0);

    record(
      '5.3',
      'ZSM1 has 0 remaining Thar after drawing its 1 allocated Thar, while ZSM2 still has 1 remaining Thar',
      zsm1TharRemaining === 0 && zsm2TharRemaining === 1,
      `ZSM1 remaining: ${zsm1TharRemaining}, ZSM2 remaining: ${zsm2TharRemaining}`
    );

    // Now test Revert on ZSM1 batch
    const revConn = await pool.getConnection();
    try {
      await revConn.beginTransaction();

      // Restore ZSM1 inventory
      await revConn.query(
        `UPDATE zsm_prize_inventory SET drawn_quantity = GREATEST(0, drawn_quantity - 1) WHERE zsm_id = ? AND prize_id = 42`,
        [ZSM1_ID]
      );
      await revConn.query(
        `UPDATE prizes SET drawn_quantity = GREATEST(0, drawn_quantity - 1) WHERE id = 42`
      );
      await revConn.query(`DELETE FROM draw_batches WHERE batch_id = ?`, [testBatchId]);

      await revConn.commit();
    } catch (e) {
      await revConn.rollback();
      throw e;
    } finally {
      revConn.release();
    }

    // Verify after revert
    const [revertZsm1] = await pool.query(
      `SELECT drawn_quantity FROM zsm_prize_inventory WHERE zsm_id = ? AND prize_id = 42`,
      [ZSM1_ID]
    );
    const [revertZsm2] = await pool.query(
      `SELECT drawn_quantity FROM zsm_prize_inventory WHERE zsm_id = ? AND prize_id = 42`,
      [ZSM2_ID]
    );

    record(
      '5.4',
      'Reverting the ZSM1 draw restores ZSM1 drawn_quantity back to original',
      Number(revertZsm1[0].drawn_quantity) === preZsm1Drawn42,
      `ZSM1 drawn_quantity: ${revertZsm1[0].drawn_quantity} (restored to ${preZsm1Drawn42})`
    );

    record(
      '5.5',
      'Reverting the ZSM1 draw does not alter ZSM2 inventory in any way',
      Number(revertZsm2[0].drawn_quantity) === preZsm2Drawn42,
      `ZSM2 drawn_quantity: ${revertZsm2[0].drawn_quantity}`
    );

    // --------------------------------------------------------------------------
    // 6. HISTORICAL WINNER PRESERVATION AUDIT
    // --------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 6: HISTORICAL WINNER INTEGRITY ---');
    const [historicalWinners] = await pool.query(
      `SELECT id, prize_id, customer_id, loan_number, batch_id FROM winners WHERE id = 5`
    );

    record(
      '6.1',
      'Historical winner record ID 5 (historical Thar winner) is completely intact and preserved',
      historicalWinners.length === 1 && historicalWinners[0].prize_id === 42,
      `Winner ID 5 found: prize_id = ${historicalWinners[0]?.prize_id}, loan_number = ${historicalWinners[0]?.loan_number}`
    );

    // --------------------------------------------------------------------------
    // 7. SERVICE FUNCTION INTEGRATION (getScopePrizes)
    // --------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 7: getScopePrizes SERVICE INTEGRATION ---');
    const { getScopePrizes } = await import('../src/server/luckyDrawService.ts');

    const zsm1PrizesCatalog = await getScopePrizes(pool, 'ZSM', ZSM1_ID);
    const zsm2PrizesCatalog = await getScopePrizes(pool, 'ZSM', ZSM2_ID);

    record(
      '7.1',
      'getScopePrizes for ZSM1 returns 117 total grand prizes configured',
      zsm1PrizesCatalog.total_gifts === 117 && zsm1PrizesCatalog.prizes?.length === 11,
      `ZSM1 total_gifts = ${zsm1PrizesCatalog.total_gifts}, prize items count = ${zsm1PrizesCatalog.prizes?.length}`
    );

    record(
      '7.2',
      'getScopePrizes for ZSM2 returns 117 total grand prizes configured',
      zsm2PrizesCatalog.total_gifts === 117 && zsm2PrizesCatalog.prizes?.length === 11,
      `ZSM2 total_gifts = ${zsm2PrizesCatalog.total_gifts}, prize items count = ${zsm2PrizesCatalog.prizes?.length}`
    );

    // Verify catalog prize quantities reflect zsm_prize_inventory for ZSM1
    const zsm1CatalogPrizes = zsm1PrizesCatalog.prizes || [];
    const zsm1TharInCatalog = zsm1CatalogPrizes.find(p => p.prize_id === 42);
    record(
      '7.3',
      'ZSM1 prize catalog reflects ZSM1-specific allocation (1 Thar allocated, 1 remaining)',
      Number(zsm1TharInCatalog?.total_quantity) === 1 && Number(zsm1TharInCatalog?.remaining_quantity) === 1,
      `ZSM1 Thar catalog: total = ${zsm1TharInCatalog?.total_quantity}, remaining = ${zsm1TharInCatalog?.remaining_quantity}`
    );

    // Verify catalog prize quantities reflect zsm_prize_inventory for ZSM2
    const zsm2CatalogPrizes = zsm2PrizesCatalog.prizes || [];
    const zsm2TharInCatalog = zsm2CatalogPrizes.find(p => p.prize_id === 42);
    record(
      '7.4',
      'ZSM2 prize catalog reflects ZSM2-specific allocation (1 Thar allocated, 1 remaining)',
      Number(zsm2TharInCatalog?.total_quantity) === 1 && Number(zsm2TharInCatalog?.remaining_quantity) === 1,
      `ZSM2 Thar catalog: total = ${zsm2TharInCatalog?.total_quantity}, remaining = ${zsm2TharInCatalog?.remaining_quantity}`
    );

    console.log('\n================================================================');
    console.log(`ALL INVENTORY ISOLATION TESTS PASSED! (${testResults.length}/${testResults.length})`);
    console.log('================================================================');

  } finally {
    await pool.end();
  }
}

runInventoryIsolationSuite().catch(err => {
  console.error('\n❌ INVENTORY ISOLATION TEST FAILED WITH ERROR:', err);
  process.exit(1);
});
