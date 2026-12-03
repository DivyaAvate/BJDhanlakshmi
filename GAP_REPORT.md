# Lucky Draw: Gap Report vs `docs/DRAW_RULES.md`

**Date:** 2026-12-03 · **Scope:** Phase 1 (read-only inspection) · **Data:** `dhanlakshmi_live_local` (local copy of the 2026-12-02 production dump, migrations applied, **0 winners, 0 batches**)
**Authority:** `docs/DRAW_RULES.md` wins over code. Anything the doc does not settle is listed under **Open questions**, not decided here.

> Row-level samples (real loan numbers and customer IDs) are in `scratch/gap_report_samples_live_local.txt`, which is gitignored. This report contains counts and IDs only, no names or mobiles.

---

## 0. Top findings (read these first)

| # | Finding | Impact |
|---|---|---|
| 1 | **Draw unit is WEIGHTED by coupon** (`selectWinnersWithProof`, "more coupons = more chances") | Violates §5/§9/§13. Must change. |
| 2 | **Which `loan_number` is "the" loan is ambiguous in the data.** `customer_coupons.loan_number` is almost unique per row (118,808 distinct over 118,826 rows), but `customers.loan_number` holds **one** loan per customer. **6,920 cc rows (6,237 customers)** carry a different loan than their customer record. The code uses `COALESCE(customers.loan_number, cc.loan_number)`, so today the customer-level loan silently wins. | Changes the pool size and who gets excluded as a "conflict". **Blocking decision (Q1).** |
| 3 | **`zsm_prize_inventory` has rows only for the 11 ZSM-117 prizes.** The BSM tier prizes (Wall Clock, Iron, Cooler, Cycle, E-Bike, …), the ASM Activa (#70) and the RSM Alto (#44) have **no per-ZSM inventory**. The code requires a per-ZSM row and never falls back. | **Every BSM, ASM and RSM draw is blocked on live data today** ("No inventory allocated for prize …"). Needs the approved allocation source (Q2). |
| 4 | The operator screen (`HierarchicalDrawWorkflow` → `/api/draw/batch/create` → `createDrawBatch`) **allows undersubscribed partial draws** ("Top N prizes awarded by tier priority"), while `executeCompleteDrawBatch` blocks them. | Inconsistent. Per instruction, both must block. |
| 5 | Winner screens: `PostDrawWinnersAnnouncement` shows the **full mobile**. Socket payloads to LiveScreen carry the full mobile (LiveScreen masks only at render time). | §6 masking gap. |
| 6 | Winners store no hierarchy snapshot. BSM/ASM/RSM/ZSM is resolved at read time from the retailer's *current* mapping. | §6 gap. Fix with snapshot columns. |
| 7 | Live dump contains test/junk loan numbers (`1234`, `123456`, `ter`, `t8889`, …). 1,514 cc rows don't match the dominant `XX#########` format, 221 are shorter than 6 characters. | Possible ineligible entries (§5). No approved validation rule exists (Q4). |

---

## 1. Rule-by-rule table

Legend: **OK** compliant · **GAP** missing or wrong, fix is clear · **CONFLICT** code actively contradicts doc · **UNKNOWN** needs a business decision.
File references are to the current working tree (uncommitted changes included).

### A. Draw unit (§5, §9, §13)

| Rule | Current behaviour | Status | Fix needed |
|---|---|---|---|
| §13 Pool = DISTINCT loan_number; one entry per loan | `prepareSortedTickets` keeps **one ticket per coupon** ([luckyDrawService.ts:187-214](src/server/luckyDrawService.ts#L187-L214)); doc comment "Every eligible coupon row is one ticket (more coupons = more chances)" ([:247-255](src/server/luckyDrawService.ts#L247-L255), [:318-322](src/server/luckyDrawService.ts#L318-L322)) | **CONFLICT** | Dedupe by trimmed loan_number before shuffling |
| §13 Never multiple chances per loan | `createDrawBatch` "each eligible coupon remains its own weighted ticket" ([:2212-2224](src/server/luckyDrawService.ts#L2212-L2224)), same in `executeCompleteDrawBatch` ([:2685-2697](src/server/luckyDrawService.ts#L2685-L2697)) | **CONFLICT** | Same |
| §13 Coupon numbers only for reference/audit; must not determine selection | Canonical candidate order is by `coupon_id` ([:205-211](src/server/luckyDrawService.ts#L205-L211)); proof `candidates_json` = `[coupon_id, customer_id, loan]` tuples ([:272-278](src/server/luckyDrawService.ts#L272-L278)) | **CONFLICT** | Candidates = sorted unique loan_numbers; new algorithm version (V1 proofs stay verifiable; none exist on live) |
| §13 Winning entry is the loan; resolve customer and retailer from records | Winner row is whichever *coupon* won; customer/retailer come from that coupon | GAP | Resolve from the loan's records; reference coupon = deterministic (lowest coupon_id) |
| Participants API/UI show no odds | `coupon_count`, `chances`, `chance_percentage` built in [:1760-1774](src/server/luckyDrawService.ts#L1760-L1774), [:1913-1949](src/server/luckyDrawService.ts#L1913-L1949); UI shows "% weight" ([AdminDrawsDashboard.tsx:3301-3305](src/pages/admin/AdminDrawsDashboard.tsx#L3301-L3305)) | **CONFLICT** | Remove; optionally "Coupons (reference): N" |
| Crypto shuffle | Unbiased Fisher-Yates over HMAC-SHA256 counter stream with rejection sampling ([:93-140](src/server/luckyDrawService.ts#L93-L140)) | **OK** | Keep |
| Wheel segments | `generateWheelSegments` keys on `coupon_id` ([:594-628](src/server/luckyDrawService.ts#L594-L628)); cosmetic, after selection | OK (cosmetic) | Key on loan_number so a loan isn't shown twice |

### B. Scope per level (§2, §4, §9)

| Rule | Current behaviour | Status | Fix needed |
|---|---|---|---|
| One shared scope helper for all levels | `buildScopeCondition` ([:1010-1061](src/server/luckyDrawService.ts#L1010-L1061)) is used by `getDrawScopes`, `previewDrawScope`, `getScopeParticipants`, `createDrawBatch`, `executeCompleteDrawBatch` | **OK** | Keep; move the pool query itself into one function (it's copy-pasted 4×) |
| BSM = per location | `r.location_id = ?` + base rule ([:1018-1026](src/server/luckyDrawService.ts#L1018-L1026)) | OK | — |
| ASM/RSM/ZSM = one combined subtree draw | `bsm.path LIKE CONCAT(scope_u.path,'%')` ([:1034-1059](src/server/luckyDrawService.ts#L1034-L1059)). Paths verified on live: all end in `/`, 0 path↔parent mismatches, so prefix match is safe | OK | — |
| BSM vs higher-level consistency (location_id vs path) | Base rule `BASE_SCOPE_RETAILER_WHERE` ([:951-966](src/server/luckyDrawService.ts#L951-L966)) requires paid, non-disqualified retailer, active BSM, `(bsm_id, location_id)` present in `bsm_locations` with `locations.zsm_id = ZSM`. On live: `locations.zsm_id` = ZSM from BSM path for **all 118,826** entries; **0** entries fail the base rule | OK (on this data) | Keep; the conflict panel will surface future breaks |
| "Unified scope / bsm_locations" change | **Present, uncommitted** (not in HEAD 267a252). Removes the old `COALESCE(cou.location_id, r.location_id)` fallback; unmapped retailers are listed by `getUnmappedRetailers` ([:1084-1189](src/server/luckyDrawService.ts#L1084-L1189)) | Present | — |
| Scope uses retailer's *current* mapping, not cc snapshot | cc snapshot columns (`customer_coupons.bsm_id/location_id/...`) are ignored by the draw; they agree with current mapping on live (0 diffs, 136 rows NULL) | OK (on this data) | Snapshot on winners (G) |
| §9 Never split ASM/RSM/ZSM | No split found | OK | — |

### C. BSM dropdown (§12)

| Rule | Current behaviour | Status | Fix needed |
|---|---|---|---|
| Only eligible locations | `getDrawScopes('BSM')` returns **all** ZSM locations with `is_eligible`; UI filters ([drawWorkflowService.ts:181-183](src/server/drawWorkflowService.ts#L181-L183), [HierarchicalDrawWorkflow.tsx:136-141](src/pages/admin/HierarchicalDrawWorkflow.tsx#L136-L141)) | OK | Move into a named `getBsmLocationEligibility()` |
| Each location once | Built from `locations` (PK) → once. But for the 16 locations with >1 BSM, the label shows only the first BSM ([drawWorkflowService.ts:149-162](src/server/drawWorkflowService.ts#L149-L162)) | OK / minor | Show all BSM names |
| Completed locations still shown with status | Operator dropdown uses `pendingLocations` only ([HierarchicalDrawWorkflow.tsx:138](src/pages/admin/HierarchicalDrawWorkflow.tsx#L138)), so completed locations **disappear** | **GAP** | Show completed locations as disabled "Completed" options |
| Dropdown filter separate from the ASM/RSM/ZSM pool | Eligibility = `resolveApplicableRule(issued_coupons)` inside `getDrawScopes` ([:1342-1374](src/server/luckyDrawService.ts#L1342-L1374)); higher-level pool = `buildScopeCondition` with **no threshold** | **OK** | Make it a separate exported function + test |
| Below-250 locations still feed higher pools | Yes (no threshold in ASM/RSM/ZSM pool). On live, **55 locations are below 250** (472: 23 loc / 3,499 coupons; 589: 32 loc / 4,588 coupons); their coupons are in the ZSM-level counts | **OK** | Add test |

### D. Data validation on live-local (§13 conflict rule)

"Effective loan" = what the code uses today: `COALESCE(customers.loan_number, cc.loan_number)`.

| Check | Count | Notes |
|---|---|---|
| `cc.loan_number` mapped to >1 customer_id | **4** loans | `1234`, `123456`, `BR187574256`, `BR187604782` |
| Effective loan mapped to >1 customer_id | **2** loans | `123456` (cust 507/510/511), `BR187604782` (919/921) |
| cc rows where `cc.loan_number ≠ customers.loan_number` | **6,920** rows / **6,237** customers | See finding #2 and Q1 |
| Customers having >1 distinct cc loan | **6,255** | |
| Customers with NULL `customers.loan_number` (cc rows) | 709 | Fall back to cc loan |
| cc rows with empty/NULL `loan_number` | **0** | Effective loan empty: 0 |
| Effective loan under >1 retailer / location / BSM / ASM / RSM / ZSM | **822 / 259 / 237 / 80 / 45 / 23** | Almost all caused by the COALESCE merge (one customer, several loans, several shops) |
| Same check on raw `cc.loan_number`: >1 retailer / BSM / ZSM | **1 / 0 / 0** | |
| Paid retailers with NULL `bsm_id` | **0** | |
| Paid retailers whose `(bsm_id, location_id)` is missing from `bsm_locations` | **0** | |
| Locations mapped to >1 BSM | **16**; crossing ASM **0**, RSM **0**, ZSM **0** | |
| `coupons.location_id ≠ retailers.location_id` | **0** (all 247,431 coupons) | |
| cc snapshot cols ≠ current mapping | **0**; 136 rows have NULL snapshot cols | |
| Non-standard loan format (not `XX#########`) | 1,514 cc rows (221 shorter than 6 chars), concentrated in retailers 955, 1612, 1209, 275 | Q4 |
| Duplicate customer mobiles | 0 | |
| Disqualified customers | 0 | |

### E. Tier rules (§7) vs `zsm_draw_rules`

| ZSM | Rows (min–max → gifts) | Status |
|---|---|---|
| 472 Diamond | 250–499→25, 500–999→51, 1000–1999→71, 2000–2999→141, 3000+→201 | **OK**, matches §7 exactly; breakdown sums equal totals |
| 589 Diamond1 | 250–499→25, 500–999→51, 1000–1999→71, 2000+→141 (no 201 tier) | **OK**, matches §7 ("highest recorded tier is 2,000–2,999 / 141") |

No tier migration needed. Note: code also hard-caps 589 at 141 by truncating breakdowns ([:737-755](src/server/luckyDrawService.ts#L737-L755), [:823-845](src/server/luckyDrawService.ts#L823-L845), [:1617-1631](src/server/luckyDrawService.ts#L1617-L1631)). With current data the cap never changes anything. Live distribution of BSM locations by band: 472 → 45/41/14/2/0; 589 → 46/24/7/0.

### F. Prize composition (report only, §8, §10)

- **ZSM 117 list:** `zsm_draw_rules` ZSM rows (14, 15) and `zsm_prize_inventory` for **both** 472 and 589 match §8 exactly (Thar 1, Mobile 5, RO 5, Washing Machine 5, Shilai/Sewing Machine 5, Fridge 5, Infrared Chulha 10, 43" TV 5, Sheti Fawarni/Spray Pump 15, 1 g Gold 5, OTG Oven 56 = 117). Whether it applies identically to both ZSMs is still unconfirmed per §10 (Q3).
- **25/51/71/141/201 compositions** are seeded by migration `20261017_001` and are **not confirmed** by the doc (§10). Configured today (identical for both ZSMs where the tier exists):
  - 25: Wall Clock 9, Iron 6, Gas Shegadi 1, Table Fan 1, Induction 1, Dinner Set 1, Silver Coin 1, Mixer 1, Home Theatre 1, Cooler 1, Cycle 2
  - 51: Wall Clock 23, Iron 13, Gas Shegadi 1, Table Fan 1, Induction 1, Dinner Set 2, Silver Coin 2, Mixer 1, Home Theatre 1, Cooler 1, Cycle 5
  - 71: Wall Clock 45, Iron 12, Gas Shegadi 1, Table Fan 1, Induction 1, Dinner Set 2, Silver Coin 2, Mixer 1, Home Theatre 1, Cooler 1, Cycle 3, Electric Bike 1
  - 141: Wall Clock 89, Iron 24, Gas Shegadi 2, Table Fan 2, Induction 2, Dinner Set 4, Silver Coin 4, Mixer 2, Home Theatre 2, Cooler 2, Cycle 6, Electric Bike 2
  - 201 (472 only): Wall Clock 123, Iron 36, Gas Shegadi 3, Table Fan 3, Induction 3, Dinner Set 6, Silver Coin 6, Mixer 3, Home Theatre 3, Cooler 3, Cycle 9, Electric Bike 3
  - ASM: Honda Activa ×1 · RSM: Alto ×1 (both ZSMs)
- **Inventory gap (finding #3):** `zsm_prize_inventory` = 22 rows (11 prizes × 2 ZSMs), all ZSM-level. BSM gifts needed on live at current tiers: **472 ≈ 4,492**, **589 ≈ 2,871**. ASM: 16 + 15 Activas, RSM: 6 + 5 Altos (one per scope with eligible loans). None has a per-ZSM allocation.
- Prize master: migration `20261102` set Thar `total_quantity = 3`, "1 historical drawn + 2". Live has **0 winners**, so the master shows 1 more Thar than the two ZSM allocations (Q5).

### G. Winner record (§6)

| Field | Stored / resolvable? | Status |
|---|---|---|
| Prize name + ID | `winners.prize_id` → `prizes` | OK |
| Customer name + ID | `winners.customer_id` | OK |
| Winning loan_number | `winners.loan_number` (column added by migration `20261023`) | OK (becomes *the* entry after fix) |
| Coupon(s) for reference | Single `winners.coupon_id` (**UNIQUE**) | GAP: keep 1 deterministic reference coupon in `coupon_id`, add `reference_coupon_ids` for the full list |
| Retailer name + ID | `winners.retailer_id` | OK |
| BSM/ASM/RSM/ZSM mapping | **Not stored.** `getBatchWinners` derives location from `COALESCE(b.scope_id, r.location_id)` | **GAP**: add `bsm_id, asm_id, rsm_id, zsm_id, location_id` snapshot + backfill |
| Level + batch | `winners.batch_id` → `draw_batches.draw_level` | OK |
| Declared date/time | `winners.won_at` | OK |
| Mobile masked on public screens | LiveScreen masks at render (`+91 ******1234`, [LiveScreen.tsx:1109-1115](src/pages/LiveScreen.tsx#L1109-L1115)) but the socket payload carries the full mobile ([server.ts](server.ts) `io.emit('BATCH_DRAW_COMPLETED', {winners})`). `PostDrawWinnersAnnouncement` shows the **full mobile** ([:466-468](src/components/draw/PostDrawWinnersAnnouncement.tsx#L466-L468), [:773-775](src/components/draw/PostDrawWinnersAnnouncement.tsx#L773-L775), [:917-919](src/components/draw/PostDrawWinnersAnnouncement.tsx#L917-L919), [:1045-1047](src/components/draw/PostDrawWinnersAnnouncement.tsx#L1045-L1047)). Unauthenticated endpoints (`/api/draw/status`, `/api/public/prizes`, `/api/public/stats`) expose no mobiles. Socket.IO requires an admin JWT | **GAP** | Mask server-side in every broadcast payload and announcement; one `maskMobile()` → `98XXXXXX21` |

### H. Integrity (§5, §9)

| Rule | Current behaviour | Status | Fix needed |
|---|---|---|---|
| One win per loan/customer across all levels | Pool excludes customer_id, coupon_id and loan already in `winners` (e.g. [:2196-2204](src/server/luckyDrawService.ts#L2196-L2204)); in-draw dedupe ([:216-245](src/server/luckyDrawService.ts#L216-L245)). No DB constraint except `winners.coupon_id` UNIQUE; locks are per scope only | OK in logic / weak at DB level | Add a normalized-loan unique key on `winners` as a backstop |
| No dummy/artificial winners | Main paths draw only from real cc records. `issueTestCustomerCoupons` ([:4570](src/server/luckyDrawService.ts#L4570)) and `testCouponAssignmentService` create test data, guarded by `verifyTestEnvironmentSafety` (blocked on production DB names) | OK | — |
| Eligible loans < gifts | `executeCompleteDrawBatch` **blocks** ([:2607-2611](src/server/luckyDrawService.ts#L2607-L2611), [:2703-2707](src/server/luckyDrawService.ts#L2703-L2707)). `createDrawBatch` (operator UI path) **awards fewer winners** ([:2256-2264](src/server/luckyDrawService.ts#L2256-L2264)) and `previewDrawScope` advertises it ([:1708-1711](src/server/luckyDrawService.ts#L1708-L1711)) | **CONFLICT** (inconsistent) | Block in both; clear message (Q6) |
| No preassigned-winner source | `coupons.prize` is the label `'Standard'` (240,471) or NULL; `is_winner` = 0 for all. Legacy routes `/api/draw/execute`, `/api/draw/batch`, `/api/admin/generate-prize-winners` return 410 unless `LEGACY_DRAW_ENABLED=true` (unset) | OK | Consider deleting the legacy routes and UIs (`AdminSpinWheel`, `AdminBatchDraw`) |
| Revert keeps audit trail | `revertDrawBatch` ([:4240-4521](src/server/luckyDrawService.ts#L4240-L4521)): copies to `winners_reverted`, writes `draw_revert_audit_logs` (incl. JSON snapshot) + `draw_audits`, keeps `draw_batch_proofs`, marks batch `REVERTED`, restores inventory | **OK** | `draw_revert_audit_logs` is created only at runtime by `ensureDrawRevertSchema`; move into a migration |
| Concurrency | `GET_LOCK` per (level, scope) + `FOR UPDATE` on inventory | OK | Cross-scope races covered by the unique key above |

### I. State of earlier (Phase 3) work

| Item | State |
|---|---|
| `draw_batch_proofs` table + proof write + `verifyDrawBatchProof` | **Present** in working tree, **uncommitted**. Migration `20261202_001` is untracked; applied to live-local today |
| `draw_batches.status = 'REVERTED'` + revert metadata | Present (uncommitted); applied |
| `winners_reverted` | Present (uncommitted); applied. Also created at runtime by `ensureDrawRevertSchema` |
| Unified scope / `bsm_locations` | Present (uncommitted) |
| Weighted draw | Present (uncommitted), to be reverted |
| `MIGRATION_ORDER.md` | Does not list `20261202_001`; also describes #29 as adding `prizes.zsm_id` / `assigned_location_id`, which the file does not do |

HEAD (267a252) contains none of the above. Everything rides on the uncommitted working tree.

---

## 2. Other issues found while inspecting (outside the draw spec)

- **`/api/test-whatsapp` is unauthenticated** and sends a WhatsApp message to any `?mobile=` via the legacy raw-IP gateway. Now blocked locally by `NOTIFICATIONS_DISABLED`, but still open in production. Recommend deleting it.
- **Hardcoded legacy WhatsApp-provider token** fallback in `server.ts` (removed 2026-12-03; still present in git history — rotate it).
- `server.ts` logged `WHATSAPP_API_KEY` in plaintext at startup. Changed in Phase 0 to log only whether it's configured.
- `admins` row in the dump has a plaintext password; `scripts/hash-admin-passwords.ts` exists but has not been run on this data.

---

## 3. Implementation plan (Phase 2, pending approval)

1. **Single pool builder** `buildEligibleLoanPool(conn, level, zsmId, scopeId)`, used by preview, participants, create and execute:
   - rows = eligible customer_coupons in scope (existing `buildScopeCondition`, non-disqualified, not previous winner by customer / loan / coupon);
   - group by **trimmed loan_number** (source per **Q1**), so 1 entry per loan;
   - per loan: customer_id(s), retailer_id(s), hierarchy ids, sorted coupon_ids;
   - loans with >1 customer_id or >1 retailer/location/BSM/ASM/RSM/ZSM become **conflicts**: excluded and returned separately.
2. **Selection:** candidates = sorted unique loan_numbers (code-unit order); existing seeded Fisher-Yates; new `DRAW_ALGORITHM_VERSION = 'HMAC-SHA256-REJECT-V2-LOAN'`; `verifyDrawBatchProof` keeps V1 support.
3. **Winner resolution:** customer, retailer and hierarchy from the loan's (conflict-free) records; reference coupon = lowest `coupon_id` (code-unit order) in `winners.coupon_id`; full list in new `winners.reference_coupon_ids`.
4. **Conflicts:** `GET /api/draw/conflicts?level&zsmId&scopeId` + "Data conflicts" panel in `AdminDrawsDashboard` and `HierarchicalDrawWorkflow`, shown before the draw.
5. **Scope:** keep `buildScopeCondition`; extract `getBsmLocationEligibility()` (threshold) as a separate exported function; add completed locations as disabled options in the operator dropdown.
6. **Migration `20261203_001_winner_hierarchy_snapshot`** (up + down): `winners.location_id, bsm_id, asm_id, rsm_id, zsm_id, reference_coupon_ids`, same on `winners_reverted`, backfill from retailer + BSM path; unique backstop on normalized loan (design depends on Q1); create `draw_revert_audit_logs` here instead of at runtime. Update `MIGRATION_ORDER.md`.
7. **Masking:** `maskMobile()` (`98XXXXXX21`) applied server-side to all `io.emit` payloads and to `PostDrawWinnersAnnouncement`; admin listings and exports stay full.
8. **Undersubscribed:** `createDrawBatch` blocks like `executeCompleteDrawBatch`; remove the "Top N" warning text.
9. **Participants API/UI:** drop `coupon_count/chances/chance_percentage`; optional "Coupons (reference): N".
10. **Tier data:** no change (E is OK). **Compositions/inventory:** no change; report only (Q2).

Phase 3 then follows the brief: acceptance test LN-100 ×3 coupons per level on `dhanlakshmi_local_test`, scope/conflict/odds/masking/revert tests, DRY_RUN_REPORT on live-local in a rolled-back transaction, lint, build and verify scripts.

---

## 4. Open questions

1. **Q1 (blocking): which column is the draw's loan_number?**
   - (a) `customer_coupons.loan_number` (literal reading of §13 "customer-assigned records"): pool ≈ 118,808 loans. A customer with 3 coupons under 3 different loans gets 3 entries (they can still win once if the customer-level repeat-win rule stays). Conflicts: 4 loans with >1 customer, 1 loan with >1 retailer.
   - (b) `customers.loan_number` (what the code effectively uses now): pool ≈ 111,890; 1 entry per customer. 6,920 coupon rows whose own loan differs are folded into the customer.
   - (c) Strict §13: any loan whose customer-level and coupon-level values disagree is a "conflicting mapping", so it's excluded and flagged. That would **exclude 6,237 customers** until the data is fixed.

   I need your choice. My recommendation is (a), keeping the customer-level repeat-win restriction (§5), and listing the 6,920 mismatches in the conflicts panel as *informational*, not exclusions.
2. **Q2 (blocking for BSM/ASM/RSM): per-ZSM inventory for BSM tier prizes, Activa and Alto.** Needed: about 4,492 (472) and 2,871 (589) BSM gifts plus 31 Activas and 11 Altos. §10 forbids inventing these. Please supply the approved allocation sheet, or confirm that the global `prizes` stock may be split per ZSM.
3. **Q3:** Does the 117-gift list apply identically to both ZSMs (§10)? It is currently configured that way.
4. **Q4:** Is there a campaign rule that makes non-standard loan numbers (`1234`, `ter`, …; 1,514 rows) ineligible, or should those test/junk records be cleaned in production?
5. **Q5:** Thar `total_quantity = 3` assumes a historical winner that doesn't exist in this data. Should it be 2?
6. **Q6:** When eligible loans < gifts, I'll **block** (no partial draw, no dummy winners). Does the business want partial draws instead?
7. **Q7:** For the 16 locations shared by 2+ BSMs, is the BSM draw unit the *location* (current, one combined pool) or the *(BSM, location)* pair?
8. **Q8:** Is the BSM tier threshold counted on customer-assigned **coupons** (current, per §7 wording) or on unique eligible **loans**? I'm keeping coupons unless told otherwise.
9. **Q9:** Should ASM/RSM/ZSM keep the BSM → ASM → RSM → ZSM ordering lock? The doc is silent; the code enforces it.
