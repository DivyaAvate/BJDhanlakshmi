import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const dbUrl = process.env.DATABASE_URL || "mysql://root:admin@localhost:3306/latest_dhanalkshmi_db";
const API_BASE = 'http://localhost:5002';
const resellerEnabled = process.env.RESELLER_FEATURE_ENABLED === 'true';

async function runSmokeTests() {
  console.log('========================================================');
  console.log('DHANLAKSHMI MAHAEVENTS — APPLICATION SMOKE TESTS (PHASE H2)');
  console.log('========================================================\n');

  const pool = mysql.createPool(dbUrl);

  try {
    // Fetch test credentials
    const [admins] = await pool.query('SELECT mobile, pin FROM admins LIMIT 1');
    const adminCred = admins[0] || { mobile: '9999999999', pin: '1234' };

    const [retailers] = await pool.query("SELECT contact_no, pin, retailer_ref_id FROM retailers WHERE role = 'Retailer' LIMIT 1");
    const retailerCred = retailers[0];

    const [resellers] = await pool.query("SELECT contact_no, pin, retailer_ref_id FROM retailers WHERE role = 'Reseller' LIMIT 1");
    const resellerCred = resellers[0];

    console.log('Active test accounts discovered:');
    console.log(`  Admin Mobile: ${adminCred.mobile}`);
    console.log(`  Retailer Mobile: ${retailerCred?.contact_no || 'None'}, Ref: ${retailerCred?.retailer_ref_id}`);
    console.log(`  Reseller Mobile: ${resellerCred?.contact_no || 'None'}, Ref: ${resellerCred?.retailer_ref_id}\n`);

    const results = [];

    // 1. Admin Login Smoke Test
    try {
      const res = await fetch(`${API_BASE}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: adminCred.mobile, pin: adminCred.pin })
      });
      const data = await res.json();
      const pass = res.status === 200 && data.token;
      results.push({ test: '1. Admin Login API (/api/admin/login)', status: pass ? 'PASS' : 'FAIL', details: `Status ${res.status}, Token received: ${!!data.token}` });
    } catch (e) {
      results.push({ test: '1. Admin Login API (/api/admin/login)', status: 'FAIL', details: e.message });
    }

    // 2. Retailer Login Smoke Test
    try {
      if (retailerCred) {
        const res = await fetch(`${API_BASE}/api/retailer/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mobile: retailerCred.contact_no, pin: retailerCred.pin })
        });
        const data = await res.json();
        const pass = res.status === 200 && (data.retailer || data.user || data.id);
        results.push({ test: '2. Retailer Login API (/api/retailer/login)', status: pass ? 'PASS' : 'FAIL', details: `Status ${res.status}` });
      } else {
        results.push({ test: '2. Retailer Login API', status: 'SKIPPED', details: 'No active retailer found' });
      }
    } catch (e) {
      results.push({ test: '2. Retailer Login API', status: 'FAIL', details: e.message });
    }

    // 3. Reseller Login Smoke Test
    try {
      if (resellerCred) {
        const res = await fetch(`${API_BASE}/api/retailer/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mobile: resellerCred.contact_no, pin: resellerCred.pin })
        });
        const data = await res.json();
        const pass = resellerEnabled
          ? (res.status === 200 && (data.retailer || data.user || data.id))
          : (res.status === 403 && data.message?.includes('Reseller functionality is currently disabled'));
        results.push({ test: '3. Reseller Login API (/api/retailer/login)', status: pass ? 'PASS' : 'FAIL', details: `Status ${res.status}${!resellerEnabled ? ' (Disabled as expected)' : ''}` });
      } else {
        results.push({ test: '3. Reseller Login API', status: 'SKIPPED', details: 'No active reseller found' });
      }
    } catch (e) {
      results.push({ test: '3. Reseller Login API', status: 'FAIL', details: e.message });
    }

    // 4. Retailer Registration Validation Smoke Test (Testing Duplicate Mobile Rejection)
    try {
      const res = await fetch(`${API_BASE}/api/retailer/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contact_no: retailerCred?.contact_no || '9000000001' })
      });
      const data = await res.json();
      const pass = res.status === 400 && data.message?.includes('already registered');
      results.push({ test: '4. Retailer Registration API (/api/retailer/register)', status: pass ? 'PASS' : 'FAIL', details: `Status ${res.status}, Response: "${data.message}"` });
    } catch (e) {
      results.push({ test: '4. Retailer Registration API', status: 'FAIL', details: e.message });
    }

    // 5. Admin Customers Listing Smoke Test
    try {
      const res = await fetch(`${API_BASE}/api/admin/customers`);
      const data = await res.json();
      const pass = res.status === 200 && Array.isArray(data);
      results.push({ test: '5. Customer Listing API (/api/admin/customers)', status: pass ? 'PASS' : 'FAIL', details: `Status ${res.status}, Customers returned: ${Array.isArray(data) ? data.length : 'none'}` });
    } catch (e) {
      results.push({ test: '5. Customer Listing API', status: 'FAIL', details: e.message });
    }

    // 6. Coupon Listing Smoke Test
    try {
      const res = await fetch(`${API_BASE}/api/coupons`);
      const data = await res.json();
      const pass = res.status === 200 && Array.isArray(data);
      results.push({ test: '6. Coupon Listing API (/api/coupons)', status: pass ? 'PASS' : 'FAIL', details: `Status ${res.status}, Coupons returned: ${Array.isArray(data) ? data.length : 'none'}` });
    } catch (e) {
      results.push({ test: '6. Coupon Listing API', status: 'FAIL', details: e.message });
    }

    // 7. Admin Dashboard Stats Smoke Test
    try {
      const res = await fetch(`${API_BASE}/api/admin/dashboard-stats`);
      const data = await res.json();
      const pass = res.status === 200 && data !== null;
      results.push({ test: '7. Admin Dashboard Stats (/api/admin/dashboard-stats)', status: pass ? 'PASS' : 'FAIL', details: `Status ${res.status}` });
    } catch (e) {
      results.push({ test: '7. Admin Dashboard Stats', status: 'FAIL', details: e.message });
    }

    // 8. Reseller Network API Smoke Test
    try {
      const refId = resellerCred?.retailer_ref_id || 'DM643';
      const res = await fetch(`${API_BASE}/api/reseller/network/${refId}`);
      const data = await res.json();
      const pass = resellerEnabled
        ? (res.status === 200)
        : (res.status === 403 && data.message?.includes('Reseller functionality is currently disabled'));
      results.push({ test: `8. Reseller Network API (/api/reseller/network/${refId})`, status: pass ? 'PASS' : 'FAIL', details: `Status ${res.status}${!resellerEnabled ? ' (Disabled as expected)' : ''}` });
    } catch (e) {
      results.push({ test: '8. Reseller Network API', status: 'FAIL', details: e.message });
    }

    // 9. Draw Status API Smoke Test
    try {
      const res = await fetch(`${API_BASE}/api/draw/status`);
      const data = await res.json();
      const pass = res.status === 200;
      results.push({ test: '9. Draw Status API (/api/draw/status)', status: pass ? 'PASS' : 'FAIL', details: `Status ${res.status}, Draw active: ${data.isExecuting}` });
    } catch (e) {
      results.push({ test: '9. Draw Status API', status: 'FAIL', details: e.message });
    }

    console.log('RESULTS SUMMARY:');
    console.log('--------------------------------------------------------');
    let allPassed = true;
    results.forEach(r => {
      console.log(`[${r.status}] ${r.test}`);
      console.log(`      Details: ${r.details}`);
      if (r.status === 'FAIL') allPassed = false;
    });
    console.log('--------------------------------------------------------');
    console.log(`OVERALL SMOKE TEST RESULT: ${allPassed ? 'ALL TESTS PASSED' : 'SOME TESTS FAILED'}`);

    return allPassed;
  } finally {
    await pool.end();
  }
}

runSmokeTests().catch(err => {
  console.error('Smoke tests error:', err);
  process.exit(1);
});
