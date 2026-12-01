# Dhanlakshmi Mahaevents System

Authoritative web application and administration portal for Dhanlakshmi Mahaevents, featuring automated coupon distribution, hierarchy tracking (ZSM / RSM / ASM / BSM), lucky draw processing, payment collection, and Global Diamond multi-tier scoping.

---

## 1. Tech Stack & Prerequisites

- **Frontend**: React 18, TypeScript, Vite, TailwindCSS (for utility layouts), Vanilla CSS, Lucide Icons, Socket.IO Client.
- **Backend**: Node.js, Express, TypeScript, Socket.IO, `mysql2/promise`.
- **Database**: MariaDB 11.8.9 / MySQL 8.0+ (InnoDB, `utf8mb4_unicode_ci`).
- **Runtime Requirements**:
  - Node.js `v20.x` or `v22.x` LTS recommended (minimum `v18.18+`)
  - NPM `v9.x` or `v10.x`
  - MySQL 8.0+ or MariaDB 11.8.x

---

## 2. Installation & Quick Start

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Configure Environment Variables
Copy the configuration template:
```bash
cp .env.example .env
```
Open `.env` and fill in your database credentials and gateway keys:
- `DATABASE_URL`: Connection string (e.g. `mysql://user:password@localhost:3306/db_name`)
- `PORT`: Server port (e.g. `5002` or `3000`)
- `JWT_SECRET`: Random secure token string
- Payment & Notification keys (`RAZORPAY_*`, `AISENSY_*`, `MSGCLUB_*`)

### Step 3: Database Setup & Migrations
1. Ensure your database exists and has baseline schema.
2. Review pending migrations in `database/DATABASE_CHANGE_REPORT.md` and `migrations/MIGRATION_ORDER.md`.
3. To apply the performance index required for Coupon Inventory & Distribution:
   ```bash
   mysql -u <db_user> -p <db_name> < database/migrations/20261009_add_required_indexes.sql
   ```

### Step 4: Build for Production
```bash
npm run build
```
This compiles the frontend into `dist/` and bundles the backend server into `dist/server.cjs`.

### Step 5: Start the Server
- **Development**:
  ```bash
  npm run dev
  ```
- **Production (Direct)**:
  ```bash
  NODE_ENV=production npm start
  ```
- **Production (PM2)**:
  ```bash
  pm2 start dist/server.cjs --name "dhanlakshmi-api" --time
  ```

---

## 3. Database Architecture & Migrations

- **Authoritative Migration Files**: Stored in `migrations/` and documented sequentially in `migrations/MIGRATION_ORDER.md`.
- **Latest Performance Migration**: `database/migrations/20261009_add_required_indexes.sql` (Index `idx_coupons_created_at` on `coupons(created_at, id)`).
- **Change Audit Report**: Full details on schema additions and rollback instructions are documented in `database/DATABASE_CHANGE_REPORT.md`.

---

## 4. Key Architectural Features

- **Global Diamond Scope**: Multi-tier hierarchy isolation (`ALL`, `#472`, `#618`, `#619`) enforced authoritatively at backend SQL level.
- **Optimized Coupon Inventory**: Late row lookup (deferred join), server-side pagination (25 records per page), and short-TTL caching prevent slow queries over 103,800+ coupons.
- **Multi-Level Coupon Distribution**: Three-level drill-down (Locations -> Retailers -> Customers) with fast single-pass aggregation.
- **Persistent File Storage**: User-uploaded payment proofs and scanner QR codes are persisted outside the disposable application root in `PERSISTENT_UPLOADS_DIR`.
