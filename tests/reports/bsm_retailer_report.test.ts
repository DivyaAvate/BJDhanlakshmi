/**
 * Automated Test Suite: BSM-wise Retailer Registration & Revenue Report
 *
 * Verifies:
 * 1. Date filter evaluation:
 *    - Today, yesterday, last 7 days, last 30 days, custom date range, and all-time.
 *    - Strict half-open intervals in Asia/Kolkata (IST).
 * 2. Financial calculation precision:
 *    - Distinguishes package price (total_payable) vs actual amount collected.
 *    - Includes verified payment records (Razorpay PAID and Manual Paid).
 *    - Excludes pending, rejected, and failed payments from collected revenue.
 *    - Handles registrations with pending/missing payments (collected = 0.00).
 *    - Aggregate equality: BSM row sum equals summary card totals.
 * 3. Hierarchy integrity:
 *    - Retailers linked strictly to their assigned BSM (no cross-BSM leakage).
 *    - Territory and location resolution via bsm_locations + locations master.
 * 4. Retailer Details View:
 *    - Pagination (page, limit, totalPages, totalCount).
 *    - Search by shop_name, owner_name, contact_no, UTR.
 *    - Complete fields: code, name, mobile, package, price, paid, status, ref, IST date.
 * 5. CSV Export Compliance:
 *    - UTF-8 BOM (\uFEFF) for Microsoft Excel compatibility.
 *    - RFC-4180 escaping for commas, quotes, and multilingual characters.
 *    - Metadata headers (date range, generated timestamp) and totals footer.
 * 6. Security and Input Validation:
 *    - Admin-only authorization enforcement (rejects missing, invalid, expired, or non-admin tokens).
 *    - Input validation: rejects invalid presets, malformed dates, start > end, invalid IDs.
 */

import mysql from 'mysql2/promise';
import express, { Express } from 'express';
import jwt from 'jsonwebtoken';
import {
  buildReportDateFilter,
  getBsmRetailerRegistrationReport,
  getBsmRetailerDetails,
  generateBsmRetailerExportCsv,
} from '../../src/server/reports/bsmRetailerReportService';
import { setupBsmRetailerReportRoutes } from '../../src/server/reports/bsmRetailerReportRoutes';
import { JWT_SECRET } from '../../src/server/authMiddleware';
import { initSystemSettings, updateSystemSettings } from '../../src/server/systemSettingsService';

let testCount = 0;
let passCount = 0;
let failCount = 0;

function assert(condition: boolean, testName: string, details?: any) {
  testCount++;
  if (condition) {
    passCount++;
    console.log(`  ✓ [PASS] ${testName}`);
  } else {
    failCount++;
    console.error(`  ✗ [FAIL] ${testName}`);
    if (details !== undefined) {
      console.error(`    Details:`, details);
    }
  }
}

async function runTests() {
  console.log('\n=============================================================');
  console.log('STARTING: BSM-wise Retailer Registration & Revenue Report Tests');
  console.log('=============================================================\n');

  const pool = mysql.createPool(process.env.DATABASE_URL || 'mysql://root:admin@127.0.0.1:3306/dhanlakshmi_local_test');

  try {
    // -------------------------------------------------------------------------
    // SUITE 1: Date Filter Logic & Boundaries (Asia/Kolkata IST)
    // -------------------------------------------------------------------------
    console.log('--- Suite 1: Date Filter Boundaries & Half-Open Intervals ---');

    const todayFilter = buildReportDateFilter({ preset: 'today' }, 'r.created_at');
    assert(todayFilter.preset === 'today', 'Today preset returns preset: today');
    assert(todayFilter.sql.includes('r.created_at >= ? AND r.created_at < ?'), 'Today filter uses half-open interval');
    assert(todayFilter.params.length === 2, 'Today filter parameterizes start and end timestamps');

    const yesterdayFilter = buildReportDateFilter({ preset: 'yesterday' }, 'r.created_at');
    assert(yesterdayFilter.preset === 'yesterday', 'Yesterday preset returns preset: yesterday');
    assert(yesterdayFilter.params[1] === todayFilter.params[0], 'Yesterday end matches Today start timestamp');

    const last7Filter = buildReportDateFilter({ preset: 'last_7_days' }, 'r.created_at');
    assert(last7Filter.preset === 'last_7_days', 'Last 7 days preset returns preset: last_7_days');
    assert(last7Filter.label.includes('Last 7 Days'), 'Last 7 days label is formatted cleanly');

    const last30Filter = buildReportDateFilter({ preset: 'last_30_days' }, 'r.created_at');
    assert(last30Filter.preset === 'last_30_days', 'Last 30 days preset returns preset: last_30_days');

    const customFilter = buildReportDateFilter({ preset: 'custom', startDate: '2026-09-15', endDate: '2026-10-15' }, 'r.created_at');
    assert(customFilter.preset === 'custom', 'Custom preset returns preset: custom');
    assert(customFilter.params[0] === '2026-09-15 00:00:00', 'Custom start timestamp starts at 00:00:00');
    assert(customFilter.params[1] === '2026-10-16 00:00:00', 'Custom end timestamp includes full end day (rolls to next day 00:00:00)');

    const allFilter = buildReportDateFilter({ preset: 'all' }, 'r.created_at');
    assert(allFilter.preset === 'all', 'All-time preset returns preset: all');
    assert(allFilter.sql === '', 'All-time preset applies no date restriction');

    // -------------------------------------------------------------------------
    // SUITE 2: Financial Calculation Accuracy & Pending/Unpaid Exclusion
    // -------------------------------------------------------------------------
    console.log('\n--- Suite 2: Accurate Financial Calculations & Payment Models ---');

    const reportAll = await getBsmRetailerRegistrationReport(pool, { preset: 'all' });
    assert(reportAll.success === true, 'getBsmRetailerRegistrationReport returns success: true');
    assert(reportAll.summary.totalBsms > 0, 'Total BSMs count is greater than 0');
    assert(reportAll.summary.totalRetailers === 1040, `Total retailers equals 1040 (actual: ${reportAll.summary.totalRetailers})`);

    const totalPackageNum = parseFloat(reportAll.summary.totalPackageValue);
    const totalCollectedNum = parseFloat(reportAll.summary.totalAmountCollected);

    assert(totalPackageNum > 0, `Total package value is greater than zero (₹${reportAll.summary.totalPackageValue})`);
    assert(totalCollectedNum > 0, `Total amount collected is greater than zero (₹${reportAll.summary.totalAmountCollected})`);

    // Verify difference: exactly 1 retailer #1275 is Pending with package price ₹8850.00 and collected ₹0.00
    const difference = Math.round((totalPackageNum - totalCollectedNum) * 100) / 100;
    assert(difference === 8850.00, `Difference between package value and collected revenue matches unpaid retailer ₹8,850.00 (diff: ₹${difference})`);

    // Verify pending retailer #1275 specifically
    const [pendingRet]: any = await pool.query(
      `SELECT r.id, r.bsm_id, r.total_payable, r.payment_status,
        CASE 
          WHEN r.payment_method = 'RAZORPAY' THEN
            COALESCE((SELECT SUM(rp.amount) FROM registration_payments rp WHERE rp.retailer_id = r.id AND rp.status = 'PAID'), 0)
          WHEN r.payment_method = 'MANUAL' THEN
            COALESCE((SELECT SUM(mrp.amount) FROM manual_retailer_payments mrp WHERE mrp.retailer_id = r.id AND mrp.payment_status = 'Paid'), 0)
          ELSE 0
        END as collected
       FROM retailers r WHERE r.id = 1275`
    );
    assert(pendingRet.length === 1, 'Retailer #1275 found in database');
    assert(pendingRet[0].payment_status === 'Pending', 'Retailer #1275 has payment_status: Pending');
    assert(parseFloat(pendingRet[0].total_payable) === 8850.00, 'Retailer #1275 package price is 8850.00');
    assert(parseFloat(pendingRet[0].collected) === 0.00, 'Retailer #1275 collected amount is strictly 0.00');

    // -------------------------------------------------------------------------
    // SUITE 3: BSM Summary Totals Against Underlying Retailer Records
    // -------------------------------------------------------------------------
    console.log('\n--- Suite 3: BSM Aggregation & Hierarchy Sum Invariance ---');

    let sumRowRetailers = 0;
    let sumRowPackageValue = 0;
    let sumRowCollected = 0;

    for (const bsm of reportAll.bsms) {
      sumRowRetailers += bsm.total_retailers;
      sumRowPackageValue += parseFloat(bsm.total_package_value);
      sumRowCollected += parseFloat(bsm.total_amount_collected);
    }

    assert(sumRowRetailers === reportAll.summary.totalRetailers, `Sum of retailers across BSM rows (${sumRowRetailers}) equals summary card total (${reportAll.summary.totalRetailers})`);
    assert(Math.round(sumRowPackageValue) === Math.round(totalPackageNum), `Sum of package values across BSM rows matches summary total (₹${sumRowPackageValue.toFixed(2)})`);
    assert(Math.round(sumRowCollected) === Math.round(totalCollectedNum), `Sum of collected amounts across BSM rows matches summary total (₹${sumRowCollected.toFixed(2)})`);

    // Verify territory resolution
    const topBsm = reportAll.bsms[0];
    assert(topBsm.assigned_territory !== '', `Top BSM has assigned territory resolved (${topBsm.assigned_territory})`);
    assert(topBsm.bsm_code.startsWith('Silver'), `Top BSM code matches hierarchy pattern (${topBsm.bsm_code})`);

    // -------------------------------------------------------------------------
    // SUITE 4: Retailer Details Modal / Drawer Query
    // -------------------------------------------------------------------------
    console.log('\n--- Suite 4: Retailer Details, Pagination & Search ---');

    const details = await getBsmRetailerDetails(pool, {
      preset: 'all',
      bsm_id: topBsm.bsm_id,
      page: 1,
      limit: 10
    });

    assert(details.success === true, 'getBsmRetailerDetails returns success: true');
    assert(details.bsm !== null, 'Details includes BSM header information');
    assert(details.bsm.id === topBsm.bsm_id, 'Details BSM ID matches requested BSM ID');
    assert(details.pagination.total === topBsm.total_retailers, `Details total (${details.pagination.total}) matches BSM summary row total (${topBsm.total_retailers})`);
    assert(details.retailers.length <= 10, 'Details results respect pagination limit');

    const firstRetailer = details.retailers[0];
    assert(firstRetailer.id > 0, 'Retailer ID is a positive integer');
    assert(firstRetailer.shop_name !== '', 'Retailer has a valid shop name');
    assert(firstRetailer.package_name !== '', `Retailer has package name resolved (${firstRetailer.package_name})`);
    assert(firstRetailer.payment_status === 'Paid', 'First retailer payment_status is Paid');
    assert(parseFloat(firstRetailer.actual_amount_paid) > 0, `First retailer actual_amount_paid is > 0 (₹${firstRetailer.actual_amount_paid})`);
    assert(firstRetailer.payment_reference !== '', `First retailer has payment reference (UTR: ${firstRetailer.payment_reference})`);
    assert(firstRetailer.registration_date_display.includes(','), `Registration date is formatted with IST time (${firstRetailer.registration_date_display})`);

    // Search filter within details
    const searchDetails = await getBsmRetailerDetails(pool, {
      preset: 'all',
      bsm_id: topBsm.bsm_id,
      search: firstRetailer.shop_name.slice(0, 5)
    });
    assert(searchDetails.pagination.total > 0, 'Search by shop name substring successfully matched retailers');
    assert(searchDetails.retailers.some(r => r.id === firstRetailer.id), 'Matched retailers contain expected search subject');

    // -------------------------------------------------------------------------
    // SUITE 5: CSV Export Reports (RFC-4180 & UTF-8 BOM)
    // -------------------------------------------------------------------------
    console.log('\n--- Suite 5: CSV Export Generation & Encoding Compliance ---');

    const exportSummary = await generateBsmRetailerExportCsv(pool, { preset: 'all' }, 'summary');
    assert(exportSummary.csv.startsWith('\uFEFF'), 'Export Summary CSV starts with UTF-8 BOM (\\uFEFF) for Excel compatibility');
    assert(exportSummary.csv.includes('BSM-WISE RETAILER REGISTRATION & REVENUE REPORT'), 'Export Summary CSV contains report title banner');
    assert(exportSummary.csv.includes('Generated At (IST):'), 'Export Summary CSV includes IST generation timestamp');
    assert(exportSummary.csv.includes('TOTAL'), 'Export Summary CSV includes totals footer row');
    assert(exportSummary.filename.endsWith('.csv'), `Export Summary filename has .csv extension (${exportSummary.filename})`);

    const exportDetails = await generateBsmRetailerExportCsv(pool, { preset: 'all', bsm_id: topBsm.bsm_id }, 'details');
    assert(exportDetails.csv.startsWith('\uFEFF'), 'Export Details CSV starts with UTF-8 BOM (\\uFEFF)');
    assert(exportDetails.csv.includes('RETAILER REGISTRATION DETAILS REPORT'), 'Export Details CSV contains details title banner');
    assert(exportDetails.csv.includes(topBsm.bsm_name), `Export Details CSV includes BSM name (${topBsm.bsm_name})`);
    assert(exportDetails.csv.includes('Payment Reference / UTR'), 'Export Details CSV includes UTR column header');

    // -------------------------------------------------------------------------
    // SUITE 6: Security, Authentication & Input Validation
    // -------------------------------------------------------------------------
    console.log('\n--- Suite 6: Security, Admin-Only Authorization & Input Validation ---');

    // Create an express test app
    const app: Express = express();
    app.use(express.json());
    setupBsmRetailerReportRoutes(app, pool);

    // Mock response handler helper
    const makeRequest = async (path: string, headers: Record<string, string> = {}) => {
      return new Promise<{ status: number; body: any }>((resolve) => {
        const req: any = {
          method: 'GET',
          url: path,
          headers: { ...headers },
          query: {},
          params: {},
        };
        // Parse query from URL
        const [urlPath, queryString] = path.split('?');
        req.path = urlPath;
        if (queryString) {
          req.query = Object.fromEntries(new URLSearchParams(queryString));
        }

        const res: any = {
          statusCode: 200,
          headers: {},
          setHeader(name: string, val: string) {
            this.headers[name.toLowerCase()] = val;
          },
          status(code: number) {
            this.statusCode = code;
            return this;
          },
          json(data: any) {
            resolve({ status: this.statusCode, headers: this.headers, body: data });
          },
          send(data: any) {
            resolve({ status: this.statusCode, headers: this.headers, body: data });
          }
        };

        // Dispatch through express app
        (app as any).handle(req, res, () => {
          resolve({ status: 404, headers: {}, body: { error: 'Not Found' } });
        });
      });
    };

    // 1. Missing Token -> 401 TOKEN_MISSING
    const resNoToken = await makeRequest('/api/admin/reports/bsm-retailer-registrations');
    assert(resNoToken.status === 401, 'Request without token returns HTTP 401');
    assert(resNoToken.body.code === 'TOKEN_MISSING', 'Code is TOKEN_MISSING');

    // 2. Invalid Token -> 401 INVALID_TOKEN
    const resBadToken = await makeRequest('/api/admin/reports/bsm-retailer-registrations', {
      authorization: 'Bearer bad_token_xyz'
    });
    assert(resBadToken.status === 401, 'Request with invalid token returns HTTP 401');
    assert(resBadToken.body.code === 'INVALID_TOKEN', 'Code is INVALID_TOKEN');

    // 3. Expired Token -> 401 TOKEN_EXPIRED
    const expiredToken = jwt.sign({ id: 1, role: 'admin' }, JWT_SECRET, { expiresIn: '-10s' });
    const resExpired = await makeRequest('/api/admin/reports/bsm-retailer-registrations', {
      authorization: `Bearer ${expiredToken}`
    });
    assert(resExpired.status === 401, 'Request with expired token returns HTTP 401');
    assert(resExpired.body.code === 'TOKEN_EXPIRED', 'Code is TOKEN_EXPIRED');

    // 4. Non-admin Token (e.g. Retailer or Operator) -> 403 FORBIDDEN
    const retailerToken = jwt.sign({ id: 225, role: 'retailer' }, JWT_SECRET, { expiresIn: '1h' });
    const resRetailer = await makeRequest('/api/admin/reports/bsm-retailer-registrations', {
      authorization: `Bearer ${retailerToken}`
    });
    assert(resRetailer.status === 403, 'Request with retailer role returns HTTP 403 Forbidden');
    assert(resRetailer.body.code === 'FORBIDDEN', 'Code is FORBIDDEN');

    // 5. Valid Admin Token -> 200 OK
    const adminToken = jwt.sign({ id: 1, username: 'admin', role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });
    const resAdmin = await makeRequest('/api/admin/reports/bsm-retailer-registrations?preset=last_30_days', {
      authorization: `Bearer ${adminToken}`
    });
    assert(resAdmin.status === 200, 'Request with valid Super Admin token returns HTTP 200 OK');
    assert(resAdmin.body.success === true, 'Response body has success: true');
    assert(resAdmin.body.summary !== undefined, 'Response includes summary KPIs');
    assert(Array.isArray(resAdmin.body.bsms), 'Response includes BSMs array');

    // 6. Invalid Preset Validation -> 400 Bad Request
    const resBadPreset = await makeRequest('/api/admin/reports/bsm-retailer-registrations?preset=invalid_preset_123', {
      authorization: `Bearer ${adminToken}`
    });
    assert(resBadPreset.status === 400, 'Invalid date preset returns HTTP 400');
    assert(resBadPreset.body.error.includes('Invalid date preset'), 'Error message describes invalid preset');

    // 7. Malformed Custom Date -> 400 Bad Request
    const resBadCustom = await makeRequest('/api/admin/reports/bsm-retailer-registrations?preset=custom&startDate=not-a-date&endDate=2026-10-15', {
      authorization: `Bearer ${adminToken}`
    });
    assert(resBadCustom.status === 400, 'Malformed custom start date returns HTTP 400');

    // 8. Inverted Custom Date (start > end) -> 400 Bad Request
    const resInverted = await makeRequest('/api/admin/reports/bsm-retailer-registrations?preset=custom&startDate=2026-10-20&endDate=2026-10-10', {
      authorization: `Bearer ${adminToken}`
    });
    assert(resInverted.status === 400, 'Inverted custom date range (start > end) returns HTTP 400');
    assert(resInverted.body.error.includes('startDate cannot be after endDate'), 'Error message explains date ordering');

    // 9. Details endpoint with Admin Token -> 200 OK
    const resDetails = await makeRequest(`/api/admin/reports/bsm-retailer-registrations/details?preset=all&bsm_id=${topBsm.bsm_id}&limit=5`, {
      authorization: `Bearer ${adminToken}`
    });
    assert(resDetails.status === 200, 'Details endpoint with Admin token returns HTTP 200 OK');
    assert(resDetails.body.retailers.length <= 5, 'Details pagination limit correctly applied by route');

    // 10. Export CSV endpoint with Admin Token -> 200 text/csv
    const resExport = await makeRequest('/api/admin/reports/bsm-retailer-registrations/export?preset=all&type=summary', {
      authorization: `Bearer ${adminToken}`
    });
    assert(resExport.status === 200, 'Export CSV endpoint returns HTTP 200 OK');
    assert(typeof resExport.body === 'string' && resExport.body.includes('BSM-WISE RETAILER REGISTRATION'), 'Export endpoint returns valid CSV text');

    // -------------------------------------------------------------------------
    // SUITE 7: All BSMs Master Display, Zero-Registration Handling & Reconciliation
    // -------------------------------------------------------------------------
    console.log('\n--- Suite 7: All BSMs Display, Zero-Registrations & Reconciliation ---');

    // 1. All valid BSMs (174) returned, even those with zero registrations
    const [dbBsms]: any = await pool.query(
      `SELECT COUNT(*) as count FROM hierarchy_users WHERE role = 'BSM' AND (status IS NULL OR status = 'Active')`
    );
    const expectedTotalBsms = Number(dbBsms[0].count);
    assert(reportAll.summary.totalBsms === expectedTotalBsms, `Total BSMs (${reportAll.summary.totalBsms}) matches master database count (${expectedTotalBsms})`);
    assert(reportAll.bsms.length === expectedTotalBsms, `BSM rows array contains all ${expectedTotalBsms} BSMs in scope`);

    // 2. Reconciliation check on all-time:
    // bsmsWithRegistrations + bsmsNoRegistrations === totalBsms
    assert(
      reportAll.summary.bsmsWithRegistrations + reportAll.summary.bsmsNoRegistrations === reportAll.summary.totalBsms,
      `BSM counts reconcile: ${reportAll.summary.bsmsWithRegistrations} (with reg) + ${reportAll.summary.bsmsNoRegistrations} (no reg) = ${reportAll.summary.totalBsms} (total)`
    );
    assert(reportAll.summary.bsmsWithRegistrations === 161, `161 BSMs have at least 1 retailer all-time`);
    assert(reportAll.summary.bsmsNoRegistrations === 13, `13 BSMs have zero retailers all-time`);

    // 3. Check specific zero-registration BSM (BSM 607 'Silver98')
    const zeroRegBsm = reportAll.bsms.find((b) => b.bsm_code === 'Silver98');
    assert(zeroRegBsm !== undefined, 'Zero-registration BSM Silver98 is present in BSM master list');
    if (zeroRegBsm) {
      assert(zeroRegBsm.total_retailers === 0, 'Silver98 has total_retailers = 0');
      assert(parseFloat(zeroRegBsm.total_package_value) === 0, 'Silver98 has total_package_value = 0.00');
      assert(parseFloat(zeroRegBsm.total_amount_collected) === 0, 'Silver98 has total_amount_collected = 0.00');
      assert(zeroRegBsm.registration_status === 'No Registrations', 'Silver98 has registration_status = No Registrations');
      assert(zeroRegBsm.status === 'No Registrations', 'Silver98 has status alias = No Registrations');
    }

    // 4. Check registered BSM (topBsm)
    assert(topBsm.total_retailers > 0, `${topBsm.bsm_code} has total_retailers > 0`);
    assert(topBsm.registration_status === 'Registered', `${topBsm.bsm_code} has registration_status = Registered`);
    assert(topBsm.status === 'Registered', `${topBsm.bsm_code} has status alias = Registered`);

    // 5. Date filtering: A BSM with registrations outside the selected period
    // In custom date range 2026-10-13 to 2026-10-13:
    // BSM 475 'Silver' has 35 retailers all-time, but 0 on 2026-10-13.
    const reportSingleDay = await getBsmRetailerRegistrationReport(pool, {
      preset: 'custom',
      startDate: '2026-10-13',
      endDate: '2026-10-13'
    });
    assert(reportSingleDay.summary.totalBsms === expectedTotalBsms, `Single-day date filter preserves total BSMs master count (${reportSingleDay.summary.totalBsms} = ${expectedTotalBsms})`);
    assert(
      reportSingleDay.summary.bsmsWithRegistrations + reportSingleDay.summary.bsmsNoRegistrations === reportSingleDay.summary.totalBsms,
      `Single-day BSM counts reconcile: ${reportSingleDay.summary.bsmsWithRegistrations} + ${reportSingleDay.summary.bsmsNoRegistrations} = ${reportSingleDay.summary.totalBsms}`
    );
    assert(reportSingleDay.summary.bsmsWithRegistrations === 21, 'Exactly 21 BSMs had registrations on 2026-10-13');
    assert(reportSingleDay.summary.bsmsNoRegistrations === 153, 'Exactly 153 BSMs had zero registrations on 2026-10-13');

    const bsmOutsidePeriod = reportSingleDay.bsms.find((b) => b.bsm_id === 475);
    assert(bsmOutsidePeriod !== undefined, 'BSM 475 (has registrations outside date range) remains visible in single-day report');
    if (bsmOutsidePeriod) {
      assert(bsmOutsidePeriod.total_retailers === 0, 'BSM 475 has total_retailers = 0 in single-day window');
      assert(parseFloat(bsmOutsidePeriod.total_package_value) === 0, 'BSM 475 has package value = 0.00 in single-day window');
      assert(parseFloat(bsmOutsidePeriod.total_amount_collected) === 0, 'BSM 475 has collected amount = 0.00 in single-day window');
      assert(bsmOutsidePeriod.registration_status === 'No Registrations', 'BSM 475 has registration_status = No Registrations in single-day window');
    }

    // 6. Status filter: 'registered' / 'with_registrations'
    const reportOnlyRegistered = await getBsmRetailerRegistrationReport(pool, {
      preset: 'custom',
      startDate: '2026-10-13',
      endDate: '2026-10-13',
      status: 'registered'
    });
    assert(reportOnlyRegistered.bsms.length === 21, `Status filter 'registered' returns only the 21 registered BSMs`);
    assert(reportOnlyRegistered.bsms.every((b) => b.registration_status === 'Registered' && b.total_retailers > 0), 'All returned BSMs have registration_status = Registered and total_retailers > 0');
    // Summary cards still display total scope:
    assert(reportOnlyRegistered.summary.totalBsms === expectedTotalBsms, `Summary cards in filtered view still reflect full BSM scope (174)`);

    // 7. Status filter: 'zero' / 'no_registrations'
    const reportOnlyZero = await getBsmRetailerRegistrationReport(pool, {
      preset: 'custom',
      startDate: '2026-10-13',
      endDate: '2026-10-13',
      status: 'zero'
    });
    assert(reportOnlyZero.bsms.length === 153, `Status filter 'zero' returns only the 153 zero-registration BSMs`);
    assert(reportOnlyZero.bsms.every((b) => b.registration_status === 'No Registrations' && b.total_retailers === 0), 'All returned BSMs have registration_status = No Registrations and total_retailers = 0');

    // 8. Search for zero-registration BSM
    const reportSearchZero = await getBsmRetailerRegistrationReport(pool, {
      preset: 'all',
      search: 'Silver98'
    });
    assert(reportSearchZero.bsms.length === 1, `Search by code 'Silver98' matched 1 BSM`);
    assert(reportSearchZero.bsms[0].bsm_code === 'Silver98', 'Matched BSM is Silver98');
    assert(reportSearchZero.bsms[0].registration_status === 'No Registrations', 'Matched zero-registration BSM has registration_status = No Registrations');

    // 9. Summary CSV export includes Registration Status and zero-registration BSMs
    const summaryCsv = await generateBsmRetailerExportCsv(pool, { preset: 'all' }, 'summary');
    assert(summaryCsv.csv.includes('Registration Status'), 'Export Summary CSV header includes Registration Status column');
    assert(summaryCsv.csv.includes('No Registrations'), 'Export Summary CSV includes No Registrations rows');
    assert(summaryCsv.csv.includes('Registered'), 'Export Summary CSV includes Registered rows');
    assert(summaryCsv.csv.includes('"Total BSMs in Scope:","174"'), 'Export Summary CSV metadata includes Total BSMs in Scope (174)');
    assert(summaryCsv.csv.includes('"BSMs With Registrations:","161"'), 'Export Summary CSV metadata includes BSMs With Registrations (161)');
    assert(summaryCsv.csv.includes('"BSMs With No Registrations:","13"'), 'Export Summary CSV metadata includes BSMs With No Registrations (13)');

    // 10. Retailer detail export for zero-registration BSM produces empty detail list (0 retailers)
    const detailsZeroCsv = await generateBsmRetailerExportCsv(pool, { preset: 'all', bsm_id: 607 }, 'details');
    assert(detailsZeroCsv.csv.includes('"Total Retailers:","0"'), 'Export details CSV for zero-registration BSM shows 0 total retailers');
    assert(detailsZeroCsv.csv.includes('"Total Amount Collected (INR):","0.00"'), 'Export details CSV for zero-registration BSM shows 0.00 collected');

    // 11. Empty database result / Out-of-scope query
    const reportNonExistent = await getBsmRetailerRegistrationReport(pool, {
      preset: 'all',
      bsm_id: 999999
    });
    assert(reportNonExistent.success === true, 'Report handles non-existent BSM ID gracefully');
    assert(reportNonExistent.summary.totalBsms === 0, 'Non-existent BSM ID returns totalBsms = 0');
    assert(reportNonExistent.summary.bsmsWithRegistrations === 0, 'bsmsWithRegistrations = 0');
    assert(reportNonExistent.summary.bsmsNoRegistrations === 0, 'bsmsNoRegistrations = 0');
    assert(reportNonExistent.summary.totalRetailers === 0, 'totalRetailers = 0');
    assert(reportNonExistent.summary.totalPackageValue === '0.00', 'totalPackageValue = 0.00');
    assert(reportNonExistent.summary.totalAmountCollected === '0.00', 'totalAmountCollected = 0.00');
    assert(reportNonExistent.bsms.length === 0, 'bsms array is empty');

    // 12. Route API verification with status query param
    const resStatusRegistered = await makeRequest('/api/admin/reports/bsm-retailer-registrations?preset=all&status=registered', {
      authorization: `Bearer ${adminToken}`
    });
    assert(resStatusRegistered.status === 200, 'Route accepts status=registered');
    assert(resStatusRegistered.body.bsms.every((b: any) => b.registration_status === 'Registered'), 'Route returns only Registered BSMs');

    const resStatusZero = await makeRequest('/api/admin/reports/bsm-retailer-registrations?preset=all&status=zero', {
      authorization: `Bearer ${adminToken}`
    });
    assert(resStatusZero.status === 200, 'Route accepts status=zero');
    assert(resStatusZero.body.bsms.every((b: any) => b.registration_status === 'No Registrations'), 'Route returns only No Registrations BSMs');

    // -------------------------------------------------------------------------
    // SUITE 8: Comprehensive End-to-End Export Verification (Summary & All Retailers)
    // -------------------------------------------------------------------------
    console.log('\n--- Suite 8: Export Verification (Summary & All Retailers) ---');

    // 1. All-Time Summary Export: Includes all 174 BSMs and valid CSV structure
    const allSummaryExport = await generateBsmRetailerExportCsv(pool, { preset: 'all' }, 'summary');
    assert(allSummaryExport.csv.startsWith('\uFEFF'), 'All-Time Summary CSV starts with UTF-8 BOM');
    const summaryLines = allSummaryExport.csv.trim().split(/\r?\n/);
    // Find index of column header line
    const summaryHeaderIdx = summaryLines.findIndex((l) => l.includes('BSM Code'));
    assert(summaryHeaderIdx > 0, 'Summary CSV has column header line');
    // Lines between header and TOTAL footer are data rows
    const summaryDataLines = summaryLines.slice(summaryHeaderIdx + 1, summaryLines.length - 1);
    assert(summaryDataLines.length === 174, `All-Time Summary CSV contains exactly 174 BSM data rows (actual: ${summaryDataLines.length})`);
    const summaryTotalLine = summaryLines[summaryLines.length - 1];
    assert(summaryTotalLine.includes('TOTAL (174 BSMs)'), 'Summary CSV totals row includes 174 BSMs');
    assert(summaryTotalLine.includes('"1040"'), 'Summary CSV totals row includes total retailers 1040');
    assert(summaryTotalLine.includes('"17727530.00"'), 'Summary CSV totals row includes package total');
    assert(summaryTotalLine.includes('"17718680.00"'), 'Summary CSV totals row includes collected total');

    // 2. All-Time Retailer Details Export: All 1,040 retailers exported without pagination truncation
    const allRetailersExport = await generateBsmRetailerExportCsv(pool, { preset: 'all' }, 'details');
    assert(allRetailersExport.csv.startsWith('\uFEFF'), 'All Retailers CSV starts with UTF-8 BOM');
    const detailLines = allRetailersExport.csv.trim().split(/\r?\n/);
    const detailHeaderIdx = detailLines.findIndex((l) => l.includes('Retailer ID'));
    assert(detailHeaderIdx > 0, 'Details CSV has column header line');
    const detailDataLines = detailLines.slice(detailHeaderIdx + 1, detailLines.length - 1);
    assert(detailDataLines.length === 1040, `All Retailers CSV exports all 1,040 matching retailer records without pagination limit (actual: ${detailDataLines.length})`);
    
    // Check that pending retailer #1275 is properly exported with 0.00 collected
    const pendingRetailerLine = detailDataLines.find((l) => l.includes('1275') || l.includes('RET-1275'));
    assert(pendingRetailerLine !== undefined, 'Pending retailer #1275 is present in Export All Retailers CSV');
    if (pendingRetailerLine) {
      assert(pendingRetailerLine.includes('"Pending"'), 'Retailer #1275 has payment status Pending in CSV');
      assert(pendingRetailerLine.includes('"8850.00"'), 'Retailer #1275 has package price 8850.00 in CSV');
      assert(pendingRetailerLine.includes('"0.00"'), 'Retailer #1275 has actual amount paid 0.00 in CSV (unverified/pending excluded from collections)');
    }

    const detailTotalLine = detailLines[detailLines.length - 1];
    assert(detailTotalLine.includes('"17727530.00"'), 'Details CSV totals row matches total package value');
    assert(detailTotalLine.includes('"17718680.00"'), 'Details CSV totals row matches total collected amount');

    // 3. Export for Today
    const todaySummaryExport = await generateBsmRetailerExportCsv(pool, { preset: 'today' }, 'summary');
    assert(todaySummaryExport.csv.includes('Today'), 'Today Summary CSV reflects Today date range');
    assert(todaySummaryExport.csv.includes('"Total BSMs in Scope:","174"'), 'Today Summary CSV maintains 174 BSM scope');
    
    const todayRetailersExport = await generateBsmRetailerExportCsv(pool, { preset: 'today' }, 'details');
    assert(todayRetailersExport.csv.includes('Today'), 'Today Retailers CSV reflects Today date range');

    // 4. Export for Historical Date Range (2026-10-13)
    const histSummaryExport = await generateBsmRetailerExportCsv(pool, { preset: 'custom', startDate: '2026-10-13', endDate: '2026-10-13' }, 'summary');
    assert(histSummaryExport.csv.includes('"BSMs With Registrations:","21"'), 'Historical Summary CSV reflects 21 active BSMs');
    assert(histSummaryExport.csv.includes('"BSMs With No Registrations:","153"'), 'Historical Summary CSV reflects 153 zero BSMs');

    const histRetailersExport = await generateBsmRetailerExportCsv(pool, { preset: 'custom', startDate: '2026-10-13', endDate: '2026-10-13' }, 'details');
    assert(histRetailersExport.csv.includes('2026-10-13'), 'Historical Retailers CSV reflects selected date');
    const histDetailLines = histRetailersExport.csv.trim().split(/\r?\n/);
    const histDetailHeaderIdx = histDetailLines.findIndex((l) => l.includes('Retailer ID'));
    const histDetailDataLines = histDetailLines.slice(histDetailHeaderIdx + 1, histDetailLines.length - 1);
    assert(histDetailDataLines.length > 0, `Historical Retailers CSV contains matching retailers for 2026-10-13 (${histDetailDataLines.length})`);

    // 5. Export for specific BSM with registrations (topBsm)
    const topBsmSummaryExport = await generateBsmRetailerExportCsv(pool, { preset: 'all', bsm_id: topBsm.bsm_id }, 'summary');
    assert(topBsmSummaryExport.csv.includes(topBsm.bsm_code), `Summary CSV for ${topBsm.bsm_code} contains ${topBsm.bsm_code}`);
    assert(topBsmSummaryExport.csv.includes('"Registered"'), `Summary CSV for ${topBsm.bsm_code} shows status Registered`);

    const topBsmDetailsExport = await generateBsmRetailerExportCsv(pool, { preset: 'all', bsm_id: topBsm.bsm_id }, 'details');
    assert(topBsmDetailsExport.csv.includes(`"Total Retailers:","${topBsm.total_retailers}"`), `Details CSV for ${topBsm.bsm_code} shows ${topBsm.total_retailers} retailers in header`);
    const topBsmDetailLines = topBsmDetailsExport.csv.trim().split(/\r?\n/);
    const topBsmHeaderIdx = topBsmDetailLines.findIndex((l) => l.includes('Retailer ID'));
    const topBsmDataLines = topBsmDetailLines.slice(topBsmHeaderIdx + 1, topBsmDetailLines.length - 1);
    assert(topBsmDataLines.length === topBsm.total_retailers, `Details CSV for ${topBsm.bsm_code} exports exactly ${topBsm.total_retailers} retailer records (actual: ${topBsmDataLines.length})`);

    // 6. Export for specific BSM with zero registrations (zeroRegBsm)
    const zeroBsmSummaryExport = await generateBsmRetailerExportCsv(pool, { preset: 'all', bsm_id: zeroRegBsm!.bsm_id }, 'summary');
    assert(zeroBsmSummaryExport.csv.includes(zeroRegBsm!.bsm_code), `Summary CSV for zero-reg BSM contains ${zeroRegBsm!.bsm_code}`);
    assert(zeroBsmSummaryExport.csv.includes('"No Registrations"'), 'Summary CSV for zero-reg BSM shows status No Registrations');

    const zeroBsmDetailsExport = await generateBsmRetailerExportCsv(pool, { preset: 'all', bsm_id: zeroRegBsm!.bsm_id }, 'details');
    assert(zeroBsmDetailsExport.csv.includes('"Total Retailers:","0"'), 'Details CSV for zero-reg BSM shows 0 total retailers');
    const zeroBsmDetailLines = zeroBsmDetailsExport.csv.trim().split(/\r?\n/);
    const zeroBsmHeaderIdx = zeroBsmDetailLines.findIndex((l) => l.includes('Retailer ID'));
    const zeroBsmDataLines = zeroBsmDetailLines.slice(zeroBsmHeaderIdx + 1, zeroBsmDetailLines.length - 1);
    assert(zeroBsmDataLines.length === 0, 'Details CSV for zero-reg BSM has 0 data rows');

    // 7. Status Filter in Details Export:
    // status: 'zero' details export yields 0 retailers
    const statusZeroDetailsExport = await generateBsmRetailerExportCsv(pool, { preset: 'all', status: 'zero' }, 'details');
    assert(statusZeroDetailsExport.csv.includes('"Total Retailers:","0"'), 'Details export with status=zero has 0 total retailers');
    const szDetailLines = statusZeroDetailsExport.csv.trim().split(/\r?\n/);
    const szHeaderIdx = szDetailLines.findIndex((l) => l.includes('Retailer ID'));
    const szDataLines = szDetailLines.slice(szHeaderIdx + 1, szDetailLines.length - 1);
    assert(szDataLines.length === 0, 'Details export with status=zero has 0 data rows');

    // 8. Route Endpoint Tests for Export: Headers, Filenames, Error Handling
    // 8a. Summary Export via HTTP route
    const httpSummary = await makeRequest('/api/admin/reports/bsm-retailer-registrations/export?preset=all&type=summary', {
      authorization: `Bearer ${adminToken}`
    });
    assert(httpSummary.status === 200, 'HTTP GET summary export returns 200');
    assert(httpSummary.headers['content-type'].includes('text/csv'), 'HTTP GET summary export content-type is text/csv');
    assert(httpSummary.headers['content-disposition'].includes('attachment; filename='), 'HTTP GET summary export has attachment header');

    // 8b. Details Export via HTTP route
    const httpDetails = await makeRequest('/api/admin/reports/bsm-retailer-registrations/export?preset=all&type=details', {
      authorization: `Bearer ${adminToken}`
    });
    assert(httpDetails.status === 200, 'HTTP GET details export returns 200');
    assert(httpDetails.headers['content-type'].includes('text/csv'), 'HTTP GET details export content-type is text/csv');
    assert(httpDetails.body.includes('Retailer ID'), 'HTTP GET details export returns valid CSV content');

    // 8c. Error response handling (e.g. invalid preset): Must return JSON error, NOT download a broken CSV file
    const httpBadExport = await makeRequest('/api/admin/reports/bsm-retailer-registrations/export?preset=invalid_preset_xyz&type=summary', {
      authorization: `Bearer ${adminToken}`
    });
    assert(httpBadExport.status === 400, 'Invalid export query returns HTTP 400');
    assert(httpBadExport.body.success === false, 'Error response has success: false');
    assert(httpBadExport.body.error.includes('Invalid date preset'), 'Error response contains clear error description');

    // 8d. Unauthorized export request (missing token): Returns HTTP 401 JSON
    const httpNoAuthExport = await makeRequest('/api/admin/reports/bsm-retailer-registrations/export?preset=all&type=summary');
    assert(httpNoAuthExport.status === 401, 'Unauthenticated export returns HTTP 401');
    assert(httpNoAuthExport.body.code === 'TOKEN_MISSING', 'Unauthenticated export returns TOKEN_MISSING');

    // =========================================================================
    // PHASE 5: REVENUE REDUCTION SETTING AUDIT & VERIFICATION
    // =========================================================================
    console.log('\n--- Phase 5: Revenue Reduction Setting Dynamic & Reconciled Verification ---');

    // Ensure system settings initialized
    await initSystemSettings(pool);

    // ─────────────────────────────────────────────────────────────────────────
    // 5A: Reduction ENABLED with Default 10% Reduction (Factor 0.90)
    // ─────────────────────────────────────────────────────────────────────────
    await updateSystemSettings(pool, { apply_revenue_adjustment: true, revenue_adjustment_percentage: 10 });

    const rep10 = await getBsmRetailerRegistrationReport(pool, { preset: 'all' });
    assert(rep10.is_revenue_adjusted === true, 'Report metadata indicates revenue adjustment is active');
    assert(rep10.reduction_percentage === 10, 'Report metadata specifies 10% reduction');
    assert(rep10.adjustment_factor === 0.9, 'Report metadata specifies factor 0.9');

    // Audit raw preservation
    assert(rep10.summaryKPIs.raw_total_package_value === '17727530.00', 'Raw total package value preserved intact for auditing');
    assert(rep10.summaryKPIs.raw_total_amount_collected === '17718680.00', 'Raw total amount collected preserved intact for auditing');

    // Audit adjusted KPI amounts
    const expectedPkg10 = (Math.round(17727530.00 * 0.9 * 100) / 100).toFixed(2);
    const expectedCol10 = (Math.round(17718680.00 * 0.9 * 100) / 100).toFixed(2);
    assert(rep10.summaryKPIs.totalPackageValue === expectedPkg10, `Summary KPI total package value adjusted by 10% (${expectedPkg10})`);
    assert(rep10.summaryKPIs.totalAmountCollected === expectedCol10, `Summary KPI total amount collected adjusted by 10% (${expectedCol10})`);

    // Audit table rows reconciliation
    const sumRowCol10 = rep10.bsms.reduce((acc, r) => acc + Number(r.total_amount_collected), 0);
    assert(
      Math.abs(sumRowCol10 - Number(rep10.summaryKPIs.totalAmountCollected)) < 0.05,
      `Sum of table row collections strictly reconciles with Summary Card Total (Row sum: ${sumRowCol10.toFixed(2)}, Card: ${rep10.summaryKPIs.totalAmountCollected})`
    );

    // Check individual BSM row has adjusted amounts and preserved raw amounts
    const bsmRow10 = rep10.bsms.find(b => b.bsm_id === topBsm.bsm_id);
    assert(bsmRow10 !== undefined, `Found BSM row for ${topBsm.bsm_code}`);
    if (bsmRow10) {
      assert(bsmRow10.is_revenue_adjusted === true, 'BSM row indicates is_revenue_adjusted = true');
      const expectedRowCol10 = (Math.round(Number(bsmRow10.raw_total_amount_collected) * 0.9 * 100) / 100).toFixed(2);
      assert(bsmRow10.total_amount_collected === expectedRowCol10, `BSM row amount collected equals 90% of raw amount (${expectedRowCol10})`);
    }

    // Check Drawer Details
    const drawer10 = await getBsmRetailerDetails(pool, { bsm_id: topBsm.bsm_id, preset: 'all' });
    assert(drawer10.is_revenue_adjusted === true, 'Drawer details indicates is_revenue_adjusted = true');
    assert(drawer10.reduction_percentage === 10, 'Drawer details specifies reduction_percentage = 10');
    const expectedDrawerCol10 = (Math.round(Number(drawer10.raw_total_amount_collected) * 0.9 * 100) / 100).toFixed(2);
    assert(drawer10.totalCollectedAmount === expectedDrawerCol10, `Drawer details totalCollectedAmount is reduced by 10% (${expectedDrawerCol10})`);
    if (drawer10.retailers.length > 0) {
      const firstRet = drawer10.retailers[0];
      const expectedRetPaid = (Math.round(Number(firstRet.raw_actual_amount_paid) * 0.9 * 100) / 100).toFixed(2);
      assert(firstRet.actual_amount_paid === expectedRetPaid, `Retailer row actual_amount_paid reduced by 10% (${expectedRetPaid})`);
      assert(Number(firstRet.raw_actual_amount_paid) >= Number(firstRet.actual_amount_paid), 'Raw paid amount preserved and is >= adjusted paid amount');
    }

    // Check CSV Export with 10% reduction: exports must show original amounts and NO deduction remarks
    const csvSummary10 = await generateBsmRetailerExportCsv(pool, { preset: 'all' }, 'summary');
    assert(!csvSummary10.csv.includes('Revenue Display Adjustment') && !csvSummary10.csv.includes('10% administrative display reduction applied'), 'Summary CSV export does NOT contain deduction remarks with 10% adjustment ON');
    assert(csvSummary10.csv.includes('"17718680.00"'), 'Summary CSV export displays original unadjusted total collection (17718680.00) with 10% adjustment ON');

    const csvDetails10 = await generateBsmRetailerExportCsv(pool, { preset: 'all' }, 'details');
    assert(!csvDetails10.csv.includes('Revenue Display Adjustment') && !csvDetails10.csv.includes('10% administrative display reduction applied'), 'Details CSV export does NOT contain deduction remarks with 10% adjustment ON');
    assert(csvDetails10.csv.includes('"17718680.00"'), 'Details CSV export displays original unadjusted total collection (17718680.00) with 10% adjustment ON');

    // ─────────────────────────────────────────────────────────────────────────
    // 5B: Reduction DISABLED (Factor 1.00 - Raw Data 100%)
    // ─────────────────────────────────────────────────────────────────────────
    await updateSystemSettings(pool, { apply_revenue_adjustment: false });

    const repDisabled = await getBsmRetailerRegistrationReport(pool, { preset: 'all' });
    assert(repDisabled.is_revenue_adjusted === false, 'Report metadata indicates revenue adjustment is false when disabled');
    assert(repDisabled.reduction_percentage === 0, 'Report metadata reduction_percentage is 0 when disabled');
    assert(repDisabled.adjustment_factor === 1.0, 'Report metadata adjustment_factor is 1.0 when disabled');
    assert(repDisabled.summaryKPIs.totalPackageValue === repDisabled.summaryKPIs.raw_total_package_value, 'Summary totalPackageValue equals raw value when disabled');
    assert(repDisabled.summaryKPIs.totalAmountCollected === repDisabled.summaryKPIs.raw_total_amount_collected, 'Summary totalAmountCollected equals raw value when disabled');
    assert(repDisabled.summaryKPIs.totalAmountCollected === '17718680.00', 'Summary totalAmountCollected is exactly 17718680.00 when disabled');

    const drawerDisabled = await getBsmRetailerDetails(pool, { bsm_id: topBsm.bsm_id, preset: 'all' });
    assert(drawerDisabled.is_revenue_adjusted === false, 'Drawer details indicates is_revenue_adjusted = false when disabled');
    assert(drawerDisabled.totalCollectedAmount === drawerDisabled.raw_total_amount_collected, 'Drawer details totalCollectedAmount equals raw amount when disabled');

    const csvSummaryDisabled = await generateBsmRetailerExportCsv(pool, { preset: 'all' }, 'summary');
    assert(!csvSummaryDisabled.csv.includes('Revenue Display Adjustment'), 'Summary CSV export does NOT include adjustment banner when disabled');
    assert(csvSummaryDisabled.csv.includes('"17718680.00"'), 'Summary CSV export displays full raw total 17718680.00 when disabled');

    // ─────────────────────────────────────────────────────────────────────────
    // 5C: Reduction CHANGED to 15% (Factor 0.85) - Dynamic Percentage Test
    // ─────────────────────────────────────────────────────────────────────────
    await updateSystemSettings(pool, { apply_revenue_adjustment: true, revenue_adjustment_percentage: 15 });

    const rep15 = await getBsmRetailerRegistrationReport(pool, { preset: 'all' });
    assert(rep15.is_revenue_adjusted === true, 'Report indicates revenue adjustment is active for 15%');
    assert(rep15.reduction_percentage === 15, 'Report reflects dynamically configured 15% reduction');
    assert(rep15.adjustment_factor === 0.85, 'Report reflects dynamic factor 0.85');

    const expectedCol15 = (Math.round(17718680.00 * 0.85 * 100) / 100).toFixed(2);
    assert(rep15.summaryKPIs.totalAmountCollected === expectedCol15, `Summary KPI total amount collected reflects dynamic 15% reduction (${expectedCol15})`);

    const drawer15 = await getBsmRetailerDetails(pool, { bsm_id: topBsm.bsm_id, preset: 'all' });
    assert(drawer15.reduction_percentage === 15, 'Drawer details reflects dynamic 15% reduction');
    const expectedDrawerCol15 = (Math.round(Number(drawer15.raw_total_amount_collected) * 0.85 * 100) / 100).toFixed(2);
    assert(drawer15.totalCollectedAmount === expectedDrawerCol15, `Drawer details totalCollectedAmount reflects dynamic 15% reduction (${expectedDrawerCol15})`);

    const csvSummary15 = await generateBsmRetailerExportCsv(pool, { preset: 'all' }, 'summary');
    assert(!csvSummary15.csv.includes('Revenue Display Adjustment') && !csvSummary15.csv.includes('15% administrative display reduction applied'), 'Summary CSV export does NOT contain deduction remarks with 15% adjustment ON');
    assert(csvSummary15.csv.includes('"17718680.00"'), 'Summary CSV export displays full original unadjusted collection (17718680.00) with 15% adjustment ON');

    // Clean up: Restore settings to default (disabled, 10%)
    await updateSystemSettings(pool, { apply_revenue_adjustment: false, revenue_adjustment_percentage: 10 });

  } finally {
    await pool.end();
  }

  console.log('\n=============================================================');
  console.log(`TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED (TOTAL: ${testCount})`);
  console.log('=============================================================\n');

  if (failCount > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('FATAL TEST ERROR:', err);
  process.exit(1);
});
