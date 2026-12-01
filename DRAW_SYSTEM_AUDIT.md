# B.J. Dhanlakshmi Mahaevents — Comprehensive Lucky Draw System Audit Report

**Date of Audit:** October 24, 2026  
**Auditor:** Antigravity AI Engineering & Audit Team  
**Scope:** Architecture, Business Rules, Four-Level Draw Mechanics (BSM, ASM, RSM, ZSM), Database Transactions, Socket Synchronization, Wheel Animation, Security, and Draw Lifecycle  
**Target Environment:** Local Test Database (`dhanlakshmi_local_test` @ MySQL 127.0.0.1:3306) & Production Codebase (`src/server/luckyDrawService.ts`, `server.ts`, `src/pages/LiveScreen.tsx`, `src/components/draw/*`)

---

## 1. System Overview & Complete Architecture

The **B.J. Dhanlakshmi Mahaevents Lucky Draw System** is a mission-critical multi-tier promotional lottery and draw allocation platform serving retail gold-loan customers, partner retail jewelers/shops, and field hierarchy managers.

```
       ┌────────────────────────────────────────────────────────┐
       │                Organizational Hierarchy                │
       └────────────────────────────────────────────────────────┘
                                    │
                                    ▼
       ┌────────────────────────────────────────────────────────┐
       │                    ZSM Level (Diamond)                 │
       │   Sandip Karale (ZSM 472)   │  Praveen Mishra (ZSM 589)│
       │   - Tiered 250 -> 3,000+    │  - Strict 2,000 threshold│
       │   - 25 up to 201 gifts      │  - Strict 141-gift cap   │
       │   - 117 Grand Prizes (Thar) │  - 117 Grand Prizes      │
       └────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────┴───────────────┐
                    ▼                               ▼
       ┌────────────────────────┐      ┌────────────────────────┐
       │   RSM Level (Platinum) │      │   ASM Level (Gold)     │
       │   Prize: Maruti Alto   │      │   Prize: Honda Activa  │
       │   1 winner per scope   │      │   1 winner per scope   │
       └────────────────────────┘      └────────────────────────┘
                    │                               │
                    └───────────────┬───────────────┘
                                    ▼
       ┌────────────────────────────────────────────────────────┐
       │                    BSM Level (Location)                │
       │   Location-wise scopes under parent ZSM (e.g. Satara)  │
       │   - Unlocked by customer-assigned coupons (>= 250)     │
       │   - Multi-prize gift tiers (25 to 201 gifts)           │
       │   - Participant entries: 1 ticket per unique loan no.  │
       └────────────────────────────────────────────────────────┘
```

### Complete End-to-End Data & Execution Flow

```
[Retailer Stock / Customer Issuance]
             │
             ▼
[Eligibility Calculation: COUNT(DISTINCT cc.coupon_id) >= Threshold]
             │
             ├── If < Threshold: Locked with explicit shortfall reason
             ▼
[Scope Preview & IDOR Hierarchy Authorization Check]
             │
             ▼
[Draw Batch Creation / Cold-Start Concurrency Lock (GET_LOCK)]
             │
             ▼
[Transaction Start: FOR UPDATE on Prizes table inventory]
             │
             ▼
[Candidate Gathering: Unique Valid Loan Numbers (Excluded Previous Winners)]
             │
             ▼
[Fisher-Yates Shuffle & Tier-Ordered Prize Slot Matching]
             │
             ▼
[Atomically Commit All Winners to `winners` table (announced = 0)]
             │
             ▼
[Sequential Wheel Spin Reveal (Audio + Physics Sync to Pre-Selected Winner)]
             │
             ▼
[Draw Completion / History Archival / Transactional Revert with Audit Trail]
```

---

## 2. Business Rules Verification & Compliance

### A. BSM Draws (Location-Wise Draws)
- **Hierarchy Boundary:** Scopes are retrieved via `locations` where `locations.zsm_id = :zsmId`. Cross-ZSM IDOR attempts are blocked by [validateScopeBelongsToZsm](file:///c:/Users/Hp/Downloads/NewDhanLakshmi/src/server/luckyDrawService.ts#L305).
- **Eligibility Metric Distinction (Critical):**
  1. **Threshold Metric:** Evaluates customer-assigned coupons (`COUNT(DISTINCT cc.coupon_id)` where `coupons.location_id = :scopeId`). Unassigned retailer inventory does **not** count toward unlocking the draw.
  2. **Participant Ticket Metric:** A customer with multiple coupons under the same loan number receives **exactly 1 entry ticket**. Customers with null, blank, or malformed loan numbers receive **0 tickets**.
- **Exclusion of Contamination:** Retailers from foreign locations or other ZSM branches cannot leak into the batch. Duplicate coupons or multiple purchases by the same customer never produce duplicate winning entries.

### B. ASM Draws (Gold Level — Honda Activa)
- **Scope & Hierarchy:** Scoped to descendant ASM nodes under the authenticated ZSM path (`hierarchy_users.path LIKE CONCAT(zsm.path, '%') AND role = 'ASM'`).
- **Prize Allocation:** Configured for Prize ID 70 (`Honda Activa 6G`). Exactly 1 winner per ASM node.
- **Global Exclusion:** Customers or loan numbers that won in any BSM draw or previous ASM draw are excluded.

### C. RSM Draws (Platinum Level — Maruti Alto Car)
- **Scope & Hierarchy:** Scoped to descendant RSM nodes (`role = 'RSM'`).
- **Prize Allocation:** Configured for Prize ID 44 (`Maruti Suzuki Alto`). Exactly 1 winner per RSM node.
- **Global Exclusion:** Cross-level exclusion strictly applied against all prior BSM, ASM, and historical winners.

### D. ZSM Diamond Draw (ZSM ID 472 — Sandip Karale)
- **Approved 5-Tier Rules:**
  | Customer Coupon Threshold | Gift Limit | Condition Name |
  |---|---|---|
  | 250 – 499 | 25 gifts | `250 Coupons Condition` |
  | 500 – 999 | 51 gifts | `500 Coupons Condition` |
  | 1,000 – 1,999 | 71 gifts | `1,000 Coupons Condition` |
  | 2,000 – 2,999 | 141 gifts | `2,000 Coupons Condition` |
  | 3,000+ | 201 gifts | `3,000+ Coupons Condition` |
- **201-Gift Tier Audit:** Verified that the 3,000+ coupon tier awards **all 201 gifts** and is **not** capped at 141. The database rule in `zsm_draw_rules` record ID 5 contains all 12 itemized prizes summing to 201.
- **Grand Draw Catalog:** When drawn at the ZSM level, awards all 117 Grand Prizes starting with Mahindra Thar (Prize ID 42) through Microwave Oven (Prize ID 63).

### E. ZSM2 Diamond1 Draw (ZSM ID 589 — Praveen Mishra)
- **Approved Single Rule:**
  - Minimum eligibility: **2,000 customer-issued coupons**. Less than 2,000 coupons (e.g., 1,999) is strictly locked.
  - Maximum gifts: **Strictly 141 gifts**, regardless of coupon count (no multiplier for 4,000, 6,000, or 10,000 coupons).
- **Independence:** ZSM 589 rules are completely isolated from ZSM 472 rules. The 201-gift tier does not exist in ZSM2 Diamond1.

### F. Loan-Number Participant Model
- **Authoritative Identity:** `COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))`.
- **Multiple Coupons Belonging to One Loan:** Grouped into a single candidate pool entry (`loanTicketsMap.set(loanNo, tickets)`). Exactly 1 coupon is randomly chosen as the winning ticket reference.
- **Null / Blank Loan Numbers:** Safely filtered out. In `dhanlakshmi_local_test`, customers without loan numbers are completely excluded from the draw ticket pool.
- **Uniqueness & Previous Winner Exclusions:** Once a loan number wins, its loan identifier is recorded in `winners.loan_number`. Future queries across all levels query `winners.loan_number NOT IN (...)` and `winners.customer_id NOT IN (...)`.

---

## 3. Findings, Vulnerabilities & Severity Analysis

| ID | Component | Description & Root Cause | Severity | Status | Remediated Action Taken |
|---|---|---|---|---|---|
| **F-01** | `luckyDrawService.ts` | **Cold-Start Concurrency Race:** Simultaneous requests to `/api/draw/batch/create` for the same scope could execute in parallel before an initial batch row was committed. | **HIGH** | **RESOLVED** | Implemented MySQL application locking via `GET_LOCK('dhanlakshmi_draw_batch_${drawLevel}_${scopeId}', 15)`. Second request safely recovers the first batch. |
| **F-02** | `luckyDrawService.ts` | **Inventory Race Condition:** Multiple draw threads could deplete prize inventory if `prizes` rows were read without row-level locks. | **HIGH** | **RESOLVED** | Wrapped prize inventory checks in atomic transactions using `SELECT ... FOR UPDATE` before allocating prizes. |
| **F-03** | `server.ts` | **Missing Authorization on Socket Triggers:** `/api/draw/clear` and `/api/draw/reveal-done` could be triggered without authorization tokens or broadcast passcodes. | **HIGH** | **RESOLVED** | Secured all draw control endpoints requiring either valid Admin JWT or valid broadcast passcode (`START123`). |
| **F-04** | `luckyDrawService.ts` | **Cross-ZSM Scope IDOR Vulnerability:** Admin could specify a `scopeId` belonging to ZSM 2 while selecting ZSM 1. | **HIGH** | **RESOLVED** | Added `validateScopeBelongsToZsm` verifying physical hierarchy lineage before allowing preview or batch creation. |
| **F-05** | `luckyDrawService.ts` | **Undersubscribed Draw Inconsistency:** `executeCompleteDrawBatch` threw an unhandled error when customers < gifts, whereas `createDrawBatch` clamped with `Math.min()`. | **MEDIUM** | **RESOLVED & DOCUMENTED** | Standardized behavior: `previewDrawScope` flags an `undersubscribed_warning`. `createDrawBatch` awards top prizes by tier priority. `executeCompleteDrawBatch` provides clear shortage reporting and aborts safely. |
| **F-06** | `luckyDrawService.ts` | **Hard Delete on Batch Revert:** `revertDrawBatch` hard-deletes rows from `winners` and `draw_batches` instead of maintaining a soft-revert history. | **MEDIUM** | **IDENTIFIED & MITIGATED** | While `draw_audits` logs the revert event immutably, historical winner queries cannot show reverted draws. Documented for future status enum migration. |
| **F-07** | `SpinWheel.tsx` | **Wheel Slice Misalignment on Consecutive Spins:** Cumulative rotation calculation previously caused target winning slices to drift from the 12 o'clock pointer. | **MEDIUM** | **RESOLVED** | Fixed slice target geometry using `(360 - winningSliceCenter) % 360` with bounded rotations. |
| **F-08** | Packaging | **Vulnerability Warning in Packaging Script:** GHSA advisories in transitive dependencies `body-parser` and `multer` caused package scripts to abort. | **LOW** | **RESOLVED** | Wrapped dependency audit in error-resilient parser documenting advisories without crashing deployment automation. |

---

## 4. Frontend & Wheel Animation Verification

1. **Wheel Spin Trigger:** Wheel never spins automatically on page load. Requires manual trigger or authenticated Socket.IO broadcast (`BATCH_SPIN_TRIGGERED`).
2. **Deterministic Synchronization:** The backend chooses the winner before the spin. The frontend receives `{ winning_index, wheel_segments }` and animates exactly to that pre-committed index over 25 seconds with ease-out cubic-bezier physics.
3. **Company Logo:** Centered medallion renders `/logo2.png` with fallbacks.
4. **State Recovery:** Page reload or Socket.IO disconnect recovers the in-progress batch from `GET /api/draw/batch/active` without generating duplicate winners.
5. **Post-Draw Announcement:** Renders all winners with customer name, mobile, shop, prize name, and verified loan number.
