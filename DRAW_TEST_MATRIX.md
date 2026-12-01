# B.J. Dhanlakshmi Mahaevents — Comprehensive Lucky Draw Test Matrix

**Date of Verification:** October 24, 2026  
**Auditor:** Antigravity AI Engineering & Testing Team  
**Total Automated Test Assertions:** 323  
**Passed:** 323 | **Failed:** 0 | **Success Rate:** 100.0%  
**Target Environment:** Local Node.js / Express Server + Local MySQL Database (`dhanlakshmi_local_test`)

---

## 1. Automated Test Suite Execution Summary

| Test Suite File | Focus Area | Assertions | Passed | Failed | Status |
|---|---|:---:|:---:|:---:|:---:|
| [`tests/unit/lucky_draw_wheel_sync.test.cjs`](file:///c:/Users/Hp/Downloads/NewDhanLakshmi/tests/unit/lucky_draw_wheel_sync.test.cjs) | Wheel Slice Alignment, Pointer Alignment & Spin Math | 8 | 8 | 0 | **PASSED** |
| [`tests/diamond1_maximum_141_gifts.test.cjs`](file:///c:/Users/Hp/Downloads/NewDhanLakshmi/tests/diamond1_maximum_141_gifts.test.cjs) | ZSM2 Diamond1 Strict 141-Gift Cap & 2,000 Threshold | 9 | 9 | 0 | **PASSED** |
| [`tests/zsm_diamond_draw_rules_audit.test.cjs`](file:///c:/Users/Hp/Downloads/NewDhanLakshmi/tests/zsm_diamond_draw_rules_audit.test.cjs) | ZSM Diamond 5 Tiers (25..201), Boundary & Cross-ZSM Isolation | 31 | 31 | 0 | **PASSED** |
| [`tests/loan_number_draw_selection.test.cjs`](file:///c:/Users/Hp/Downloads/NewDhanLakshmi/tests/loan_number_draw_selection.test.cjs) | Loan Number Deduplication, Null Exclusion & Winner Retention | 23 | 23 | 0 | **PASSED** |
| [`tests/lucky_draw_multi_prize_and_loan_number.test.cjs`](file:///c:/Users/Hp/Downloads/NewDhanLakshmi/tests/lucky_draw_multi_prize_and_loan_number.test.cjs) | Multi-Prize Sequential Distribution (1..25) & Loan Persistence | 27 | 27 | 0 | **PASSED** |
| [`tests/pre_deployment_verification.test.cjs`](file:///c:/Users/Hp/Downloads/NewDhanLakshmi/tests/pre_deployment_verification.test.cjs) | Security, Lockdown, Permissions & System Integrity | 50 | 50 | 0 | **PASSED** |
| [`tests/previous_draws_history.test.cjs`](file:///c:/Users/Hp/Downloads/NewDhanLakshmi/tests/previous_draws_history.test.cjs) | Draw History Filtering, Batch Isolation & Frontend Contracts | 37 | 37 | 0 | **PASSED** |
| [`tests/lucky_draw_audit_fixes_regression.test.cjs`](file:///c:/Users/Hp/Downloads/NewDhanLakshmi/tests/lucky_draw_audit_fixes_regression.test.cjs) | Concurrency Safety, Application Lock & Security Endpoints | 22 | 22 | 0 | **PASSED** |
| [`tests/lucky_draw_single_click_batch.test.cjs`](file:///c:/Users/Hp/Downloads/NewDhanLakshmi/tests/lucky_draw_single_click_batch.test.cjs) | Automated Single-Action Batch Creation & Recovery | 21 | 21 | 0 | **PASSED** |
| [`tests/lucky_draw_features_and_corrections.test.cjs`](file:///c:/Users/Hp/Downloads/NewDhanLakshmi/tests/lucky_draw_features_and_corrections.test.cjs) | Customer-Assigned vs Retailer Counting & Transactional Revert | 22 | 22 | 0 | **PASSED** |
| [`tests/location_wise_draw_flow_reliability.test.cjs`](file:///c:/Users/Hp/Downloads/NewDhanLakshmi/tests/location_wise_draw_flow_reliability.test.cjs) | Location Flow Idempotency, Sequence Guards & Issue Logic | 25 | 25 | 0 | **PASSED** |
| [`tests/lucky_draw_four_level.test.cjs`](file:///c:/Users/Hp/Downloads/NewDhanLakshmi/tests/lucky_draw_four_level.test.cjs) | Complete 4-Level Mechanics (BSM, ASM, RSM, ZSM) & Isolation | 32 | 32 | 0 | **PASSED** |
| [`tests/verify_single_spin_complete_draw.test.cjs`](file:///c:/Users/Hp/Downloads/NewDhanLakshmi/tests/verify_single_spin_complete_draw.test.cjs) | Full Lifecycle Verification, Shortage Protection & Revert Trail | 16 | 16 | 0 | **PASSED** |
| **TOTAL** | **Comprehensive Full System Verification** | **323** | **323** | **0** | **100% PASS** |

---

## 2. Detailed Test Matrix by Category

### Category A: Eligibility Boundary Tests

| Test Case ID | Test Description | Input / Condition | Expected Behavior | Actual Result | Status |
|---|---|---|---|---|:---:|
| **EL-01** | BSM Below Threshold Boundary | 249 customer coupons | Locked: `"Draw locked — 250 issued coupons required"` | Returns 400 Bad Request with exact lock message | **PASS** |
| **EL-02** | BSM Exact Threshold Boundary | 250 customer coupons | Unlocks Condition 1: 25 gifts | `is_locked: false`, `total_gifts: 25` | **PASS** |
| **EL-03** | BSM Above Threshold Boundary | 251 customer coupons | Unlocks Condition 1: 25 gifts | `is_locked: false`, `total_gifts: 25` | **PASS** |
| **EL-04** | Diamond1 Below Threshold Boundary | 1,999 customer coupons | Locked: `"Draw locked — 2,000 issued coupons required for this ZSM"` | `is_locked: true`, Rejects batch creation | **PASS** |
| **EL-05** | Diamond1 Exact Threshold Boundary | 2,000 customer coupons | Unlocks with exactly 141 gifts | `is_locked: false`, `total_gifts: 141` | **PASS** |
| **EL-06** | Diamond1 Multiplier Lock | 4,000+ coupons under Diamond1 | Capped at 141 gifts (no multiplier) | `total_gifts: 141` across 4,000, 5,000, and 10,000 | **PASS** |
| **EL-07** | ZSM Diamond 3,000+ Tier | 3,000+ customer coupons | Awards all 201 gifts (no 141 cap) | Resolves 12 gift items summing to 201 | **PASS** |
| **EL-08** | Retailer Stock vs Customer Issued | 300 retailer coupons, 50 to customers | Evaluates customer-issued count (50) -> Locked | `issued_coupons: 50`, `is_locked: true` | **PASS** |
| **EL-09** | Empty / Zero Territory | Scope with 0 customer coupons | Locked with clear zero participants message | `issued_coupons: 0`, `is_locked: true` | **PASS** |
| **EL-10** | Missing / Null Loan Numbers | Customer records with NULL loan number | Safely excluded from candidate pool | Candidate tickets: 0, Excluded: count of nulls | **PASS** |
| **EL-11** | Multiple Coupons Single Loan | 1 customer with 10 coupons under 1 loan | Deduplicated into exactly 1 candidate ticket | Loan candidates: 1, Zero multi-wins | **PASS** |
| **EL-12** | Global Prior Winner Exclusion | Customer who won in previous BSM batch | Excluded from future BSM, ASM, RSM, ZSM draws | Filtered from candidate pool; cannot win again | **PASS** |

---

### Category B: Winner Selection & Allocation Tests

| Test Case ID | Test Description | Input / Condition | Expected Behavior | Actual Result | Status |
|---|---|---|---|---|:---:|
| **WS-01** | Standard Allocation | 35 eligible loans, 25 gifts configured | Exactly 25 distinct winners selected | 25 winners saved; zero duplicates | **PASS** |
| **WS-02** | Exact Match | 25 eligible loans, 25 gifts configured | All 25 loans win exactly 1 prize | 25 winners awarded; zero unallocated gifts | **PASS** |
| **WS-03** | Step-by-Step Undersubscribed Draw | 15 eligible loans, 25 gifts configured | Clamps to 15 winners; awards top prizes by tier | `Math.min(25, 15)` = 15 winners pre-committed | **PASS** |
| **WS-04** | One-Click Shortage Protection | 5 eligible loans, 25 gifts configured | Aborts safely with clear explanation | HTTP 400: `"Insufficient eligible customers..."` | **PASS** |
| **WS-05** | Inventory Shortage Guard | Requested prize quantity > remaining in DB | Aborts before creating batch or winners | HTTP 400: `"Prize inventory shortage..."` | **PASS** |
| **WS-06** | Tier Priority Ordering | Grand prizes (Tier 1) vs Standard (Tier 3) | Tier 1 prizes assigned to first reveal slots | Tier 1 sorted first; grand prizes revealed first | **PASS** |
| **WS-07** | Winner Uniqueness | 30 customers, 25 prize slots | Exactly 25 distinct customer IDs and loan numbers | Set size = 25; 100% unique | **PASS** |

---

### Category C: Hierarchy Isolation & Security Tests

| Test Case ID | Test Description | Input / Condition | Expected Behavior | Actual Result | Status |
|---|---|---|---|---|:---:|
| **HI-01** | Cross-ZSM Scope IDOR Tampering | Requesting Scope 135 (ZSM 589) with ZSM 472 | Blocked with explicit hierarchy error | HTTP 400: `"Location belongs to ZSM 589..."` | **PASS** |
| **HI-02** | Cross-ZSM ASM Tampering | Requesting ASM 592 with ZSM 472 | Blocked with descendant mismatch error | HTTP 400: `"ASM does not descend from ZSM..."` | **PASS** |
| **HI-03** | Scope Participant Containment | Loading participants for Location 2 | Only retailers in Location 2 returned | Foreign retailers found: false | **PASS** |
| **HI-04** | ASM Gold Draw Boundary | Gold Draw under ZSM 472 | Only ASMs under ZSM 472 path returned | 16 ASMs found; Prize: Honda Activa | **PASS** |
| **HI-05** | RSM Platinum Draw Boundary | Platinum Draw under ZSM 472 | Only RSMs under ZSM 472 path returned | 6 RSMs found; Prize: Maruti Alto | **PASS** |
| **HI-06** | ZSM Grand Draw Boundary | Grand Draw for ZSM 472 | 117 Grand Prizes with Thar as Prize 1 | Thar (ID 42) reveal_order: 1 | **PASS** |
| **HI-07** | Unauthenticated Access Control | Calling draw endpoints without token | Rejected with HTTP 401 Unauthorized | HTTP 401 on all endpoints | **PASS** |
| **HI-08** | Broadcast Screen Security | `/clear` and `/reveal-done` endpoints | Requires valid Admin JWT or passcode `START123` | Validates passcode or token; blocks unauthorized | **PASS** |

---

### Category D: Concurrency & Transaction Integrity Tests

| Test Case ID | Test Description | Input / Condition | Expected Behavior | Actual Result | Status |
|---|---|---|---|---|:---:|
| **CC-01** | Simultaneous Cold-Start Batch Creation | 2 concurrent POST `/api/draw/batch/create` | Exactly 1 batch created via MySQL `GET_LOCK` | Both requests return matching `batch_id`; 1 batch | **PASS** |
| **CC-02** | Simultaneous Participant Reads | 5 rapid concurrent reads on scope | Fully idempotent, consistent counts | 5/5 returned status 200 with identical counts | **PASS** |
| **CC-03** | Row-Level Prize Locking | Concurrent draw allocations | Protected by `SELECT ... FOR UPDATE` | Zero inventory over-allocation | **PASS** |
| **CC-04** | Transaction Rollback on Failure | Error triggered during winner insertion | All changes rolled back atomically | Orphaned batches: 0, Orphaned winners: 0 | **PASS** |

---

### Category E: Lifecycle, Recovery, History & Revert Tests

| Test Case ID | Test Description | Input / Condition | Expected Behavior | Actual Result | Status |
|---|---|---|---|---|:---:|
| **LC-01** | Full Draw Lifecycle | Create -> Preview -> Execute -> Complete | Batch status advances to `COMPLETED` | Total revealed: 25 / 25; Completed: true | **PASS** |
| **LC-02** | Page Reload Batch Recovery | Reloading browser during active draw | In-progress batch recovered at exact winner index | Returns `recovered: true`, zero winner duplication | **PASS** |
| **LC-03** | Re-invocation Idempotency | Re-executing `/execute-complete` on done scope | Returns existing batch without creating new one | Returned existing `batch_id`; batches in DB: 1 | **PASS** |
| **LC-04** | Historical Winner Viewing | `GET /api/draw/history` | Returns completed batches with itemized prizes | Isolated winner lists; zero cross-contamination | **PASS** |
| **LC-05** | Draw Revert Functionality | POST `/api/draw/batch/revert` | Restores inventory, clears winners, logs audit | Winners removed: 25, Inventory restored, Audit: 1 | **PASS** |
| **LC-06** | Revert Idempotency | Duplicate revert call on reverted batch | Returns 404 cleanly | HTTP 404: `"batch not found or already reverted"` | **PASS** |

---

### Category F: Wheel UI & Animation Synchronization

| Test Case ID | Test Description | Input / Condition | Expected Behavior | Actual Result | Status |
|---|---|---|---|---|:---:|
| **UI-01** | No Auto-Spin on Load | Page load / mount | Wheel stationary; waiting for user action | `isSpinning: false`, rotation: 0° | **PASS** |
| **UI-02** | Deterministic Pointer Alignment | Spins with 8, 10, 12 segments | Target segment lands exactly at 12 o'clock | Residual angle = 0.0000° across all test slices | **PASS** |
| **UI-03** | Consecutive Spin Alignment | 8 consecutive spins with cumulative rotation | Every spin stops cleanly at 12 o'clock | Landing delta = 0.0000° for all consecutive spins | **PASS** |
| **UI-04** | Out-of-Bounds Segment Clamping | Winning index < 0 or >= segment count | Clamps safely to nearest valid segment | Protected against slice index crashes | **PASS** |
| **UI-05** | Logo Medallion Render | Wheel center SVG container | Renders official `/logo2.png` | Centered medallion displays corporate logo | **PASS** |
| **UI-06** | Winner Card Loan Display | Post-draw winner display card | Displays customer name, shop, prize, loan no. | Loan number clearly displayed on all winner cards | **PASS** |
