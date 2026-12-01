# Dhanlakshmi Mahaevents — Phase H4.6
## Controlled Hierarchy Lifecycle & End-to-End Integration Testing Report

**Date:** 2026-09-08  
**Environment:** Isolated Verification Suite (Option B)  
**Status:** **PASSED (100%)**

---

### Executive Summary

Phase H4.6 provides complete end-to-end integration verification of the corporate hierarchy subsystem:
$$\text{ADMIN} \longrightarrow \text{ZSM} \longrightarrow \text{RSM} \longrightarrow \text{ASM} \longrightarrow \text{BSM} \longrightarrow \text{SHOP / RETAILER} \longrightarrow \text{CUSTOMER} \longrightarrow \text{COUPON} \longrightarrow \text{INVOICE / DRAW VISIBILITY}$$

Testing was performed under strict isolation against the cloned test database `dhanlakshmi_h46_test` on dedicated port `5003`. Baseline records in both `dhanlakshmi_h46_test` and `latest_dhanalkshmi_db` were preserved without modification, and pre-existing ZSM #179 remained completely immutable.

---

### 1. Environment & Architecture

- **Operating System:** Windows Server / Node.js v22.14.0
- **Runtime:** `tsx watch` & `node --loader` (ES Modules)
- **Primary Database (Untouched Staging):** `latest_dhanalkshmi_db`
- **Isolated Test Database (Active Suite Target):** `dhanlakshmi_h46_test`
- **Test Server Port:** `5003` (Isolated process `task-4028`)
- **Main Dev Server Port:** `5000` (Running concurrently, completely unaffected)

---

### 2. Database Safety & Name Verification

Before each test execution and destructive sequence, the suite runs real-time database safety assertions:

```javascript
const [dbRows] = await pool.query('SELECT DATABASE() as current_db');
const currentDb = dbRows[0].current_db;
if (currentDb !== 'dhanlakshmi_h46_test') {
    throw new Error('FATAL: Aborting immediately to protect production/staging data.');
}
```

- **Target Database Verified:** `dhanlakshmi_h46_test`
- **Production Baseline DB Protection:** Zero DDL, zero DML executed against `latest_dhanalkshmi_db`.

---

### 3. Baseline Counts & Immutable Anchor

#### Pre-Test Nominal Baseline:
| Table / Metric | Nominal Baseline | Actual Pre-Test | Actual Post-Teardown |
| :--- | :--- | :--- | :--- |
| `hierarchy_users` | 1 | 1 | 1 |
| `retailers` (Total) | 26 | 26 | 26 |
| `retailers WHERE bsm_id IS NOT NULL` | 0 | 0 | 0 |
| `customers` | 314 | 314 | 314 |
| `coupons` | 1415 | 1415 | 1415 |
| `invoices` | 8 | 8 | 8 |

#### Immutable Hierarchy Anchor Verification:
- **Record ID:** `179`
- **Role:** `ZSM`
- **Phone:** `9000009890`
- **Status:** `Active`
- **Path:** `/179/`
- **Result:** Pre-existing ZSM #179 was verified byte-for-byte before test start and after test completion. It was never modified, updated, reparented, or deleted.

---

### 4. Controlled Test Data Strategy

To ensure zero collision with baseline entities and allow safe, reliable teardown:
- **Phone Numbers:** Deterministic prefix `9988xxxxxx`
- **Shop Names:** `H46_Shop_A`, `H46_Shop_B`
- **Email Addresses:** `h46_*@example.com`
- **Invoices:** Deterministic invoice numbers `INV-H46-A`
- **Coupons:** Deterministic IDs `H46_CPN_A`, `H46_CPN_B`
- **ID Tracking:** In-memory tracking containers registered every newly created entity ID, cleaned up strictly in foreign-key reverse dependency order.

#### Dual Branch Topology Created for Cross-Branch Verification:

```
                  ADMIN
               /         \
          Branch A     Branch B
             |            |
           ZSM-A        ZSM-B
             |            |
           RSM-A        RSM-B
             |            |
           ASM-A        ASM-B
             |            |
           BSM-A        BSM-B
             |            |
           SHOP-A       SHOP-B
             |            |
        CUSTOMER-A   CUSTOMER-B
             |            |
         COUPON-A     COUPON-B
             |
         INVOICE-A
```

---

### 5. Authentication & Authorization Tests

- **Admin Login:** Validated against `/api/admin/login`. Returned valid JWT containing `{ id: 1, role: 'admin' }`.
- **Hierarchy Login:** Tested across all four corporate roles (ZSM, RSM, ASM, BSM).
- **Invalid Credentials:** Rejection on wrong password (401), non-existent mobile (401), and missing fields (400).
- **Token Tampering:** Modifying JWT signature or headers produced immediate 401 Unauthorized.
- **Token Expiry:** Expired tokens produced immediate 401 Unauthorized.
- **Identity Isolation:** Admin JWT cannot authenticate into hierarchy routes as a hierarchy user; hierarchy JWT cannot authenticate as an Admin.

---

### 6. Role-Based Hierarchy Creation & Transition Rules

Validation rules enforced at the API layer:
- `Admin` $\longrightarrow$ `ZSM` (Permitted, HTTP 201)
- `ZSM` $\longrightarrow$ `RSM` (Permitted, HTTP 201)
- `RSM` $\longrightarrow$ `ASM` (Permitted, HTTP 201)
- `ASM` $\longrightarrow$ `BSM` (Permitted, HTTP 201)

#### Invalid Transitions Enforced (HTTP 403 Forbidden):
- `ZSM` $\longrightarrow$ `ASM` (Skipping levels rejected)
- `RSM` $\longrightarrow$ `BSM` (Skipping levels rejected)
- `BSM` $\longrightarrow$ Any role (BSM is a terminal hierarchy node; cannot create subordinates)
- Unauthorized parent branch selection: Attempting to create subordinates under a different branch was blocked.

---

### 7. Delimiter-Safe Path Generation & Anti-Spoofing

- **Path Delimiters:** Paths follow strict RFC-style leading and trailing slash notation: `/<root_id>/<child_id>/.../`.
- **Client `parent_id` Spoofing:** Submitting client-supplied `parent_id` is ignored; server enforces `req.user.id` as the real parent.
- **Client `path` Spoofing:** Submitting client-supplied `path` is ignored; server computes the path dynamically from the verified parent's path and the newly assigned auto-increment ID.
- **Client `role` Spoofing:** Submitting illegal roles or self-promotions is rejected at the validator level.
- **Query Scoping:** Descendant queries use delimiter-safe SQL matching (`path LIKE CONCAT(parent.path, '%')`) to prevent partial ID collisions (e.g., `/12/` vs `/123/`).

---

### 8. IDOR & Cross-Branch Security Verification

Unauthorized cross-branch access was prevented through role checks, ownership validation, and query-level hierarchy scoping across all endpoints:

| Requesting Principal | Target Resource | Action | Result | HTTP Status |
| :--- | :--- | :--- | :--- | :--- |
| `RSM-A` | `RSM-B` (Parallel Branch) | Detail View | Denied | 403 Forbidden |
| `ASM-A` | `ASM-B` (Parallel Branch) | Detail View | Denied | 403 Forbidden |
| `BSM-A` | `BSM-B` (Parallel Branch) | Detail View | Denied | 403 Forbidden |
| `ZSM-A` | `ZSM-B` (Parallel Branch) | Detail View | Denied | 403 Forbidden |
| `BSM-A` | Arbitrary numeric IDs | Brute-force Probe | Denied | 401/403/404 |
| `BSM-A` | `SHOP-B` (Branch B) | Detail View | Denied | 403 Forbidden |
| `BSM-A` | `CUSTOMER-B` (Branch B) | Detail View | Denied | 403 Forbidden |

*Note: The suite accepts endpoint-appropriate denial responses (401, 403, 404). Unauthorized data was never returned.*

---

### 9. Shop Lifecycle & Assignment Auditing

1. **BSM Shop Self-Registration:**
   - Endpoint: `POST /api/hierarchy/shops`
   - Role Assigned: `Retailer` (Forced server-side)
   - Status Assigned: `Pending` (Forced server-side)
   - BSM Ownership: Auto-assigned to calling `req.user.id` (BSM-A)
   - Spoofing Attempts: Client attempts to supply custom `bsm_id`, `role='Admin'`, or `status='Active'` were overridden by server-side defaults.
2. **Shop Assignment Audit:**
   - Audit action `REGISTER` logged on initial shop creation.
   - Admin reassignments logged with action `REASSIGN` and accurate `previous_bsm_id` / `new_bsm_id`.
   - Admin unassignment logged with action `UNASSIGN`.

---

### 10. Shop Visibility Scoping

- **BSM Level:** `BSM-A` sees only `SHOP-A`. `BSM-B` sees only `SHOP-B`.
- **Manager Level:** `ASM-A`, `RSM-A`, and `ZSM-A` see `SHOP-A` (in their subtree), but are strictly isolated from `SHOP-B`.
- **Admin Level:** Admin maintains global visibility across both branches.
- **Search Isolation:** Searching for `SHOP-B` keywords while authenticated as `ZSM-A` returns 0 results.

---

### 11. Customer Lifecycle & Scoping

- **Registration:** `CUSTOMER-A` registered under `SHOP-A`; `CUSTOMER-B` registered under `SHOP-B`.
- **Subtree Visibility:**
  - `SHOP-A` $\longrightarrow$ Sees `CUSTOMER-A`
  - `BSM-A` $\longrightarrow$ Sees `CUSTOMER-A`
  - `ASM-A` $\longrightarrow$ Sees `CUSTOMER-A`
  - `RSM-A` $\longrightarrow$ Sees `CUSTOMER-A`
  - `ZSM-A` $\longrightarrow$ Sees `CUSTOMER-A`
- **Branch Isolation:** Neither `BSM-B`, `ASM-B`, `RSM-B`, nor `ZSM-B` can access `CUSTOMER-A`.

---

### 12. Coupon Visibility Scoping

- `COUPON-A` (associated with `SHOP-A` and `CUSTOMER-A`) was visible in coupon reports for `BSM-A`, `ASM-A`, `RSM-A`, and `ZSM-A`.
- `COUPON-A` was excluded from coupon queries executed by Branch B hierarchy members.
- Existing coupon table schema, statuses, and association tables (`customer_coupons`) remained completely unaltered.

---

### 13. Financial / Invoice / Report Metric Accuracy

- **Invoice Totals:** BSM-A invoice reports reflected accurate non-inflated financial totals:
  - `grand_total`: 24,780.00
  - `paid`: 24,780.00
  - `balance`: 0.00
- **Overview Metrics:** Overview aggregated revenue without join multiplication or inflation.
- **Cross-Branch Revenue Isolation:** Branch B reported 0 invoices and 0 revenue from Branch A.

---

### 14. Draw Route Authorization Audit & Hardening

An authorization audit of `server.ts` identified that `authenticateToken()` previously verified only JWT validity without asserting `user?.role === 'admin'`. Because `JWT_SECRET` is shared across services, hierarchy tokens could theoretically have invoked draw endpoints.

**Hardening Applied in `server.ts`:**
```typescript
export const authenticateToken = (req: any, res: any, next: any) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ success: false, message: 'Access token required' });

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) return res.status(403).json({ success: false, message: 'Invalid or expired token' });
    if (user?.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: Admin role required' });
    }
    req.user = user;
    next();
  });
};
```

**Verification Results:**
- Hierarchy JWT (ZSM, RSM, ASM, BSM) against `/api/draw/force-unlock` $\longrightarrow$ **Rejected with 403 Forbidden**.
- Hierarchy JWT against `/api/draw/execute` and `/api/draw/batch` $\longrightarrow$ **Rejected with 403 Forbidden**.
- Existing Admin JWT against draw endpoints $\longrightarrow$ **Approved with 200 OK**.

---

### 15. Real-Time Status & Token Revocation

Hierarchy middleware queries the live database on every request to check `status = 'Active'`:
1. `BSM-A` authenticated and obtained a valid, unexpired JWT.
2. Admin deactivated `BSM-A` (`status = 'Inactive'`).
3. Calling any protected API with the previously issued JWT resulted in immediate **HTTP 403 Forbidden**.
4. Repeating the test with `status = 'Suspended'` resulted in immediate **HTTP 403 Forbidden**.

---

### 16. Server-Side Validation & Input Sanitization

- Duplicate phone numbers rejected with **409 Conflict**.
- Missing required fields (`name`, `phone`) rejected with **400 Bad Request**.
- Malformed date parameters (`startDate > endDate`) rejected with **400 Bad Request**.
- SQL injection vectors in search strings safely escaped via parameterized queries.
- Pagination bounds (`page < 1`, `limit < 1`, `limit > 100`) strictly enforced.
- SQL `ORDER BY` fields validated against strict column whitelists.

---

### 17. Reseller / MLM Regression Safety

- Reseller entity records (`retailers.role = 'Reseller'`) remain separate from `hierarchy_users`.
- Verified `/api/reseller/network/REF-262674` returned **HTTP 200 OK** with intact tree structure.
- Existing commission calculation and distributor referral links remained completely functional.

---

### 18. Legacy & Security Suite Regression Summary

All regression suites were executed sequentially and passed with 100% success:

| Test Suite | File | Tests Run | Result |
| :--- | :--- | :--- | :--- |
| **Phase H3 Security Suite** | `tests/security/h3_security_suite.js` | 30 / 30 | **PASS (100%)** |
| **Phase H4.1 Management Suite** | `tests/security/h4_1_management_suite.js` | 37 / 37 | **PASS (100%)** |
| **Phase H4.2 Shop Assignment Suite** | `tests/security/h4_2_shop_assignment_suite.js` | 45 / 45 | **PASS (100%)** |
| **Phase H4.3 Reporting Suite** | `tests/security/h4_3_reporting_suite.js` | 70 / 70 | **PASS (100%)** |
| **Phase H4.6 E2E Integration Suite** | `tests/integration/h4_6_hierarchy_e2e_suite.js` | 46 / 46 | **PASS (100%)** |
| **Database Smoke Test** | `migrations/smoke_test.js` | 9 / 9 | **PASS (100%)** |
| **Production Frontend Build** | `npx vite build` | 3,215 modules | **PASS (100%)** |

---

### 19. Teardown Verification

Teardown logic purged all test artifacts in reverse foreign-key order:
1. `customer_coupons` test associations
2. `coupons` test records
3. `invoices` test records
4. `customers` test records
5. `retailers` test shops
6. `hierarchy_audit_log` test entries
7. `hierarchy_users` test accounts

**Post-Teardown Count Assertion:**
- `hierarchy_users`: Exactly 1 (ZSM #179)
- `retailers`: Exactly 26
- `retailers WHERE bsm_id IS NOT NULL`: Exactly 0
- `customers`: Exactly 314
- `coupons`: Exactly 1415
- `invoices`: Exactly 8

---

### 20. Pass / Fail Summary

- **Total Integration Scenarios Executed:** 46
- **Passed:** 46
- **Failed:** 0
- **Regression Tests Executed:** 191
- **Regression Passed:** 191
- **Overall Status:** **ALL VERIFICATIONS PASSED (100%)**

---

### 21. Known Architectural Characteristics & Scope Boundaries

1. **Hierarchy User Storage:** `hierarchy_users` remains an independent corporate organizational table and is intentionally not unified with the customer or retailer table.
2. **Delimited Path Traversal:** Descendant querying uses indexable prefix searches (`LIKE '/179/180/%'`), which avoids recursive CTE overhead in MySQL 8.
3. **Dual Token Storage on Client:** The client maintains strict separation between `admin_token` (Admin portal) and `hierarchy_token` (Corporate hierarchy dashboard).
4. **Draw Access Boundary:** Draw triggers are strictly reserved for Admin principals; corporate hierarchy users have view-only access to customer coupon allocations and zero execution authority over draw routines.
