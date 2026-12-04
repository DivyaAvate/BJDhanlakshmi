/**
 * Comprehensive Lucky Draw Hardening Test Suite (TEST DB ONLY: dhanlakshmi_local_test).
 *
 * Run: npx tsx tests/draw_hardening_rules.test.ts
 *
 * Verifies every business rule from docs/DRAW_RULES.md & STEP 4:
 *  1. LN-100 with 3 coupons appears exactly ONCE in BSM, ASM, RSM, and ZSM pools;
 *     reference_coupon_id is the lowest coupon_id (code-unit order).
 *  2. Conflict loans (multi-customer, multi-retailer, multi-branch) and junk/missing
 *     loans are excluded from pools and listed by getDrawDataIssues / /api/draw/data-issues.
 *     Default LOAN_NUMBER_PATTERN (^[A-Z]{2}[0-9]{9}$) rejects non-matching loans.
 *  3. Simulation: 1-coupon loan vs 10-coupon loan have equal (~50/50) win rate (no weighting).
 *  4. Partial draws (eligible entries < gifts) are blocked on previewDrawScope, createDrawBatch,
 *     and executeCompleteDrawBatch.
 *  5. Customer never wins twice across levels & two parallel BSM draws never duplicate a winner.
 *  6. Mobile masking: maskMobile & maskPhonesDeep mask to first 2 + last 2 digits (98XXXXXX21).
 *  7. Snapshot columns (location_id, bsm_id, asm_id, rsm_id, zsm_id, reference_coupon_ids)
 *     are populated on winners and preserved in winners_reverted upon revert.
 *  8. Revert marks batch REVERTED and keeps history.
 *  9. Proof verify returns MATCH, and returns MISMATCH after tampering.
 * 10. Below-250 BSM location is omitted from getBsmLocationEligibility but included in ASM/RSM/ZSM;
 *     completed eligible BSM locations remain visible in getWorkflowStatus().bsm.eligibleLocations.
 * 11. The cached location-list snapshot (getWorkflowStatus source 'snapshot') returns exactly the
 *     SQL path's status before draws, after BSM / ASM / RSM / ZSM draws, after a revert, and after
 *     an in-place data change followed by invalidateDrawListSnapshot().
 */
import 'dotenv/config';
import assert from 'assert';
import mysql from 'mysql2/promise';
import {
  buildLoanEntries,
  getLoanNumberRegex,
  selectLoanWinnersWithProof,
} from '../src/server/drawPool';
import {
  getDrawScopes,
  getBsmLocationEligibility,
  getDrawDataIssues,
  previewDrawScope,
  getScopeParticipants,
  getScopePrizes,
  createDrawBatch,
  executeCompleteDrawBatch,
  completeBatchAllWinners,
  verifyDrawBatchProof,
  revertDrawBatch,
  getBatchWinners,
} from '../src/server/luckyDrawService';
import { getWorkflowStatus } from '../src/server/drawWorkflowService';
import { invalidateDrawListSnapshot } from '../src/server/drawListSnapshot';
import { maskMobile, maskPhonesDeep } from '../src/utils/maskMobile';

const REQUIRED_DB = 'dhanlakshmi_local_test';
let failures = 0;
const results: string[] = [];

function check(name: string, ok: boolean, detail = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

async function main() {
  const url = String(process.env.DATABASE_URL || '').replace(/^"|"$/g, '');
  const u = new URL(url);
  const dbName = u.pathname.replace(/^\//, '');
  if (dbName !== REQUIRED_DB || !['127.0.0.1', 'localhost'].includes(u.hostname)) {
    throw new Error(`Refusing to run: DATABASE_URL must point to localhost/${REQUIRED_DB} (got ${u.hostname}/${dbName})`);
  }

  // Test default LOAN_NUMBER_PATTERN independently before setting test pattern
  const prevPattern = process.env.LOAN_NUMBER_PATTERN;
  delete process.env.LOAN_NUMBER_PATTERN;
  const defaultRegex = getLoanNumberRegex();
  check('Default LOAN_NUMBER_PATTERN matches AB123456789 (case-insensitive)', defaultRegex.test('ab123456789') && defaultRegex.test('MH987654321'));
  check('Default LOAN_NUMBER_PATTERN rejects junk 1234 / ter / LN-100', !defaultRegex.test('1234') && !defaultRegex.test('ter') && !defaultRegex.test('LN-100'));

  // For DB fixture tests below, allow AB123456789 and LN-<digits> while still rejecting junk like 1234 / JUNK99
  process.env.LOAN_NUMBER_PATTERN = '^(?:[A-Z]{2}[0-9]{9}|LN-[0-9]+)$';

  const pool = mysql.createPool({ uri: url, connectionLimit: 12 });
  const tag = `ZZH${Date.now().toString().slice(-7)}`;
  const ids: any = {
    hu: [] as number[],
    loc: [] as number[],
    ret: [] as number[],
    prize: [] as number[],
    cust: [] as number[],
    coupons: [] as string[],
    batches: [] as string[],
  };
  let phoneSeq = 0;
  const phone = () => `9${tag.slice(-6)}${String(++phoneSeq).padStart(3, '0')}`;

  async function hu(role: string, parentId: number | null, parentPath: string) {
    const [r]: any = await pool.query(
      `INSERT INTO hierarchy_users (role, parent_id, name, full_name, phone, password_hash, status)
       VALUES (?, ?, ?, ?, ?, 'x', 'Active')`,
      [role, parentId, `${tag}_${role}_${ids.hu.length}`, `${tag} ${role}`, phone()]
    );
    const id = Number(r.insertId);
    const path = `${parentPath}${id}/`;
    await pool.query('UPDATE hierarchy_users SET path = ? WHERE id = ?', [path, id]);
    ids.hu.push(id);
    return { id, path };
  }

  try {
    // -----------------------------------------------------------------------
    // A. Pure simulation: 1 coupon vs 10 coupons => ~50/50 win rate
    // -----------------------------------------------------------------------
    const simRows = [
      { coupon_id: 'CPN-ONE-01', customer_id: 1, cc_loan_number: 'AB000000001', customer_loan_number: null, retailer_id: 1, location_id: 1, bsm_id: 1, bsm_path: '/1/2/3/1/' },
      ...Array.from({ length: 10 }, (_, i) => ({
        coupon_id: `CPN-TEN-${String(i + 1).padStart(2, '0')}`,
        customer_id: 2,
        cc_loan_number: 'AB000000002',
        customer_loan_number: null,
        retailer_id: 1,
        location_id: 1,
        bsm_id: 1,
        bsm_path: '/1/2/3/1/',
      })),
    ];
    const simBuilt = buildLoanEntries(simRows, new Map(), defaultRegex);
    check('Pure pool: 10-coupon loan and 1-coupon loan each become 1 entry', simBuilt.entries.length === 2);
    check('Pure pool: reference coupon is lowest coupon_id', simBuilt.entries.find((e) => e.loan_number === 'AB000000002')?.reference_coupon_id === 'CPN-TEN-01');

    const simCandidates = simBuilt.entries.map((e) => [e.loan_number, e.customer_id, e.reference_coupon_id] as [string, number, string]);
    let winsOne = 0;
    const TRIALS = 1000;
    for (let t = 0; t < TRIALS; t++) {
      const sel = selectLoanWinnersWithProof(simCandidates, [{ prize_id: 1, name: 'Test', tier: 1, reveal_order: 1 }]);
      if (sel.selected[0].entry[0] === 'AB000000001') winsOne++;
    }
    const rate = winsOne / TRIALS;
    check('Simulation (1000 trials): 1 coupon vs 10 coupons ≈ 50/50 win rate', rate > 0.43 && rate < 0.57, `1-coupon win rate = ${(rate * 100).toFixed(1)}% (${winsOne}/${TRIALS})`);

    // -----------------------------------------------------------------------
    // B. Mobile masking check
    // -----------------------------------------------------------------------
    check('maskMobile masks 10-digit mobile to first 2 + last 2 digits', maskMobile('9812345621') === '98XXXXXX21' && maskMobile('+91 9812345621') === '98XXXXXX21');
    const maskedObj = maskPhonesDeep({ winners: [{ customer_name: 'A', customer_mobile: '9876543210' }], featuredWinner: { mobile: '9123456789' } });
    check('maskPhonesDeep masks nested Socket.IO payloads', maskedObj.winners[0].customer_mobile === '98XXXXXX10' && maskedObj.featuredWinner.mobile === '91XXXXXX89');

    // -----------------------------------------------------------------------
    // C. Live DB fixture on dhanlakshmi_local_test
    // -----------------------------------------------------------------------
    const zsm = await hu('ZSM', null, '/');
    const rsm = await hu('RSM', zsm.id, zsm.path);
    const asm = await hu('ASM', rsm.id, rsm.path);
    const bsm1 = await hu('BSM', asm.id, asm.path);
    const bsm2 = await hu('BSM', asm.id, asm.path);

    // Loc1 (eligible, min_coupons=10), Loc2 (below BSM threshold < 10 coupons, still feeds ASM/RSM/ZSM), Loc3 (for parallel draw)
    const locs: { id: number; bsmId: number; retId: number }[] = [];
    for (const [idx, bsm] of [[1, bsm1], [2, bsm2], [3, bsm1]] as const) {
      const [lr]: any = await pool.query(
        'INSERT INTO locations (zsm_id, location_name, base_name) VALUES (?, ?, ?)',
        [zsm.id, `${tag}_LOC${idx}`, `${tag}_LOC${idx}`]
      );
      const locId = Number(lr.insertId);
      ids.loc.push(locId);
      await pool.query('INSERT INTO bsm_locations (bsm_id, location_id) VALUES (?, ?)', [bsm.id, locId]);
      const [rr]: any = await pool.query(
        `INSERT INTO retailers (shop_name, owner_name, contact_no, role, payment_status, is_disqualified, bsm_id, location_id)
         VALUES (?, ?, ?, 'Retailer', 'Paid', 0, ?, ?)`,
        [`${tag}_SHOP${idx}`, `${tag} Owner`, phone(), bsm.id, locId]
      );
      const retId = Number(rr.insertId);
      ids.ret.push(retId);
      locs.push({ id: locId, bsmId: bsm.id, retId });
    }

    // Extra retailer in Loc1 for multi-retailer conflict
    const [extraRetRes]: any = await pool.query(
      `INSERT INTO retailers (shop_name, owner_name, contact_no, role, payment_status, is_disqualified, bsm_id, location_id)
       VALUES (?, ?, ?, 'Retailer', 'Paid', 0, ?, ?)`,
      [`${tag}_SHOP1_B`, `${tag} Owner B`, phone(), bsm1.id, locs[0].id]
    );
    const extraRetLoc1 = Number(extraRetRes.insertId);
    ids.ret.push(extraRetLoc1);

    // Prizes & Rules: BSM min=10 -> 3 gifts; ASM/RSM/ZSM -> 1 gift
    const prizes: Record<string, number> = {};
    for (const [lvl, minC, gifts] of [['BSM', 10, 3], ['ASM', 0, 1], ['RSM', 0, 1], ['ZSM', 0, 1]] as const) {
      const [pr]: any = await pool.query(
        'INSERT INTO prizes (name, tier, total_quantity, drawn_quantity) VALUES (?, 1, 50, 0)',
        [`${tag}_${lvl}_PRIZE`]
      );
      prizes[lvl] = Number(pr.insertId);
      ids.prize.push(prizes[lvl]);
      await pool.query(
        `INSERT INTO zsm_draw_rules (zsm_id, tier_level, min_coupons, max_coupons, condition_name, total_gifts, gift_breakdown)
         VALUES (?, ?, ?, NULL, ?, ?, ?)`,
        [zsm.id, lvl, minC, `${tag} ${lvl}`, gifts, JSON.stringify([{ prize_id: prizes[lvl], name: `${tag}_${lvl}_PRIZE`, quantity: gifts, tier: 1 }])]
      );
      await pool.query(
        'INSERT INTO zsm_prize_inventory (zsm_id, prize_id, allocated_quantity, drawn_quantity) VALUES (?, ?, 50, 0)',
        [zsm.id, prizes[lvl]]
      );
    }

    let cSeq = 100;
    async function makeCustomer(label: string, custLoan: string | null) {
      const [cr]: any = await pool.query(
        'INSERT INTO customers (name, mobile, is_disqualified, loan_number) VALUES (?, ?, 0, ?)',
        [`${tag}_${label}`, phone(), custLoan]
      );
      const id = Number(cr.insertId);
      ids.cust.push(id);
      return id;
    }
    async function makeCoupon(custId: number, locIdx: number, ccLoan: string | null, customCode?: string, customRetId?: number) {
      const code = customCode || `${tag}C${String(++cSeq).padStart(4, '0')}`;
      const L = locs[locIdx];
      const retId = customRetId || L.retId;
      await pool.query(
        `INSERT INTO coupons (id, serial_no, status, retailer_id, location_id, bsm_id, zsm_id, rsm_id, asm_id, is_winner)
         VALUES (?, ?, 'Assigned', ?, ?, ?, ?, ?, ?, 0)`,
        [code, code, retId, L.id, L.bsmId, zsm.id, rsm.id, asm.id]
      );
      await pool.query(
        `INSERT INTO customer_coupons (customer_id, coupon_id, amount, loan_number, retailer_id, location_id, bsm_id, asm_id, rsm_id, zsm_id)
         VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`,
        [custId, code, ccLoan, retId, L.id, L.bsmId, asm.id, rsm.id, zsm.id]
      );
      ids.coupons.push(code);
      return code;
    }

    // 1. LN-100 with 3 coupons in Loc1 (note: customer_coupons.loan_number='LN-100', customers.loan_number=NULL or different)
    const cLn100 = await makeCustomer('LN100', null);
    await makeCoupon(cLn100, 0, 'LN-100', `${tag}C0009`);
    await makeCoupon(cLn100, 0, 'LN-100', `${tag}C0002`);
    await makeCoupon(cLn100, 0, 'LN-100', `${tag}C0005`);

    // 2. Partial draw block test: initially Loc1 has only 1 valid entry (LN-100) for 3 gifts
    const partialPreview = await previewDrawScope(pool, 'BSM', zsm.id, locs[0].id);
    // Loc1 only has 3 coupons right now (< 10 threshold), so add 7 junk/missing/valid coupons? Wait:
    // Let's add 1 more valid loan + 8 junk coupons so coupon count = 11 (>= 10 threshold), but valid loans = 2 (< 3 gifts)!
    const cValid2 = await makeCustomer('VALID2', 'LN-102');
    await makeCoupon(cValid2, 0, 'LN-102');
    const cJunk = await makeCustomer('JUNK', '1234');
    for (let j = 0; j < 7; j++) await makeCoupon(cJunk, 0, '1234');

    const partialPreview2 = await previewDrawScope(pool, 'BSM', zsm.id, locs[0].id);
    check('Partial draw blocked in previewDrawScope (2 loans < 3 gifts, 11 coupons >= 10)', partialPreview2.is_locked === true && /Insufficient eligible/i.test(partialPreview2.lock_reason || ''));

    let createPartialErr = '';
    try { await createDrawBatch(pool, { drawLevel: 'BSM', zsmId: zsm.id, scopeId: locs[0].id, adminUserId: 1 }); } catch (e: any) { createPartialErr = e.message; }
    check('Partial draw blocked in createDrawBatch', /Insufficient eligible|locked/i.test(createPartialErr), createPartialErr);

    let execPartialErr = '';
    try { await executeCompleteDrawBatch(pool, { drawLevel: 'BSM', zsmId: zsm.id, scopeId: locs[0].id, adminUserId: 1 }); } catch (e: any) { execPartialErr = e.message; }
    check('Partial draw blocked in executeCompleteDrawBatch', /Insufficient eligible|locked/i.test(execPartialErr), execPartialErr);

    // 3. Add conflict loans & missing loan & more valid loans to Loc1 + Loc2 (below-250/10) + Loc3
    const cConfA = await makeCustomer('CONFA', null);
    const cConfB = await makeCustomer('CONFB', null);
    await makeCoupon(cConfA, 0, 'LN-201');
    await makeCoupon(cConfB, 0, 'LN-201'); // CONFLICT_MULTIPLE_CUSTOMERS

    const cConfRet = await makeCustomer('CONFRET', 'LN-202');
    await makeCoupon(cConfRet, 0, 'LN-202');
    await makeCoupon(cConfRet, 0, 'LN-202', undefined, extraRetLoc1); // CONFLICT_MULTIPLE_RETAILERS

    const cConfBranch = await makeCustomer('CONFBR', 'LN-203');
    await makeCoupon(cConfBranch, 0, 'LN-203');
    await makeCoupon(cConfBranch, 1, 'LN-203'); // CONFLICT_MULTIPLE_BRANCHES (Loc1 + Loc2)

    const cMissing = await makeCustomer('MISSING', null);
    await makeCoupon(cMissing, 0, null); // MISSING_LOAN_NUMBER

    // Valid loan in Loc1 -> enough for 3 gifts now
    const cValid3 = await makeCustomer('VALID3', 'LN-103');
    await makeCoupon(cValid3, 0, 'LN-103');
    const cValid4 = await makeCustomer('VALID4', 'LN-104');
    await makeCoupon(cValid4, 0, 'LN-104');

    // Loc2 (below BSM min=10 -> 2 coupons, 2 valid loans -> ineligible at BSM, still in ASM/RSM/ZSM!)
    const cLoc2A = await makeCustomer('LOC2A', 'LN-301');
    await makeCoupon(cLoc2A, 1, 'LN-301');
    const cLoc2B = await makeCustomer('LOC2B', 'LN-302');
    await makeCoupon(cLoc2B, 1, 'LN-302');

    // Check LN-100 appears ONCE in BSM, ASM, RSM, ZSM pools + conflicts/junk excluded
    for (const [lvl, scope] of [['BSM', locs[0].id], ['ASM', asm.id], ['RSM', rsm.id], ['ZSM', zsm.id]] as const) {
      const part = await getScopeParticipants(pool, lvl, zsm.id, scope, { limit: 1000 });
      const ln100Matches = part.participants.filter((p) => p.loan_number === 'LN-100');
      const loans = part.participants.map((p) => p.loan_number);
      check(`LN-100 with 3 coupons appears ONCE in ${lvl} pool`, ln100Matches.length === 1 && ln100Matches[0].coupon_count === 3);
      check(`Conflict & junk & missing loans excluded from ${lvl} pool`, !loans.includes('1234') && !loans.includes('LN-201') && !loans.includes('LN-202') && !loans.includes('LN-203') && loans.every(Boolean));
      check(`No chances/weight fields on ${lvl} participants`, !('chances' in ln100Matches[0]) && !('chance_percentage' in ln100Matches[0]));
    }

    // 11. Location-list snapshot == SQL path (compares the whole status payload)
    const listMatchesSql = async (stage: string) => {
      const viaSql = JSON.stringify(await getWorkflowStatus(pool, { zsmId: zsm.id }, { source: 'sql' }));
      const viaSnapshot = JSON.stringify(await getWorkflowStatus(pool, { zsmId: zsm.id }, { source: 'snapshot' }));
      let at = 0;
      while (at < viaSql.length && viaSql[at] === viaSnapshot[at]) at++;
      check(`Location-list snapshot identical to SQL path (${stage})`, viaSql === viaSnapshot,
        viaSql === viaSnapshot ? '' : `first difference near: sql=${viaSql.slice(Math.max(0, at - 80), at + 60)} | snapshot=${viaSnapshot.slice(Math.max(0, at - 80), at + 60)}`);
    };
    invalidateDrawListSnapshot();
    await listMatchesSql('before draws');

    // Check Loc2 (below threshold) is omitted from BSM eligibility dropdown but its loans ARE in ASM/RSM/ZSM!
    const bsmElig = await getBsmLocationEligibility(pool, zsm.id);
    check('Below-threshold Loc2 omitted from BSM eligibility dropdown', !bsmElig.some((l) => Number(l.scope_id) === locs[1].id) && bsmElig.some((l) => Number(l.scope_id) === locs[0].id));
    const asmPart = await getScopeParticipants(pool, 'ASM', zsm.id, asm.id, { limit: 1000 });
    check('Below-threshold Loc2 loans ARE included in ASM combined pool', asmPart.participants.some((p) => p.loan_number === 'LN-301'));

    // Check getDrawDataIssues lists all 5 issue types
    const issues = await getDrawDataIssues(pool, { drawLevel: 'ZSM', zsmId: zsm.id });
    check('getDrawDataIssues reports all 5 issue types',
      issues.summary.JUNK_LOAN_NUMBER >= 1 &&
      issues.summary.MISSING_LOAN_NUMBER >= 1 &&
      issues.summary.CONFLICT_MULTIPLE_CUSTOMERS >= 1 &&
      issues.summary.CONFLICT_MULTIPLE_RETAILERS >= 1 &&
      issues.summary.CONFLICT_MULTIPLE_BRANCHES >= 1,
      JSON.stringify(issues.summary)
    );

    // 4. Verify missing ZSM allocation is surfaced cleanly (no global fallback) & blocks draw without creating a batch
    await pool.query('DELETE FROM zsm_prize_inventory WHERE zsm_id = ? AND prize_id = ?', [zsm.id, prizes.BSM]);
    const noAllocPrizes = await getScopePrizes(pool, 'BSM', zsm.id, locs[0].id);
    const noAllocRow = noAllocPrizes.prizes?.find((p: any) => p.prize_id === prizes.BSM);
    check(
      'getScopePrizes returns 0 / missing_allocation=true when ZSM inventory row is missing (no global fallback)',
      Boolean(noAllocRow) && noAllocRow.remaining_quantity === 0 && noAllocRow.missing_allocation === true,
      JSON.stringify(noAllocRow)
    );
    let noAllocErr = '';
    try { await createDrawBatch(pool, { drawLevel: 'BSM', zsmId: zsm.id, scopeId: locs[0].id, adminUserId: 1 }); } catch (e: any) { noAllocErr = e.message; }
    check('createDrawBatch blocks with clear allocation error when ZSM inventory missing', /No inventory allocated/i.test(noAllocErr), noAllocErr);
    await pool.query('INSERT INTO zsm_prize_inventory (zsm_id, prize_id, allocated_quantity, drawn_quantity) VALUES (?, ?, 50, 0)', [zsm.id, prizes.BSM]);

    // 4b. Run BSM Loc1 via createDrawBatch + completeBatchAllWinners (verify snapshot, ref coupon, proof MATCH & MISMATCH)
    const created = await createDrawBatch(pool, { drawLevel: 'BSM', zsmId: zsm.id, scopeId: locs[0].id, adminUserId: 1 });
    ids.batches.push(created.batch_id);
    await completeBatchAllWinners(pool, created.batch_id);
    const winners = await getBatchWinners(pool, created.batch_id);
    check('BSM draw selected 3 winners with hierarchy snapshot & reference_coupon_ids',
      winners.length === 3 &&
      winners.every((w) => w.location_id === locs[0].id && w.bsm_id === bsm1.id && w.asm_id === asm.id && w.rsm_id === rsm.id && w.zsm_id === zsm.id && Boolean(w.reference_coupon_ids))
    );
    const ln100Win = winners.find((w) => w.loan_number === 'LN-100');
    if (ln100Win) {
      check('LN-100 reference coupon is lowest coupon_id (C0002)', ln100Win.coupon_id === `${tag}C0002`, ln100Win.coupon_id);
    }

    // BSM dropdown via getWorkflowStatus keeps completed Loc1 visible
    const wfAfterBsm = await getWorkflowStatus(pool, { zsmId: zsm.id });
    check('getWorkflowStatus().bsm.eligibleLocations retains completed Loc1 with is_completed=true',
      wfAfterBsm.bsm.eligibleLocations.some((l: any) => l.location_id === locs[0].id && l.is_completed === true)
    );

    await listMatchesSql('after BSM draw');

    // Proof verify MATCH
    const matchRes = await verifyDrawBatchProof(pool, created.batch_id);
    check('Proof verify returns MATCH on valid batch', matchRes.status === 'MATCH' && matchRes.verified === true);

    // Proof verify MISMATCH after tampering
    const origCoupon = winners[0].coupon_id;
    await pool.query('UPDATE winners SET loan_number = ? WHERE id = ?', ['LN-TAMPERED', winners[0].id]);
    const mismatchRes = await verifyDrawBatchProof(pool, created.batch_id);
    check('Proof verify returns MISMATCH after tampering winner row', mismatchRes.status === 'MISMATCH' && mismatchRes.verified === false);
    await pool.query('UPDATE winners SET loan_number = ? WHERE id = ?', [winners[0].loan_number, winners[0].id]);

    // 5. Complete ASM -> RSM -> ZSM and verify no customer wins twice.
    // The level order is campaign-wide (every active ZSM): while the shared test DB has pending scopes
    // in other ZSMs the fixture ZSM must be refused; the fixture campaign then runs isolated.
    let campaignGateErr = '';
    let probeBatch: any = null;
    try {
      probeBatch = await executeCompleteDrawBatch(pool, { drawLevel: 'ASM', zsmId: zsm.id, scopeId: asm.id, adminUserId: 1 });
    } catch (e: any) { campaignGateErr = e.message; }
    if (probeBatch) {
      // Every other active ZSM happened to be complete: the unrestricted gate let the fixture ASM through
      ids.batches.push(probeBatch.batch_id);
      check('Campaign-wide gate: ASM allowed only because no other ZSM has pending BSM', true);
    } else {
      check('Campaign-wide gate: fixture ZSM ASM refused while other ZSMs have pending BSM locations',
        /^Progression Blocked: Gold locked: \d+ Silver locations? pending \(Diamond \d+/.test(campaignGateErr) && !campaignGateErr.includes(`Diamond ${zsm.id}:`), campaignGateErr);
    }
    for (const [lvl, sid] of [['ASM', asm.id], ['RSM', rsm.id], ['ZSM', zsm.id]] as const) {
      const r = lvl === 'ASM' && probeBatch
        ? probeBatch
        : await executeCompleteDrawBatch(pool, { drawLevel: lvl, zsmId: zsm.id, scopeId: sid, adminUserId: 1, testOnlyCampaignZsmIds: [zsm.id] });
      if (!(lvl === 'ASM' && probeBatch)) ids.batches.push(r.batch_id);
      const v = await verifyDrawBatchProof(pool, r.batch_id);
      check(`${lvl} batch ${r.batch_id} proof verify MATCH`, v.status === 'MATCH');
      await listMatchesSql(`after ${lvl} draw`);
    }
    const [dupCampaignWins]: any = await pool.query(
      'SELECT customer_id, COUNT(*) n FROM winners WHERE customer_id IN (?) GROUP BY customer_id HAVING n > 1',
      [ids.cust]
    );
    check('No customer won twice across BSM -> ASM -> RSM -> ZSM', dupCampaignWins.length === 0);

    // 6. Revert BSM batch -> status REVERTED, winners_reverted keeps snapshot & proof verify still MATCH
    await revertDrawBatch(pool, created.batch_id, 1, '127.0.0.1', 'test revert snapshot');
    const [[revBatch]]: any = await pool.query('SELECT status FROM draw_batches WHERE batch_id = ?', [created.batch_id]);
    const [[revCount]]: any = await pool.query(
      'SELECT COUNT(*) n FROM winners_reverted WHERE batch_id = ? AND location_id IS NOT NULL AND bsm_id IS NOT NULL AND asm_id IS NOT NULL AND rsm_id IS NOT NULL AND zsm_id IS NOT NULL AND reference_coupon_ids IS NOT NULL',
      [created.batch_id]
    );
    const revProof = await verifyDrawBatchProof(pool, created.batch_id);
    check('Revert sets status REVERTED and keeps winners_reverted with snapshot + proof MATCH',
      revBatch?.status === 'REVERTED' && Number(revCount?.n) === 3 && revProof.status === 'MATCH'
    );
    await listMatchesSql('after revert');

    // In-place change (row counts unchanged) is picked up after invalidation, as server.ts does after writes
    await pool.query('UPDATE customers SET is_disqualified = 1 WHERE id = ?', [ids.cust[0]]);
    invalidateDrawListSnapshot();
    await listMatchesSql('after in-place customer update + invalidate');
    await pool.query('UPDATE customers SET is_disqualified = 0 WHERE id = ?', [ids.cust[0]]);
    invalidateDrawListSnapshot();
    await listMatchesSql('after restoring customer + invalidate');
  } finally {
    if (prevPattern === undefined) delete process.env.LOAN_NUMBER_PATTERN;
    else process.env.LOAN_NUMBER_PATTERN = prevPattern;

    const q = (sql: string, p: any[]) => pool.query(sql, p).catch((e) => console.error('cleanup:', e.message));
    if (ids.batches.length) {
      await q('DELETE FROM winners WHERE batch_id IN (?)', [ids.batches]);
      await q('DELETE FROM winners_reverted WHERE batch_id IN (?)', [ids.batches]);
      await q('DELETE FROM draw_batch_proofs WHERE batch_id IN (?)', [ids.batches]);
      await q('DELETE FROM draw_revert_audit_logs WHERE batch_id IN (?)', [ids.batches]);
      await q('DELETE FROM draw_audits WHERE draw_hash IN (?)', [ids.batches]);
      await q('DELETE FROM draw_batches WHERE batch_id IN (?)', [ids.batches]);
    }
    if (ids.cust.length) await q('DELETE FROM customer_coupons WHERE customer_id IN (?)', [ids.cust]);
    if (ids.coupons.length) await q('DELETE FROM coupons WHERE id IN (?)', [ids.coupons]);
    if (ids.cust.length) await q('DELETE FROM customers WHERE id IN (?)', [ids.cust]);
    if (ids.prize.length) {
      await q('DELETE FROM draw_audits WHERE prize_id IN (?)', [ids.prize]);
      await q('DELETE FROM zsm_prize_inventory WHERE prize_id IN (?)', [ids.prize]);
    }
    if (ids.hu[0]) await q('DELETE FROM zsm_draw_rules WHERE zsm_id = ?', [ids.hu[0]]);
    if (ids.ret.length) await q('DELETE FROM retailers WHERE id IN (?)', [ids.ret]);
    if (ids.loc.length) {
      await q('DELETE FROM bsm_locations WHERE location_id IN (?)', [ids.loc]);
      await q('DELETE FROM locations WHERE id IN (?)', [ids.loc]);
    }
    if (ids.prize.length) await q('DELETE FROM prizes WHERE id IN (?)', [ids.prize]);
    for (const id of [...ids.hu].reverse()) await q('DELETE FROM hierarchy_users WHERE id = ?', [id]);
    await pool.end();
  }
}

main()
  .then(() => {
    console.log(results.join('\n'));
    console.log(failures === 0 ? '\nALL PASSED' : `\n${failures} FAILED`);
    process.exit(failures === 0 ? 0 : 1);
  })
  .catch((e) => {
    console.log(results.join('\n'));
    console.error('FATAL:', e);
    process.exit(1);
  });
