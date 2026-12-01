# Production Deployment Guide — B.J. Dhanlakshmi Mahaevents

## 1. System Requirements & Runtime Environment
- **Operating System**: Linux (Ubuntu 20.04+, Debian 11+, CloudLinux, or CentOS 8+) / Hostinger Cloud / VPS
- **Node.js**: v20.x LTS or higher (v20.18+ recommended)
- **Package Manager**: npm v10.x or higher
- **Database**: MySQL 8.0+ or MariaDB 10.3+ (Configured for `utf8mb4` with `Asia/Kolkata` `+05:30` timezone)
- **Process Manager**: PM2 (recommended for production uptime and auto-restart)
- **Reverse Proxy**: Nginx, Apache, or LiteSpeed with WebSocket upgrade support (`Upgrade $http_upgrade`, `Connection "upgrade"`) for Socket.IO real-time draw events.

---

## 2. Directory Structure & Extraction

### Extraction Target
Extract the ZIP archive directly into your web root or application directory (for example, `/home/u934134476/domains/dhanlakshmimahaevents.com/public_html` or `/var/www/dhanlakshmi`).

> **Note**: The production ZIP is structured to extract files directly into the current directory with **no** extra nested root folder.

```bash
# Navigate to deployment target
cd /var/www/dhanlakshmi

# Extract archive
unzip Dhanlakshmi_Mahaevents_Production_YYYYMMDD_HHMM.zip
```

### Key Folders in Extraction
- `dist/`: Pre-compiled production bundles (`dist/server.cjs`, `dist/index.html`, `dist/assets/*`).
- `uploads/`: Baseline runtime prize images, application banners, and empty directories (`payment_proofs/`, `qr_codes/`, `coupons/`).
- `public/`: Static web assets, logos, fonts, audio effects.
- `migrations/`: Idempotent database schema migration scripts.
- `package.json` & `package-lock.json`: Dependency manifests with security overrides.
- `.env.example`: Secure environment configuration template with zero live credentials.

---

## 3. Environment Variable Configuration (Required)

1. Create the production `.env` file from `.env.example`:
   ```bash
   cp .env.example .env
   chmod 600 .env
   ```

2. Open `.env` and configure the production parameters:
   - `PORT`: Server port (e.g., `5002` or `3000`).
   - `NODE_ENV`: Set to `production`.
   - `DATABASE_URL`: `mysql://<db_user>:<db_password>@localhost:3306/<database_name>`
   - `JWT_SECRET`: A secure 64-character random hexadecimal or alphanumeric string.
   - `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET`: Live Razorpay production API credentials.
   - `AISENSY_API_KEY`: AiSensy WhatsApp campaign API key.
   - `MSGCLUB_AUTH_KEY`: MSGClub DLT-approved SMS gateway authentication key.
   - `PERSISTENT_UPLOADS_DIR`: Path to persistent uploads folder outside the web root (e.g. `../persistent_uploads` or `/home/u934134476/persistent_uploads`) to ensure user uploads survive code updates.

> **Security Rule**: Never check `.env` into git or place it in a public-accessible URL folder. Ensure your web server denies requests to `.env*`.

---

## 4. Install Production Dependencies (Required)

Install only production dependencies using the validated lockfile:

```bash
npm ci --omit=dev
```
*(If `npm ci` is unavailable in your environment, use `npm install --omit=dev --ignore-scripts`)*

Verify that the dependency tree is clean:
```bash
npm ls dompurify vite follow-redirects
npm audit
```

---

## 5. Database Migration Procedure (Required if Not Previously Applied)

The codebase uses non-destructive, idempotent migrations that preserve all existing draw records, customer coupons, retailer accounts, and prize inventory.

### A. New Migration: Winner Loan Number & Index (Latest Release)
File: `migrations/20261023_add_loan_number_to_winners.sql`
- **Purpose**: Adds `loan_number VARCHAR(100)` and index `idx_winners_loan_number` to `winners` table, backfilling canonical loan numbers from `customers` and `customer_coupons`.
- **Pre-requisites**: Existing `winners` and `customers` tables.
- **Execution via CLI**:
  ```bash
  mysql -u <db_user> -p -h localhost <database_name> < migrations/20261023_add_loan_number_to_winners.sql
  ```
- **Execution via phpMyAdmin**:
  1. Open phpMyAdmin and select your production database.
  2. Open the **SQL** tab.
  3. Paste the contents of `migrations/20261023_add_loan_number_to_winners.sql`.
  4. Click **Go**.

### B. Previous Comprehensive Migration (If Upgrading from an older database)
File: `deployment/Dhanlakshmi_Live_Update_Only.sql`
- Applies `zsm_draw_rules`, `draw_batches`, `batch_id`, `reveal_order`, and baseline catalog schema. Skip if your database already has these tables.

---

## 6. Process Management & Application Startup (Required)

### Option A: Using PM2 (Recommended)
```bash
# Start or reload application process
pm2 start dist/server.cjs --name "dhanlakshmi-prod" --time

# Save PM2 process list
pm2 save

# Setup auto-start on server boot (if not already done)
pm2 startup
```

### Option B: Standalone Node.js (Alternative)
```bash
NODE_ENV=production node dist/server.cjs
```

---

## 7. Health Checks & Verification (Required)

Perform the following health checks immediately after deployment:

1. **System Health Endpoint**:
   ```bash
   curl -i http://localhost:5002/api/system-settings/public
   ```
   *Expected response*: HTTP 200 with JSON payload containing system settings.

2. **Database & Lucky Draw Batches Endpoint**:
   ```bash
   curl -i http://localhost:5002/api/draw/batch/history
   ```
   *Expected response*: HTTP 200 with JSON list of draw batches.

3. **Frontend UI Verification**:
   - Access the homepage (`https://<your-domain>/`) and verify the official B.J. Dhanlakshmi Mahaevents branding.
   - Access the Lucky Draw Stage (`https://<your-domain>/live`) and confirm audio/visual assets load properly.
   - Access Admin Lucky Draws (`https://<your-domain>/admin/draws`) and Previous Draw Winners History (`https://<your-domain>/admin/draws/history`).

4. **Process Logs Check**:
   ```bash
   pm2 logs dhanlakshmi-prod --lines 50
   ```
   *Verify*: No uncaught exceptions, no database connection errors, and the server outputs `Server running on http://localhost:5002`.

---

## 8. Rollback Procedure (Contingency)

If any critical issue occurs during release verification:

1. **Revert Application Code**:
   ```bash
   # Switch PM2 back to previous release folder or backup archive
   pm2 restart dhanlakshmi-prod-previous
   # Or restore previous dist/ directory:
   # cp -r /var/backups/dhanlakshmi-previous/dist /var/www/dhanlakshmi/
   pm2 restart dhanlakshmi-prod
   ```

2. **Revert Winner Loan Number Migration (Optional)**:
   The `loan_number` column on `winners` is nullable and backward-compatible with older application versions. However, if complete schema rollback is required:
   ```sql
   DROP INDEX idx_winners_loan_number ON winners;
   ALTER TABLE winners DROP COLUMN loan_number;
   ```
