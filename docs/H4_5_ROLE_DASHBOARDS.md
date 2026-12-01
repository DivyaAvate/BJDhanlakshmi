# Dhanlakshmi Mahaevents — Phase H4.5: Role-Specific Hierarchy Dashboards

## 1. Executive Summary & Objective
Phase H4.5 implements the role-specific corporate management web interfaces for field officers within Dhanlakshmi Mahaevents:
$$\text{ADMIN} \longrightarrow \text{ZSM} \longrightarrow \text{RSM} \longrightarrow \text{ASM} \longrightarrow \text{BSM} \longrightarrow \text{SHOP / RETAILER} \longrightarrow \text{CUSTOMER}$$

This implementation is **strictly frontend-only**, consuming the established and hardened backend APIs from Phases H3, H4.1, H4.2, and H4.3. The dashboard strictly maintains complete role scoping, token isolation, and zero tampering with existing database baselines.

---

## 2. Authentication & Token Isolation
- **Portal URL**: `/hierarchy/login`
- **Authentication Endpoint**: `POST /api/hierarchy/login`
- **Token Key**: `hierarchy_token` stored in `sessionStorage` (strictly isolated from `admin_token` in `localStorage`).
- **Session Lifecycle**:
  - `getHierarchyToken()`: Retrieves `sessionStorage.getItem('hierarchy_token')`.
  - `setHierarchyToken(token)`: Stores token into `sessionStorage`.
  - `clearHierarchySession()`: Cleanses `hierarchy_token` and `hierarchy_user` from `sessionStorage`.
  - On 401 Unauthorized, automatically clears session and navigates to `/hierarchy/login`.
- **Identity Endpoint**: `GET /api/hierarchy/me` validates the current session and hydrates role and profile state.

---

## 3. Role Matrix & Navigation Permissions

| Role | Immediate Subordinates | Navigation Allowed | Actions Permitted |
| :--- | :--- | :--- | :--- |
| **ZSM** (Zonal Sales Manager) | RSM | Dashboard, Team, Shops, Customers, Coupons, Reports, Profile | View whole zone; inspect RSMs/ASMs/BSMs/Shops/Customers; download scoped reports. |
| **RSM** (Regional Sales Manager) | ASM | Dashboard, Team, Shops, Customers, Coupons, Reports, Profile | View regional territory; inspect ASMs/BSMs/Shops/Customers; download regional reports. |
| **ASM** (Area Sales Manager) | BSM | Dashboard, Team, Shops, Customers, Coupons, Reports, Profile | View area territory; manage/monitor BSMs; view area shops and customer distribution. |
| **BSM** (Business Sales Manager) | Shops (Direct Retailers) | Dashboard, Shops, Customers, Coupons, Reports, Profile (*Team tab hidden*) | Register new retail shops (via `POST /api/hierarchy/shops`); manage assigned retailers; view shop customers. |

---

## 4. UI Architecture & Page Routing

All routes are mounted under the `/hierarchy/*` namespace and wrapped in `HierarchyDashboardLayout`:

```
/hierarchy/login          -> HierarchyLoginPage (Phone & Password auth)
/hierarchy/dashboard      -> HierarchyDashboardPage (Territory metrics, quick actions, performance)
/hierarchy/team           -> HierarchyTeamPage (Subordinate directory, nested tree explorer)
/hierarchy/shops          -> HierarchyShopsPage (Shop inventory, status filtering, BSM shop creation)
/hierarchy/customers      -> HierarchyCustomersPage (End-user participant listings scoped to territory)
/hierarchy/coupons        -> HierarchyCouponsPage (Coupon distribution, winner badges, shop allocation)
/hierarchy/reports        -> HierarchyScopedReportsPage (Overview, Performance, Shops, Customers, Invoices, BSMs)
/hierarchy/profile        -> HierarchyProfilePage (Officer credentials, supervisor info, corporate compliance)
```

Role-based redirect routes are also maintained:
- `/zsm/*`, `/rsm/*`, `/asm/*`, `/bsm/*` redirect transparently to `/hierarchy/*`.

---

## 5. BSM Shop Registration
- **Component**: `src/components/hierarchy/dashboard/BsmShopRegistrationModal.tsx`
- **Audited Contract**: Matches `validateShopInput` from `src/server/hierarchy/hierarchyValidators.ts`:
  - `shop_name` (string, required, 2-150 chars)
  - `owner_name` (string, required, 2-100 chars)
  - `contact_no` (string, required, 10 digits starting with 6-9)
  - `email` (optional string, valid format)
  - `address` (optional string)
  - `city` (optional string)
  - `state` (optional string, defaults to Maharashtra)
  - `pincode` (optional string, 6 digits)
  - `upi_id` (optional string)
- **Endpoint**: `POST /api/hierarchy/shops`
- **Access Rule**: Available strictly to BSM officers (`user.role === 'BSM'`). Automatically assigns registered shop to the authenticated BSM with status `Pending`.

---

## 6. Financial Nomenclature
In accordance with audited Dhanlakshmi financial semantics:
- **Total Invoice Revenue**: Gross monetary volume of retailer invoices.
- **Paid Invoice Revenue**: Confirmed settled invoice collections.
- **Outstanding Invoice Balance**: Pending unpaid accounts receivable.
- **NO Fabricated Metrics**: No unverified "commissions" or "profit margins" are displayed.

---

## 7. Verification & Integrity Checklist

| Item | Result | Verification Details |
| :--- | :--- | :--- |
| **Vite Production Build** | **PASS (Exit 0)** | 3,215 modules transformed cleanly with zero TypeScript errors. |
| **H3 Security Suite** | **30 / 30 PASS** | Full RBAC, path lineage validation, token tampering, and legacy compatibility verified. |
| **H4.1 Management Suite** | **37 / 37 PASS** | Hierarchy CRUD, downline isolation, phone collision checks, and tree endpoints verified. |
| **H4.2 Shop Assignment Suite**| **45 / 45 PASS** | BSM registration, cross-branch protection, shop assignment audit trail verified. |
| **H4.3 Reporting Suite** | **70 / 70 PASS** | Scoped aggregations, financial metrics, SQL injection immunity, date validation verified. |
| **Application Smoke Tests** | **9 / 9 PASS** | Admin, Retailer, Reseller, Coupon, Customer, and Draw systems 100% operational. |
| **Database Baseline State** | **EXACT PRESERVATION** | `hierarchy_users: 1` (pre-existing ZSM id: 179 untouched), `retailers: 26`, `bsm_assigned: 0`, `customers: 314`, `coupons: 1415`, `invoices: 8`. |
