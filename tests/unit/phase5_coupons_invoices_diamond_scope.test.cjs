const http = require('http');
const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const BASE_URL = process.env.BASE_URL || 'http://localhost:5002';
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';
const dbUrl = (process.env.DATABASE_URL || "mysql://root:password@127.0.0.1:3306/newdhanlakshmi_db").replace('@localhost:', '@127.0.0.1:');

const adminToken = jwt.sign({ id: 1, username: 'admin', role: 'admin' }, JWT_SECRET, { expiresIn: '8h' });
const nonAdminToken = jwt.sign({ id: 472, username: 'zsm_operator', role: 'ZSM' }, JWT_SECRET, { expiresIn: '8h' });

function request(path, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const reqOptions = {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    };

    const req = http.request(url, reqOptions, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch (e) {
          json = data;
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: json
        });
      });
    });

    req.on('error', reject);
    if (options.body) {
      req.write(typeof options.body === 'string' ? options.body : JSON.stringify(options.body));
    }
    req.end();
  });
}

async function runTests() {
  console.log("========================================================================");
  console.log(" PHASE 5: GLOBAL DIAMOND SCOPE COUPONS & INVOICES VERIFICATION");
  console.log("========================================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✅ [PASS] ${message}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${message}`);
      failed++;
    }
  }

  const pool = mysql.createPool(dbUrl);

  try {
    // ----------------------------------------------------
    // Baseline Row Counts Check (Ensure no accidental DB mutations)
    // ----------------------------------------------------
    const [[initialCouponsCount]] = await pool.query("SELECT COUNT(*) as cnt FROM coupons");
    const [[initialInvoicesCount]] = await pool.query("SELECT COUNT(*) as cnt FROM invoices WHERE invoice_no NOT LIKE 'INV-CUST-%'");
    const [[initialManualPurchasesCount]] = await pool.query("SELECT COUNT(*) as cnt FROM coupon_purchases WHERE payment_method = 'MANUAL'");

    console.log(`Baseline Database State:`);
    console.log(`  - Total coupons: ${initialCouponsCount.cnt}`);
    console.log(`  - Total admin invoices (non-cust): ${initialInvoicesCount.cnt}`);
    console.log(`  - Total manual coupon purchases: ${initialManualPurchasesCount.cnt}\n`);

    // ----------------------------------------------------
    // Suite 1: Dynamic Discovery of Active Diamonds
    // ----------------------------------------------------
    console.log("--- 1. Dynamic Discovery of Active Diamonds ---");
    const zsmListRes = await request('/api/admin/hierarchy/users?role=ZSM&status=Active', {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });

    assert(zsmListRes.statusCode === 200, "Hierarchy users API returned 200 OK");
    const discoveredDiamonds = zsmListRes.data?.users || [];
    assert(discoveredDiamonds.length >= 3, `Discovered ${discoveredDiamonds.length} active Diamonds dynamically from database`);

    const primaryDiamond = discoveredDiamonds.find(d => Number(d.id) === 472);
    const secondaryDiamond = discoveredDiamonds.find(d => Number(d.id) !== 472);

    assert(Boolean(primaryDiamond), `Found Primary Diamond ID 472 (${primaryDiamond?.name})`);
    assert(Boolean(secondaryDiamond), `Found Secondary Diamond ID ${secondaryDiamond?.id} (${secondaryDiamond?.name})`);

    // ----------------------------------------------------
    // Suite 2: Global Scope (ALL Diamonds) Baseline Verification
    // ----------------------------------------------------
    console.log("\n--- 2. Global Scope (ALL Diamonds) Baseline Verification ---");

    // 2a. Coupons Inventory (/api/coupons)
    const allCouponsRes = await request('/api/coupons?page=1&limit=25', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': 'ALL'
      }
    });
    assert(allCouponsRes.statusCode === 200, "ALL Scope: /api/coupons returned 200 OK");
    const allCouponsTotal = allCouponsRes.data?.pagination?.total;
    assert(allCouponsTotal === initialCouponsCount.cnt, `ALL Scope: Total Coupons matches DB (${allCouponsTotal} === ${initialCouponsCount.cnt})`);
    assert(allCouponsRes.data?.stats?.totalCoupons === initialCouponsCount.cnt, `ALL Scope: Stats totalCoupons matches DB`);
    assert(Array.isArray(allCouponsRes.data?.territoryStats?.locations), "ALL Scope: Returns authoritative territory stats");

    // 2b. Coupon Distribution - Level 1 Locations
    const allDistLocationsRes = await request('/api/admin/coupons/distribution/locations', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': 'ALL'
      }
    });
    assert(allDistLocationsRes.statusCode === 200, "ALL Scope: /api/admin/coupons/distribution/locations returned 200 OK");
    assert(allDistLocationsRes.data?.summary?.total_coupons === initialCouponsCount.cnt, `ALL Scope: Distribution summary total matches DB (${allDistLocationsRes.data?.summary?.total_coupons})`);
    assert(Array.isArray(allDistLocationsRes.data?.locations) && allDistLocationsRes.data?.locations.length > 0, "ALL Scope: Returns locations array");

    // 2c. Coupon Distribution - Level 2 Retailers (using first location)
    const firstLocId = allDistLocationsRes.data?.locations?.[0]?.location_id;
    let validRetailerId = null;
    if (firstLocId) {
      const allDistRetailersRes = await request(`/api/admin/coupons/distribution/retailers?location_id=${firstLocId}`, {
        headers: {
          'Authorization': `Bearer ${adminToken}`,
          'X-Diamond-Scope': 'ALL'
        }
      });
      assert(allDistRetailersRes.statusCode === 200, `ALL Scope: Distribution retailers for location ${firstLocId} returned 200 OK`);
      assert(Array.isArray(allDistRetailersRes.data?.retailers), "ALL Scope: Returns retailers array");
      validRetailerId = allDistRetailersRes.data?.retailers?.[0]?.retailer_id;
    }

    // 2d. Invoices (/api/invoices)
    const allInvoicesRes = await request('/api/invoices?page=1&limit=25', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': 'ALL'
      }
    });
    assert(allInvoicesRes.statusCode === 200, "ALL Scope: /api/invoices returned 200 OK");
    const allInvoicesTotal = allInvoicesRes.data?.pagination?.total;
    assert(allInvoicesTotal === initialInvoicesCount.cnt, `ALL Scope: Total Invoices === ${initialInvoicesCount.cnt} (actual: ${allInvoicesTotal})`);
    const [[valid472Inv]] = await pool.query("SELECT i.id FROM invoices i JOIN retailers r ON i.retailer_id = r.id JOIN hierarchy_users bsm ON r.bsm_id = bsm.id WHERE bsm.path LIKE '/472/%' LIMIT 1");
    const validInvoiceId = valid472Inv?.id || allInvoicesRes.data?.invoices?.[0]?.id;
    assert(Boolean(validInvoiceId), `Dynamically discovered valid invoice ID: ${validInvoiceId}`);

    // 2e. Admin Invoices (/api/admin/invoices)
    const allAdminInvoicesRes = await request('/api/admin/invoices', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': 'ALL'
      }
    });
    assert(allAdminInvoicesRes.statusCode === 200, "ALL Scope: /api/admin/invoices returned 200 OK");
    const adminInvoicesList = Array.isArray(allAdminInvoicesRes.data) ? allAdminInvoicesRes.data : (allAdminInvoicesRes.data?.invoices || []);
    assert(adminInvoicesList.length === initialInvoicesCount.cnt, `ALL Scope: /api/admin/invoices returned ${initialInvoicesCount.cnt} invoices`);

    // 2f. Manual Coupon Purchases Summary & List
    const allManualSummaryRes = await request('/api/admin/coupon-purchases/manual-summary', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': 'ALL'
      }
    });
    assert(allManualSummaryRes.statusCode === 200, "ALL Scope: Manual coupon purchases summary returned 200 OK");
    assert(typeof allManualSummaryRes.data?.summary?.pendingCount === 'number', "ALL Scope: Summary pendingCount is numeric");

    const allManualListRes = await request('/api/admin/coupon-purchases/manual?page=1&limit=25', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': 'ALL'
      }
    });
    assert(allManualListRes.statusCode === 200, "ALL Scope: Manual coupon purchases list returned 200 OK");
    assert(allManualListRes.data?.pagination?.total === initialManualPurchasesCount.cnt, `ALL Scope: Manual coupon purchases total === ${initialManualPurchasesCount.cnt} (actual: ${allManualListRes.data?.pagination?.total})`);
    const validPurchaseId = allManualListRes.data?.requests?.[0]?.id;
    assert(Boolean(validPurchaseId), `Dynamically discovered valid manual purchase ID: ${validPurchaseId}`);

    // ----------------------------------------------------
    // Suite 3: Scoped to Primary Diamond (ID 472)
    // ----------------------------------------------------
    console.log(`\n--- 3. Scoped to Primary Diamond (ID 472: ${primaryDiamond?.name}) ---`);

    // 3a. Coupons Inventory scoped to 472
    const d472CouponsRes = await request('/api/coupons?page=1&limit=25', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '472'
      }
    });
    assert(d472CouponsRes.statusCode === 200, "Diamond 472: /api/coupons returned 200 OK");
    assert(d472CouponsRes.data?.pagination?.total === 450, `Diamond 472: Total Coupons === 450`);
    assert(d472CouponsRes.data?.stats?.totalCoupons === 450, `Diamond 472: Stats totalCoupons === 450`);

    // 3b. Distribution Locations scoped to 472
    const d472DistLocationsRes = await request('/api/admin/coupons/distribution/locations', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '472'
      }
    });
    assert(d472DistLocationsRes.statusCode === 200, "Diamond 472: Distribution locations returned 200 OK");
    assert(d472DistLocationsRes.data?.summary?.total_coupons === 450, `Diamond 472: Distribution summary total === 450`);

    // 3c. Invoices scoped to 472
    const d472InvoicesRes = await request('/api/invoices?page=1&limit=25', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '472'
      }
    });
    assert(d472InvoicesRes.statusCode === 200, "Diamond 472: /api/invoices returned 200 OK");
    assert(d472InvoicesRes.data?.pagination?.total === 387, `Diamond 472: Invoices total === 387`);

    // 3d. Manual purchases scoped to 472
    const d472ManualRes = await request('/api/admin/coupon-purchases/manual', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '472'
      }
    });
    assert(d472ManualRes.statusCode === 200, "Diamond 472: Manual coupon purchases returned 200 OK");
    assert(d472ManualRes.data?.pagination?.total === initialManualPurchasesCount.cnt, `Diamond 472: Manual purchases total === ${initialManualPurchasesCount.cnt}`);

    // 3e. Single Invoice Access inside scope (Invoice belongs to 472)
    const d472SingleInvoiceRes = await request(`/api/admin/invoices/${validInvoiceId}`, {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '472'
      }
    });
    assert(d472SingleInvoiceRes.statusCode === 200, `Diamond 472: Authorized single invoice #${validInvoiceId} fetch returned 200 OK`);

    // ----------------------------------------------------
    // Suite 4: Scoped to Secondary Diamond (e.g. ID 619 - Empty Hierarchy)
    // ----------------------------------------------------
    const secId = String(secondaryDiamond?.id || 619);
    console.log(`\n--- 4. Scoped to Secondary Diamond (ID ${secId}: ${secondaryDiamond?.name}) ---`);

    // 4a. Coupons Inventory scoped to secondary Diamond
    const dSecCouponsRes = await request('/api/coupons?page=1&limit=25', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': secId
      }
    });
    assert(dSecCouponsRes.statusCode === 200, `Diamond ${secId}: /api/coupons returned 200 OK`);
    assert(dSecCouponsRes.data?.pagination?.total === 0, `Diamond ${secId}: Total Coupons is strictly 0 (actual: ${dSecCouponsRes.data?.pagination?.total})`);
    assert(dSecCouponsRes.data?.stats?.totalCoupons === 0, `Diamond ${secId}: Stats totalCoupons is strictly 0`);
    assert(dSecCouponsRes.data?.coupons?.length === 0, `Diamond ${secId}: Coupons array is empty`);

    // 4b. Distribution Locations scoped to secondary Diamond
    const dSecDistLocationsRes = await request('/api/admin/coupons/distribution/locations', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': secId
      }
    });
    assert(dSecDistLocationsRes.statusCode === 200, `Diamond ${secId}: Distribution locations returned 200 OK`);
    assert(dSecDistLocationsRes.data?.summary?.total_coupons === 0, `Diamond ${secId}: Distribution total coupons is strictly 0`);

    // 4c. Invoices scoped to secondary Diamond
    const dSecInvoicesRes = await request('/api/invoices?page=1&limit=25', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': secId
      }
    });
    assert(dSecInvoicesRes.statusCode === 200, `Diamond ${secId}: /api/invoices returned 200 OK`);
    assert(dSecInvoicesRes.data?.pagination?.total === 0, `Diamond ${secId}: Invoices total is strictly 0 (actual: ${dSecInvoicesRes.data?.pagination?.total})`);
    assert(dSecInvoicesRes.data?.invoices?.length === 0, `Diamond ${secId}: Invoices list is empty`);

    // 4d. Admin Invoices scoped to secondary Diamond
    const dSecAdminInvoicesRes = await request('/api/admin/invoices', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': secId
      }
    });
    assert(dSecAdminInvoicesRes.statusCode === 200, `Diamond ${secId}: /api/admin/invoices returned 200 OK`);
    const secAdminInvoicesList = Array.isArray(dSecAdminInvoicesRes.data) ? dSecAdminInvoicesRes.data : (dSecAdminInvoicesRes.data?.invoices || []);
    assert(secAdminInvoicesList.length === 0, `Diamond ${secId}: Admin invoices array is empty (actual: ${secAdminInvoicesList.length})`);

    // 4e. Manual purchases scoped to secondary Diamond
    const dSecManualRes = await request('/api/admin/coupon-purchases/manual', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': secId
      }
    });
    assert(dSecManualRes.statusCode === 200, `Diamond ${secId}: Manual purchases returned 200 OK`);
    assert(dSecManualRes.data?.pagination?.total === 0, `Diamond ${secId}: Manual purchases total is strictly 0`);

    // 4f. Manual summary scoped to secondary Diamond
    const dSecManualSummaryRes = await request('/api/admin/coupon-purchases/manual-summary', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': secId
      }
    });
    assert(dSecManualSummaryRes.statusCode === 200, `Diamond ${secId}: Manual summary returned 200 OK`);
    assert(Number(dSecManualSummaryRes.data?.summary?.pendingCount || 0) === 0, `Diamond ${secId}: Manual pending count is strictly 0`);

    // ----------------------------------------------------
    // Suite 5: IDOR & Cross-Diamond Boundary Protection
    // ----------------------------------------------------
    console.log("\n--- 5. IDOR & Cross-Diamond Boundary Protection ---");

    // 5a. Attempt to access invoice (belongs to Diamond 472) while scoped to Diamond 619
    const idorInvoiceRes = await request(`/api/admin/invoices/${validInvoiceId}`, {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': secId
      }
    });
    assert(idorInvoiceRes.statusCode === 403, `IDOR Protection: Accessing invoice ${validInvoiceId} with X-Diamond-Scope: ${secId} blocked with 403 Forbidden (got ${idorInvoiceRes.statusCode})`);

    // 5b. Attempt to download single invoice PDF while scoped to Diamond 619
    const idorInvoicePdfRes = await request(`/api/admin/invoices/${validInvoiceId}/pdf`, {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': secId
      }
    });
    assert(idorInvoicePdfRes.statusCode === 403, `IDOR Protection: Downloading invoice ${validInvoiceId} PDF with X-Diamond-Scope: ${secId} blocked with 403 Forbidden (got ${idorInvoicePdfRes.statusCode})`);

    // 5c. Attempt to access coupon purchase while scoped to Diamond 619
    const idorPurchaseRes = await request(`/api/admin/coupon-purchases/${validPurchaseId}`, {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': secId
      }
    });
    assert(idorPurchaseRes.statusCode === 403, `IDOR Protection: Accessing coupon purchase ${validPurchaseId} with X-Diamond-Scope: ${secId} blocked with 403 Forbidden (got ${idorPurchaseRes.statusCode})`);

    // 5d. Attempt to generate coupons for a Diamond 472 retailer while scoped to Diamond 619
    const targetRetailerId = validRetailerId || 225;
    const idorGenRes = await request('/api/admin/coupons/generate', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': secId
      },
      body: { retailer_id: targetRetailerId, qty: 10 }
    });
    assert(idorGenRes.statusCode === 403, `IDOR Protection: Bulk coupon generation for cross-diamond retailer #${targetRetailerId} blocked with 403 Forbidden (got ${idorGenRes.statusCode})`);

    // ----------------------------------------------------
    // Suite 6: Filtering, Searching & Pagination within Active Scope
    // ----------------------------------------------------
    console.log("\n--- 6. Filtering, Searching & Pagination within Active Scope ---");

    // 6a. Search within Diamond 472 coupons
    const searchCouponsRes = await request('/api/coupons?search=DM&page=1&limit=10', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '472'
      }
    });
    assert(searchCouponsRes.statusCode === 200, "Search coupons in Diamond 472 returned 200 OK");
    assert(searchCouponsRes.data?.coupons?.length === 10, "Pagination limit 10 strictly respected");

    // 6b. Search within Diamond 472 invoices
    const searchInvoicesRes = await request('/api/invoices?search=INV&page=1&limit=10', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '472'
      }
    });
    assert(searchInvoicesRes.statusCode === 200, "Search invoices in Diamond 472 returned 200 OK");
    assert(searchInvoicesRes.data?.invoices?.length <= 10, "Pagination limit respected for invoices");

    // 6c. Filter invoices by payment mode
    const manualInvoicesRes = await request('/api/invoices?payment_mode=manual&page=1&limit=10', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '472'
      }
    });
    assert(manualInvoicesRes.statusCode === 200, "Filter invoices by payment_mode=manual returned 200 OK");

    // ----------------------------------------------------
    // Suite 7: Invalid Scope Values & Authorization Boundaries
    // ----------------------------------------------------
    console.log("\n--- 7. Invalid Scope Values & Authorization Boundaries ---");

    // 7a. Non-existent Diamond ID (999999)
    const nonExistentRes = await request('/api/invoices', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': '999999'
      }
    });
    assert(nonExistentRes.statusCode === 404, `Non-existent Diamond ID returns 404 Not Found (got ${nonExistentRes.statusCode})`);

    // 7b. Malformed Diamond ID (alphabetic)
    const malformedRes = await request('/api/invoices', {
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'X-Diamond-Scope': 'malformed_xyz'
      }
    });
    assert(malformedRes.statusCode === 400, `Malformed Diamond ID returns 400 Bad Request (got ${malformedRes.statusCode})`);

    // 7c. Non-admin user trying to set Diamond scope
    const nonAdminScopeRes = await request('/api/admin/invoices', {
      headers: {
        'Authorization': `Bearer ${nonAdminToken}`,
        'X-Diamond-Scope': '472'
      }
    });
    assert(nonAdminScopeRes.statusCode === 403, `Non-admin user cannot query /api/admin/invoices (got 403 Forbidden)`);

    // 7d. Unauthenticated access
    const unauthRes = await request('/api/admin/invoices');
    assert(unauthRes.statusCode === 401, `Unauthenticated access to /api/admin/invoices returns 401 Unauthorized (got ${unauthRes.statusCode})`);

    // ----------------------------------------------------
    // Suite 8: Zero Database Mutation Verification
    // ----------------------------------------------------
    console.log("\n--- 8. Zero Database Mutation Verification ---");
    const [[finalCouponsCount]] = await pool.query("SELECT COUNT(*) as cnt FROM coupons");
    const [[finalInvoicesCount]] = await pool.query("SELECT COUNT(*) as cnt FROM invoices WHERE invoice_no NOT LIKE 'INV-CUST-%'");
    const [[finalManualPurchasesCount]] = await pool.query("SELECT COUNT(*) as cnt FROM coupon_purchases WHERE payment_method = 'MANUAL'");

    assert(finalCouponsCount.cnt === initialCouponsCount.cnt, `Coupons row count unchanged (${finalCouponsCount.cnt} === ${initialCouponsCount.cnt})`);
    assert(finalInvoicesCount.cnt === initialInvoicesCount.cnt, `Invoices row count unchanged (${finalInvoicesCount.cnt} === ${initialInvoicesCount.cnt})`);
    assert(finalManualPurchasesCount.cnt === initialManualPurchasesCount.cnt, `Manual coupon purchases row count unchanged (${finalManualPurchasesCount.cnt} === ${initialManualPurchasesCount.cnt})`);

  } catch (error) {
    console.error("Test execution failed with error:", error);
    failed++;
  } finally {
    await pool.end();
  }

  console.log("\n========================================================================");
  console.log(` PHASE 5 VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log("========================================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
