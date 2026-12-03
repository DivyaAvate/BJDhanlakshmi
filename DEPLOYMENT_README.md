# Production Deployment Guide: BJ Dhanlakshmi Mahaevents

**Release Package:** `Dhanlakshmi_Mahaevents_Production_Release_20261119_Signature_Final.zip`  
**Release Date:** November 19, 2026 (Signature Final)  
**Release Package:** `Dhanlakshmi_Mahaevents_Hostinger_Production_Release_20261120.zip`  
**Release Date:** November 20, 2026  
**Target Environment:** Hostinger / VPS Linux (`/www/wwwroot/bjdhanlakshmi`)  
**Node.js Runtime:** 20.x or 22.x LTS  
**Entrypoint:** `dist/server.cjs`  
**Process Manager:** PM2 (`ecosystem.config.cjs` / `pm2 start dist/server.cjs --name bjdhanlakshmi`)  
**Production Server Entrypoint:** `dist/server.cjs`  
**Application Port:** `5002` (or configured reverse proxy port)

---

## 1. Release Overview & Included Improvements
## 1. Release Overview & Key Updates in this Package

This is a **fresh, complete production release package** containing all source code, pre-compiled frontend assets, backend server bundle, static assets, and migrations.
This is a **fresh, complete, production-ready release package** containing:
1. **Prebuilt Production Assets:** Full client SPA bundle (`dist/index.html`, `dist/assets/*`) and backend bundle (`dist/server.cjs`).
2. **React Router Security Upgrade:**
   - Upgraded `react-router` and `react-router-dom` to **`7.18.5`**.
   - Fully resolves **GHSA-2rq8-3rm6-2w8f** (High - DoS), **GHSA-qhgm-jj2j-75wj** (High - Prototype Pollution), and **GHSA-mjj8-rxh9-q8f5** (Moderate - XSS).
   - Zero audit vulnerabilities (`npm audit` = 0, `npm audit --omit=dev` = 0).
3. **Genuine Organizer Signature Integration:**
   - Official handwritten signature of **Mr. Uttam Sukhdev Bhagat** (Proprietor, Dhanlakshmi Mahaevents).
   - Asset served dynamically from `public/assets/organizer-signature.jpeg` and `dist/assets/organizer-signature.jpeg`.
   - Embedded into FIRST PARTY on web registration agreement (`/register`) and in Box 1 & First Party of the 16-clause English agreement PDF download.
   - **Zero-Code Future Replacement:** Replacing `public/assets/organizer-signature.jpeg` on disk updates web and PDF downloads immediately without requiring code edits or rebuilding.
4. **Complete 16-Clause English Agreement PDF:**
   - Word-for-word legal clauses 1 through 16 preserved with strict 4-page layout.
   - Dynamic retailer data populated from registration / database.
5. **Full System Continuity:**
   - Admin-session-protected `/live-screen` and dedicated `/admin/live-screen` control room.
   - ZSM -> RSM -> ASM -> BSM hierarchy and location mapping.
   - Transparent Dhanlakshmi logo coupon generation (PDF & PNG).
   - WhatsApp (`bjhandr`) and SMS (`DLMEVB`) integrations.
   - Database safety: zero deletion of customer records, coupons, retailers, or winners.

### Key Included Improvements:
1. **Transparent Dhanlakshmi Logo in Coupon Emblem:**
   - Replaced square beige background logo asset with high-resolution transparent background logo (`logo2.png` and `logo_dhanlakshmi_transparent.png`).
   - SVG and PDFKit clipping paths implemented to ensure perfectly circular borders without any square corner artifacts.
   - Clean aesthetic rendering verified on high-DPI displays, mobile Chrome viewports, and exported PDFs.
2. **Cinematic Live Grand Prize Screen (`/live-screen`):**
   - Gold luxury festive stage atmosphere with subtle particle glow, diya lighting, and gold coin accents.
   - Dhanlakshmi Mahaevents official logo prominently positioned.
   - Integrated high-resolution prize showcase (image, title, tier, remaining count).
   - Synchronized animated `SpinWheel` component matching backend winner selection.
   - Grand winner reveal modal with gold confetti, winner name, loan number, and coupon ID.
3. **Dedicated Full-Screen Draw Control Room (`/admin/live-screen`):**
   - Full 100vh/100vw operator control room without sidebar or navigation bar.
   - "Execute Draw" from Admin Dashboard opens the control room in a new browser tab.
   - Real-time wheel synchronization, manual audio grant, mute/unmute, and fullscreen toggle.
4. **Official Coupon Redesign (QR Removal & Gold Circular Emblem):**
   - Removed QR code, empty square frame, and "SCAN TO VERIFY COUPON" text.
   - Replaced with the official Dhanlakshmi logo enclosed in a decorative gold circular emblem and caption: `"CELEBRATING YOUR GOOD FORTUNE"`.
   - Updated consistently across React UI, server PDF generator, server PNG image generator, public view, and print.
5. **WhatsApp & SMS Verification:**
   - WhatsApp template `bjhandr` verified with 5 variables.
   - SMS MSGClub sender `DLMEVB` / Template `1177179195827408749` verified with 5 variables.
6. **ZSM Coupon Threshold Rules:**
   - Shared intermediate thresholds: 250 (25 gifts), 500 (51 gifts), and 1,000 (71 gifts).
   - ZSM1 Final Threshold: 3,000 coupons / 201 gifts.
   - ZSM2 (Diamond 1) Final Threshold: 2,000 coupons / 141 gifts.
7. **Independent Diamond Draw Prize Inventory:**
   - Dedicated `zsm_prize_inventory` table ensuring independent 117-prize allocations for ZSM1 (#472) and ZSM2 (#589).
   - Combined physical inventory: 234 available prizes across both ZSMs.
8. **Master Prizes Capacity & Historical Winner Protection:**
   - Master `prizes` table capacity updated to 235 units (234 available units + 1 historical Thar drawn by Winner #5).
   - Historical winner #5 (`BR188183250`) remains completely intact and isolated.

---

## 2. Database Update Instructions
## 2. Pre-Deployment: Backup Current Production

Apply the standalone update script to your production MySQL database **BEFORE** restarting the application:
```text
B.J.Dhanlakshmi_Production_Database_Update_20261104_FINAL.sql
Before touching production files, always create a timestamped backup:

```bash
# 1. Connect to VPS
ssh root@YOUR_HOSTINGER_SERVER_IP

# 2. Go to web root parent
cd /www/wwwroot

# 3. Create full timestamped backup archive
tar -czvf bjdhanlakshmi_backup_$(date +%Y%m%d_%H%M%S).tar.gz bjdhanlakshmi/

# 4. Specifically verify .env backup exists
mkdir -p /www/backups
cp /www/wwwroot/bjdhanlakshmi/.env /www/backups/bjdhanlakshmi_env_$(date +%Y%m%d_%H%M%S).backup
```

> **IMPORTANT:** The script is 100% idempotent and non-destructive. It does NOT delete or overwrite any existing customers, retailers, coupons, payments, or winners.
---

### Execution:
## 3. Upload & Extraction

```bash
mysql -u <db_user> -p <db_name> < /www/wwwroot/bjdhanlakshmi/B.J.Dhanlakshmi_Production_Database_Update_20261104_FINAL.sql
# 1. Move to production application directory
cd /www/wwwroot/bjdhanlakshmi

# 2. Upload the ZIP to this directory (via SCP or Hostinger File Manager)
# Local: scp deployment/Dhanlakshmi_Mahaevents_Hostinger_Production_Release_20261120.zip root@SERVER_IP:/www/wwwroot/bjdhanlakshmi/

# 3. Verify SHA256 checksum against release notes
sha256sum Dhanlakshmi_Mahaevents_Hostinger_Production_Release_20261120.zip

# 4. Extract archive in place (overwrites code and dist, preserves .env and uploads/)
unzip -o Dhanlakshmi_Mahaevents_Hostinger_Production_Release_20261120.zip

# 5. Verify critical files are present
ls -la dist/server.cjs dist/index.html public/assets/organizer-signature.jpeg ecosystem.config.cjs
```
*(Or import via phpMyAdmin).*

---

## 3. Environment Variables Status
## 4. Environment Variables Configuration

> **NO CHANGES TO EXISTING `.env` REQUIRED.**  
> All existing variables in your live server `.env` file remain fully functional.  
> **Important:** Do NOT delete or overwrite your live server `.env` file. This package strictly excludes `.env` to avoid credential leakage.
> [!IMPORTANT]
> **NO CHANGES TO EXISTING PRODUCTION `.env` ARE REQUIRED.**  
> The release ZIP deliberately omits `.env` to prevent credential exposure.  
> Your existing production `.env` is preserved in place.  
> If configuring a fresh server, copy `.env.example` to `.env` and fill in production database credentials, secrets, and API keys.

---

## 4. Future Organizer Signature Replacement Instructions (Zero-Code / Zero-Rebuild)
## 5. Install Production Dependencies

The organizer signature for **Mr. Uttam Sukhdev Bhagat** (Proprietor, Dhanlakshmi Mahaevents) is loaded dynamically from:
```text
public/assets/organizer-signature.jpeg
```bash
cd /www/wwwroot/bjdhanlakshmi

# Clean production dependency install
npm ci --omit=dev

# Verify React Router is at 7.18.5 with zero duplicate versions
npm ls react-router react-router-dom
```

Both the **Retailer Registration Agreement** (web view across Marathi, English, Hindi) and the **Downloaded 16-Clause English Agreement PDF** dynamically fetch and embed this exact asset at runtime.
---

### How to Replace the Signature in the Future:
1. Prepare the new authorized signature image as a standard JPEG file (recommended 1600 × 533 px, clean white background, genuine handwriting).
2. Save or upload the file directly on the production server to:
## 6. Database Migrations (Optional / Standalone)

> [!CAUTION]
> **Do NOT run SQL automatically.** Review this step carefully.  
> If the previous release (`20261117_FINAL`) was already deployed, **no new SQL migrations are required**.  
> If upgrading from an older version prior to Nov 17, 2026:

1. **Back up the database first:**
   ```bash
   /www/wwwroot/bjdhanlakshmi/public/assets/organizer-signature.jpeg
   mysqldump -u <db_user> -p <db_name> > /www/backups/db_backup_$(date +%Y%m%d_%H%M%S).sql
   ```
3. (Optional copy to dist):
2. **Review the idempotent update script:**
   `Dhanlakshmi_Production_Database_Update_20261117_FINAL.sql`
   - Adds `agreement_accepted_at` and `agreement_version` columns to `retailers`.
   - Sets up ZSM1 / ZSM2 threshold rules and independent prize accounting.
   - Non-destructive (does NOT drop tables or delete records).
3. **Apply only if needed:**
   ```bash
   cp /www/wwwroot/bjdhanlakshmi/public/assets/organizer-signature.jpeg /www/wwwroot/bjdhanlakshmi/dist/assets/organizer-signature.jpeg
   mysql -u <db_user> -p <db_name> < Dhanlakshmi_Production_Database_Update_20261117_FINAL.sql
   ```
4. **No source code modification is required.**
5. **No Vite rebuild is required.**
6. **No new ZIP release package is required.**
The server serves the image dynamically with `Cache-Control: no-cache`, and the PDF generator reads the active asset at generation time, so all new page views and downloads immediately use the updated signature.

---

## 5. Step-by-Step Server Deployment Instructions
## 7. Application Startup & Restart (Requires Operator Approval)

### Target Production Server Path:
The application runs under PM2 using `ecosystem.config.cjs` or direct entrypoint `dist/server.cjs`.

```bash
cd /www/wwwroot/bjdhanlakshmi
```

### Step 4.1: Take a Pre-Deployment Backup
```bash
cd /www/wwwroot
tar -czvf bjdhanlakshmi_backup_$(date +%Y%m%d_%H%M%S).tar.gz bjdhanlakshmi/dist bjdhanlakshmi/server.ts bjdhanlakshmi/package.json
cd /www/wwwroot/bjdhanlakshmi
# Restart PM2 process
pm2 reload ecosystem.config.cjs || pm2 restart bjdhanlakshmi

# If first time running with PM2:
# pm2 start ecosystem.config.cjs && pm2 save

# Verify PM2 status
pm2 status

# Inspect runtime logs (ensure 0 startup errors)
pm2 logs bjdhanlakshmi --lines 50 --nostream
```

### Step 4.2: Upload & Extract Release ZIP
1. Upload `B.J.Dhanlakshmi_Mahaevents_Full_Production_Release_20261104_FINAL.zip` to `/www/wwwroot/bjdhanlakshmi`.
2. Extract the archive in place:
---

## 8. Post-Deployment Verification Checklist

Perform these verification checks immediately after restart:

- [ ] **Public Health Check:** `curl -I https://bjdhanlakshmimahaevents.in/api/health` returns `200 OK`.
- [ ] **Public Website:** Open `https://bjdhanlakshmimahaevents.in` — homepage, hero banners, and prize details load properly.
- [ ] **Retailer Registration & Agreement:**
  - Visit `https://bjdhanlakshmimahaevents.in/register`.
  - Fill Step 1 and proceed to Step 2.
  - Verify agreement text is responsive without horizontal overflow.
  - Verify organizer signature image (`Mr. Uttam Sukhdev Bhagat`) renders in FIRST PARTY section.
  - Click "Download Agreement Copy" and verify the 4-page PDF contains all 16 clauses and genuine signatures on Page 1 and Page 4.
  - Verify agreement checkbox toggles registration submission button.
- [ ] **MANDATORY — Admin password hashing:** Run `scripts/hash-admin-passwords.cjs` (in the release ZIP) on production right after deploying, or all admins will be locked out. Steps: [docs/PRODUCTION_ROLLOUT.md](docs/PRODUCTION_ROLLOUT.md).
- [ ] **Admin Authentication:** Visit `/admin` — login functions and dashboard loads.
- [ ] **Live Screen Security:**
  - Visit `/live-screen` in incognito — verify unauthorized access is blocked / admin gate is enforced.
  - Log in to `/admin/live-screen` control room — test real-time Socket.IO and audio controls.
- [ ] **Lucky Draw Flow:** Test prize inventory and draw status endpoints.

---

## 9. Rollback Procedure

If any issue occurs during or after deployment:

```bash
cd /www/wwwroot/bjdhanlakshmi
unzip -o B.J.Dhanlakshmi_Mahaevents_Full_Production_Release_20261104_FINAL.zip
```
3. Verify critical files are present:
```bash
ls -la dist/server.cjs dist/index.html public/logo2.png
```
4. Remove the uploaded ZIP:
```bash
rm -f B.J.Dhanlakshmi_Mahaevents_Full_Production_Release_20261104_FINAL.zip
```

### Step 4.3: Import Database Update
```bash
mysql -u <db_user> -p <db_name> < B.J.Dhanlakshmi_Production_Database_Update_20261104_FINAL.sql
```
# 1. Stop PM2 process
pm2 stop bjdhanlakshmi

### Step 4.4: Install / Verify Production Dependencies
```bash
npm install --omit=dev
```
# 2. Restore previous application files from backup
cp -r /www/backups/bjdhanlakshmi_backup_TIMESTAMP/* /www/wwwroot/bjdhanlakshmi/

### Step 4.5: Restart Application
```bash
pm2 restart bjdhanlakshmi
```
*(Or if not previously registered: `pm2 start dist/server.cjs --name "bjdhanlakshmi" && pm2 save`)*
# 3. Restore database if it was modified
# mysql -u <db_user> -p <db_name> < /www/backups/db_backup_TIMESTAMP.sql

Verify running status:
```bash
pm2 status
pm2 logs bjdhanlakshmi --lines 50
# 4. Reinstall dependencies and restart
npm ci --omit=dev
pm2 start ecosystem.config.cjs || pm2 start dist/server.cjs --name bjdhanlakshmi

# 5. Check logs
pm2 logs bjdhanlakshmi --lines 50 --nostream
```
