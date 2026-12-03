import 'dotenv/config';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import {
  verifyTestEnvironmentSafety,
  selectWinners,
  selectWinnersWithProof,
  verifyDrawBatchProof,
  getDrawScopes,
  getUnmappedRetailers,
  executeCompleteDrawBatch,
  createDrawBatch,
  completeBatchAllWinners,
  revertDrawBatch,
  assertLevelUnlocked,
  type EligibleCouponTicket,
  type PrizeSlot,
} from '../src/server/luckyDrawService';

function getPool() {
  const dbHost = (process.env.DB_HOST || '127.0.0.1').replace('localhost', '127.0.0.1');
  const dbPort = process.env.DB_PORT || '3306';
  const dbUser = process.env.DB_USER || 'root';
  const dbPassword = process.env.DB_PASSWORD || '';
  const dbName = process.env.DB_NAME || 'latest_dhanalkshmi_db';
  const fallbackDbUrl = `mysql://${encodeURIComponent(dbUser)}:${encodeURIComponent(dbPassword)}@${dbHost}:${dbPort}/${dbName}`;
  const dbUrl = (process.env.DATABASE_URL || fallbackDbUrl).replace('@localhost:', '@127.0.0.1:');
  return mysql.createPool(dbUrl);
}

async function runInMemorySimulation() {
  console.log('\n=== PART 1: 100,000 IN-MEMORY WEIGHTED DRAW SIMULATION ===');

  const couponGroups = [1, 2, 5, 10] as const;
  const customersPerGroup = 25; // 100 unique customers, (1+2+5+10)*25 = 450 total tickets
  const tickets: EligibleCouponTicket[] = [];
  const customerGroupMap = new Map<number, number>();

  let custId = 1;
  let ticketSeq = 1;
  for (const groupSize of couponGroups) {
    for (let i = 0; i < customersPerGroup; i++) {
      const id = custId++;
      const loanNo = `LN-SIM-${id}`;
      customerGroupMap.set(id, groupSize);
      for (let c = 0; c < groupSize; c++) {
        tickets.push({
          coupon_id: `CPN-SIM-${ticketSeq++}`,
          customer_id: id,
          loan_number: loanNo,
        });
      }
    }
  }

  const singleSlot: PrizeSlot[] = [{ prize_id: 1, name: 'Test Prize', tier: 1 }];
  const iterations = 100_000;
  const groupWins = new Map<number, number>(couponGroups.map((g) => [g, 0]));

  for (let i = 0; i < iterations; i++) {
    const picked = selectWinners(tickets, singleSlot);
    assert.equal(picked.length, 1, 'Expected 1 winner in single-slot draw');
    const group = customerGroupMap.get(picked[0].winner.customer_id);
    assert.ok(group !== undefined);
    groupWins.set(group, (groupWins.get(group) || 0) + 1);
  }

  // Average per-customer win probability in each group (as %) and ratio vs 1-coupon group
  const baselinePerCustomerRate = (groupWins.get(1)! / iterations) / customersPerGroup;
  console.log(`Total tickets per draw: ${tickets.length} (${customersPerGroup} customers per coupon tier)`);
  console.log(`Draws executed: ${iterations.toLocaleString('en-US')}\n`);
  console.log('Coupons/Cust | Group Wins | Win Rate/Cust (%) | Observed Ratio vs 1-cpn | Expected Ratio');
  console.log('-------------|------------|-------------------|-------------------------|---------------');

  for (const g of couponGroups) {
    const wins = groupWins.get(g)!;
    const perCustomerRate = wins / iterations / customersPerGroup;
    const ratio = perCustomerRate / baselinePerCustomerRate;
    console.log(
      `${String(g).padStart(12)} | ${String(wins).padStart(10)} | ${(perCustomerRate * 100).toFixed(4).padStart(17)} | ${ratio.toFixed(2).padStart(23)}x | ${g.toFixed(2).padStart(13)}x`
    );
    // Allow +/- 12% Monte Carlo tolerance at 100k draws
    assert.ok(
      Math.abs(ratio - g) / g < 0.12,
      `Win rate ratio for ${g}-coupon group (${ratio.toFixed(3)}x) deviated too far from ${g}x`
    );
  }

  // Multi-winner draw uniqueness check (no duplicate customer_id or loan_number even when customers share loan or hold many coupons)
  const multiSlots: PrizeSlot[] = Array.from({ length: 15 }, (_, idx) => ({
    prize_id: 100 + idx,
    name: `Multi Prize ${idx + 1}`,
    tier: 2,
  }));
  for (let i = 0; i < 5_000; i++) {
    const picked = selectWinners(tickets, multiSlots);
    assert.equal(picked.length, multiSlots.length);
    const seenCust = new Set<number>();
    const seenLoans = new Set<string>();
    for (const entry of picked) {
      assert.ok(!seenCust.has(entry.winner.customer_id), 'Duplicate customer_id in single draw');
      assert.ok(!seenLoans.has(entry.winner.loan_number), 'Duplicate loan_number in single draw');
      seenCust.add(entry.winner.customer_id);
      seenLoans.add(entry.winner.loan_number);
    }
  }
  console.log('\nPASS: In-memory weighted win rates proportional & zero intra-draw duplicates across 5,000 multi-prize draws.');

  // Determinism check (Phase 3B): 100/100 identical outcomes for same seed regardless of input order; different seeds differ
  const fixedSeed = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  const baselineProof = selectWinnersWithProof(tickets, multiSlots, fixedSeed);
  for (let i = 0; i < 100; i++) {
    const offset = (i * 17) % tickets.length;
    const rotated = [...tickets.slice(offset), ...tickets.slice(0, offset)];
    if (i % 2 === 1) rotated.reverse();
    const rerun = selectWinnersWithProof(rotated, multiSlots, fixedSeed);
    assert.equal(rerun.proof.candidates_hash, baselineProof.proof.candidates_hash, `Run ${i} candidates_hash mismatch`);
    assert.equal(rerun.proof.winners_hash, baselineProof.proof.winners_hash, `Run ${i} winners_hash mismatch`);
    assert.deepEqual(rerun.proof.canonical_winners, baselineProof.proof.canonical_winners, `Run ${i} winners mismatch`);
  }
  const altSeedA = crypto.createHash('sha256').update('seed-alpha').digest('hex');
  const altSeedB = crypto.createHash('sha256').update('seed-beta').digest('hex');
  const runA = selectWinnersWithProof(tickets, multiSlots, altSeedA);
  const runB = selectWinnersWithProof(tickets, multiSlots, altSeedB);
  assert.notEqual(runA.proof.winners_hash, runB.proof.winners_hash, 'Different seeds must produce different winner hashes');
  console.log('PASS: Seeded draw determinism 100/100 MATCH (input-order independent), different seeds diverge.');
}

async function runFullHierarchyCycleTest(pool: mysql.Pool) {
  console.log('\n=== PART 2: TEST DB INVENTORY SAFETY + BSM -> ASM -> RSM -> ZSM CYCLE + REVERT ===');

  const tag = `VWD_${Date.now()}`;
  const passwordHash = await bcrypt.hash('1234', 10);

  let zsmId = 0;
  let rsmId = 0;
  let asmId = 0;
  let bsmId = 0;
  let locationId = 0;
  let retailerId = 0;
  let unmappedRetailerId = 0;
  const createdCustomerIds: number[] = [];
  const createdCouponIds: string[] = [];
  const createdBatchIds: string[] = [];

  try {
    // 1. Create isolated synthetic hierarchy ZSM -> RSM -> ASM -> BSM
    const [zsmRes]: any = await pool.query(
      `INSERT INTO hierarchy_users (role, parent_id, name, full_name, phone, pin_code, password_hash, status, path)
       VALUES ('ZSM', NULL, ?, ?, ?, '1234', ?, 'Active', '/')`,
      [`${tag}_ZSM`, `Verify Weighted ZSM ${tag}`, `910${String(Date.now()).slice(-7)}`, passwordHash]
    );
    zsmId = zsmRes.insertId;
    const zsmPath = `/${zsmId}/`;
    await pool.query('UPDATE hierarchy_users SET path = ? WHERE id = ?', [zsmPath, zsmId]);

    const [rsmRes]: any = await pool.query(
      `INSERT INTO hierarchy_users (role, parent_id, name, full_name, phone, pin_code, password_hash, status, path)
       VALUES ('RSM', ?, ?, ?, ?, '1234', ?, 'Active', ?)`,
      [zsmId, `${tag}_RSM`, `Verify RSM ${tag}`, `920${String(Date.now()).slice(-7)}`, passwordHash, zsmPath]
    );
    rsmId = rsmRes.insertId;
    const rsmPath = `${zsmPath}${rsmId}/`;
    await pool.query('UPDATE hierarchy_users SET path = ? WHERE id = ?', [rsmPath, rsmId]);

    const [asmRes]: any = await pool.query(
      `INSERT INTO hierarchy_users (role, parent_id, name, full_name, phone, pin_code, password_hash, status, path)
       VALUES ('ASM', ?, ?, ?, ?, '1234', ?, 'Active', ?)`,
      [rsmId, `${tag}_ASM`, `Verify ASM ${tag}`, `930${String(Date.now()).slice(-7)}`, passwordHash, rsmPath]
    );
    asmId = asmRes.insertId;
    const asmPath = `${rsmPath}${asmId}/`;
    await pool.query('UPDATE hierarchy_users SET path = ? WHERE id = ?', [asmPath, asmId]);

    const [bsmRes]: any = await pool.query(
      `INSERT INTO hierarchy_users (role, parent_id, name, full_name, phone, pin_code, password_hash, status, path)
       VALUES ('BSM', ?, ?, ?, ?, '1234', ?, 'Active', ?)`,
      [asmId, `${tag}_BSM`, `Verify BSM ${tag}`, `940${String(Date.now()).slice(-7)}`, passwordHash, asmPath]
    );
    bsmId = bsmRes.insertId;
    const bsmPath = `${asmPath}${bsmId}/`;
    await pool.query('UPDATE hierarchy_users SET path = ? WHERE id = ?', [bsmPath, bsmId]);

    // 2. Create Location, map to BSM, and create Paid Retailer
    const [locRes]: any = await pool.query(
      `INSERT INTO locations (zsm_id, location_name, base_name, status, display_order)
       VALUES (?, ?, ?, 'Active', 9999)`,
      [zsmId, `${tag}_Location`, `${tag}_Location`]
    );
    locationId = locRes.insertId;

    await pool.query('INSERT INTO bsm_locations (bsm_id, location_id) VALUES (?, ?)', [bsmId, locationId]);

    const [retRes]: any = await pool.query(
      `INSERT INTO retailers (owner_name, contact_no, shop_name, location_id, bsm_id, role, payment_status, is_disqualified)
       VALUES (?, ?, ?, ?, ?, 'Retailer', 'Paid', FALSE)`,
      [`Verify Owner ${tag}`, `950${String(Date.now()).slice(-7)}`, `Verify Shop ${tag}`, locationId, bsmId]
    );
    retailerId = retRes.insertId;

    // 3. Clone rules from ZSM 472 into our synthetic ZSM
    const [templateRules]: any = await pool.query(
      'SELECT tier_level, min_coupons, max_coupons, condition_name, total_gifts, gift_breakdown FROM zsm_draw_rules WHERE zsm_id = 472'
    );
    assert.ok(templateRules.length >= 4, 'Expected draw rules on ZSM 472 to clone');

    const neededPerPrize = new Map<number, number>();
    for (const rule of templateRules) {
      const bdStr = typeof rule.gift_breakdown === 'string' ? rule.gift_breakdown : JSON.stringify(rule.gift_breakdown);
      await pool.query(
        `INSERT INTO zsm_draw_rules (zsm_id, tier_level, min_coupons, max_coupons, condition_name, total_gifts, gift_breakdown)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [zsmId, rule.tier_level, rule.min_coupons, rule.max_coupons, rule.condition_name, rule.total_gifts, bdStr]
      );
      const parsed = typeof rule.gift_breakdown === 'string' ? JSON.parse(rule.gift_breakdown) : rule.gift_breakdown;
      for (const item of parsed || []) {
        const pid = Number(item.prize_id);
        neededPerPrize.set(pid, (neededPerPrize.get(pid) || 0) + Number(item.quantity || 0) + 10);
      }
    }

    // 4. Create 180 unique customers with weighted coupon counts totaling 270 coupons (>= 250 min, >= 144 unique customers)
    const customerInserts: any[] = [];
    for (let i = 1; i <= 180; i++) {
      customerInserts.push([
        `Test Cust ${i} ${tag}`,
        `96${String(Date.now()).slice(-4)}${String(i).padStart(4, '0')}`,
        false,
        `LN-${tag}-${i}`,
      ]);
    }
    await pool.query(
      'INSERT INTO customers (name, mobile, is_disqualified, loan_number) VALUES ?',
      [customerInserts]
    );
    const [custRows]: any = await pool.query(
      'SELECT id, loan_number FROM customers WHERE loan_number LIKE ? ORDER BY id ASC',
      [`LN-${tag}-%`]
    );
    for (const row of custRows) createdCustomerIds.push(Number(row.id));

    const couponInserts: any[] = [];
    const custCouponInserts: any[] = [];
    let cpnSeq = 1;
    for (let idx = 0; idx < custRows.length; idx++) {
      const cust = custRows[idx];
      // Customers 1..90 hold 2 coupons, 91..180 hold 1 coupon => 270 total coupons (>= 250 threshold, < 500)
      const countForCustomer = idx < 90 ? 2 : 1;
      for (let k = 0; k < countForCustomer; k++) {
        const cpnId = `CPN-${tag}-${String(cpnSeq++).padStart(4, '0')}`;
        createdCouponIds.push(cpnId);
        couponInserts.push([cpnId, retailerId, locationId, bsmId, zsmId, 'Assigned']);
        custCouponInserts.push([cust.id, cpnId, retailerId, locationId, zsmId, bsmId, 500, cust.loan_number]);
      }
    }
    await pool.query(
      'INSERT INTO coupons (id, retailer_id, location_id, bsm_id, zsm_id, status) VALUES ?',
      [couponInserts]
    );
    await pool.query(
      'INSERT INTO customer_coupons (customer_id, coupon_id, retailer_id, location_id, zsm_id, bsm_id, amount, loan_number) VALUES ?',
      [custCouponInserts]
    );

    // 5. Section B verification: omit 1 prize from zsm_prize_inventory and assert hard failure (no fallback to global prizes)
    const prizeEntries = Array.from(neededPerPrize.entries());
    assert.ok(prizeEntries.length > 0);
    const [omittedPrizeId] = prizeEntries[0];
    for (const [pid, qty] of prizeEntries.slice(1)) {
      await pool.query(
        'INSERT INTO zsm_prize_inventory (zsm_id, prize_id, allocated_quantity, drawn_quantity) VALUES (?, ?, ?, 0)',
        [zsmId, pid, qty]
      );
    }

    let missingErrMsg = '';
    try {
      await executeCompleteDrawBatch(pool, { drawLevel: 'BSM', zsmId, scopeId: locationId, adminUserId: 1 });
    } catch (err: any) {
      missingErrMsg = err?.message || '';
    }
    assert.match(
      missingErrMsg,
      /No inventory allocated for prize .* in ZSM/i,
      `Expected missing zsm_prize_inventory error without global fallback, got: "${missingErrMsg}"`
    );
    console.log(`PASS: Missing zsm_prize_inventory rejected without global fallback ("${missingErrMsg}")`);

    // Add missing prize row so all draws have explicit ZSM inventory
    await pool.query(
      'INSERT INTO zsm_prize_inventory (zsm_id, prize_id, allocated_quantity, drawn_quantity) VALUES (?, ?, ?, 0)',
      [zsmId, omittedPrizeId, neededPerPrize.get(omittedPrizeId)!]
    );

    // Assert strict sequential progression blocks ASM before BSM completes
    let progressionErr = '';
    try {
      await assertLevelUnlocked(pool, 'ASM', zsmId);
    } catch (err: any) {
      progressionErr = err?.message || '';
    }
    assert.match(progressionErr, /Progression Blocked/i);

    // 6. Execute BSM -> ASM -> RSM -> ZSM cycle
    const allWinningCustomers = new Set<number>();
    const allWinningLoans = new Set<string>();
    const allWinningCoupons = new Set<string>();

    const recordAndVerify = (level: string, winners: any[]) => {
      assert.ok(winners.length > 0, `${level} draw produced 0 winners`);
      for (const w of winners) {
        const cid = Number(w.customer_id);
        const ln = String(w.loan_number || '').trim();
        const cpn = String(w.coupon_id || '').trim();
        assert.ok(ln.length > 0, `${level} winner missing loan_number`);
        assert.ok(!allWinningCustomers.has(cid), `Duplicate customer_id ${cid} won across levels (at ${level})`);
        assert.ok(!allWinningLoans.has(ln), `Duplicate loan_number ${ln} won across levels (at ${level})`);
        assert.ok(!allWinningCoupons.has(cpn), `Duplicate coupon_id ${cpn} won across levels (at ${level})`);
        allWinningCustomers.add(cid);
        allWinningLoans.add(ln);
        allWinningCoupons.add(cpn);
      }
      console.log(`${level} draw completed: ${winners.length} unique winner(s) declared`);
    };

    // BSM via createDrawBatch + completeBatchAllWinners
    const bsmBatch = await createDrawBatch(pool, { drawLevel: 'BSM', zsmId, scopeId: locationId, adminUserId: 1 });
    createdBatchIds.push(bsmBatch.batch_id);
    const bsmDone = await completeBatchAllWinners(pool, bsmBatch.batch_id);
    recordAndVerify('BSM', bsmDone.revealed_winners);

    // ASM via executeCompleteDrawBatch
    const asmDone = await executeCompleteDrawBatch(pool, { drawLevel: 'ASM', zsmId, scopeId: asmId, adminUserId: 1 });
    createdBatchIds.push(asmDone.batch_id);
    recordAndVerify('ASM', asmDone.winners);

    // RSM via executeCompleteDrawBatch
    const rsmDone = await executeCompleteDrawBatch(pool, { drawLevel: 'RSM', zsmId, scopeId: rsmId, adminUserId: 1 });
    createdBatchIds.push(rsmDone.batch_id);
    recordAndVerify('RSM', rsmDone.winners);

    // ZSM via executeCompleteDrawBatch
    const zsmDone = await executeCompleteDrawBatch(pool, { drawLevel: 'ZSM', zsmId, scopeId: zsmId, adminUserId: 1 });
    createdBatchIds.push(zsmDone.batch_id);
    recordAndVerify('ZSM', zsmDone.winners);

    console.log(
      `PASS: Full BSM -> ASM -> RSM -> ZSM cycle declared ${allWinningCustomers.size} unique winners with 0 duplicate customers, loan numbers, or coupons.`
    );

    // 6b. Phase 3B Proof verification + Tamper Detection
    for (const bId of createdBatchIds) {
      const check = await verifyDrawBatchProof(pool, bId);
      assert.equal(check.status, 'MATCH', `Proof verification failed for ${bId}: ${check.message}`);
    }
    console.log(`PASS: All ${createdBatchIds.length} batches verified MATCH via verifyDrawBatchProof().`);

    const [[targetWinner]]: any = await pool.query(
      'SELECT id, loan_number FROM winners WHERE batch_id = ? ORDER BY reveal_order ASC LIMIT 1',
      [zsmDone.batch_id]
    );
    assert.ok(targetWinner, 'Expected winner row to test tamper detection');
    await pool.query('UPDATE winners SET loan_number = ? WHERE id = ?', ['LN-TAMPERED', targetWinner.id]);
    const tamperedVerify = await verifyDrawBatchProof(pool, zsmDone.batch_id);
    assert.equal(tamperedVerify.status, 'MISMATCH', 'Expected MISMATCH after DB winner tampering');
    assert.ok(tamperedVerify.diffs.length > 0, 'Expected explicit diffs after DB winner tampering');
    await pool.query('UPDATE winners SET loan_number = ? WHERE id = ?', [targetWinner.loan_number, targetWinner.id]);
    const restoredVerify = await verifyDrawBatchProof(pool, zsmDone.batch_id);
    assert.equal(restoredVerify.status, 'MATCH', 'Expected MATCH after restoring tampered winner');
    console.log('PASS: Tamper detection reported MISMATCH and recovered to MATCH on restore.');

    // 6c. Phase 3A Unmapped Paid Retailer Exclusion + Diagnostic Count across all 4 levels
    const [unmappedRetRes]: any = await pool.query(
      `INSERT INTO retailers (owner_name, contact_no, shop_name, location_id, bsm_id, role, payment_status, is_disqualified)
       VALUES (?, ?, ?, ?, NULL, 'Retailer', 'Paid', FALSE)`,
      [`Unmapped Owner ${tag}`, `951${String(Date.now()).slice(-7)}`, `Unmapped Shop ${tag}`, locationId]
    );
    unmappedRetailerId = unmappedRetRes.insertId;
    const [unmappedCustRes]: any = await pool.query(
      `INSERT INTO customers (name, mobile, is_disqualified, loan_number) VALUES (?, ?, FALSE, ?)`,
      [`Unmapped Cust ${tag}`, `961${String(Date.now()).slice(-7)}`, `LN-UNMAP-${tag}`]
    );
    const unmappedCustId = Number(unmappedCustRes.insertId);
    createdCustomerIds.push(unmappedCustId);
    const unmappedCoupons = [`CPN-UNMAP-${tag}-1`, `CPN-UNMAP-${tag}-2`, `CPN-UNMAP-${tag}-3`];
    for (const uCpn of unmappedCoupons) {
      createdCouponIds.push(uCpn);
      await pool.query(
        'INSERT INTO coupons (id, retailer_id, location_id, bsm_id, zsm_id, status) VALUES (?, ?, ?, NULL, ?, ?)',
        [uCpn, unmappedRetailerId, locationId, zsmId, 'Assigned']
      );
      await pool.query(
        'INSERT INTO customer_coupons (customer_id, coupon_id, retailer_id, location_id, zsm_id, bsm_id, amount, loan_number) VALUES (?, ?, ?, ?, ?, NULL, 500, ?)',
        [unmappedCustId, uCpn, unmappedRetailerId, locationId, zsmId, `LN-UNMAP-${tag}`]
      );
    }

    // Before revert, BSM has all eligible customers from mapped retailer won; unmapped customer MUST NOT make any level eligible
    for (const lvl of ['BSM', 'ASM', 'RSM', 'ZSM'] as const) {
      const scopesAfterUnmap = await getDrawScopes(pool, lvl, zsmId);
      const matchingScope = scopesAfterUnmap.find((s: any) => Number(s.issued_coupons) === 270 || (lvl !== 'BSM' && s.scope_id));
      // Verify 270 mapped coupons only (not 273) at every level
      const totalIssuedAtLevel = scopesAfterUnmap.reduce((acc: number, s: any) => acc + Number(s.issued_coupons || 0), 0);
      assert.equal(totalIssuedAtLevel, 270, `Unmapped bsm_id=NULL retailer leaked into ${lvl} level (got ${totalIssuedAtLevel})`);
      assert.ok(matchingScope);
    }
    const unmappedDiag = await getUnmappedRetailers(pool, zsmId);
    assert.equal(unmappedDiag.unmapped_retailers_count, 1, 'Expected 1 unmapped retailer reported');
    assert.equal(unmappedDiag.unmapped_coupons_count, 3, 'Expected 3 unmapped coupons reported');
    console.log('PASS: Unmapped bsm_id=NULL retailer excluded at all 4 levels and counted in getUnmappedRetailers().');

    // 7. Revert all 4 batches (ZSM -> RSM -> ASM -> BSM) & verify Phase 3C revert history preservation
    for (const batchId of [...createdBatchIds].reverse()) {
      const rev = await revertDrawBatch(pool, batchId, 1, '127.0.0.1', 'verify-weighted-draw automated revert');
      assert.equal(rev.success, true, `Failed to revert batch ${batchId}`);
    }

    const [[remWinners]]: any = await pool.query(
      'SELECT COUNT(*) AS cnt FROM winners WHERE batch_id IN (?)',
      [createdBatchIds]
    );
    assert.equal(Number(remWinners.cnt), 0, 'Expected 0 remaining winners after revert');

    const [[revertedWinnersCnt]]: any = await pool.query(
      'SELECT COUNT(*) AS cnt FROM winners_reverted WHERE batch_id IN (?)',
      [createdBatchIds]
    );
    assert.equal(Number(revertedWinnersCnt.cnt), allWinningCustomers.size, 'Expected all reverted winners preserved in winners_reverted');

    const [batchRowsAfterRevert]: any = await pool.query(
      'SELECT status, reverted_at, revert_reason FROM draw_batches WHERE batch_id IN (?)',
      [createdBatchIds]
    );
    assert.equal(batchRowsAfterRevert.length, 4);
    for (const br of batchRowsAfterRevert) {
      assert.equal(br.status, 'REVERTED');
      assert.ok(br.reverted_at, 'Expected reverted_at timestamp set on draw_batches');
    }

    const [[invSumAfterRevert]]: any = await pool.query(
      'SELECT COALESCE(SUM(drawn_quantity), 0) AS total_drawn FROM zsm_prize_inventory WHERE zsm_id = ?',
      [zsmId]
    );
    assert.equal(Number(invSumAfterRevert.total_drawn), 0, 'Expected zsm_prize_inventory drawn_quantity restored to 0 after revert');

    const [[proofsAfterRevert]]: any = await pool.query(
      'SELECT COUNT(*) AS cnt FROM draw_batch_proofs WHERE batch_id IN (?)',
      [createdBatchIds]
    );
    assert.equal(Number(proofsAfterRevert.cnt), 4, 'Expected draw_batch_proofs preserved after revert');

    const bsmProofAfterRevert = await verifyDrawBatchProof(pool, bsmBatch.batch_id);
    assert.equal(bsmProofAfterRevert.status, 'MATCH', 'Expected historical proof verification MATCH on REVERTED batch');
    assert.equal(bsmProofAfterRevert.winner_source_table, 'winners_reverted');

    // Re-draw BSM on the same location after revert -> must get a brand new batch_id while old REVERTED history remains
    const freshBsm = await executeCompleteDrawBatch(pool, { drawLevel: 'BSM', zsmId, scopeId: locationId, adminUserId: 1 });
    createdBatchIds.push(freshBsm.batch_id);
    assert.ok(!createdBatchIds.slice(0, 4).includes(freshBsm.batch_id), 'Expected new batch_id after revert');
    const freshProof = await verifyDrawBatchProof(pool, freshBsm.batch_id);
    assert.equal(freshProof.status, 'MATCH');
    await revertDrawBatch(pool, freshBsm.batch_id, 1, '127.0.0.1', 'verify-weighted-draw cleanup fresh draw');

    console.log(`PASS: All reverted batches moved to winners_reverted, proofs intact, stock restored, and re-draw produced fresh batch.`);
  } finally {
    // Clean up temporary synthetic fixtures so test DB stays pristine
    try {
      if (createdBatchIds.length > 0) {
        await pool.query('DELETE FROM winners WHERE batch_id IN (?)', [createdBatchIds]);
        await pool.query('DELETE FROM winners_reverted WHERE batch_id IN (?)', [createdBatchIds]).catch(() => { });
        await pool.query('DELETE FROM draw_batch_proofs WHERE batch_id IN (?)', [createdBatchIds]).catch(() => { });
        await pool.query('DELETE FROM draw_revert_audit_logs WHERE batch_id IN (?)', [createdBatchIds]).catch(() => { });
        await pool.query('DELETE FROM draw_audits WHERE batch_id IN (?)', [createdBatchIds]).catch(() => { });
        await pool.query('DELETE FROM draw_batches WHERE batch_id IN (?)', [createdBatchIds]);
      }
      if (createdCouponIds.length > 0) {
        await pool.query('DELETE FROM customer_coupons WHERE coupon_id IN (?)', [createdCouponIds]);
        await pool.query('DELETE FROM coupons WHERE id IN (?)', [createdCouponIds]);
      }
      if (createdCustomerIds.length > 0) {
        await pool.query('DELETE FROM customers WHERE id IN (?)', [createdCustomerIds]);
      }
      if (unmappedRetailerId) await pool.query('DELETE FROM retailers WHERE id = ?', [unmappedRetailerId]);
      if (retailerId) await pool.query('DELETE FROM retailers WHERE id = ?', [retailerId]);
      if (locationId) {
        await pool.query('DELETE FROM bsm_locations WHERE location_id = ?', [locationId]);
        await pool.query('DELETE FROM locations WHERE id = ?', [locationId]);
      }
      if (zsmId) {
        await pool.query('DELETE FROM zsm_prize_inventory WHERE zsm_id = ?', [zsmId]);
        await pool.query('DELETE FROM zsm_draw_rules WHERE zsm_id = ?', [zsmId]);
      }
      for (const hid of [bsmId, asmId, rsmId, zsmId]) {
        if (hid) await pool.query('DELETE FROM hierarchy_users WHERE id = ?', [hid]);
      }
    } catch (cleanupErr) {
      console.error('Cleanup warning:', cleanupErr);
    }
  }
}

async function main() {
  const pool = getPool();
  try {
    const safety = await verifyTestEnvironmentSafety(pool);
    if (!safety.allowed) {
      throw new Error(`SAFETY ABORT: ${safety.rejectionReason}`);
    }
    console.log(`Environment verified safe for testing: DB="${safety.dbName}"`);

    await runInMemorySimulation();
    await runFullHierarchyCycleTest(pool);
    console.log('\nALL WEIGHTED DRAW VERIFICATION CHECKS PASSED!');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
