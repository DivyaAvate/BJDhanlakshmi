# Manual Retailer Registration & Payment — Phase 1 Backend Foundation

**Project:** BJ Dhanlakshmi Events  
**Phase:** Phase 1 (Backend + Database Foundation Only)  
**Status:** Implementation Complete & Fully Verified  
**Migration:** `20260913_004_manual_retailer_payment.up.sql`  
**Rollback:** `20260913_004_manual_retailer_payment.down.sql`  

---

## 1. Overview & Architecture

Phase 1 introduces a secure, server-authoritative **Manual Payment Registration** flow as an alternative to online Razorpay checkout. The existing Razorpay pipeline remains completely untouched and operational.

### Lifecycle Invariants

```
[Retailer/Admin/BSM Submits]
         ↓
Retailer: status = 'Pending', payment_status = 'Pending', payment_method = 'MANUAL'
Invoice: paid = 0.00, balance = grand_total
Coupons: 0 generated
Manual Payment: payment_status = 'Pending', transaction_id = UTR, payment_proof = /uploads/payment_proofs/...
Retailer Login: BLOCKED (HTTP 403)
Coupon Distribution: BLOCKED (HTTP 403)
         ↓
[Review by Super Admin OR Owning BSM]
    ├── Reject → Payment = 'Rejected', Retailer remains 'Pending', Invoice Unpaid, 0 Coupons
    │      └── Resubmit → New UTR + Proof, Payment resets to 'Pending', Inactive, 0 Coupons
    │
    └── Approve → ATOMIC DB TRANSACTION:
           • Row lock via SELECT ... FOR UPDATE
           • Idempotency check (prevents double coupon generation)
           • manual_retailer_payments.payment_status = 'Paid'
           • retailers.status = 'Active', retailers.payment_status = 'Paid'
           • invoices.paid = grand_total, balance = 0.00
           • Package coupons generated via existing production coupon generator
           • Coupons inherit retailer_id, invoice_id, location_id
           • MLM commissions distributed if referred
           • Retailer Login UNLOCKED (HTTP 200)
```

---

## 2. Database Schema Changes

### A. Table: `platform_payment_settings`
Stores active platform bank and UPI QR details dynamically in MySQL/MariaDB instead of hard-coding in frontend JSX.

| Column | Type | Attributes | Description |
|---|---|---|---|
| `id` | `INT` | `AUTO_INCREMENT PRIMARY KEY` | Setting identifier |
| `upi_id` | `VARCHAR(100)` | `NOT NULL` | Company UPI ID (e.g. `...@iob`) |
| `beneficiary_name` | `VARCHAR(255)` | `NOT NULL` | Registered account holder / entity name |
| `bank_name` | `VARCHAR(255)` | `NOT NULL` | Bank name (e.g. Indian Overseas Bank) |
| `account_number` | `VARCHAR(100)` | `NOT NULL` | Current/Savings account number |
| `ifsc_code` | `VARCHAR(50)` | `NOT NULL` | Bank IFSC routing code |
| `branch_name` | `VARCHAR(255)` | `NULL` | Branch location (e.g. Shreepur) |
| `qr_code_string` | `TEXT` | `NULL` | Formatted `upi://pay?...` URI string |
| `qr_code_path` | `VARCHAR(500)` | `NULL` | Optional stored QR code image path |
| `status` | `ENUM('Active', 'Inactive')` | `NOT NULL DEFAULT 'Active'` | Active/inactive state |
| `created_at` | `TIMESTAMP` | `DEFAULT CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMP` | `ON UPDATE CURRENT_TIMESTAMP` | Update timestamp |

* **Seed Strategy**: The table is idempotently pre-seeded during migration execution with the verified historical platform payment details discovered in `uploads/src/pages/RegistrationPage.tsx:1703-1736`.

### B. Table: `manual_retailer_payments`
Dedicated audit and review tracking table for manual payment registrations.

| Column | Type | Attributes | Description |
|---|---|---|---|
| `id` | `INT` | `AUTO_INCREMENT PRIMARY KEY` | Payment record identifier |
| `retailer_id` | `INT` | `NOT NULL` | Foreign key to `retailers.id` (`ON DELETE RESTRICT`) |
| `transaction_id` | `VARCHAR(100)` | `NOT NULL` | Authoritative UTR / reference number |
| `payment_proof` | `VARCHAR(500)` | `NOT NULL` | Safe relative path to receipt image or PDF |
| `amount` | `DECIMAL(12,2)` | `NOT NULL` | Server-calculated authoritative registration fee |
| `payment_status` | `ENUM('Pending', 'Paid', 'Rejected')` | `NOT NULL DEFAULT 'Pending'` | Verification state |
| `submitted_at` | `TIMESTAMP` | `DEFAULT CURRENT_TIMESTAMP` | Submission timestamp |
| `reviewed_by` | `INT` | `NULL` | ID of reviewing Admin or BSM |
| `reviewed_by_role` | `ENUM('ADMIN', 'BSM')` | `NULL` | Role of reviewer |
| `reviewed_at` | `TIMESTAMP` | `NULL` | Timestamp when payment was reviewed |
| `rejection_reason` | `TEXT` | `NULL` | Explanation stored on rejection |

### C. Additive Fields in `retailers` Table
- `transaction_id VARCHAR(100) NULL AFTER payment_proof`: Synchronized compatibility and lookup field. Maintained in exact sync with `manual_retailer_payments.transaction_id`.
- `payment_method VARCHAR(20) NOT NULL DEFAULT 'RAZORPAY' AFTER transaction_id`: Distinguishes `RAZORPAY` online payments from `MANUAL` payments without rewriting historical records.

---

## 3. Dedicated Backend Endpoints

### 1. `GET /api/payment-settings/active`
- **Access:** Public.
- **Purpose:** Fetches active platform bank & UPI QR configuration from DB (`platform_payment_settings WHERE status = 'Active' ORDER BY id DESC LIMIT 1`).
- **Security:** Never returns credentials, secrets, or internal keys.

### 2. `POST /api/retailer/upload-payment-proof`
- **Access:** Public / Authenticated.
- **File Restrictions:** Max 5 MB; only `.jpg`, `.jpeg`, `.png`, `.pdf`.
- **Validation:** Inspects magic bytes (header signatures) for JPEG (`FF D8 FF`), PNG (`89 50 4E 47`), and PDF (`25 50 44 46`).
- **Storage:** Saved in `uploads/payment_proofs/` with cryptographically random filename `${Date.now()}_${randomHex}.${ext}`. Returns safe relative URL `/uploads/payment_proofs/...`.

### 3. `POST /api/retailer/manual-register`
- **Access:** Public, BSM Link, BSM Portal, Admin.
- **Rules:**
  - Mandatory UTR and payment proof.
  - Server loads package from `event_packages` and authoritatively calculates base fee, 18% GST, grand total, and coupon count. Client-supplied fees/coupons are strictly ignored.
  - Enforces mobile uniqueness.
  - Validates BSM is active Silver; validates location belongs to BSM via `bsm_locations`.
  - Atomically creates `retailers` (Pending, Pending, MANUAL), `invoices` (unpaid, balance = grand_total), and `manual_retailer_payments` (Pending).
  - Generates ZERO coupons at this stage.

### 4. `POST /api/admin/retailers/:id/approve-payment`
- **Access:** Protected by `authenticateHierarchyOrAdmin(pool)`.
- **Authorization:**
  - Admin: Can approve any valid pending retailer payment.
  - BSM: Can approve ONLY retailers where `retailers.bsm_id == authenticated BSM ID`. Other retailers return HTTP 403 Forbidden.
- **Atomicity:**
  - Acquires row lock (`FOR UPDATE`) on retailer and manual payment records.
  - Idempotent: If already approved and coupons exist, returns `{ success: true, alreadyApproved: true }` without duplicating coupons.
  - Sets manual payment `Paid`, retailer `Active` + `Paid`, invoice `paid = grand_total, balance = 0.00`.
  - Calls existing production `generateUniqueCouponCode()` to bulk-generate package lucky draw coupons with `retailer_id`, `invoice_id`, and `location_id`.
  - Executes MLM commission distribution if `referred_by` exists.

### 5. `POST /api/admin/retailers/:id/reject-payment`
- **Access:** Protected by `authenticateHierarchyOrAdmin(pool)`.
- **Authorization:** Admin or owning BSM.
- **Behavior:** Requires non-empty `rejection_reason`. Sets payment to `Rejected`, retailer `payment_status = 'Rejected'`, keeps `status = 'Pending'`. Invoice remains unpaid; coupons remain 0.

### 6. `POST /api/retailer/resubmit-payment`
- **Access:** Prospective Retailer.
- **Behavior:** Updates `transaction_id` and `payment_proof` in both `manual_retailer_payments` and `retailers` in the same transaction. Resets payment status to `Pending` and clears `rejection_reason`. Account remains inactive with 0 coupons pending review.

---

## 4. Hardening of Existing Routes

1. **`PUT /api/retailers/:id/status`**:
   - Invariant enforced: If an admin attempts to update `status = 'Active'` on a retailer whose `payment_status` is `Pending` or `Rejected`, the request is rejected with HTTP 400: *"Cannot activate retailer with pending or rejected payment. Payment must be approved first."*
2. **`PUT /api/retailers/:id/payment`**:
   - When marking `Paid`, synchronizes `retailers.status = 'Active'` and updates `manual_retailer_payments.payment_status = 'Paid'` to eliminate inconsistent states.
3. **`POST /api/retailer/login`**:
   - Preserved: Blocks any retailer where `status !== 'Active'` with HTTP 403: *"Your account is pending admin approval"*.
4. **`POST /api/retailer/customer-sale`**:
   - Preserved: Blocks any retailer where `status !== 'Active'` or `payment_status !== 'Paid'` with HTTP 403.

---

## 5. Verification & Test Suite

An exhaustive 38-scenario integration test suite has been implemented at `tests/integration/test_manual_retailer_payment_suite.js`.

### Execution Command
```bash
node tests/integration/test_manual_retailer_payment_suite.js
```

### Test Results
- **Scenarios Tested:** 38 / 38
- **Passed:** 38
- **Failed:** 0
- **TypeScript Typecheck (`npx tsc --noEmit`):** Clean (0 errors)
- **Production Bundle Build (`npm run build`):** Clean (0 errors)
- **Isolated Local Test DB:** All tests and migrations executed exclusively on local MySQL; zero contact with production.
