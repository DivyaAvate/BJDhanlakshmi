# Lucky Draw System — Technical Architecture & Audit Report

**Codebase:** `C:\Users\Hp\Downloads\NewDhanLakshmi` (B.J. Dhanlakshmi Mahaevents)  
**Review Scope:** Static inspection + live local MySQL schema inspection (`dhanlakshmi_local_test`). No application code was modified.  

> **Executive Summary of Critical Business-Logic Mismatches**
> 1. **Draw conditions are NOT based on per-customer coupon counts:** Despite the business context stating *"Gifts are distributed based on draw conditions linked to how many coupons each customer has"*, at **BSM** level [`resolveApplicableRule()`](file:///C:/Users/Hp/Downloads/NewDhanLakshmi/src/server/luckyDrawService.ts#L266-L356) evaluates `zsm_draw_rules.min_coupons`/`max_coupons` against the **location's total customer-assigned coupon count (`issued_coupons`)**, not an individual customer's coupon balance. At **ASM / RSM / ZSM** levels, `resolveApplicableRule()` ignores coupon thresholds completely and picks `rules[0]`.
> 2. **Multi-coupon customers receive NO extra weight (1 ticket per unique `loan_number`):** Both [`createDrawBatch()`](file:///C:/Users/Hp/Downloads/NewDhanLakshmi/src/server/luckyDrawService.ts#L1682-L1709) and [`executeCompleteDrawBatch()`](file:///C:/Users/Hp/Downloads/NewDhanLakshmi/src/server/luckyDrawService.ts#L2139-L2171) group all eligible coupons by `loan_number`, randomly pick **1 coupon per loan number**, and shuffle unique loan numbers uniformly via Fisher-Yates (`Math.random()`). **Per-customer coupon weighting is NOT IMPLEMENTED.**
> 3. **Legacy / unauthenticated endpoints coexist alongside the hierarchical engine:** Legacy endpoints (`/api/draw/execute`, `/api/draw/batch`, `/api/admin/generate-prize-winners`) bypass `assertLevelUnlocked()`, hierarchy scoping, and loan-number deduplication. Several admin prize/winner endpoints lack `authenticateToken` middleware altogether.

---

## 1. Tech Stack & Structure

### 1.1 Languages, Frameworks, Database & Key Libraries
Derived from [package.json](file:///C:/Users/Hp/Downloads/NewDhanLakshmi/package.json) and [server.ts](file:///C:/Users/Hp/Downloads/NewDhanLakshmi/server.ts):

| Layer | Technology / Library | Version (`package.json`) | Notes |
| --- | --- | --- | --- |
| Language | TypeScript / Node.js ESM (`"type": "module"`) | `typescript ~5.8.2`, Node `v22.14.0` | Backend & frontend share TypeScript; compiled with `esbuild` + `vite` |
| Backend Framework | Express (`express`) + Node `http` server | `^4.22.2` | Monolithic API + SPA server in `server.ts` (~10,986 lines) |
| Realtime Broadcast | Socket.IO (`socket.io`, `socket.io-client`) | `^4.7.5` / `^4.8.3` | JWT-authenticated WebSocket stream syncing Live Screen state |
| Database | MySQL (`InnoDB`, `utf8mb4_unicode_ci`) | — | Session timezone forced to `+05:30` (IST) on pool connect |
| DB Driver / ORM | `mysql2/promise` (`^3.22.3`), **ORM: NOT IMPLEMENTED** | `^3.22.3` | Raw parameterized SQL (`pool.query` / `connection.query`); no Prisma/Sequelize/TypeORM |
| Frontend | React + React Router DOM | `^19.0.1` / `^7.18.5` | SPA bundled via Vite (`^6.2.0`) |
| Styling & Icons | Tailwind CSS v4 (`@tailwindcss/vite`) + `lucide-react` | `^4.3.0` / `^0.546.0` | Animations (`canvas-confetti`, custom SVG wheel in `SpinWheel.tsx`) |
| Auth / Security | `jsonwebtoken`, `bcryptjs`, `dotenv` | `^9.0.2`, `^3.0.3`, `^16.4.7` | JWT HS256 bearer auth (`authenticateToken`, `requireStrictSuperAdmin`) |
| Exports / Docs | `exceljs`, `pdfkit`, `jspdf`, `jspdf-autotable` | `^4.4.0`, `^0.19.0`, `^4.2.0` | Excel exports & PDF certificates/reports |
| I18n / Other | `i18next`, `react-i18next`, `multer`, `sharp`, `@google/genai`, `node-cron` | `^26.3.0`, `^2.1.1`, `^0.34.5` | Uploads (`multer`), image processing, WhatsApp/SMS notifications |

### 1.2 Folder Structure (Top 2–3 Levels)

```text
NewDhanLakshmi/
├── server.ts                          # Express app, Socket.IO server, MySQL pool, inline seedDB()/migrateDB(), API routes
├── package.json                       # Scripts, dependencies, ESM configuration
├── .env.example                       # Template of required environment variables (no secrets)
├── migrations/                        # Ordered *.up.sql / *.down.sql schema & rule seed migrations + migrate.js
├── database/                          # DB change reports & migration notes (database/migrations/, DATABASE_CHANGE_REPORT.md)
├── scripts/                           # Operational/verification utilities
├── tests/                             # Test suites and verification scripts
├── public/ & uploads/                 # Static assets, prize images, generated assets
└── src/
    ├── App.tsx                        # Top-level React Router definitions (/admin/*, /live-screen, public routes)
    ├── index.css                      # Global styles & animations
    ├── server/                        # Backend domain services (called by server.ts)
    │   ├── luckyDrawService.ts        # Core 4-level hierarchical lucky draw engine (~4,072 lines)
    │   ├── drawWorkflowService.ts     # START123 draw-operator auth, sequential status & single-call execution
    │   ├── drawRevertService.ts       # Super-Admin draw revert listing, preview, atomic rollback & audit logs
    │   ├── authMiddleware.ts          # Strict Super Admin & JWT role guards
    │   ├── environmentConfig.ts       # Production vs test DB safeguard for sandbox test coupon issuance
    │   ├── whatsappService.ts / smsService.ts / couponImageService.ts
    │   ├── hierarchy/                 # BSM/ASM/RSM/ZSM tree CRUD, lineage resolution, auth, reports
    │   └── reports/                   # BSM retailer registration report routes/services
    ├── pages/
    │   ├── LiveScreen.tsx             # Live broadcast stage screen consuming Socket.IO draw events
    │   └── admin/                     # AdminDashboardPage.tsx, HierarchicalDrawWorkflow.tsx, AdminDrawsDashboard.tsx, AdminDrawRevertPage.tsx, AdminPrizes/Winners/LiveScreenControlRoom
    ├── components/
    │   ├── draw/                      # SpinWheel.tsx, LoanNumberSlotMachine.tsx, Confetti.tsx, PostDrawWinnersAnnouncement.tsx
    │   ├── admin/                     # AdminWinnersListing.tsx, GlobalDiamondSelector.tsx, exports
    │   ├── auth/                      # ProtectedRoute.tsx
    │   └── hierarchy/ & layout/       # Territory tree selectors & dashboard shells
    ├── services/                      # Frontend API service wrappers (hierarchyService, adminReportService)
    ├── context/ & hooks/ & utils/     # Session helpers (authSession.ts), IST formatting (timezone.ts), excelExport.ts
```

### 1.3 How to Run the Project

**Environment Variables (from [.env.example](file:///C:/Users/Hp/Downloads/NewDhanLakshmi/.env.example)):**
- **Server / Env:** `PORT`, `NODE_ENV`, `APP_URL`, `APP_ENV`, `ALLOW_TEST_COUPONS`, `PERSISTENT_UPLOADS_DIR`, `RESELLER_FEATURE_ENABLED`, `VITE_RESELLER_FEATURE_ENABLED`
- **Database:** `DATABASE_URL`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `PRODUCTION_DATABASE_NAME`, `TEST_DATABASE_NAME`
- **Security & Integrations:** `JWT_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `AISENSY_API_KEY`, `AISENSY_CAMPAIGN_NAME`, `AISENSY_OTP_CAMPAIGN_NAME`, `AISENSY_API_URL`, `MSGCLUB_AUTH_KEY`, `MSGCLUB_SENDER_ID`, `MSGCLUB_ROUTE_ID`, `MSGCLUB_DLT_TEMPLATE_ID`, `MSGCLUB_TMID`, `GEMINI_API_KEY`

**NPM Scripts ([package.json](file:///C:/Users/Hp/Downloads/NewDhanLakshmi/package.json)):**
- `npm run dev` — runs `npx tsx watch server.ts` (Express + Vite middleware on `PORT` or `3000`).
- `npm run build` — runs `vite build && esbuild server.ts --bundle --platform=node --format=cjs --outfile=dist/server.cjs --packages=external`.
- `npm start` — runs `NODE_ENV=production node dist/server.cjs`.
- `npm run lint` — runs `tsc --noEmit`.
- `npm run verify:isolation` / `npm run verify:draw` — verification scripts under `scripts/`.

**Migrations & Startup DDL:**
- Manual SQL migrations live in `migrations/*.up.sql` (following `migrations/MIGRATION_ORDER.md`, notably `20261017_001_lucky_draw_batches_and_zsm_rules.up.sql` and `20261102_001_zsm_independent_prize_inventory.up.sql`), plus JS runners (`migrations/migrate.js`, `migrations/run_package_migration.cjs`).
- Additionally, `server.ts` executes `await seedDB()`, `await migrateDB()`, and `await initSystemSettings(pool)` automatically on server boot (`server.ts:1432-1434`), and `ensureDrawRevertSchema(pool)` creates `draw_revert_audit_logs` lazily at runtime (`luckyDrawService.ts:3418`).

---

## 2. Data Model

All schemas below are verified directly against live `SHOW CREATE TABLE` output from `dhanlakshmi_local_test` and `server.ts`/`luckyDrawService.ts` queries.

### 2.1 Hierarchy & Location Mapping (`Location → BSM → ASM → RSM → ZSM`)

```text
ZSM (hierarchy_users.role = 'ZSM', path = '/<zsm_id>/')
 ├── RSM (hierarchy_users.role = 'RSM', parent_id = zsm.id, path = '/<zsm_id>/<rsm_id>/')
 │    └── ASM (hierarchy_users.role = 'ASM', parent_id = rsm.id, path = '/<zsm_id>/<rsm_id>/<asm_id>/')
 │         └── BSM (hierarchy_users.role = 'BSM', parent_id = asm.id, path = '/<zsm_id>/<rsm_id>/<asm_id>/<bsm_id>/')
 │              ├── N:M via bsm_locations(bsm_id, location_id) ──▶ locations(id, zsm_id, location_name)
 │              └── 1:N via retailers(bsm_id, location_id, role='Retailer', payment_status='Paid')
 │                   └── coupons(id, retailer_id, location_id, bsm_id)
 │                        └── customer_coupons(coupon_id, customer_id, loan_number)
 │                             └── customers(id, name, mobile, loan_number, is_disqualified)
```

- **Tree Representation:** `hierarchy_users` uses both an adjacency list (`parent_id` FK) and a **materialized path** (`path VARCHAR(255)`). Subtree queries in `buildScopeCondition()` use `bsm.path LIKE CONCAT(parent.path, '%')`.
- **Location Ownership Asymmetry:** `locations` has `zsm_id` directly (added by `migrateDB()` / migrations) and a many-to-many join table `bsm_locations` (`UNIQUE KEY uk_bsm_loc (bsm_id, location_id)`). Note that `locations` does **not** have a single `bsm_id` column, yet `drawWorkflowService.ts:85-93` collapses `bsm_locations` to one `bsm_id` per `location_id` (keeping the first row) for UI display.
- **Retailer & Coupon Denormalization:** `retailers` carries `bsm_id` + `location_id`; `coupons` carries `retailer_id` + `location_id` + `bsm_id` + `zsm_id`/`rsm_id`/`asm_id` snapshot columns (`bsm_id` & `location_id` exist directly on `coupons`).

### 2.2 Table Definitions

#### A. Users, Roles & Locations

- **`admins`**
  - Fields: `id INT PK AI`, `username VARCHAR(255) UNIQUE`, `password VARCHAR(255)`, `mobile VARCHAR(20) UNIQUE`, `pin VARCHAR(20)`, `name VARCHAR(100)`, `created_at TIMESTAMP`.
  - Notes: Used for `/api/admin/login`. Supports both bcrypt (`$2...`) and legacy plaintext (`password`/`pin`) checks (`server.ts:2776-2795`).

- **`hierarchy_users`**
  - Fields: `id INT PK AI`, `role ENUM('ZSM','RSM','ASM','BSM') NOT NULL`, `parent_id INT NULL`, `name VARCHAR(255) NOT NULL`, `full_name VARCHAR(255)`, `email VARCHAR(255)`, `phone VARCHAR(20) NOT NULL`, `address TEXT`, `pin_code VARCHAR(10)`, `password_hash VARCHAR(255) NOT NULL`, `login_pin VARCHAR(255)`, `is_pin_set TINYINT(1) DEFAULT 0`, `status ENUM('Active','Inactive','Suspended') DEFAULT 'Active'`, `path VARCHAR(255)`, `created_at TIMESTAMP`, `updated_at TIMESTAMP`.
  - Indexes & FKs: `UNIQUE KEY phone (phone)`, `KEY idx_parent (parent_id)`, `KEY idx_role (role)`, `KEY idx_path (path)`, `KEY idx_hierarchy_email (email)`, `CONSTRAINT fk_hierarchy_parent FOREIGN KEY (parent_id) REFERENCES hierarchy_users (id) ON DELETE SET NULL`.

- **`locations`**
  - Fields: `id INT PK AI`, `location_name VARCHAR(150) NOT NULL`, `base_name VARCHAR(150)`, `district VARCHAR(100)`, `state VARCHAR(100)`, `status ENUM('Active','Inactive') DEFAULT 'Active'`, `display_order INT DEFAULT 0`, `zsm_id INT`, `created_at TIMESTAMP`, `updated_at TIMESTAMP`.
  - Indexes: `UNIQUE KEY uk_location_name (location_name)`, `KEY idx_location_status (status)`, `KEY idx_locations_zsm (zsm_id)`.

- **`bsm_locations`**
  - Fields: `id INT PK AI`, `bsm_id INT NOT NULL`, `location_id INT NOT NULL`, `assigned_by_admin_id INT`, `assigned_at TIMESTAMP`.
  - Indexes & FKs: `UNIQUE KEY uk_bsm_loc (bsm_id, location_id)`, `KEY idx_loc (location_id)`, `CONSTRAINT fk_bsm_loc_user FOREIGN KEY (bsm_id) REFERENCES hierarchy_users (id) ON DELETE CASCADE`, `CONSTRAINT fk_bsm_loc_location FOREIGN KEY (location_id) REFERENCES locations (id) ON DELETE CASCADE`.

- **`retailers`**
  - Key Draw-Related Fields: `id INT PK AI`, `shop_name VARCHAR(255)`, `owner_name VARCHAR(255)`, `contact_no VARCHAR(20)`, `payment_status VARCHAR(50) DEFAULT 'Pending'`, `is_disqualified TINYINT(1) DEFAULT 0`, `role VARCHAR(255) DEFAULT 'Retailer'`, `bsm_id INT`, `location_id INT`, `city VARCHAR(255)`, `district VARCHAR(255)`, `state VARCHAR(255)`.
  - Indexes & FKs: `KEY idx_retailer_bsm (bsm_id)`, `KEY idx_retailer_location (location_id)`, `KEY idx_retailers_role_payment_disq (role, payment_status, is_disqualified)`, `KEY idx_retailers_bsm_role (bsm_id, role, is_disqualified, payment_status)`, `CONSTRAINT fk_retailer_bsm FOREIGN KEY (bsm_id) REFERENCES hierarchy_users (id) ON DELETE SET NULL`, `CONSTRAINT fk_retailer_location FOREIGN KEY (location_id) REFERENCES locations (id) ON DELETE SET NULL`.

#### B. Customers, Coupons & Assignments

- **`customers`**
  - Fields: `id INT PK AI`, `name VARCHAR(255) NOT NULL`, `mobile VARCHAR(20) NOT NULL`, `address TEXT NOT NULL`, `loan_number VARCHAR(255)`, `is_disqualified TINYINT(1) DEFAULT 0`, `created_at TIMESTAMP`.
  - Indexes: `UNIQUE KEY uq_customers_mobile (mobile)`, `UNIQUE KEY uq_customers_loan_number (loan_number)`, `KEY idx_customers_disqualified (is_disqualified)`.

- **`coupons`**
  - Fields: `id VARCHAR(50) PK` (coupon code string), `retailer_id INT`, `location_id INT`, `bsm_id INT`, `zsm_id INT`, `rsm_id INT`, `asm_id INT`, `serial_no INT`, `status ENUM('Available','Generated','Assigned','Won') DEFAULT 'Available'`, `created_at TIMESTAMP`.
  - Indexes & FKs: `KEY retailer_id (retailer_id)`, `KEY idx_coupon_location (location_id)`, `KEY idx_coupons_created_at (created_at, id)`, `KEY idx_coupons_bsm_ownership (bsm_id, status)`, `KEY idx_coupons_zsm_id (zsm_id)`, `KEY idx_coupons_retailer_status (retailer_id, status)`, `CONSTRAINT coupons_ibfk_1 FOREIGN KEY (retailer_id) REFERENCES retailers (id) ON DELETE SET NULL`, `CONSTRAINT fk_coupon_location FOREIGN KEY (location_id) REFERENCES locations (id) ON DELETE SET NULL`.

- **`customer_coupons`**
  - Fields: `id INT PK AI`, `customer_id INT NOT NULL`, `coupon_id VARCHAR(50) NOT NULL`, `assigned_at TIMESTAMP`, `amount DECIMAL(10,2) DEFAULT 0.00`, `loan_number VARCHAR(100)`.
  - Indexes & FKs: `UNIQUE KEY coupon_id (coupon_id)`, `KEY customer_id (customer_id)`, `KEY idx_customer_coupons_loan (loan_number)`, `KEY idx_customer_coupons_assigned_at (assigned_at)`, `CONSTRAINT customer_coupons_ibfk_1 FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE`, `CONSTRAINT customer_coupons_ibfk_2 FOREIGN KEY (coupon_id) REFERENCES coupons (id) ON DELETE CASCADE`.

#### C. Gifts / Prizes & Inventory

- **`prizes`** (master prize catalog & global stock)
  - Fields: `id INT PK AI`, `name VARCHAR(255) NOT NULL`, `image_url VARCHAR(255)`, `tier INT NOT NULL`, `total_quantity INT NOT NULL DEFAULT 0`, `drawn_quantity INT NOT NULL DEFAULT 0`, `is_locked TINYINT(1) DEFAULT 0`, `created_at TIMESTAMP`, `batch_size INT DEFAULT 0`, `draw_order INT DEFAULT 0`.
  - Indexes: `PRIMARY KEY (id)` (no explicit secondary indexes).

- **`zsm_prize_inventory`** (per-ZSM independent stock allocation)
  - Fields: `id INT PK AI`, `zsm_id INT NOT NULL`, `prize_id INT NOT NULL`, `allocated_quantity INT NOT NULL DEFAULT 0`, `drawn_quantity INT NOT NULL DEFAULT 0`, `created_at TIMESTAMP`, `updated_at TIMESTAMP`.
  - Indexes & FKs: `UNIQUE KEY uq_zsm_prize_inv (zsm_id, prize_id)`, `KEY idx_zsm_prize_inv_lookup (zsm_id, prize_id)`, `CONSTRAINT fk_zsm_prize_inv_zsm FOREIGN KEY (zsm_id) REFERENCES hierarchy_users (id) ON DELETE CASCADE`, `CONSTRAINT fk_zsm_prize_inv_prize FOREIGN KEY (prize_id) REFERENCES prizes (id) ON DELETE CASCADE`.
  - Migration seed (`20261102_001_zsm_independent_prize_inventory.up.sql`): allocates 117 grand-draw prizes each to ZSM `472` (Sandip Karale) and ZSM `589` (Praveen Mishra).

#### D. Draw Conditions, Batches, Winners & Audits

- **`zsm_draw_rules`** (draw conditions per ZSM & tier level)
  - Fields: `id INT PK AI`, `zsm_id INT NOT NULL`, `tier_level ENUM('BSM','ASM','RSM','ZSM') NOT NULL DEFAULT 'BSM'`, `min_coupons INT NOT NULL DEFAULT 0`, `max_coupons INT`, `condition_name VARCHAR(100) NOT NULL`, `total_gifts INT NOT NULL`, `gift_breakdown JSON NOT NULL`, `created_at TIMESTAMP`, `updated_at TIMESTAMP`.
  - Indexes & FKs: `UNIQUE KEY uq_zsm_rule_threshold (zsm_id, tier_level, min_coupons)`, `KEY idx_zsm_draw_rules_lookup (zsm_id, tier_level, min_coupons)`, `CONSTRAINT fk_zsm_draw_rules_zsm FOREIGN KEY (zsm_id) REFERENCES hierarchy_users (id) ON DELETE CASCADE`.

- **`draw_batches`**
  - Fields: `id INT PK AI`, `batch_id VARCHAR(100) NOT NULL`, `draw_level ENUM('BSM','ASM','RSM','ZSM') NOT NULL`, `zsm_id INT NOT NULL`, `scope_id INT`, `scope_name VARCHAR(150) NOT NULL`, `rule_snapshot JSON`, `total_coupons INT NOT NULL DEFAULT 0`, `eligible_customers_count INT NOT NULL DEFAULT 0`, `total_winners_count INT NOT NULL DEFAULT 0`, `revealed_winners_count INT NOT NULL DEFAULT 0`, `status ENUM('IN_PROGRESS','COMPLETED','FAILED') NOT NULL DEFAULT 'IN_PROGRESS'`, `created_by_admin_id INT`, `created_at TIMESTAMP`, `completed_at TIMESTAMP`.
  - Indexes: `UNIQUE KEY batch_id (batch_id)`, `KEY idx_draw_batches_scope (draw_level, scope_id, status)`, `KEY idx_draw_batches_zsm (zsm_id, status)`. No foreign keys.

- **`winners`**
  - Fields: `id INT PK AI`, `customer_id INT NOT NULL`, `retailer_id INT NOT NULL`, `coupon_id VARCHAR(50) NOT NULL`, `loan_number VARCHAR(100)`, `prize_id INT NOT NULL`, `draw_audit_id INT`, `batch_id VARCHAR(100)`, `reveal_order INT`, `announced TINYINT(1) DEFAULT 0`, `won_at TIMESTAMP`.
  - Indexes & FKs: `UNIQUE KEY unique_coupon (coupon_id)`, `KEY customer_id (customer_id)`, `KEY retailer_id (retailer_id)`, `KEY prize_id (prize_id)`, `KEY idx_winners_batch (batch_id, reveal_order)`, `KEY idx_winners_loan (loan_number)`, `CONSTRAINT winners_ibfk_1 FOREIGN KEY (customer_id) REFERENCES customers (id)`, `CONSTRAINT winners_ibfk_2 FOREIGN KEY (retailer_id) REFERENCES retailers (id)`, `CONSTRAINT winners_ibfk_3 FOREIGN KEY (coupon_id) REFERENCES coupons (id)`, `CONSTRAINT winners_ibfk_4 FOREIGN KEY (prize_id) REFERENCES prizes (id)`.

- **`draw_audits`**
  - Fields: `id INT PK AI`, `prize_id INT NOT NULL`, `admin_id INT`, `draw_type ENUM('SINGLE','BATCH','REVERT') NOT NULL`, `winners_count INT NOT NULL`, `reason VARCHAR(255)`, `created_at TIMESTAMP`.
  - Indexes & FKs: `KEY prize_id (prize_id)`, `CONSTRAINT draw_audits_ibfk_1 FOREIGN KEY (prize_id) REFERENCES prizes (id)`.

- **`draw_revert_audit_logs`**
  - Fields: `id INT PK AI`, `operation_type ENUM('SINGLE_REVERT','LEVEL_RESET','CAMPAIGN_RESET') NOT NULL`, `batch_id VARCHAR(100)`, `zsm_id INT NOT NULL`, `draw_level ENUM('BSM','ASM','RSM','ZSM') NOT NULL`, `scope_id INT`, `scope_name VARCHAR(150)`, `winners_reverted INT NOT NULL DEFAULT 0`, `prizes_restored JSON`, `affected_winner_ids JSON`, `reason VARCHAR(500) NOT NULL`, `reverted_by_admin_id INT NOT NULL`, `reverted_by_name VARCHAR(150)`, `created_at TIMESTAMP`.
  - Indexes: `KEY idx_revert_logs_zsm (zsm_id, created_at)`, `KEY idx_revert_logs_batch (batch_id)`. No foreign keys.

- **`draw_settings`** (used for global draw date / IP whitelist config; **NOT** checked by hierarchical draw execution)
  - Fields: `id INT PK AI`, `event_start DATE NOT NULL`, `event_end DATE NOT NULL`, `draw_date DATE NOT NULL`, `is_draw_completed TINYINT(1) DEFAULT 0`, `created_at TIMESTAMP`, `is_ip_security_enabled TINYINT(1) DEFAULT 0`, `whitelisted_ip VARCHAR(45)`.

### 2.3 Currently Seeded `zsm_draw_rules` Rows (`dhanlakshmi_local_test`)

| `id` | `zsm_id` | `tier_level` | `condition_name` | `min_coupons` | `max_coupons` | `total_gifts` |
| ---: | ---: | --- | --- | ---: | ---: | ---: |
| 1 | 472 | `BSM` | 250 Coupons Condition | 250 | 499 | 25 |
| 2 | 472 | `BSM` | 500 Coupons Condition | 500 | 999 | 51 |
| 3 | 472 | `BSM` | 1,000 Coupons Condition | 1000 | 1999 | 71 |
| 4 | 472 | `BSM` | 2,000 Coupons Condition | 2000 | 2999 | 141 |
| 5 | 472 | `BSM` | 3,000 Coupons Condition | 3000 | `NULL` | 201 |
| 11 | 472 | `ASM` | ASM Gold Draw (Honda Activa) | 0 | `NULL` | 1 |
| 13 | 472 | `RSM` | RSM Platinum Draw (Alto Car) | 0 | `NULL` | 1 |
| 15 | 472 | `ZSM` | ZSM Diamond Draw (117 Prizes) | 0 | `NULL` | 117 |
| 17 | 589 | `BSM` | 250 Coupons Condition | 250 | 499 | 25 |
| 18 | 589 | `BSM` | 500 Coupons Condition | 500 | 999 | 51 |
| 19 | 589 | `BSM` | 1,000 Coupons Condition | 1000 | 1999 | 71 |
| 9 | 589 | `BSM` | 2,000 Coupons Condition (141 Gifts) | 2000 | `NULL` | 141 |
| 12 | 589 | `ASM` | ASM Gold Draw (Honda Activa) | 0 | `NULL` | 1 |
| 14 | 589 | `RSM` | RSM Platinum Draw (Alto Car) | 0 | `NULL` | 1 |
| 16 | 589 | `ZSM` | ZSM Diamond Draw (117 Prizes) | 0 | `NULL` | 117 |

*(Campaign table: **NOT IMPLEMENTED** — `campaigns` table does not exist; `zsm_id` acts as the top-level "campaign"/Diamond isolation key.)*

---

## 3. Draw Flow per Level (`BSM`, `ASM`, `RSM`, `ZSM`)

The codebase has **two primary hierarchical execution paths** plus **legacy prize-only draw paths**:
1. **Live Draw Presentation Flow (`/admin/draws` → `HierarchicalDrawWorkflow.tsx`):** Authenticates via `POST /api/draw/workflow/authenticate` (`START123`), reads progression via `GET /api/draw/workflow/status`, then executes draws using the batch-create-then-complete pipeline:
   - `POST /api/draw/batch/create` → [`createDrawBatch()`](file:///C:/Users/Hp/Downloads/NewDhanLakshmi/src/server/luckyDrawService.ts#L1483) (locks scope, selects winners upfront with `announced = 0`, decrements prize stock, creates `IN_PROGRESS` batch)
   - `POST /api/draw/batch/spin` (emits Socket.IO `BATCH_SPIN_TRIGGERED`)
   - `POST /api/draw/batch/complete-all` → [`completeBatchAllWinners()`](file:///C:/Users/Hp/Downloads/NewDhanLakshmi/src/server/luckyDrawService.ts#L2506) (sets `winners.announced = 1`, `draw_batches.status = 'COMPLETED'`, `completed_at = NOW()`)
   - `POST /api/draw/batch/completed` (emits Socket.IO `BATCH_DRAW_COMPLETED` + `BATCH_WINNER_REVEALED`).
2. **One-Shot Atomic Draw Path (Control Room / Direct API):** `POST /api/draw/batch/execute-complete` and `POST /api/draw/workflow/execute-draw` call [`executeCompleteDrawBatch()`](file:///C:/Users/Hp/Downloads/NewDhanLakshmi/src/server/luckyDrawService.ts#L1878) or [`executeWorkflowDraw()`](file:///C:/Users/Hp/Downloads/NewDhanLakshmi/src/server/drawWorkflowService.ts), committing winners immediately with `announced = 1` and `status = 'COMPLETED'` in one transaction. *(Note: `HierarchicalDrawWorkflow.tsx` does NOT call `/api/draw/workflow/execute-draw`; it uses `/api/draw/batch/create` + `/api/draw/batch/complete-all`.)*
3. **Legacy Single/Batch Prize Draws (`/api/draw/execute`, `/api/draw/batch`, `/api/admin/generate-prize-winners`):** Ignore `draw_batches`, `zsm_draw_rules`, `zsm_prize_inventory`, and `BSM -> ASM -> RSM -> ZSM` locking.

### 3.1 Level 1 — BSM Level (Location-Wise Draws)

1. **Entry Points:**
   - UI: `HierarchicalDrawWorkflow.tsx` (at `/admin/draws`), `AdminDrawsDashboard.tsx` (`?mode=legacy`), `AdminLiveScreenControlRoom.tsx`.
   - API: `POST /api/draw/batch/create` (`server.ts:2045`), `POST /api/draw/batch/execute-complete` (`server.ts:2148`), `POST /api/draw/workflow/execute-draw` (`server.ts:2711`).
2. **Auth & Role Checks:**
   - `authenticateToken` checks JWT `role === 'admin'`. For `/admin/draws`, entering passcode `'START123'` at `POST /api/draw/workflow/authenticate` mints a 12-hour `role: 'admin', isSuperAdmin: true` JWT pinned to `zsmId: 472`.
   - `validateScopeBelongsToZsm(pool, 'BSM', zsmId, scopeId)` checks `locations.id = scopeId AND locations.zsm_id = zsmId` (`luckyDrawService.ts:362`).
   - `assertLevelUnlocked(pool, 'BSM', zsmId)` is a no-op (`targetIdx <= 0`).
3. **Preconditions & Locking (`previewDrawScope` & `createDrawBatch` / `executeCompleteDrawBatch`):**
   - Acquires MySQL advisory lock `GET_LOCK('dhanlakshmi_draw_batch_BSM_<scopeId>', 15)`.
   - Idempotency check: if an `IN_PROGRESS` or `COMPLETED` batch exists for `(zsmId, 'BSM', scopeId)`, recovers/returns existing winners without re-drawing.
   - `previewDrawScope()` verifies: not completed (`!isCompleted`), minimum location coupons met (`issued_coupons >= rules[0].min_coupons`, default `250`), no prize inventory shortage, and `eligible_unique_customers >= total_gifts`.
   - Locks `zsm_prize_inventory` (if rows exist for `(zsmId, prizeIds)`) and `prizes` rows with `SELECT ... FOR UPDATE`.
4. **Eligible Customer & Coupon Selection:**
   - Scopes via `buildScopeCondition('BSM', scopeId)`: `COALESCE(cou.location_id, r.location_id) = ?` (notice: filters by location ID, **NOT** `bsm_id`!).
   - Joins `customer_coupons cc -> customers c -> coupons cou -> retailers r` with:
     - `c.is_disqualified = FALSE`
     - `r.role = 'Retailer' AND r.is_disqualified = FALSE AND r.payment_status = 'Paid'`
     - Non-empty loan number (`COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), '')) IS NOT NULL`)
     - Global previous-winner exclusion across `customer_id`, `coupon_id`, AND `loan_number` (`luckyDrawService.ts:1666-1674`).
   - **Loan-number deduplication (`luckyDrawService.ts:1683-1706`):** Groups all eligible coupons into `loanTicketsMap` keyed by trimmed `loan_number`. For each unique loan number, picks `tickets[Math.floor(Math.random() * tickets.length)]`. Every unique loan number gets **exactly 1 entry**, regardless of coupon count.
5. **Draw Condition Application (`resolveApplicableRule`):**
   - Looks up `zsm_draw_rules` where `zsm_id = ? AND tier_level = 'BSM'`.
   - Matches `issuedCoupons` (total customer-assigned coupons across the **entire location**, including already-won customers' coupons from count queries!) against `[min_coupons, max_coupons]`.
   - If `isDiamond1Zsm(pool, zsmId)` is true (ZSM `589` Praveen Mishra), caps `total_gifts` and `gift_breakdown` quantities at **141 gifts** (`luckyDrawService.ts:323-343`, `1944`, `2188`).
   - *(Note: `zsm_id = 472` Sandip Karale also has `isDiamond1Zsm` defensive guard `if (numericId === 472) return false`, allowing 201 gifts at 3,000+ coupons.)*
6. **Randomisation, Gift Assignment & Stock Decrement:**
   - Shuffles `uniqueLoanCandidates` with `fisherYatesShuffle` using `Math.random()`.
   - Sorts `preview.gift_breakdown` ascending by `tier` (Tier 1 first, then Tier 2, Tier 3) and expands into `prizeSlots[]`.
   - Pairs `shuffledCandidates[i]` with `prizeSlots[i]` (`reveal_order = i + 1`).
   - Bulk `INSERT INTO winners (customer_id, retailer_id, coupon_id, prize_id, batch_id, reveal_order, announced, loan_number) VALUES ?`. (`announced = 0` in `createDrawBatch`; `announced = 1` in `executeCompleteDrawBatch`).
   - Increments `drawn_quantity = drawn_quantity + qty` on BOTH `zsm_prize_inventory` (for `zsm_id, prize_id`) and `prizes` (for `id`).
7. **Live Wheel Presentation (`HierarchicalDrawWorkflow.tsx`):** Handles single high-value prizes (e.g., Thar/Activa/Alto) and multi-gift grids: spins the wheel once, then declares all `totalWinnersToAward` gifts together via `/api/draw/batch/complete-all`.

### 3.2 Level 2 — ASM Level

1. **Preconditions & Unlock Guard:**
   - `assertLevelUnlocked(pool, 'ASM', zsmId)` (`luckyDrawService.ts:500-529`) calls `getDrawScopes(pool, 'BSM', zsmId)` and throws HTTP `403` (`Progression Blocked`) if:
     - Any BSM location has `!s.is_completed && (s.is_eligible || Boolean(s.active_batch))`, OR
     - Zero BSM locations are completed.
   - `validateScopeBelongsToZsm('ASM', zsmId, scopeId)` verifies `hierarchy_users` row is `role = 'ASM'` and `path LIKE CONCAT(zsm.path, '%')`.
2. **Participant Scoping Difference:**
   - `buildScopeCondition('ASM', scopeId)` joins `hierarchy_users asm ON asm.id = ? JOIN hierarchy_users bsm ON r.bsm_id = bsm.id WHERE bsm.path LIKE CONCAT(asm.path, '%')` (`luckyDrawService.ts:463-468`).
   - **Important:** Uses `r.bsm_id` subtree path, NOT `cou.location_id`!
3. **Draw Conditions & Prizes:**
   - `resolveApplicableRule()` skips all `min_coupons`/`max_coupons` checks and returns `rules[0]` (`luckyDrawService.ts:349-355`).
   - Seeded rule in `zsm_draw_rules`: `ASM Gold Draw (Honda Activa)` (`total_gifts = 1`, `min_coupons = 0`, `max_coupons = NULL`). `getScopePrizes` hardcodes prize ID `70` (`Honda Activa`, `quantity = 1`) as fallback (`luckyDrawService.ts:3160-3170`).
4. **Winner Selection & Stock:** Same `createDrawBatch` / `executeCompleteDrawBatch` transaction, loan-number dedup, `fisherYatesShuffle`, global winner exclusion, and dual `zsm_prize_inventory` + `prizes` stock update.

### 3.3 Level 3 — RSM Level

1. **Preconditions & Unlock Guard:**
   - `assertLevelUnlocked(pool, 'RSM', zsmId)` verifies ALL eligible **BSM** scopes (and at least one completed) AND ALL eligible **ASM** scopes are `is_completed` (with `revealed_winners_count >= total_winners_count` and `status = 'COMPLETED'`).
   - `validateScopeBelongsToZsm('RSM', zsmId, scopeId)` checks `role = 'RSM'` under `zsm.path`.
2. **Participant Scoping:** `buildScopeCondition('RSM', scopeId)` matches `bsm.path LIKE CONCAT(rsm.path, '%')` via `r.bsm_id`.
3. **Draw Conditions & Prizes:** `resolveApplicableRule()` picks `rules[0]` (ignores coupon counts). Seeded rule: `RSM Platinum Draw (Alto Car)` (`total_gifts = 1`, `min_coupons = 0`). `getScopePrizes` references prize ID `44` (`Alto`, `quantity = 1`) (`luckyDrawService.ts:3259-3269`).

### 3.4 Level 4 — ZSM Level (Grand Draw)

1. **Preconditions & Unlock Guard:**
   - `assertLevelUnlocked(pool, 'ZSM', zsmId)` verifies ALL prior **BSM**, **ASM**, and **RSM** eligible scopes are completed.
   - `validateScopeBelongsToZsm('ZSM', zsmId, scopeId)` verifies `scopeId === zsmId` (`luckyDrawService.ts:368-378`).
2. **Participant Scoping:** `buildScopeCondition('ZSM', zsmId)` matches `bsm.path LIKE CONCAT(zsm.path, '%')` across all retailers/BSMs under that ZSM.
3. **Draw Conditions & Prizes:** `resolveApplicableRule()` picks `rules[0]` (`ZSM Diamond Draw (117 Prizes)`). Configured with 117 gifts per ZSM (including Thar ID `42`, Mobile `65`, RO `59`, Washing Machine `66`, Shilai Machine `60`, Fridge `48`, Infrared Chulha `61`, 43" TV `67`, Sheti Fawarni Pump `62`, 1g Gold `68`, OTG Oven `63` per `20261102_001_zsm_independent_prize_inventory.up.sql`).
4. **Winner Selection & Stock:** Same single-ticket-per-loan-number pool (excluding ALL winners already declared at BSM, ASM, and RSM), sorted by `tier ASC`, written atomically, inventory decremented on `zsm_prize_inventory` & `prizes`.

### 3.5 Consolidated Draw Execution Pseudocode

```text
FUNCTION executeOrCreateDraw(drawLevel, zsmId, scopeId, adminUserId):
  ACQUIRE MySQL GET_LOCK("dhanlakshmi_draw_batch_<drawLevel>_<scopeId>", timeout=15s)
  TRY:
    assertLevelUnlocked(drawLevel, zsmId)            // Throws 403 if any prior tier incomplete
    validateScopeBelongsToZsm(drawLevel, zsmId, scopeId)

    IF existing IN_PROGRESS or COMPLETED batch exists for (zsmId, drawLevel, scopeId):
      RETURN idempotently (recover existing batch & winners)

    preview = previewDrawScope(drawLevel, zsmId, scopeId)
      // BSM: rule matched by location's total customer-assigned coupon count
      // ASM/RSM/ZSM: picks rules[0], requires eligible_unique_customers >= total_gifts
    ASSERT !preview.is_locked AND !preview.has_inventory_shortage
    ASSERT preview.eligible_unique_customers >= preview.total_gifts

    BEGIN SQL TRANSACTION:
      SELECT ... FROM zsm_prize_inventory WHERE zsm_id=? AND prize_id IN (?) FOR UPDATE
      SELECT ... FROM prizes WHERE id IN (?) FOR UPDATE
      VERIFY remaining_quantity >= g.quantity for every prize in gift_breakdown

      SELECT eligible coupons in scope
        WHERE customer.is_disqualified = FALSE
          AND retailer.role = 'Retailer' AND paid AND not disqualified
          AND loan_number IS NOT NULL
          AND customer_id NOT IN (SELECT customer_id FROM winners)
          AND coupon_id   NOT IN (SELECT coupon_id FROM winners)
          AND loan_number NOT IN (SELECT effective loan_number FROM winners)

      // Collapse multiple coupons sharing a loan_number into 1 entry
      FOR EACH loan_number -> tickets[]:
        chosen = tickets[Math.floor(Math.random() * tickets.length)]
        uniqueLoanCandidates.push(chosen)

      shuffled = fisherYatesShuffle(uniqueLoanCandidates)   // uses Math.random()
      prizeSlots = expand(sortByTierAsc(gift_breakdown))
      IF isDiamond1Zsm(zsmId) AND drawLevel == 'BSM': truncate prizeSlots to <= 141

      INSERT INTO draw_batches (..., status='IN_PROGRESS' OR 'COMPLETED')
      FOR i = 0 .. totalWinnersToAward - 1:
        assign shuffled[i] -> prizeSlots[i], reveal_order = i + 1
      BULK INSERT INTO winners (...)
      FOR EACH prize used:
        UPDATE zsm_prize_inventory SET drawn_quantity += qty WHERE zsm_id=? AND prize_id=?
        UPDATE prizes SET drawn_quantity += qty WHERE id=?
    COMMIT TRANSACTION
  FINALLY:
    RELEASE_LOCK(...)
```

### 3.6 Verbatim Code Snippets (Observed in `src/server/luckyDrawService.ts`)

**1. Unbiased Fisher-Yates using `Math.random()` (`luckyDrawService.ts:79-86`):**
```ts
function fisherYatesShuffle<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
```

**2. Rule Resolution & Diamond1 Cap (`luckyDrawService.ts:266-356`):**
```ts
export async function resolveApplicableRule(
  pool: Pool,
  zsmId: number,
  tierLevel: DrawLevel,
  couponCount: number,
  preloadedRules?: ZsmRule[]
): Promise<{ isEligible: boolean; lockReason: string | null; rule: ZsmRule | null }> {
  if (tierLevel === 'BSM') {
    const isDiamond1 = await isDiamond1Zsm(pool, zsmId);
    const rules = preloadedRules || await getZsmDrawRules(pool, zsmId, 'BSM');
    if (rules.length === 0) {
      return { isEligible: false, lockReason: 'No draw rules configured for this ZSM', rule: null };
    }
    const minRequired = rules[0]?.min_coupons || 250;
    if (couponCount < minRequired) { ... }

    let matchedRule: ZsmRule | null = null;
    for (const rule of rules) {
      if (couponCount >= rule.min_coupons) {
        if (rule.max_coupons === null || couponCount <= rule.max_coupons) {
          matchedRule = rule;
          break;
        } else {
          matchedRule = rule;
        }
      }
    }
    ...
    if (isDiamond1) {
      matchedRule = { ...matchedRule, total_gifts: Math.min(matchedRule.total_gifts, 141) };
      ...
    }
    return { isEligible: true, lockReason: null, rule: matchedRule };
  }

  // ASM, RSM, ZSM levels
  const rules = await getZsmDrawRules(pool, zsmId, tierLevel);
  const matched = rules[0] || null;
  return {
    isEligible: Boolean(matched),
    lockReason: matched ? null : `No rules configured for ${tierLevel} level`,
    rule: matched
  };
}
```

**3. Scope Filtering Discrepancy Between BSM vs ASM/RSM/ZSM (`luckyDrawService.ts:452-482`):**
```ts
function buildScopeCondition(
  drawLevel: DrawLevel,
  scopeId: number | null
): { joinSql: string; whereSql: string; params: any[] } {
  switch (drawLevel) {
    case 'BSM':
      return {
        joinSql: '',
        whereSql: 'COALESCE(cou.location_id, r.location_id) = ?',
        params: [scopeId]
      };
    case 'ASM':
      return {
        joinSql: 'JOIN hierarchy_users asm ON asm.id = ? JOIN hierarchy_users bsm ON r.bsm_id = bsm.id',
        whereSql: "bsm.path LIKE CONCAT(asm.path, '%')",
        params: [scopeId]
      };
    case 'RSM':
      return {
        joinSql: 'JOIN hierarchy_users rsm ON rsm.id = ? JOIN hierarchy_users bsm ON r.bsm_id = bsm.id',
        whereSql: "bsm.path LIKE CONCAT(rsm.path, '%')",
        params: [scopeId]
      };
    case 'ZSM':
      return {
        joinSql: 'JOIN hierarchy_users zsm ON zsm.id = ? JOIN hierarchy_users bsm ON r.bsm_id = bsm.id',
        whereSql: "bsm.path LIKE CONCAT(zsm.path, '%')",
        params: [scopeId]
      };
  }
}
```

**4. Loan-Number Deduplication & 1-Ticket Collapse (`luckyDrawService.ts:2139-2171`):**
```ts
// Group by UNIQUE LOAN NUMBER: A customer loan number with multiple coupons gets exactly 1 ticket
const loanTicketsMap = new Map<string, any[]>();
let invalidLoanCount = 0;
for (const row of eligibleCoupons) {
  const loanNo = String(row.loan_number || '').trim();
  if (!loanNo) {
    invalidLoanCount++;
    continue;
  }
  if (!loanTicketsMap.has(loanNo)) {
    loanTicketsMap.set(loanNo, []);
  }
  loanTicketsMap.get(loanNo)!.push(row);
}

const uniqueLoanCandidates: any[] = [];
for (const [, tickets] of loanTicketsMap.entries()) {
  const chosenTicket = tickets[Math.floor(Math.random() * tickets.length)];
  uniqueLoanCandidates.push(chosenTicket);
}

const shuffledCandidates = fisherYatesShuffle(uniqueLoanCandidates);
```

---

## 4. Level Transitions (`BSM → ASM → RSM → ZSM`)

### 4.1 Progression State Machines

1. **Server-Side Progression Lock ([`assertLevelUnlocked`](file:///C:/Users/Hp/Downloads/NewDhanLakshmi/src/server/luckyDrawService.ts#L500-L530)):**
   ```ts
   const order: DrawLevel[] = ['BSM', 'ASM', 'RSM', 'ZSM'];
   // For targetLevel > BSM:
   // Loops all prior levels [0 .. targetIdx - 1]
   // Throws if ANY prior scope is (!s.is_completed && (s.is_eligible || Boolean(s.active_batch)))
   // Additionally for priorLevel === 'BSM': throws if completed count === 0
   ```
   A scope is considered completed only when `isBatchFullyCompleted(b)` returns true:
   `status === 'COMPLETED' && total_winners_count > 0 && revealed_winners_count >= total_winners_count` (`luckyDrawService.ts:487-493`).
2. **Database Batch Lifecycle (`draw_batches.status`):**
   - `IN_PROGRESS` (created by `/api/draw/batch/create`) → `COMPLETED` (updated by `completeBatchAllWinners` / `revealNextWinner` final step).
   - `FAILED` exists in the schema ENUM.
   - `'REVERTED'` status: **NOT IMPLEMENTED** — reverting deletes the `draw_batches` row and its `winners` rows physically rather than setting a `REVERTED` status (`drawRevertService.ts` / `revertDrawBatch`).
3. **Frontend Live Draw State (`HierarchicalDrawWorkflow.tsx`):**
   - `SELECTING_LOCATION` (popup listing pending scopes at the earliest incomplete level) → `WHEEL_READY` (wheel only, DRAW button) → `SPINNING` (spin + `complete-all` finalize) → `WINNERS_SCREEN` (full-screen winner grid) → `NEXT` returns directly to `SELECTING_LOCATION` (without flashing wheel) or advances to `ALL_COMPLETED` once ZSM finishes.
   - `getWorkflowStatus()` computes `unlocked` booleans (`asm.unlocked = bsm.isCompleted`, `rsm.unlocked = bsm.isCompleted && asm.isCompleted`, `zsm.unlocked = bsm.isCompleted && asm.isCompleted && rsm.isCompleted`).

### 4.2 Carry-Over vs Exclusion Between Levels

- **Winner Exclusion:** Strictly **global and cumulative** across all levels and batches. Once a `(customer_id, coupon_id, loan_number)` is inserted into `winners` (whether `announced = 0` or `1`), that customer, coupon, and loan number are excluded from **all** subsequent BSM locations, ASM, RSM, and ZSM draws (`winners.coupon_id` also has `UNIQUE KEY unique_coupon`). Reverting a draw deletes the `winners` rows, making those customers/coupons/loans eligible again.
- **Unclaimed / Leftover Gifts Carry-Over:** **NOT IMPLEMENTED.** Unallocated BSM gifts (e.g., if a location only reached 250 coupons = 25 gifts instead of 201, or remained locked below 250 coupons) stay in `zsm_prize_inventory` / `prizes` remaining stock; they are never rolled over into ASM, RSM, or ZSM prize pools.
- **Coupon Carry-Over:** Non-winning coupons from eligible paid retailers under a ZSM naturally remain eligible for ASM, RSM, and ZSM (note again: BSM filters by `location_id`, whereas ASM/RSM/ZSM filter by `bsm.path`).

---

## 5. APIs & UI

### 5.1 Draw-Related Backend APIs (`server.ts`)

| Endpoint | Method | Auth | Purpose & Key Params / Response |
| --- | --- | --- | --- |
| `/api/draw/workflow/authenticate` | `POST` | Public (Key) | Accepts `{ passcode \| pin }`; strictly validates `'START123'`, returns 12h admin JWT + `zsmId: 472` |
| `/api/draw/workflow/status` | `GET` | **None** *(no middleware!)* | `?zsmId=472` → returns `{ bsm, asm, rsm, zsm, currentLevel, allCompleted }` via `getWorkflowStatus()` |
| `/api/draw/workflow/execute-draw` | `POST` | **None** *(no middleware!)* | `{ drawLevel, zsmId, scopeId }` → runs `executeCompleteDrawBatch()`, emits Socket events (`server.ts:2711`) |
| `/api/draw/zsms` | `GET` | `authenticateToken` | Lists active ZSMs from `hierarchy_users` |
| `/api/draw/rules` | `GET` | `authenticateToken` | `?zsmId&drawLevel` → `zsm_draw_rules` rows |
| `/api/draw/scopes` | `GET` | `authenticateToken` | `?drawLevel&zsmId` → scope list with eligibility, lock reasons, coupon counts, active/completed batches |
| `/api/draw/preview-scope` | `GET` | `authenticateToken` | `?drawLevel&zsmId&scopeId` → matched rule, inventory check, sample participants |
| `/api/draw/scope/participants` | `GET` | `authenticateToken` | `?drawLevel&zsmId&scopeId&limit&offset&search` → deduplicated loan-number participant list |
| `/api/draw/prizes` | `GET` | `authenticateToken` | `?drawLevel&zsmId&scopeId` → allocated prize breakdown + remaining inventory for scope |
| `/api/draw/batch/create` | `POST` | `authenticateToken` | `{ drawLevel, zsmId, scopeId }` → creates/recovers `IN_PROGRESS` batch, returns `batch_id`, `wheel_segments`, `winning_index` |
| `/api/draw/batch/spin` | `POST` | `authenticateToken` | `{ batchId, wheelSegments, winningIndex, prizeName }` → emits `BATCH_SPIN_TRIGGERED` |
| `/api/draw/batch/reveal-next` | `POST` | `authenticateToken` | `{ batchId }` → sets next winner `announced = 1`, emits `BATCH_WINNER_REVEALED` |
| `/api/draw/batch/complete-all` | `POST` | `authenticateToken` | `{ batchId }` → sets all winners `announced = 1`, batch `COMPLETED` |
| `/api/draw/batch/completed` | `POST` | `authenticateToken` | Broadcasts `BATCH_DRAW_COMPLETED` + `BATCH_WINNER_REVEALED` (`server.ts:2313`) |
| `/api/draw/batch/execute-complete` | `POST` | `authenticateToken` | `{ drawLevel, zsmId, scopeId }` → one-shot transaction creating completed batch & broadcasting |
| `/api/draw/batch/winners` | `GET` | `authenticateToken` | `?batchId` → returns batch metadata + all winners |
| `/api/draw/history` | `GET` | `authenticateToken` | `?zsmId&drawLevel&status` → past `draw_batches` rows |
| `/api/draw/batch/revert` | `POST` | `authenticateToken` | `{ batchId, reason }` → deletes batch/winners, restores prize stock (`luckyDrawService.ts:3485`) |
| `/api/admin/draw-revert/batches` | `GET` | `requireStrictSuperAdmin` | Filterable list of batches (`campaign/zsmId`, `level`, `location`, `batchId`, `startDate`, `endDate`) + audit logs |
| `/api/admin/draw-revert/preview` | `POST` | `requireStrictSuperAdmin` | `{ operationType, batchId, zsmId, drawLevel }` → counts affected winners & prize restorations |
| `/api/admin/draw-revert/execute` | `POST` | `requireStrictSuperAdmin` | `{ ... , confirmationText, reason }` → executes atomic revert/level-reset/campaign-reset + logs audit |
| `/api/draw/test-coupons/*` | `GET`/`POST` | `authenticateToken` | `retailers`, `status`, `issue` — guarded by `verifyTestEnvironmentSafety(pool)` (`environmentConfig.ts`) |
| `/api/draw/status`, `/api/draw/live-state` | `GET` | Public / Token | In-memory broadcast lock & active live state flags |
| `/api/draw/reveal-done`, `/api/draw/clear` | `POST` | `authenticateAdminOrBroadcast` | Clears live screen (`CLEAR_LIVE_SCREEN`) / unlocks `isDrawInProgress` |
| `/api/draw/force-unlock` | `POST` | `authenticateToken` | Resets in-memory `isDrawInProgress` |
| `/api/draw/preview/:prizeId`, `/api/draw/execute`, `/api/draw/batch` | `GET`/`POST` | `authenticateToken` | **Legacy** prize-level draw endpoints (no hierarchy/loan-dedup) |
| `/api/admin/prizes`, `/api/admin/prizes/:id` | `GET`/`POST`/`PUT`/`DELETE` | **None** *(unprotected!)* | Prize catalog CRUD (`server.ts:1446-1534, 10015`) |
| `/api/admin/winners`, `/api/admin/winners-by-prize/:prizeId` | `GET` | **None** *(unprotected!)* | Winner listings (`server.ts:9931, 10432`) |
| `/api/admin/generate-prize-winners` | `POST` | **None** *(unprotected!)* | **Legacy** automated prize winner generator + WhatsApp/SMS dispatch (`server.ts:10136`) |
| `/api/draw-settings`, `/api/admin/draw-settings` | `GET`/`PUT` | **None** *(unprotected!)* | Read/update `draw_date` in `draw_settings` (`server.ts:9770, 9800`) |

**Socket.IO Real-Time Protocol (`server.ts:866-920`):**
- Handshake requires Admin JWT (`io.use(...)`); emits `SYNC_LIVE_STATE` on connect / `REQUEST_LIVE_STATE`.
- Events emitted by API handlers: `DRAW_TRIGGERED`, `COUNTDOWN_TICK`, `CLEAR_LIVE_SCREEN`, `BATCH_DRAW_STARTED`, `BATCH_SPIN_TRIGGERED`, `BATCH_WINNER_REVEALED`, `BATCH_DRAW_COMPLETED`, `BATCH_DRAW_REVERTED`.

### 5.2 Frontend Screens & Components

| Route | Component | Purpose |
| --- | --- | --- |
| `/admin/draws` | `AdminDrawsDashboard.tsx` → `HierarchicalDrawWorkflow.tsx` | **Primary full-screen Live Draw presentation** (`100vw x 100vh`, rendered outside `AdminDashboardPage` sidebar in [App.tsx](file:///C:/Users/Hp/Downloads/NewDhanLakshmi/src/App.tsx)): `START123` gate, sequential `BSM -> ASM -> RSM -> ZSM` location popup, wheel-only draw screen, full-screen winners grid. `?mode=legacy` switches to management/test-coupon/history dashboard. |
| `/admin/draw-revert` | `AdminDrawRevertPage.tsx` | Sidebar item **Draw Revert / Reset**: filterable draw batch table, individual batch revert modal, level reset, full campaign reset, and revert audit history. |
| `/live-screen`, `/admin/live-screen` | `LiveScreen.tsx` | Audience stage projector screen listening to Socket.IO events, displaying `SpinWheel` and winner announcements. |
| `/admin/draws/spin/:prizeId`, `/admin/draws/batch/:prizeId` | `AdminSpinWheel.tsx`, `AdminBatchDraw.tsx` | **Legacy** per-prize spin & batch screens calling `/api/draw/execute` and `/api/draw/batch`. |
| `/admin/prizes`, `/admin/winners`, `/admin/winners/:prizeId` | `AdminPrizes`, `AdminWinners` (`AdminWinnersListing.tsx`), `PrizeWinners` | Prize configuration & declared winners explorer with Excel export. |
| Shared Draw UI (`src/components/draw/`) | `SpinWheel.tsx`, `PostDrawWinnersAnnouncement.tsx`, `LoanNumberSlotMachine.tsx`, `Confetti.tsx` | SVG spinning wheel landing deterministically on `winningIndex`, post-draw winner announcement panel, slot animation, confetti. |
| Legacy/Mock UI | `AdminDraws.tsx` | Unused/standalone mock draw screen with hardcoded `DUMMY_WINNER = 'Rahul Sharma'` and 10s countdown. |

---

## 6. Reliability & Fairness Review

### 6.1 Concurrency, Transactions & Locking
- **What Works Well:** `createDrawBatch()` and `executeCompleteDrawBatch()` acquire both a MySQL session advisory lock (`GET_LOCK(..., 15)`) AND an InnoDB transaction with `SELECT ... FOR UPDATE` on `zsm_prize_inventory` and `prizes`. `completeBatchAllWinners()` also uses `SELECT ... FROM draw_batches ... FOR UPDATE`.
- **Gaps Found:**
  - **Missing `GET_LOCK` & `FOR UPDATE` on `prizes` in legacy `/api/admin/generate-prize-winners` (`server.ts:10136-10224`)** and `/api/draw/execute` (`server.ts:1620-1695` queries `prizes` inside `beginTransaction` without `FOR UPDATE`!): simultaneous requests can oversell prize `remaining_quantity`.
  - **Cross-ZSM global `prizes` contention:** Both ZSMs share rows in `prizes` while having separate rows in `zsm_prize_inventory`. `FOR UPDATE` on `prizes` serializes unrelated ZSM draws briefly (acceptable) and updates both tables, though if `zsm_prize_inventory` has a row missing (`zsmRow === undefined`), it silently falls back to global `prizes.remaining_quantity` (`luckyDrawService.ts:1636-1638`).

### 6.2 Idempotency, Recovery & Revert / Re-Run
- **Good Recovery:** `createDrawBatch()` and `executeCompleteDrawBatch()` check for existing `IN_PROGRESS` or `COMPLETED` batches matching `(zsmId, drawLevel, scopeId)` and return them idempotently without duplicate winner rows, backed by `UNIQUE KEY unique_coupon (coupon_id)` on `winners`.
- **Revert Side Effects:** Reverting physically `DELETE`s rows from `winners` and `draw_batches` (`revertDrawBatch` / `drawRevertService.ts`) while archiving summary JSON into `draw_revert_audit_logs` and logging a `REVERT` row in `draw_audits`. Note: `winners.id` auto-increment gaps occur, and `draw_batches.status` never transitions to `'REVERTED'` because `'REVERTED'` is not in the schema ENUM.

### 6.3 PRNG Fairness & Auditability
- **Non-Cryptographic PRNG (`Math.random()`):** Both `fisherYatesShuffle` (`luckyDrawService.ts:82`) and multi-coupon tie-breaking (`tickets[Math.floor(Math.random() * tickets.length)]`, `luckyDrawService.ts:1704, 2160`) rely on V8's `Math.random()`, **NOT** Node's CSPRNG (`crypto.randomInt()` / `crypto.randomBytes()`).
- **Biased Shuffles in Legacy Endpoints:**
  - `/api/draw/execute` (`server.ts:1714, 1725`), `/api/draw/batch` (`server.ts:1853`), and `/api/admin/generate-prize-winners` (`server.ts:10205`) use `.sort(() => Math.random() - 0.5)` — a known non-uniform comparator shuffle bias.
  - `/api/draw/preview/:prizeId` uses MySQL `ORDER BY RAND() LIMIT 12` (`server.ts:1597`).
- **PRNG Seed / Audit Proof (`NOT IMPLEMENTED`):** `draw_batches` stores `rule_snapshot` and timestamps, but **no seed, hash commitment, entropy source, or candidate-pool snapshot** is persisted, making post-hoc cryptographic reproduction/verification impossible.
- **Pre-Computed Winners Before Wheel Spin:** `createDrawBatch()` commits **all** winners in DB before the wheel spins (`IN_PROGRESS`, `announced = 0`); `SpinWheel.tsx` simply animates cleanly to the pre-selected `winningIndex`. This is great for crash recovery, though operators inspecting the DB during `IN_PROGRESS` could theoretically read `winners` prior to wheel animation.

### 6.4 Edge Cases & Operational Bugs
1. **BSM vs ASM/RSM/ZSM Scope Query Mismatch (`buildScopeCondition`):**
   - `BSM` scopes coupons by `COALESCE(cou.location_id, r.location_id) = ?`, whereas `ASM`/`RSM`/`ZSM` join `r.bsm_id = bsm.id` and `bsm.path LIKE CONCAT(parent.path, '%')`. If any paid retailer has `location_id` set under a ZSM's location while `r.bsm_id` is `NULL` or points to a different branch, those customers participate at BSM level but **vanish** at ASM/RSM/ZSM (or vice versa)!
2. **N:M `bsm_locations` Collapsed to 1 BSM (`drawWorkflowService.ts:85-93`):**
   - Although `bsm_locations` allows multiple BSMs per location (`UNIQUE(bsm_id, location_id)`), `getWorkflowStatus()` overwrites only once (`if (!bsmAssignMap.has(row.location_id))`), hiding secondary BSMs in the workflow UI.
3. **`Diamond1` Hardcoded 141 Cap vs Seeded `zsm_draw_rules`:**
   - Seeded `zsm_draw_rules` gives ZSM `472` a 5th tier (`3000+` → `201` gifts) and ZSM `589` 4 tiers (capped at `141`), while `isDiamond1Zsm()` hardcodes IDs (`472`, `589`), phones (`7679311111`, `7755911122`), and name substrings (`'sandip'`, `'praveen'`, `'diamond1'`) in TypeScript (`luckyDrawService.ts:132-211`).
4. **Empty `loan_number` Silent Exclusion:**
   - Any customer/coupon without a non-empty `loan_number` (`COALESCE(NULLIF(TRIM(c.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''))`) is excluded from eligibility queries and `createDrawBatch()` without UI visibility beyond console `warn`.
5. **Hardcoded `zsmId = 472` Default in Workflow:**
   - `authenticateWorkflowOperator()` (`drawWorkflowService.ts:43`) and `getWorkflowStatus()` (`line 69`) default to `zsmId: 472`, tying the `START123` presentation workflow to ZSM 472 unless another `zsmId` query param is explicitly supplied.
6. **Hardcoded Fallback Prize IDs (`70` and `44`):**
   - `getScopePrizes()` (`luckyDrawService.ts:3160-3269`) assumes prize ID `70` = Honda Activa and `44` = Alto when loading ASM/RSM views.

### 6.5 Performance & N+1 Queries
- **Repeated Expensive `NOT IN` Subqueries:** Every scope metric (`getDrawScopes`, `previewDrawScope`, `getScopePrizes`, `createDrawBatch`, `executeCompleteDrawBatch`) executes correlated/nested `NOT IN (SELECT DISTINCT COALESCE(...) FROM winners w JOIN customers w_c LEFT JOIN customer_coupons w_cc ...)` subqueries multiple times per query. As `winners` and `customer_coupons` grow, these anti-joins can degrade significantly.
- **Cascading Calls in `assertLevelUnlocked()`:** Every draw creation/execution calls `getDrawScopes()` sequentially for all prior levels (`BSM`, `ASM`, `RSM`), each issuing multi-join aggregations plus per-location rule checks in JS loops.

### 6.6 Security & Validation Gaps (High Priority)
1. **Unauthenticated Sensitive Admin Draw/Prize Endpoints (`server.ts`):**
   - `POST /api/admin/prizes` (`1446`), `PUT /api/admin/prizes/:id` (`1468`), `DELETE /api/admin/prizes/:id` (`1508`), `POST /api/admin/generate-prize-winners` (`10136`), `GET /api/admin/winners` (`9931`), `GET /api/admin/winners-by-prize/:prizeId` (`10432`), `PUT /api/admin/draw-settings` (`9800`), `GET /api/draw/workflow/status` (`2697`), and `POST /api/draw/workflow/execute-draw` (`2711`) have **NO auth middleware** attached (`server.ts` has no global `/api/admin` guard)! Anyone able to reach the API can mutate prizes, generate winners via the legacy endpoint, read customer phone numbers/winners, or execute hierarchical draws unauthenticated.
2. **Trivial Static Operator Key Mints Super-Admin JWT:**
   - `POST /api/draw/workflow/authenticate` accepts hardcoded `'START123'` (`drawWorkflowService.ts:30`) with no username/rate-limit/2FA and issues a 12-hour JWT containing `{ role: 'admin', isSuperAdmin: true }` (`line 49`), allowing access to any `authenticateToken` admin endpoint.
3. **Insecure Default `JWT_SECRET` Fallback:**
   - `server.ts:132` sets `const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';` if `.env` omits it.
4. **Plaintext Password & PIN Comparison (`server.ts:2776-2795`):**
   - `/api/admin/login` checks raw plaintext `admin.pin` and `admin.password` before bcrypt, matching seeded plaintext `'admin123'` / `'1234'` in `seedDB()` (`server.ts:724-728`).

---

## 7. Gaps & Open Questions

### 7.1 Business Context vs Codebase Mismatches & `"NOT IMPLEMENTED"` Matrix

| Requirement / Business Context | Actual Codebase Status | Details & Evidence |
| --- | --- | --- |
| Gifts distributed based on **how many coupons each customer holds** | **MISMATCH / NOT IMPLEMENTED** | `resolveApplicableRule()` matches **location total issued coupons** (`250`, `500`, `1000`, `2000`, `3000`) against `zsm_draw_rules`. Individual customer coupon count plays zero role in gift selection or eligibility tiering. |
| Multiple coupons per customer increase win probability / weighted draw | **NOT IMPLEMENTED** | `loanTicketsMap` explicitly collapses multiple coupons per `loan_number` into **1 random ticket** (`luckyDrawService.ts:1682-1706, 2139-2162`). Customers with 10 coupons under one loan number have the exact same odds as a customer with 1 coupon. |
| Coupon-count draw conditions at ASM / RSM / ZSM levels | **NOT IMPLEMENTED** | `resolveApplicableRule()` (`lines 349-355`) immediately picks `rules[0]` for `ASM`, `RSM`, `ZSM` without checking `min_coupons`/`max_coupons`. |
| Unclaimed / leftover gift carry-over between levels | **NOT IMPLEMENTED** | No carry-over logic exists; unused BSM gifts stay in `zsm_prize_inventory` / `prizes`. |
| Multi-campaign support (`campaigns` table / campaign selector) | **NOT IMPLEMENTED** | No `campaigns` table exists; `AdminDrawRevertPage` labels `ZSM` (`Diamond`) as "Campaign". |
| Cryptographic PRNG (`crypto.randomInt`) & persisted PRNG audit seed | **NOT IMPLEMENTED** | Uses `Math.random()` (and biased `.sort(() => Math.random() - 0.5)` in legacy routes); no seed logged. |
| Soft-delete / `'REVERTED'` batch history state | **NOT IMPLEMENTED** | `draw_batches.status` only has `('IN_PROGRESS','COMPLETED','FAILED')`; reverts hard-delete `draw_batches` & `winners` and log summary JSON to `draw_revert_audit_logs`. |
| Event draw-date & IP whitelist enforcement on draws | **NOT IMPLEMENTED** | `draw_settings` table stores `draw_date`, `is_draw_completed`, `is_ip_security_enabled`, `whitelisted_ip`, none of which are enforced in `luckyDrawService.ts` or `drawWorkflowService.ts`. |

### 7.2 Dead / Legacy Code & Hardcoded Constants Summary
- **Dead/Mock UI:** [AdminDraws.tsx](file:///C:/Users/Hp/Downloads/NewDhanLakshmi/src/pages/admin/AdminDraws.tsx) (hardcoded `'Rahul Sharma'` dummy reveal, unused in `AdminDashboardPage`).
- **Coexisting Legacy Draw Paths:** `AdminSpinWheel.tsx`, `AdminBatchDraw.tsx`, `AdminLiveScreenControlRoom.tsx`, `/api/draw/execute`, `/api/draw/batch`, `/api/admin/generate-prize-winners`.
- **Hardcoded Domain Constants:** `'START123'` (`drawWorkflowService.ts:30`), `zsmId: 472` & `589` + phones `'7679311111'`, `'7755911122'` + `141` cap (`luckyDrawService.ts:132-211`), Prize IDs `70` (Honda Activa) & `44` (Alto) in `getScopePrizes()`, default fallback secret in `server.ts:132`.

### 7.3 Open Questions for Engineering & Business Sign-Off
1. **Coupon Weighting & Conditions:** Was collapsing coupons to 1 entry per `loan_number` (and matching `zsm_draw_rules` at location level rather than per-customer coupon counts) an intentional anti-whale rule, or should per-customer coupon tiers/weighting be implemented?
2. **ZSM 2 (`589`) 3,000+ Tier vs 141 Cap:** Should ZSM `472` be allowed `201` gifts at `3,000+` coupons while ZSM `589` stops at `141` (`2,000+`), and should `zsm_draw_rules` + `zsm_prize_inventory` remove hardcoded IDs (`472`, `589`, `70`, `44`)?
3. **Unauthenticated Legacy Routes:** Can `/api/admin/generate-prize-winners`, `/api/draw/execute`, `/api/draw/batch`, `/api/draw/workflow/status`, `/api/draw/workflow/execute-draw`, and `/api/admin/prizes` be locked behind `authenticateToken` / `requireStrictSuperAdmin` (or decommissioned) before live production deployment?
4. **Live `HierarchicalDrawWorkflow` ZSM Selection:** Right now `authenticateWorkflowOperator` always returns `zsmId: 472`. How will operators run `/admin/draws` for ZSM `589` (Diamond1) without switching via `?zsmId=589` or UI selector?
5. **Scope Query Parity (`location_id` vs `bsm.path`):** Are there any paid retailers/coupons where `COALESCE(cou.location_id, r.location_id)` differs from `r.bsm_id` hierarchy lineage?
