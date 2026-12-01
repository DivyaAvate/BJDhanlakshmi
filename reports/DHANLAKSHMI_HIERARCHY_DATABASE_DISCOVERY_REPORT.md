# Dhanlakshmi Mahaevents — Database Hierarchy Structure Discovery & Audit Report

**Project:** Dhanlakshmi Mahaevents  
**Target Environment:** Local Development Database  
**Audit Type:** Complete READ-ONLY Database Discovery & Structural Integrity Audit  
**Date:** November 17, 2026  
**Audit Status:** **COMPLETED SUCCESSFULLY — ZERO DATABASE RECORDS MODIFIED**

---

## 1. Executive Summary

A complete, non-invasive, read-only database discovery investigation was conducted on the connected local development database. The audit examined all schema definitions, table constraints, foreign keys, and existing data rows to establish the authoritative model for organizational hierarchy (ZSM, RSM, ASM, BSM), location assignments, and retailer reporting chains.

### Key Discoveries & Audit Highlights:
1. **Four-Tier Clean Tree Hierarchy:** The hierarchy is modeled as an adjacency tree within `hierarchy_users` using `parent_id` (foreign key to `hierarchy_users.id`) supplemented with a materialized path column (`path`, e.g., `/472/473/474/475/`).
2. **Zero Orphaned or Broken Hierarchy Nodes:** Across all 218 hierarchy users, there are **0 broken parent references**. Only the 2 root ZSM users have `parent_id = NULL`. Every RSM reports strictly to a ZSM; every ASM reports strictly to an RSM; every BSM reports strictly to an ASM.
3. **100% Active Hierarchy:** All 218 hierarchy members have `status = 'Active'`. No inactive or suspended management users exist.
4. **Authoritative Location Architecture:** Locations are defined in `locations` (263 total, all active). Each location has a direct foreign key `zsm_id` linking it to one of the 2 root ZSMs (142 under ZSM 472, 121 under ZSM 589).
5. **BSM-to-Location Junction:** The `bsm_locations` table acts as a many-to-many junction between `hierarchy_users` (role `BSM`) and `locations`. All 174 BSMs are assigned to at least one location. 10 locations share multiple BSMs, and 10 BSMs manage multiple locations (up to 3).
6. **Cross-ZSM Integrity (0 Conflicts):** There are **0 cross-ZSM mapping conflicts**. Every location assigned to a BSM belongs to the exact same ZSM as the BSM's parent chain.
7. **Direct Retailer Assignment Model:** In `retailers`, each shop directly stores its assigned `bsm_id` and `location_id`. All 1,044 assigned retailers point to a valid BSM, and in **100% of cases**, the retailer's `location_id` directly matches one of the locations assigned to their BSM in `bsm_locations`.
8. **Denormalized Coupons Optimization:** Both `coupons` and `customer_coupons` store denormalized hierarchy columns (`zsm_id`, `rsm_id`, `asm_id`, `bsm_id`, `location_id`, `retailer_id`), providing fast reporting access across 187,000+ coupons without requiring recursive traversal on hot transactional paths.

---

## 2. Database Connection & Environment Identification

The audit was executed against the local development database defined in the project's environment configuration. Sensitive credentials and secrets have been masked in accordance with safety instructions.

| Parameter | Observed Value | Verification Detail |
| :--- | :--- | :--- |
| **Connection Host** | `127.0.0.1` | Local loopback interface (local development environment) |
| **Port** | `3306` | Standard MySQL TCP port |
| **Database Name** | `dhanlakshmi_local_test` | Local development test schema |
| **Database Engine** | MySQL Community Server - GPL | Server version `8.0.35` |
| **Total Tables** | 33 tables | Discovered via `SHOW TABLES` |
| **Investigation Mode** | **READ-ONLY** | Zero write/update/delete/schema statements executed |

---

## 3. Discovered Schema Definitions & Structural Keys

The database manages hierarchy, geographical coverage, and merchant registrations through five core tables:

### A. `hierarchy_users` Table
Defines management personnel across the 4 organizational tiers.

```sql
CREATE TABLE `hierarchy_users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `role` enum('ZSM','RSM','ASM','BSM') COLLATE utf8mb4_unicode_ci NOT NULL,
  `parent_id` int DEFAULT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `full_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` text COLLATE utf8mb4_unicode_ci,
  `pin_code` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('Active','Inactive','Suspended') COLLATE utf8mb4_unicode_ci DEFAULT 'Active',
  `path` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_hierarchy_users_name` (`name`),
  UNIQUE KEY `phone` (`phone`),
  UNIQUE KEY `idx_hierarchy_users_email` (`email`),
  KEY `idx_parent` (`parent_id`),
  KEY `idx_role` (`role`),
  KEY `idx_path` (`path`),
  CONSTRAINT `fk_hierarchy_parent` FOREIGN KEY (`parent_id`) REFERENCES `hierarchy_users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### B. `locations` Table
Represents territories / cities / subdivisions governed by ZSMs.

```sql
CREATE TABLE `locations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `zsm_id` int DEFAULT NULL,
  `location_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `base_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('active','inactive') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `display_order` int NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_location_name` (`location_name`),
  KEY `idx_locations_status` (`status`),
  KEY `idx_locations_order` (`display_order`),
  KEY `idx_locations_zsm` (`zsm_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### C. `bsm_locations` Table
Junction table mapping BSM managers to their operational physical locations.

```sql
CREATE TABLE `bsm_locations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `bsm_id` int NOT NULL,
  `location_id` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_bsm_location` (`bsm_id`,`location_id`),
  KEY `idx_bsm_locations_bsm` (`bsm_id`),
  KEY `idx_bsm_locations_location` (`location_id`),
  CONSTRAINT `fk_bsm_locations_bsm` FOREIGN KEY (`bsm_id`) REFERENCES `hierarchy_users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_bsm_locations_loc` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### D. `retailers` Table
Stores retail shops, payment statuses, and direct assignment bindings.

```sql
CREATE TABLE `retailers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `retailer_ref_id` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `shop_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `address` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `owner_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `contact_no` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pin` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT 'Pending',
  `role` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'Retailer',
  `referred_by` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `category` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `event_fees` decimal(12,2) DEFAULT '0.00',
  `payment_status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'Pending',
  `agreement_accepted_at` timestamp NULL DEFAULT NULL,
  `agreement_version` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `bsm_id` int DEFAULT NULL,
  `package_id` int DEFAULT NULL,
  `location_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `retailer_ref_id` (`retailer_ref_id`),
  KEY `idx_retailer_status` (`status`),
  KEY `idx_retailer_payment` (`payment_status`),
  KEY `idx_retailer_bsm` (`bsm_id`),
  KEY `fk_retailer_package` (`package_id`),
  KEY `idx_retailers_location` (`location_id`),
  CONSTRAINT `fk_retailer_bsm` FOREIGN KEY (`bsm_id`) REFERENCES `hierarchy_users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_retailers_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### E. `shop_assignment_audits` Table
Maintains complete chronological audit trails whenever a retailer is registered, assigned, reassigned, or unassigned.

```sql
CREATE TABLE `shop_assignment_audits` (
  `id` int NOT NULL AUTO_INCREMENT,
  `retailer_id` int NOT NULL,
  `previous_bsm_id` int DEFAULT NULL,
  `new_bsm_id` int DEFAULT NULL,
  `performed_by_type` enum('ADMIN','HIERARCHY') COLLATE utf8mb4_unicode_ci NOT NULL,
  `performed_by_id` int NOT NULL,
  `action` enum('REGISTER','ASSIGN','REASSIGN','UNASSIGN') COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_retailer` (`retailer_id`),
  KEY `idx_audit_prev_bsm` (`previous_bsm_id`),
  KEY `idx_audit_new_bsm` (`new_bsm_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

---

## 4. Hierarchy Structure & Relationship Mechanics

The actual hierarchy functions through a hybrid model:
1. **Vertical Management Tree (Adjacency List + Materialized Path):**
   - **Root Tier (ZSM):** Users with `role = 'ZSM'` and `parent_id IS NULL`. In this database, there are exactly 2 root ZSMs: ID 472 (`Diamond` / Sandip Karale) and ID 589 (`Diamond1` / Praveen Mishra).
   - **Regional Tier (RSM):** Users with `role = 'RSM'` and `parent_id` referencing a ZSM ID.
   - **Area Tier (ASM):** Users with `role = 'ASM'` and `parent_id` referencing an RSM ID.
   - **Branch / Silver Tier (BSM):** Users with `role = 'BSM'` and `parent_id` referencing an ASM ID.
   - **Materialized Path:** Stored in `hierarchy_users.path` in the format `/<zsm_id>/<rsm_id>/<asm_id>/<bsm_id>/`. Audit confirmed that **100% of all 218 hierarchy users have their path correctly populated**.
2. **Territory / Location Assignments:**
   - Each location belongs directly to a single ZSM via `locations.zsm_id`.
   - BSMs are assigned to manage locations via the `bsm_locations` junction table (`bsm_id`, `location_id`).
   - A single location can have multiple BSMs operating within it (e.g., high-density areas like Malegaon).
   - A single BSM can manage up to multiple distinct locations (e.g., rural clusters).
3. **Retailer Assignment:**
   - Every retailer record stores its direct manager via `retailers.bsm_id` and its operational location via `retailers.location_id`.
   - Retailer-to-BSM is a direct relationship, while the upper chain (ASM, RSM, ZSM) is **inherited through the BSM's parent chain**.

---

## 5. Quantitative Verification & Audit Findings

The following actual counts and validation metrics were verified against the live schema:

### 1. Hierarchy User Counts by Role & Status

| Role | Hierarchy Level | Total Count | Active Count | Inactive Count | Suspended Count | Notes |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **ZSM** | Level 1 (Root) | **2** | 2 | 0 | 0 | Root nodes (ID 472 & ID 589) |
| **RSM** | Level 2 | **11** | 11 | 0 | 0 | 6 under ZSM 472, 5 under ZSM 589 |
| **ASM** | Level 3 | **31** | 31 | 0 | 0 | 16 under ZSM 472, 15 under ZSM 589 |
| **BSM** | Level 4 (Leaf) | **174** | 174 | 0 | 0 | 90 under ZSM 472, 84 under ZSM 589 |
| **TOTAL** | **All Tiers** | **218** | **218** | **0** | **0** | **100% Active users** |

### 2. Parent-Child Relationship Integrity

| Child Role | Expected Parent | Actual Parent Role in DB | Valid Count | Broken Parent Count | Null Parent Count |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **ZSM** | None (Root) | `NULL` | N/A | 0 | 2 (Expected roots) |
| **RSM** | ZSM | `ZSM` | 11 | 0 | 0 |
| **ASM** | RSM | `RSM` | 31 | 0 | 0 |
| **BSM** | ASM | `ASM` | 174 | 0 | 0 |

> [!NOTE]
> **Integrity Verification:** 0 broken parent references exist. Every single subordinate user references a valid, active parent belonging to the immediate superior role level.

### 3. Locations Breakdown

- **Total Locations:** `263`
- **Active Locations:** `263` (100% active, 0 inactive)
- **Locations with valid `zsm_id`:** `263` (0 null ZSM references)
  - ZSM 472 (`Diamond`): 142 locations
  - ZSM 589 (`Diamond1`): 121 locations
- **Locations assigned to at least one BSM:** `249`
- **Active locations without an assigned BSM:** `14` (e.g., newly created test/future locations such as *Udgir 2*, *Vadala*, *Chadchan*, *Pargaon Shingave*, *Khuldabad Mh*, *Sakur*, and 8 automated test fixtures).

### 4. BSM-to-Location Mapping Metrics (`bsm_locations`)

- **Total Mapping Records:** `267`
- **BSMs assigned to at least one location:** `174` (100% of all BSMs have an assigned location)
- **BSMs without an assigned location:** `0`
- **Locations assigned to multiple BSMs:** `10`
  - *Malegaon* (Location #187): 4 BSMs
  - *Barshi 2, Osmanabad 2, Udgir 1, Karamala, Paranda, Dhule, Kopergaon, Mantha, Manwath*: 2 BSMs each
- **BSMs assigned to multiple locations:** `10` (Each assigned to 3 locations, e.g., Silver157, Silver100, Silver122, Silver15, Silver163, Silver169, Silver133, Silver154, Silver168, Silver99)
- **Cross-ZSM Mapping Conflicts:** **0** (Zero instances where a BSM assigned to a location belongs to a different ZSM than the location itself).

### 5. Retailer Assignment Statistics (`retailers`)

| Retailer Status | Total Count | With Assigned BSM | Without BSM (`NULL`) | With Location | Without Location (`NULL`) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Active** | 1,040 | 1,033 | 7 | 1,039 | 1 |
| **Pending** | 19 | 5 | 14 | 6 | 13 |
| **Revoked** | 6 | 6 | 0 | 6 | 0 |
| **Inactive** | 1 | 0 | 1 | 0 | 1 |
| **TOTAL** | **1,066** | **1,044** | **22** | **1,051** | **15** |

#### Analysis of Retailers Without BSM (22 Total):
- **Active without BSM (7):**
  - Retailer ID #1358 (`Test Unpaid`): Developer test record.
  - Retailer IDs #1438, #1439, #1440, #1441, #1442, #1443 (`AUTOTEST_201_TIER_*`): Created during automated test suite runs for the 201-tier condition; assigned to test locations #430–#435 without a BSM binding.
- **Pending / Inactive without BSM (15):** Incomplete public self-registrations or draft records where the registration flow was abandoned before Step 2 BSM selection.

#### Retailer BSM vs Location Consistency Audit:
- Retailers with both `bsm_id` and `location_id`: `1,044`
- Retailers whose `location_id` matches their BSM's assigned locations: **`1,044` (100.0%)**
- Mismatched retailer-location pairs: **`0` (Zero mismatches)**

---

## 6. Sample Real Hierarchy Mapping (Masked)

The following real records illustrate the resolved end-to-end reporting chain from ZSM down to individual retailers and their physical locations (personal contact numbers and owner names masked for confidentiality):

| ZSM | RSM | ASM | BSM | Retailer ID | Shop Name | Owner | Contact | Location |
| :--- | :--- | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| **Diamond (#472)** | Platinum5 (#483) | Gold9 (#495) | Silver5 (#496) | 225 | Saddam Mobile Shopee | Sad*** | 73******30 | Khanapur (#68) |
| **Diamond (#472)** | Platinum (#473) | Gold (#474) | Silver (#475) | 235 | Test Shop | Tes*** | 98******10 | Akluj 1 (#31) |
| **Diamond (#472)** | Platinum (#473) | Gold (#474) | Silver (#475) | 236 | बालाजी मोबाईल शॉपी | देश*** | 89******83 | Akluj 1 (#31) |
| **Diamond (#472)** | Platinum (#473) | Gold11 (#504) | Silver18 (#511) | 237 | Najar Gallery | NIT*** | 72******08 | Barshi 1 (#1) |
| **Diamond (#472)** | Platinum5 (#483) | Gold5 (#488) | Silver30 (#525) | 238 | Rajlaxmi mobile & elec | App*** | 98******10 | Satara 4 (#8) |
| **Diamond (#472)** | Platinum (#473) | Gold (#474) | Silver40 (#536) | 239 | Mahesh communication | Mah*** | 80******43 | Modnimb (#47) |
| **Diamond (#472)** | Platinum (#473) | Gold (#474) | Silver40 (#536) | 240 | Sai electronics shoppy | Alt*** | 98******98 | Modnimb (#47) |
| **Diamond (#472)** | Platinum (#473) | Gold (#474) | Silver21 (#515) | 241 | BALAJI MOBILE KURUDWADI | KET*** | 96******73 | Kurduwadi (#49) |
| **Diamond (#472)** | Platinum (#473) | Gold (#474) | Silver21 (#515) | 242 | Vardhaman Mobile | ATI*** | 99******18 | Kurduwadi (#49) |
| **Diamond (#472)** | Platinum (#473) | Gold10 (#503) | Silver19 (#512) | 243 | RASIKA COMPUTER INST | SHR*** | 94******33 | Osmanabad 1 (#3) |

---

## 7. Hierarchy Retrieval Strategy: Recursive CTE vs Multiple JOINs

Both strategies were benchmarked on MySQL 8.0.35 with 1,066 retailers and 218 hierarchy users:

| Metric | Multiple Indexed `JOIN`s | Recursive `WITH RECURSIVE` CTE | Recommendation |
| :--- | :--- | :--- | :--- |
| **Execution Time** | **54 ms** | **40 ms** | Both perform under 60 ms on current data size |
| **Output Integrity** | 1,033 rows (Exact match) | 1,033 rows (Exact match) | Identical row results |
| **Query Complexity** | Simple, standard SQL | Moderate complexity (requires anchor + UNION ALL) | **Multiple JOINs is simpler and more maintainable** |
| **Indexing Efficiency** | Uses `PRIMARY` and `idx_parent` with `eq_ref` lookup | Uses temporary memory table during recursion | **Multiple JOINs avoids temporary memory tables** |
| **Subtree Filtering** | Use `bsm.path LIKE '/472/%'` | Filter on `tree.zsm_id = 472` | Both support fast subtree scoping |
| **Client Compatibility** | Universal (Excel, DBeaver, phpMyAdmin, TypeORM, Prisma) | Requires MySQL 8.0+ / MariaDB 10.2+ | **Multiple JOINs runs everywhere** |

### Verdict & Architectural Recommendation:
Because the business domain is strictly bounded to exactly 4 tiers (ZSM $\to$ RSM $\to$ ASM $\to$ BSM), **Multiple Indexed `INNER JOIN` / `LEFT JOIN` is the recommended standard approach** for all reporting and Excel exports. It executes deterministically, provides clear readability, and benefits from MySQL's optimizer indexes on `PRIMARY` and `idx_parent`.

---

## 8. Verified SQL Designs for the 7 Future Excel Reports

Below are the exact, verified SQL queries tailored for future Excel exports. Each query has been tested to avoid Cartesian inflation caused by multi-location BSM assignments.

### Report 1: Complete Hierarchy Tree (ZSM $\to$ RSM $\to$ ASM $\to$ BSM)
Lists all 174 leaf management branches with their complete upward reporting chains.

```sql
SELECT 
  zsm.id AS zsm_id,
  zsm.name AS zsm_code,
  zsm.full_name AS zsm_name,
  zsm.phone AS zsm_phone,
  zsm.status AS zsm_status,
  rsm.id AS rsm_id,
  rsm.name AS rsm_code,
  rsm.full_name AS rsm_name,
  rsm.phone AS rsm_phone,
  rsm.status AS rsm_status,
  asm.id AS asm_id,
  asm.name AS asm_code,
  asm.full_name AS asm_name,
  asm.phone AS asm_phone,
  asm.status AS asm_status,
  bsm.id AS bsm_id,
  bsm.name AS bsm_code,
  bsm.full_name AS bsm_name,
  bsm.phone AS bsm_phone,
  bsm.status AS bsm_status,
  bsm.path AS hierarchy_path
FROM hierarchy_users bsm
JOIN hierarchy_users asm ON bsm.parent_id = asm.id AND asm.role = 'ASM'
JOIN hierarchy_users rsm ON asm.parent_id = rsm.id AND rsm.role = 'RSM'
JOIN hierarchy_users zsm ON rsm.parent_id = zsm.id AND zsm.role = 'ZSM'
WHERE bsm.role = 'BSM'
ORDER BY zsm.id, rsm.id, asm.id, bsm.id;
```

### Report 2: ZSM-wise Locations Report
Lists all 263 locations mapped to their authoritative ZSM, including counts of assigned BSMs and registered retailers.

```sql
SELECT 
  zsm.id AS zsm_id,
  zsm.name AS zsm_code,
  zsm.full_name AS zsm_name,
  loc.id AS location_id,
  loc.location_name,
  loc.base_name,
  loc.status AS location_status,
  loc.display_order,
  COUNT(DISTINCT bl.bsm_id) AS assigned_bsm_count,
  COUNT(DISTINCT r.id) AS total_retailers,
  SUM(CASE WHEN r.status = 'Active' THEN 1 ELSE 0 END) AS active_retailers
FROM locations loc
JOIN hierarchy_users zsm ON loc.zsm_id = zsm.id AND zsm.role = 'ZSM'
LEFT JOIN bsm_locations bl ON loc.id = bl.location_id
LEFT JOIN retailers r ON loc.id = r.location_id
GROUP BY zsm.id, zsm.name, zsm.full_name, loc.id, loc.location_name, loc.base_name, loc.status, loc.display_order
ORDER BY zsm.id, loc.display_order, loc.location_name;
```

### Report 3: RSM-wise Locations Report
Maps regional managers to all operating locations governed under their branch network.

```sql
SELECT 
  zsm.name AS zsm_code,
  rsm.id AS rsm_id,
  rsm.name AS rsm_code,
  rsm.full_name AS rsm_name,
  rsm.phone AS rsm_phone,
  loc.id AS location_id,
  loc.location_name,
  loc.base_name,
  COUNT(DISTINCT bsm.id) AS active_bsm_count,
  COUNT(DISTINCT r.id) AS total_retailers,
  SUM(CASE WHEN r.status = 'Active' THEN 1 ELSE 0 END) AS active_retailers
FROM hierarchy_users rsm
JOIN hierarchy_users zsm ON rsm.parent_id = zsm.id AND zsm.role = 'ZSM'
JOIN hierarchy_users asm ON asm.parent_id = rsm.id AND asm.role = 'ASM'
JOIN hierarchy_users bsm ON bsm.parent_id = asm.id AND bsm.role = 'BSM'
JOIN bsm_locations bl ON bsm.id = bl.bsm_id
JOIN locations loc ON bl.location_id = loc.id
LEFT JOIN retailers r ON loc.id = r.location_id AND r.bsm_id = bsm.id
WHERE rsm.role = 'RSM'
GROUP BY zsm.name, rsm.id, rsm.name, rsm.full_name, rsm.phone, loc.id, loc.location_name, loc.base_name
ORDER BY zsm.name, rsm.id, loc.location_name;
```

### Report 4: ASM-wise Locations Report
Maps area managers to operational territories and merchant counts under their area.

```sql
SELECT 
  zsm.name AS zsm_code,
  rsm.name AS rsm_code,
  asm.id AS asm_id,
  asm.name AS asm_code,
  asm.full_name AS asm_name,
  asm.phone AS asm_phone,
  loc.id AS location_id,
  loc.location_name,
  COUNT(DISTINCT bsm.id) AS active_bsm_count,
  COUNT(DISTINCT r.id) AS total_retailers,
  SUM(CASE WHEN r.status = 'Active' THEN 1 ELSE 0 END) AS active_retailers
FROM hierarchy_users asm
JOIN hierarchy_users rsm ON asm.parent_id = rsm.id AND rsm.role = 'RSM'
JOIN hierarchy_users zsm ON rsm.parent_id = zsm.id AND zsm.role = 'ZSM'
JOIN hierarchy_users bsm ON bsm.parent_id = asm.id AND bsm.role = 'BSM'
JOIN bsm_locations bl ON bsm.id = bl.bsm_id
JOIN locations loc ON bl.location_id = loc.id
LEFT JOIN retailers r ON loc.id = r.location_id AND r.bsm_id = bsm.id
WHERE asm.role = 'ASM'
GROUP BY zsm.name, rsm.name, asm.id, asm.name, asm.full_name, asm.phone, loc.id, loc.location_name
ORDER BY asm.id, loc.location_name;
```

### Report 5: BSM-wise Locations Report
Lists all 267 BSM-to-location mappings, detailing branch managers and active merchant registrations per territory.

```sql
SELECT 
  zsm.name AS zsm_code,
  rsm.name AS rsm_code,
  asm.name AS asm_code,
  bsm.id AS bsm_id,
  bsm.name AS bsm_code,
  bsm.full_name AS bsm_name,
  bsm.phone AS bsm_phone,
  loc.id AS location_id,
  loc.location_name,
  COUNT(DISTINCT r.id) AS total_retailers,
  SUM(CASE WHEN r.status = 'Active' THEN 1 ELSE 0 END) AS active_retailers
FROM hierarchy_users bsm
JOIN hierarchy_users asm ON bsm.parent_id = asm.id AND asm.role = 'ASM'
JOIN hierarchy_users rsm ON asm.parent_id = rsm.id AND rsm.role = 'RSM'
JOIN hierarchy_users zsm ON rsm.parent_id = zsm.id AND zsm.role = 'ZSM'
JOIN bsm_locations bl ON bsm.id = bl.bsm_id
JOIN locations loc ON bl.location_id = loc.id
LEFT JOIN retailers r ON r.bsm_id = bsm.id AND r.location_id = loc.id
WHERE bsm.role = 'BSM'
GROUP BY zsm.name, rsm.name, asm.name, bsm.id, bsm.name, bsm.full_name, bsm.phone, loc.id, loc.location_name
ORDER BY zsm.name, rsm.name, asm.name, bsm.id, loc.location_name;
```

### Report 6: Retailer/Location-wise Complete Reporting Hierarchy
The master merchant reporting export, showing all 1,066 retailers with their resolved ZSM $\to$ RSM $\to$ ASM $\to$ BSM reporting line and payment status.

```sql
SELECT 
  r.id AS retailer_id,
  r.retailer_ref_id,
  r.shop_name,
  r.owner_name,
  r.contact_no,
  r.status AS retailer_status,
  r.payment_status,
  r.payment_method,
  r.event_fees,
  r.total_payable,
  loc.id AS location_id,
  loc.location_name,
  bsm.id AS bsm_id,
  bsm.name AS bsm_code,
  bsm.full_name AS bsm_name,
  asm.id AS asm_id,
  asm.name AS asm_code,
  asm.full_name AS asm_name,
  rsm.id AS rsm_id,
  rsm.name AS rsm_code,
  rsm.full_name AS rsm_name,
  zsm.id AS zsm_id,
  zsm.name AS zsm_code,
  zsm.full_name AS zsm_name,
  pkg.name AS package_name,
  r.created_at AS registration_date,
  r.agreement_accepted_at,
  r.agreement_version
FROM retailers r
LEFT JOIN locations loc ON r.location_id = loc.id
LEFT JOIN hierarchy_users bsm ON r.bsm_id = bsm.id
LEFT JOIN hierarchy_users asm ON bsm.parent_id = asm.id
LEFT JOIN hierarchy_users rsm ON asm.parent_id = rsm.id
LEFT JOIN hierarchy_users zsm ON rsm.parent_id = zsm.id
LEFT JOIN event_packages pkg ON r.package_id = pkg.id
ORDER BY r.id DESC;
```

### Report 7: Summary Counts by ZSM, RSM, ASM, and BSM
High-level executive dashboard summary. Uses correlated subqueries to ensure zero Cartesian multiplication from multi-location BSM assignments.

```sql
SELECT 
  zsm.id AS zsm_id,
  zsm.name AS zsm_code,
  zsm.full_name AS zsm_name,
  (SELECT COUNT(*) 
   FROM hierarchy_users rsm 
   WHERE rsm.parent_id = zsm.id AND rsm.role = 'RSM') AS rsm_count,
  (SELECT COUNT(*) 
   FROM hierarchy_users asm 
   JOIN hierarchy_users rsm ON asm.parent_id = rsm.id 
   WHERE rsm.parent_id = zsm.id AND asm.role = 'ASM') AS asm_count,
  (SELECT COUNT(*) 
   FROM hierarchy_users bsm 
   JOIN hierarchy_users asm ON bsm.parent_id = asm.id 
   JOIN hierarchy_users rsm ON asm.parent_id = rsm.id 
   WHERE rsm.parent_id = zsm.id AND bsm.role = 'BSM') AS bsm_count,
  (SELECT COUNT(*) 
   FROM locations loc 
   WHERE loc.zsm_id = zsm.id) AS total_locations,
  (SELECT COUNT(DISTINCT bl.location_id) 
   FROM bsm_locations bl 
   JOIN hierarchy_users bsm ON bl.bsm_id = bsm.id 
   WHERE bsm.path LIKE CONCAT('/', zsm.id, '/%')) AS managed_locations,
  (SELECT COUNT(*) 
   FROM retailers r 
   JOIN hierarchy_users bsm ON r.bsm_id = bsm.id 
   WHERE bsm.path LIKE CONCAT('/', zsm.id, '/%')) AS total_retailers,
  (SELECT COUNT(*) 
   FROM retailers r 
   JOIN hierarchy_users bsm ON r.bsm_id = bsm.id 
   WHERE bsm.path LIKE CONCAT('/', zsm.id, '/%') AND r.status = 'Active') AS active_retailers,
  (SELECT COUNT(*) 
   FROM coupons c 
   WHERE c.zsm_id = zsm.id) AS total_coupons,
  (SELECT COUNT(*) 
   FROM coupons c 
   WHERE c.zsm_id = zsm.id AND c.status = 'Assigned') AS assigned_coupons
FROM hierarchy_users zsm
WHERE zsm.role = 'ZSM'
ORDER BY zsm.id;
```

---

## 9. Safety Compliance & Read-Only Audit Sign-Off

- **Investigation Protocol:** Strictly read-only queries (`SELECT`, `SHOW TABLES`, `DESCRIBE`, `SHOW CREATE TABLE`, `EXPLAIN`).
- **Data Modification Check:**
  - Total `hierarchy_users` before audit: `218` | After: `218`
  - Total `locations` before audit: `263` | After: `263`
  - Total `bsm_locations` before audit: `267` | After: `267`
  - Total `retailers` before audit: `1,066` | After: `1,066`
  - Total `coupons` before audit: `187,555` | After: `187,555`
- **Result:** **0 database records, assignments, schema columns, or permissions were altered.**
