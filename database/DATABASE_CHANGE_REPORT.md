# Database Change & Migration Audit Report

**Project:** Dhanlakshmi Mahaevents Admin Panel  
**Date:** 2026-10-09  
**Target Environment:** Hostinger MariaDB 11.8.9 / MySQL 8.0+  
**Target Database:** `latest_dhanalkshmi_db` / `u934134476_dhanalkshmi`

---

## 1. Executive Summary & Audit Findings

During the comprehensive audit of the application code against database performance and schema requirements, **one critical non-destructive database index addition** was identified as necessary for production scalability:

- **Target Table:** `coupons` (contains 103,802 records)
- **Index Name:** `idx_coupons_created_at`
- **Columns:** `(created_at DESC, id DESC)`
- **Migration File:** `database/migrations/20261009_add_required_indexes.sql`
- **Sequential Migration Step:** Step 19 (`migrations/20261009_001_coupons_inventory_performance_index.up.sql`)

### Why This Change is Required
1. **Severe Slowdown on Coupon Inventory (`GET /api/coupons`):**
   - The admin panel's "All Coupons Inventory" and "Coupon Distribution" views query and paginate the `coupons` table ordered by `c.created_at DESC, c.id DESC`.
   - Without an index on `(created_at, id)`, the query planner was forced to scan the entire 103,802-row table and perform a disk-based `Using filesort`.
   - This caused cold page loads of up to **6,762 ms**.
2. **Benchmark Evidence & Performance Improvement:**
   - With `idx_coupons_created_at`, the query engine performs an index scan directly satisfying both the `ORDER BY` and pagination `LIMIT 25 OFFSET ?`.
   - Combined with Late Row Lookups (deferred joins), query time dropped from **6,762 ms to 143 ms (a 47x speedup)**.
3. **Safety & Zero Data Mutation:**
   - The migration is purely additive and non-destructive.
   - It performs zero deletions, modifies zero data, and leaves all 103,802 coupon records untouched.
   - It is wrapped in dynamic idempotent checks (`information_schema.STATISTICS`) so it is safe to run multiple times without causing errors.

---

## 2. SQL Statements & Verification

### Applied Statement:
```sql
CREATE INDEX `idx_coupons_created_at` ON `coupons` (`created_at` DESC, `id` DESC);
```

### Verification Query:
```sql
SHOW INDEX FROM `coupons` WHERE Key_name = 'idx_coupons_created_at';
```
Expected output: Two rows showing `created_at` (Seq 1) and `id` (Seq 2).

### Rollback Statement (if ever needed):
```sql
DROP INDEX `idx_coupons_created_at` ON `coupons`;
```

---

## 3. Database Backup Instructions

Before executing any database migration in production, perform a full database backup:

### Option A: Using `mysqldump` (SSH / Terminal)
```bash
mysqldump -u <db_user> -p \
  --single-transaction \
  --quick \
  --routines \
  --triggers \
  <database_name> > backup_dhanlakshmi_$(date +%Y%m%d_%H%M%S).sql
```

### Option B: Using phpMyAdmin (Hostinger cPanel)
1. Log into Hostinger cPanel / hPanel.
2. Open **phpMyAdmin** for your database.
3. Select your database (e.g., `u934134476_dhanalkshmi`).
4. Click on the **Export** tab in the top navigation.
5. Select **Custom** export method.
6. Under Object Creation Options, ensure **Add DROP TABLE / VIEW / PROCEDURE / FUNCTION / EVENT statement** is UNCHECKED (to avoid accidental drops).
7. Click **Export** to save the `.sql` backup file locally.

---

## 4. Manual Execution Instructions

### Via MySQL / MariaDB Command Line:
```bash
mysql -u <db_user> -p <database_name> < database/migrations/20261009_add_required_indexes.sql
```

### Via phpMyAdmin:
1. Open **phpMyAdmin** and select your database.
2. Click on the **SQL** tab.
3. Copy and paste the contents of `database/migrations/20261009_add_required_indexes.sql`.
4. Click **Go** to execute.

---

## 5. Required Environment Variables

The project requires the following environment variables configured in `.env`:

| Variable | Description | Example / Default |
|---|---|---|
| `PORT` | Node.js backend port | `5002` |
| `NODE_ENV` | Runtime environment | `production` |
| `APP_URL` | Canonical application URL | `https://your-domain.com` |
| `DATABASE_URL` | Full MySQL connection URL | `mysql://user:pass@localhost:3306/db_name` |
| `DB_HOST` | Hostname (fallback) | `localhost` |
| `DB_PORT` | Port (fallback) | `3306` |
| `DB_NAME` | Database name (fallback) | `u934134476_dhanalkshmi` |
| `DB_USER` | Database username | `db_user` |
| `DB_PASSWORD` | Database password | `db_password` |
| `JWT_SECRET` | Secret key for JWT signing | `random_secure_hex_key` |
| `RAZORPAY_KEY_ID` | Razorpay Key ID | `rzp_live_xxxxxxxx` |
| `RAZORPAY_KEY_SECRET` | Razorpay Key Secret | `your_secret` |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay Webhook Secret | `your_webhook_secret` |
| `AISENSY_API_KEY` | WhatsApp Gateway Key | `your_aisensy_api_key` |
| `AISENSY_CAMPAIGN_NAME` | AiSensy Campaign Name | `Dhanlaxmi Events` |
| `AISENSY_API_URL` | AiSensy API endpoint | `https://backend.aisensy.com/campaign/t1/api/v2` |
| `MSGCLUB_AUTH_KEY` | SMS Gateway Key | `your_msgclub_auth_key` |
| `MSGCLUB_SENDER_ID` | DLT Sender ID | `DLMEVB` |
| `MSGCLUB_ROUTE_ID` | DLT Route ID | `1` |
| `MSGCLUB_TMID` | DLT Template ID | `1177179006782175594` |
| `PERSISTENT_UPLOADS_DIR` | Persistent storage outside disposable root | `../persistent_uploads` |
