# Location Master & Territory Assignment System Documentation

BJ Dhanlakshmi Events - Authoritative Territory Architecture

---

## 1. System Overview

The Location System establishes an authoritative 134-location master directory derived directly from the official representative directory PDF. It introduces a multi-tier territory assignment architecture connecting Business Support Managers (BSMs / Silver), Retailers, and Coupons.

### Key Principles:
1. **Location vs Address Separation**:
   - `Location` is an administrative, business territory unit (e.g. "Satara 1", "Karad 2", "Akluj 3").
   - `Address` is the physical shop street address (e.g. "Plot 42, Main Bazaar Road").
2. **Duplicate Name Integrity**:
   - Duplicate base names from the directory are preserved as distinct sequential records (e.g. `Satara 1`, `Satara 2`, `Satara 3`, `Satara 4`).
   - Distinct records are never merged or collapsed.
3. **BSM Territory Assignment**:
   - Many-to-many relationship tracked in `bsm_locations`.
   - Creating a Silver (BSM) mandates selecting at least 1 territory location.
   - ASMs can only manage locations for BSMs in their authorized downline.
   - BSMs cannot modify their own assigned locations (prevents territory elevation attacks).
4. **Mandatory Retailer Location with Strict Scoping**:
   - Every new retailer registration (Admin, BSM Portal, BSM Registration Link, Public) mandates selecting a BSM and a valid location belonging to that BSM.
   - IDOR prevention: Server validates that the selected `location_id` belongs to the selected `bsm_id` via `bsm_locations`.
5. **Snapshot Coupon Location Inheritance**:
   - Newly generated coupons (package registration, single purchase, bulk purchase, admin generation) inherit `retailer.location_id`.
   - Historical snapshot immutability: subsequent updates to a retailer's location do NOT alter existing coupons.
   - Customer coupon assignment (`/api/retailer/customer-sale`) preserves both `coupon.location_id` and `coupon.invoice_id`.
6. **Historical Data Safety**:
   - Historical retailers (38 records) and coupons (5,768 records) retain `location_id = NULL`.
   - No arbitrary backfilling or guessing.

---

## 2. Database Schema

### `locations` Table
| Column | Type | Nullable | Description |
|---|---|---|---|
| `id` | INT AUTO_INCREMENT | NO | Primary Key |
| `location_name` | VARCHAR(150) | NO | Unique location name (e.g. "Satara 1") |
| `base_name` | VARCHAR(100) | NO | Base directory name (e.g. "Satara") |
| `status` | ENUM('active', 'inactive') | NO | Default 'active' |
| `display_order` | INT | NO | Deterministic sort order (1-134) |
| `created_at` | TIMESTAMP | NO | Creation timestamp |
| `updated_at` | TIMESTAMP | NO | Last update timestamp |

### `bsm_locations` Junction Table
| Column | Type | Nullable | Description |
|---|---|---|---|
| `id` | INT AUTO_INCREMENT | NO | Primary Key |
| `bsm_id` | INT | NO | FK -> `hierarchy_users.id` (ON DELETE CASCADE) |
| `location_id` | INT | NO | FK -> `locations.id` (ON DELETE CASCADE) |
| `created_at` | TIMESTAMP | NO | Creation timestamp |
| `updated_at` | TIMESTAMP | NO | Last update timestamp |
| **Constraint** | `UNIQUE KEY (bsm_id, location_id)` | | Prevents duplicate assignments |

### `retailers` Table Additions
| Column | Type | Nullable | Description |
|---|---|---|---|
| `location_id` | INT | YES | FK -> `locations.id` (ON DELETE SET NULL) |

### `coupons` Table Additions
| Column | Type | Nullable | Description |
|---|---|---|---|
| `location_id` | INT | YES | FK -> `locations.id` (ON DELETE SET NULL) |

---

## 3. API Endpoints

### 1. `GET /api/locations`
- Returns all active locations ordered by `display_order ASC`.
- Query Parameters:
  - `?bsm_id=<number>`: Returns active locations assigned to the specified BSM.

### 2. `GET /api/hierarchy/bsms/:bsmId/locations`
- Authenticated endpoint returning locations assigned to a BSM.
- Scoped to authorized downline for ASMs, open to Admins.

### 3. `GET /api/shop-registration/resolve?ref=<token>`
- Cryptographically verifies registration link token.
- Returns BSM profile and `locations: [{ id, location_name, base_name }]`.

### 4. `POST /api/retailer/create-payment-order`
- Validates `location_id`:
  - Mandatory.
  - Active and exists in `locations`.
  - Must be assigned to `bsm_id` in `bsm_locations`.

### 5. `POST /api/retailer/verify-payment`
- Atomically creates retailer with `location_id`.
- Populates package registration coupons with `location_id`.

### 6. `POST /api/retailer/verify-coupon-payment`
- Newly generated single/bulk coupons inherit `retailer.location_id`.

### 7. `POST /api/retailer/customer-sale` (or `/api/retailer/assign-coupon`)
- Assigns coupon to customer.
- Preserves `coupon.location_id` and `coupon.invoice_id`.

---

## 4. Security & IDOR Safeguards

1. **Manager Authorization**:
   - `PUT /api/hierarchy/users/:id`: ASM can only modify locations for BSMs inside their recursive downline.
   - BSMs cannot update their own locations (HTTP 403 Forbidden).
2. **Registration Cross-BSM IDOR Protection**:
   - If an attacker submits `bsm_id = A` with `location_id = B_location`, the backend queries `bsm_locations` and rejects the request with HTTP 400 (`"Selected location is not assigned to this Silver."`).
3. **Snapshot Immutability**:
   - Coupon locations are written at generation time and never modified when retailer changes location.
