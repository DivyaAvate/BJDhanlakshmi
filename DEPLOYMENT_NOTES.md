# Fresh Full Production Release Notes: BJ Dhanlakshmi Mahaevents

**Release Package:** `B.J.Dhanlakshmi_Mahaevents_Full_Production_Release_20261104_FINAL.zip`  
**Database Update Script:** `B.J.Dhanlakshmi_Production_Database_Update_20261104_FINAL.sql`  
**Release Date:** November 04, 2026 (Final)  
**Type:** Complete Fresh Production Release (Full Application Package)  
**Application:** B.J. Dhanlakshmi Mahaevents Management & Lucky Draw System  
**Stack:** React 19 + TypeScript + Vite (Frontend) | Node.js + Express + TypeScript (Backend) | MariaDB 11.8+ / MySQL 8.0+ (Database)

---

## 1. Summary of Features Included

This production release consolidates all recent advancements and fixes:

### A. Transparent Dhanlakshmi Logo in Coupon Emblem
- Replaced square beige background logo asset with high-resolution transparent background logo (`logo2.png` and `logo_dhanlakshmi_transparent.png`).
- Implemented SVG and PDFKit clipping paths ensuring perfectly circular boundaries without any square corner artifacts.
- Clean aesthetic rendering verified on high-DPI displays, mobile Chrome viewports, and exported PDFs.

### B. Cinematic Live Grand Prize Announcement Screen (`/live-screen`)
- Gold luxury festive stage atmosphere with subtle particle glow, diya lighting, and gold coin accents.
- Dhanlakshmi Mahaevents official logo prominently positioned.
- Integrated high-resolution prize showcase (image, title, tier, remaining count).
- Large animated `SpinWheel` component embedded directly on the live audience screen.
- Real-time Socket.IO synchronization with the admin draw console:
  - Spinning starts automatically upon admin initiation.
  - Smooth 25s deceleration curve matching backend selection.
  - Precision landing on the exact backend-selected prize segment index.
  - Grand winner reveal modal with gold confetti, winner name, loan number, and coupon ID.
- Responsive across 4K displays, projectors, widescreen monitors, tablets, and mobile devices.

### C. Dedicated Full-Screen Draw Control Room (`/admin/live-screen`)
- Immersive 100vh/100vw operator control room.
- Standard admin navigation and sidebar removed to dedicate the entire viewport to draw operations.
- "Execute Draw" from the Admin Dashboard opens this control room in a **new browser tab**, keeping the dashboard tab alive.
- Live wheel state synchronization, winner preview, and manual controls:
  - Start Draw button with single-click batch lock.
  - Prepare Next Prize button.
  - Fullscreen toggle, audio permission grant, and mute/unmute audio control.
  - Remaining prize counter and multi-winner progression.

### D. Official Coupon Redesign (QR Removal & Gold Circular Emblem)
- Completely removed the QR code, empty QR frame, "SCAN TO VERIFY COUPON" text, shield check icon, and associated separator lines.
- Replaced the verification area with the official Dhanlakshmi Mahaevents logo enclosed in a decorative gold circular emblem and uppercase caption: `"CELEBRATING YOUR GOOD FORTUNE"`.
- Applied consistently across:
  - React interactive coupon card (`OfficialCouponCard.tsx`)
  - Server-side PDF rendering (`couponPdfService.ts`)
  - Server-side PNG image rendering (`couponImageService.ts`)
  - Customer public link view (`/dl/:couponId`)
  - Print and export dialogs.

### E. Customer Messaging Verification (WhatsApp & SMS)
- **WhatsApp (`bjhandr` template):**
  - Sends 5 template parameters: Customer Name, Shop Name, Coupon Code, Draw Date, `/dl/:couponId` public URL.
- **SMS (MSGClub sender `DLMEVB` / Template `1177179195827408749`):**
  - Sends 5 template parameters with query link `/dl?c=:couponId`.
  - Audited against live delivery pipelines and dry-run tests.

### F. Independent Diamond Draw Inventory & ZSM Threshold Rules
- New `zsm_prize_inventory` table ensuring independent 117-prize allocations for ZSM1 (#472) and ZSM2 (#589) with 234 total available units.
- Independent prize deduction and atomic batch rollback.
- ZSM1 Final Threshold: 3,000 coupons / 201 gifts.
- ZSM2 (Diamond 1) Final Threshold: 2,000 coupons / 141 gifts.
- Shared intermediate thresholds: 250 (25 gifts), 500 (51 gifts), 1,000 (71 gifts).
- Master `prizes` table capacity updated to 235 units (234 available + 1 historical Thar drawn by Winner #5 `BR188183250`).

---

## 2. Database Update Status

A standalone, non-destructive, idempotent update script is provided:
`deployment/B.J.Dhanlakshmi_Production_Database_Update_20261104_FINAL.sql`

> [!NOTE]
> The database update is 100% idempotent and non-destructive. It preserves all existing customer records, retailer accounts, issued coupons, payments, and historical winners.

---

## 3. Hostinger Deployment Summary

1. Upload `B.J.Dhanlakshmi_Mahaevents_Full_Production_Release_20261104_FINAL.zip` to `/www/wwwroot/bjdhanlakshmi`.
2. Apply `B.J.Dhanlakshmi_Production_Database_Update_20261104_FINAL.sql` to your production MySQL database via phpMyAdmin or CLI.
3. Unzip the package:
   ```bash
   cd /www/wwwroot/bjdhanlakshmi
   unzip -o B.J.Dhanlakshmi_Mahaevents_Full_Production_Release_20261104_FINAL.zip
   ```
4. Verify dependencies and restart PM2:
   ```bash
   npm install --omit=dev
   pm2 restart bjdhanlakshmi
   ```
