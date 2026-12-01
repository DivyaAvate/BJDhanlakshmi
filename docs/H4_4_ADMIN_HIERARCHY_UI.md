# Phase H4.4 — Admin Hierarchy Management UI Documentation
**Dhanlakshmi Mahaevents**  
**Document**: `docs/H4_4_ADMIN_HIERARCHY_UI.md`  
**Status**: Implemented & Verified  
**Scope**: Frontend-Only Architecture & Implementation

---

## 1. Executive Summary

Phase H4.4 delivers a corporate administrative interface for the multi-tier hierarchy:
$$\text{ADMIN} \longrightarrow \text{ZSM} \longrightarrow \text{RSM} \longrightarrow \text{ASM} \longrightarrow \text{BSM} \longrightarrow \text{SHOP / RETAILER} \longrightarrow \text{CUSTOMER}$$

The implementation is **strictly frontend-only**:
- Consumes the approved H3, H4.1, H4.2, and H4.3 backend APIs.
- Reuses the existing corporate design system created in Phase 1 (`PageHeader`, `DashboardBreadcrumbs`, `Table`, `Pagination`, `Modal`, `Badge`, `StatusBadge`, `Button`, `Input`, `Select`, `Card`, `StatCard`, `Tabs`, `Alert`, `EmptyState`, `Spinner`, `Skeleton`).
- Preserves all legacy authentication, retailer onboarding, reseller MLM commissions, coupons, prize draws, and invoices.
- Causes zero database modifications, zero table alterations, and zero schema migrations.

---

## 2. UI Architecture & Routes

All routes are mounted directly within the existing `AdminDashboardPage.tsx` `<Routes>` switching matrix:

| Route Path | Page Component | Key Purpose & Features |
| :--- | :--- | :--- |
| `/admin/hierarchy` | `HierarchyOverviewPage.tsx` | High-level executive dashboard consuming `/api/admin/reports/overview`. Displays 11 KPI cards (ZSMs, RSMs, ASMs, BSMs, Shops, Customers, Coupons, Total Invoice Revenue, Paid Revenue, Outstanding Balance). |
| `/admin/hierarchy/zsms` | `ZsmListPage.tsx` | Paginated ZSM management with search, status filters, "Create ZSM" modal trigger, "Edit ZSM" modal trigger, status activate/deactivate toggles, and detail view navigation. |
| `/admin/hierarchy/zsms/:id` | `ZsmDetailPage.tsx` | Detailed profile view of a single ZSM, including contact info, joined date, operational authority path, and territory subordinate statistics (RSMs, ASMs, BSMs). |
| `/admin/hierarchy/tree` | `HierarchyTreePage.tsx` | Visual tree explorer displaying `ADMIN ➔ ZSM ➔ RSM ➔ ASM ➔ BSM`. Features: Expand/Collapse All, node search by name or phone (preserving matching ancestors), and node details drawer. |
| `/admin/hierarchy/shop-assignment` | `ShopAssignmentPage.tsx` | Table of registered retail shops with assigned BSMs. Features: search, BSM filter, status filter, Assign/Reassign/Unassign modal, and chronological assignment history timeline. |
| `/admin/hierarchy/reports` | `HierarchyReportsPage.tsx` | Tabbed reporting portal with 7 analytical views: **Overview**, **Performance**, **Shops**, **Customers**, **Coupons**, **Invoices**, and **BSM Performance**. |

---

## 3. Component Architecture

All components reside in `src/components/hierarchy/` and adhere to the single-responsibility principle:

```
src/
├── services/
│   └── hierarchyService.ts                   # Centralized API service layer
├── components/
│   └── hierarchy/
│       ├── HierarchyBreadcrumb.tsx           # Corporate navigation breadcrumb
│       ├── HierarchyTreeNode.tsx             # Interactive, expandable tree node
│       ├── ZsmFormModal.tsx                  # Provisioning & editing ZSM accounts
│       ├── ShopAssignmentModal.tsx           # Shop assignment / reassignment / unassignment
│       ├── AssignmentHistoryModal.tsx        # Chronological audit trail table
│       └── HierarchyFilterBar.tsx            # Unified filter bar (Search, Status, BSM, Dates)
└── pages/
    └── admin/
        └── hierarchy/
            ├── HierarchyOverviewPage.tsx
            ├── ZsmListPage.tsx
            ├── ZsmDetailPage.tsx
            ├── HierarchyTreePage.tsx
            ├── ShopAssignmentPage.tsx
            └── HierarchyReportsPage.tsx
```

---

## 4. API Service Layer Mapping

All API calls are centralized in `src/services/hierarchyService.ts`. Requests automatically inject the admin Bearer token from `sessionStorage.getItem('admin_token')`.

| Service Method | HTTP Method & Path | Consumed By |
| :--- | :--- | :--- |
| `getOverviewReport(params)` | `GET /api/admin/reports/overview` | `HierarchyOverviewPage`, `HierarchyReportsPage` (Overview Tab) |
| `getZsms(params)` | `GET /api/admin/zsm` | `ZsmListPage` |
| `getZsmById(id)` | `GET /api/admin/zsm/:id` | `ZsmDetailPage` |
| `createZsm(payload)` | `POST /api/admin/zsm` | `ZsmFormModal` |
| `updateZsm(id, payload)` | `PUT /api/admin/zsm/:id` | `ZsmFormModal` |
| `updateZsmStatus(id, status)` | `PUT /api/admin/zsm/:id/status` | `ZsmListPage`, `ZsmDetailPage` |
| `getHierarchyTree()` | `GET /api/admin/hierarchy/tree` | `HierarchyTreePage` |
| `getHierarchyStats()` | `GET /api/admin/hierarchy/stats` | `HierarchyTreePage` |
| `getHierarchyUsers(params)` | `GET /api/admin/hierarchy/users` | `ShopAssignmentModal`, `ZsmDetailPage` |
| `getShops(params)` | `GET /api/hierarchy/shops` | `ShopAssignmentPage` |
| `assignShopBsm(shopId, bsmId)` | `PUT /api/admin/shops/:id/assign-bsm` | `ShopAssignmentModal` |
| `getShopAssignmentHistory(shopId)`| `GET /api/hierarchy/shops/:id/assignment-history` | `AssignmentHistoryModal` |
| `getPerformanceReport()` | `GET /api/admin/reports/hierarchy-performance` | `HierarchyReportsPage` (Performance Tab) |
| `getShopsReport(params)` | `GET /api/admin/reports/shops` | `HierarchyReportsPage` (Shops Tab) |
| `getCustomersReport(params)` | `GET /api/admin/reports/customers` | `HierarchyReportsPage` (Customers Tab) |
| `getCouponsReport(params)` | `GET /api/admin/reports/coupons` | `HierarchyReportsPage` (Coupons Tab) |
| `getInvoicesReport(params)` | `GET /api/admin/reports/invoices` | `HierarchyReportsPage` (Invoices Tab) |
| `getBsmsReport(params)` | `GET /api/admin/reports/bsms` | `HierarchyReportsPage` (BSMs Tab) |

---

## 5. Screen Behaviors & Guardrails

### A. ZSM Creation & Editing
- **Creation**: Submits only `{ name, phone, email, address, pin_code, password }`.
  - Server strictly controls `role` ('ZSM'), `parent_id` (null), `path` (`/${id}/`), and `status` ('Active').
  - Never submits `role`, `parent_id`, `path`, or `password_hash`.
  - Password is never stored in frontend state or displayed after submission.
- **Editing**: Submits only `{ name, phone, email, address, pin_code }`.
  - Password is not included in the edit payload because the endpoint does not support password changes.
- **Status Change**: Toggles between `Active` and `Inactive` with a confirmation modal before taking effect. Hard deletion is completely disabled.

### B. Hierarchy Tree Visualization
- **Recursive Tree**: Renders root nodes from `/api/admin/hierarchy/tree` with expand/collapse chevrons.
- **Search**: Filters nodes by name or phone. Preserves all ancestor nodes necessary to maintain hierarchy context down to the matched node.
- **Roles**: Displays only `ZSM`, `RSM`, `ASM`, `BSM`, `Shop`. No MLM or Reseller confusion.

### C. Shop Assignment & History
- **Modal**:
  - Displays shop metadata and current BSM.
  - Dropdown lists only active BSMs fetched from the server.
  - Requires confirmation before executing an assignment, reassignment, or unassignment.
  - Submits `{ bsm_id: number | null }` to `PUT /api/admin/shops/:id/assign-bsm`.
- **History**:
  - Displays timestamp, action (`REGISTER`, `ASSIGN`, `REASSIGN`, `UNASSIGN`), previous BSM, new BSM, and `performed_by_type`.

### D. Hierarchy Reports & Financial Semantics
- **Terminology**: Uses exact backend semantics:
  - `Total Invoice Revenue`
  - `Paid Invoice Revenue`
  - `Outstanding Invoice Balance`
  - Never uses misleading labels like "Customer Sales" for registration invoices.
- **Lazy Loading**: Each of the 7 report tabs fetches data only when selected, preventing unnecessary simultaneous API requests.
- **Zero Frontend Recalculation**: Financial values are displayed directly from the backend response.

---

## 6. Authorization & Error Handling

- **401 Unauthorized**: If a request fails with 401, returns structured error without infinite redirect loops.
- **403 Forbidden**: Displays an inline permission alert: "You do not have permission to perform this action."
- **400 / 422 Validation Errors**: Field validation errors returned by the server are rendered in user-friendly dismissible alerts.
- **Empty States**: If a query returns 0 rows, renders a semantic `EmptyState` with an icon, message, and action button.
- **Loading Skeletons**: Displays card and table skeletons during data fetching to prevent layout shifts.

---

## 7. Verification & Regression Results

| Test Suite / Tool | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| **Vite Production Build** | `npx vite build` | **PASSED** | 3,204 modules transformed; 0 build errors. |
| **H3 Security Suite** | `node tests/security/h3_security_suite.js` | **30 / 30 PASSED** | Complete RBAC, path traversal, token checks. |
| **H4.1 Management Suite** | `node tests/security/h4_1_management_suite.js` | **37 / 37 PASSED** | ZSM CRUD, scoping, status updates. |
| **H4.2 Shop Assignment Suite** | `node tests/security/h4_2_shop_assignment_suite.js` | **45 / 45 PASSED** | Shop assignment, reassignments, history audits. |
| **H4.3 Reporting Suite** | `node tests/security/h4_3_reporting_suite.js` | **70 / 70 PASSED** | All 7 report categories, financial aggregations. |
| **System Smoke Tests** | `node migrations/smoke_test.js` | **9 / 9 PASSED** | Legacy login, retailer, reseller, draws verified. |
| **Database Baseline Audit** | SQL Query Verification | **100% MATCH** | `hierarchy_users = 0`, `retailers = 26`, `bsm_assigned = 0`, `customers = 314`, `coupons = 1415`, `invoices = 8`. |

---

## 8. Known Limitations

1. **Playwright Browser Subagent**: Playwright's Azure CDN returned 404 for `playwright-1.57.0-win32_x64.zip` in this environment, preventing automated headful browser recording. The frontend bundle was built and verified via Vite production build and backend integration suites.
2. **Password Resets on ZSM Edit**: The H4.1 backend `PUT /api/admin/zsm/:id` endpoint does not support password alteration; therefore, password fields are deliberately omitted from the Edit modal.
