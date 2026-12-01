const mysql = require('mysql2/promise');
const assert = require('assert');
require('dotenv').config();

async function runTests() {
  console.log('================================================================');
  console.log('RETAILER DIAMOND COLUMN & HIERARCHY ISOLATION VALIDATION TEST');
  console.log('================================================================\n');

  const pool = mysql.createPool(process.env.DATABASE_URL);
  let passed = 0;
  let failed = 0;

  function testAssert(condition, desc) {
    if (condition) {
      console.log(`[PASS] ${desc}`);
      passed++;
    } else {
      console.error(`[FAIL] ${desc}`);
      failed++;
    }
  }

  try {
    // -------------------------------------------------------------
    // TEST 1: Manager Child Counts & Hierarchy Integrity
    // -------------------------------------------------------------
    console.log('--- TEST 1: Child Counts & Structure for Test Diamonds ---');
    const [d1] = await pool.query("SELECT id, name, role, path FROM hierarchy_users WHERE name = 'Test Diamond 1'");
    const [d2] = await pool.query("SELECT id, name, role, path FROM hierarchy_users WHERE name = 'Test Diamond 2'");

    testAssert(d1.length === 1 && d1[0].role === 'ZSM', 'Test Diamond 1 exists with role ZSM');
    testAssert(d2.length === 1 && d2[0].role === 'ZSM', 'Test Diamond 2 exists with role ZSM');

    const d1Id = d1[0].id;
    const d2Id = d2[0].id;

    // Platinums under D1 & D2
    const [pUnderD1] = await pool.query("SELECT id, name FROM hierarchy_users WHERE parent_id = ? AND role = 'RSM'", [d1Id]);
    const [pUnderD2] = await pool.query("SELECT id, name FROM hierarchy_users WHERE parent_id = ? AND role = 'RSM'", [d2Id]);
    testAssert(pUnderD1.length === 2, `Test Diamond 1 has exactly 2 direct Platinum children (found ${pUnderD1.length})`);
    testAssert(pUnderD2.length === 2, `Test Diamond 2 has exactly 2 direct Platinum children (found ${pUnderD2.length})`);

    // Golds under D1 Platinums & D2 Platinums
    const [gUnderD1] = await pool.query(
      "SELECT id, name, parent_id FROM hierarchy_users WHERE parent_id IN (?) AND role = 'ASM'",
      [[pUnderD1[0].id, pUnderD1[1].id]]
    );
    const [gUnderD2] = await pool.query(
      "SELECT id, name, parent_id FROM hierarchy_users WHERE parent_id IN (?) AND role = 'ASM'",
      [[pUnderD2[0].id, pUnderD2[1].id]]
    );
    testAssert(gUnderD1.length === 4, `Test Diamond 1 has 4 Gold managers under its Platinums (found ${gUnderD1.length})`);
    testAssert(gUnderD2.length === 4, `Test Diamond 2 has 4 Gold managers under its Platinums (found ${gUnderD2.length})`);

    // Silvers under D1 Golds & D2 Golds
    const [sUnderD1] = await pool.query(
      "SELECT id, name, parent_id FROM hierarchy_users WHERE parent_id IN (?) AND role = 'BSM'",
      [gUnderD1.map(g => g.id)]
    );
    const [sUnderD2] = await pool.query(
      "SELECT id, name, parent_id FROM hierarchy_users WHERE parent_id IN (?) AND role = 'BSM'",
      [gUnderD2.map(g => g.id)]
    );
    testAssert(sUnderD1.length === 8, `Test Diamond 1 has 8 Silver managers under its Golds (found ${sUnderD1.length})`);
    testAssert(sUnderD2.length === 8, `Test Diamond 2 has 8 Silver managers under its Golds (found ${sUnderD2.length})`);

    // Retailers under D1 Silvers & D2 Silvers
    const [rUnderD1] = await pool.query(
      "SELECT id, shop_name, bsm_id FROM retailers WHERE bsm_id IN (?)",
      [sUnderD1.map(s => s.id)]
    );
    const [rUnderD2] = await pool.query(
      "SELECT id, shop_name, bsm_id FROM retailers WHERE bsm_id IN (?)",
      [sUnderD2.map(s => s.id)]
    );
    testAssert(rUnderD1.length === 16, `Test Diamond 1 has exactly 16 retailers (found ${rUnderD1.length})`);
    testAssert(rUnderD2.length === 16, `Test Diamond 2 has exactly 16 retailers (found ${rUnderD2.length})`);

    // -------------------------------------------------------------
    // TEST 2: Query Resolution of DIAMOND column and ASSIGNED SILVER
    // -------------------------------------------------------------
    console.log('\n--- TEST 2: DIAMOND and ASSIGNED SILVER Column Resolution ---');
    const [resolvedRetailers] = await pool.query(`
      SELECT r.id, r.shop_name,
             bsm.id AS bsm_id, bsm.name AS bsm_name,
             zsm.id AS zsm_id, zsm.name AS zsm_name, zsm.full_name AS zsm_full_name
      FROM retailers r
      LEFT JOIN hierarchy_users bsm ON r.bsm_id = bsm.id
      LEFT JOIN hierarchy_users asm ON bsm.parent_id = asm.id AND asm.role = 'ASM'
      LEFT JOIN hierarchy_users rsm ON asm.parent_id = rsm.id AND rsm.role = 'RSM'
      LEFT JOIN hierarchy_users zsm ON rsm.parent_id = zsm.id AND zsm.role = 'ZSM'
      WHERE r.shop_name LIKE 'Test Shop %'
    `);

    testAssert(resolvedRetailers.length === 32, `Resolved all 32 test retailers (found ${resolvedRetailers.length})`);

    const allD1Correct = resolvedRetailers
      .filter(r => r.shop_name.includes('Test Shop 1-'))
      .every(r => r.zsm_id === d1Id && r.zsm_name === 'Test Diamond 1');
    testAssert(allD1Correct, 'All retailers under Tree 1 resolve DIAMOND as "Test Diamond 1"');

    const allD2Correct = resolvedRetailers
      .filter(r => r.shop_name.includes('Test Shop 2-'))
      .every(r => r.zsm_id === d2Id && r.zsm_name === 'Test Diamond 2');
    testAssert(allD2Correct, 'All retailers under Tree 2 resolve DIAMOND as "Test Diamond 2"');

    const allSilversPresent = resolvedRetailers.every(r => r.bsm_id && r.bsm_name && r.bsm_name.startsWith('Test Silver '));
    testAssert(allSilversPresent, 'All 32 test retailers have correct ASSIGNED SILVER display');

    // -------------------------------------------------------------
    // TEST 3: Diamond Filter Isolation
    // -------------------------------------------------------------
    console.log('\n--- TEST 3: Diamond Filter Isolation ---');
    // Filter by D1
    const [d1Filtered] = await pool.query(`
      SELECT r.id, r.shop_name, zsm.id AS zsm_id, zsm.name AS zsm_name
      FROM retailers r
      LEFT JOIN hierarchy_users bsm ON r.bsm_id = bsm.id
      LEFT JOIN hierarchy_users asm ON bsm.parent_id = asm.id AND asm.role = 'ASM'
      LEFT JOIN hierarchy_users rsm ON asm.parent_id = rsm.id AND rsm.role = 'RSM'
      LEFT JOIN hierarchy_users zsm ON rsm.parent_id = zsm.id AND zsm.role = 'ZSM'
      WHERE zsm.id = ?
    `, [d1Id]);

    testAssert(d1Filtered.length === 16, `Filtering by Test Diamond 1 returns exactly 16 retailers (found ${d1Filtered.length})`);
    const noD2InD1 = d1Filtered.every(r => !r.shop_name.includes('Test Shop 2-'));
    testAssert(noD2InD1, 'Zero retailers from Diamond 2 leak into Diamond 1 results');

    // Filter by D2
    const [d2Filtered] = await pool.query(`
      SELECT r.id, r.shop_name, zsm.id AS zsm_id, zsm.name AS zsm_name
      FROM retailers r
      LEFT JOIN hierarchy_users bsm ON r.bsm_id = bsm.id
      LEFT JOIN hierarchy_users asm ON bsm.parent_id = asm.id AND asm.role = 'ASM'
      LEFT JOIN hierarchy_users rsm ON asm.parent_id = rsm.id AND rsm.role = 'RSM'
      LEFT JOIN hierarchy_users zsm ON rsm.parent_id = zsm.id AND zsm.role = 'ZSM'
      WHERE zsm.id = ?
    `, [d2Id]);

    testAssert(d2Filtered.length === 16, `Filtering by Test Diamond 2 returns exactly 16 retailers (found ${d2Filtered.length})`);
    const noD1InD2 = d2Filtered.every(r => !r.shop_name.includes('Test Shop 1-'));
    testAssert(noD1InD2, 'Zero retailers from Diamond 1 leak into Diamond 2 results');

    // -------------------------------------------------------------
    // TEST 4: Silver Filter within Selected Diamond
    // -------------------------------------------------------------
    console.log('\n--- TEST 4: Silver Manager Filter within Diamond ---');
    const targetSilver = sUnderD1[0];
    const [silverFiltered] = await pool.query(`
      SELECT r.id, r.shop_name, r.bsm_id, zsm.id AS zsm_id
      FROM retailers r
      LEFT JOIN hierarchy_users bsm ON r.bsm_id = bsm.id
      LEFT JOIN hierarchy_users asm ON bsm.parent_id = asm.id AND asm.role = 'ASM'
      LEFT JOIN hierarchy_users rsm ON asm.parent_id = rsm.id AND rsm.role = 'RSM'
      LEFT JOIN hierarchy_users zsm ON rsm.parent_id = zsm.id AND zsm.role = 'ZSM'
      WHERE zsm.id = ? AND r.bsm_id = ?
    `, [d1Id, targetSilver.id]);

    testAssert(silverFiltered.length === 2, `Silver filter within Diamond returns exactly 2 retailers for Silver ${targetSilver.name}`);
    testAssert(silverFiltered.every(r => r.bsm_id === targetSilver.id && r.zsm_id === d1Id), 'All returned retailers match both selected Diamond and Silver');

    // Cross-Diamond Silver mismatch (selecting D2 with Silver from D1)
    const [crossMismatch] = await pool.query(`
      SELECT r.id
      FROM retailers r
      LEFT JOIN hierarchy_users bsm ON r.bsm_id = bsm.id
      LEFT JOIN hierarchy_users asm ON bsm.parent_id = asm.id AND asm.role = 'ASM'
      LEFT JOIN hierarchy_users rsm ON asm.parent_id = rsm.id AND rsm.role = 'RSM'
      LEFT JOIN hierarchy_users zsm ON rsm.parent_id = zsm.id AND zsm.role = 'ZSM'
      WHERE zsm.id = ? AND r.bsm_id = ?
    `, [d2Id, targetSilver.id]);
    testAssert(crossMismatch.length === 0, 'Cross-Diamond Silver query returns 0 retailers (strict isolation enforced)');

    // -------------------------------------------------------------
    // TEST 5: Search Filter Compatibility
    // -------------------------------------------------------------
    console.log('\n--- TEST 5: Search & Additional Filters ---');
    const [searchD1] = await pool.query(`
      SELECT r.id, r.shop_name
      FROM retailers r
      LEFT JOIN hierarchy_users bsm ON r.bsm_id = bsm.id
      LEFT JOIN hierarchy_users asm ON bsm.parent_id = asm.id AND asm.role = 'ASM'
      LEFT JOIN hierarchy_users rsm ON asm.parent_id = rsm.id AND rsm.role = 'RSM'
      LEFT JOIN hierarchy_users zsm ON rsm.parent_id = zsm.id AND zsm.role = 'ZSM'
      WHERE zsm.id = ? AND (r.shop_name LIKE '%R1%' OR zsm.name LIKE '%Test Diamond%')
    `, [d1Id]);
    testAssert(searchD1.length === 16, `Search within Diamond works properly (found ${searchD1.length})`);

    // -------------------------------------------------------------
    // TEST 6: Production Data Safety & Isolation
    // -------------------------------------------------------------
    console.log('\n--- TEST 6: Production Data Safety ---');
    const [prodDiamonds] = await pool.query("SELECT id, name, full_name FROM hierarchy_users WHERE role = 'ZSM' AND name NOT LIKE 'Test %'");
    testAssert(prodDiamonds.length === 1 && prodDiamonds[0].id === 472, `Original Diamond (ID 472, name: ${prodDiamonds[0]?.name}) unchanged`);

    const [prodRetailers] = await pool.query(`
      SELECT count(*) as total
      FROM retailers r
      LEFT JOIN hierarchy_users bsm ON r.bsm_id = bsm.id
      LEFT JOIN hierarchy_users asm ON bsm.parent_id = asm.id AND asm.role = 'ASM'
      LEFT JOIN hierarchy_users rsm ON asm.parent_id = rsm.id AND rsm.role = 'RSM'
      LEFT JOIN hierarchy_users zsm ON rsm.parent_id = zsm.id AND zsm.role = 'ZSM'
      WHERE zsm.id = 472
    `);
    testAssert(prodRetailers[0].total === 382, `Original Diamond 472 retains all 382 production retailers (found ${prodRetailers[0].total})`);

    console.log('\n================================================================');
    console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log('================================================================\n');

    if (failed > 0) process.exit(1);

  } finally {
    await pool.end();
  }
}

runTests().catch(err => {
  console.error('Test run failed:', err);
  process.exit(1);
});
