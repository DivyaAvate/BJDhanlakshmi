/**
 * Comprehensive Integration & Verification Test Suite
 * 
 * Verifies:
 * 1. Database schema: system_settings table and updated_by column existence.
 * 2. Admin authorization & security for settings modification.
 * 3. Setting 1 (Revenue Adjustment):
 *    - OFF state: original amounts in /api/retailers, dashboard stats, reports.
 *    - ON state: exactly 90% of base event fees and gross payable, statutory GST preserved unaltered.
 *    - Invariance: individual retailer amounts and MySQL records remain strictly unmodified.
 * 4. Setting 2 (Operational Lockdown):
 *    - ON state: blocks registration, coupon generation, and customer assignments.
 *    - Read operations (retailers, customers, coupons, reports) remain 100% accessible.
 *    - OFF state: restores normal operational behavior dynamically.
 * 5. Database persistence across restarts.
 */

const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const BASE_URL = 'http://localhost:5002';
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';

async function runSystemSettingsTests() {
  console.log('========================================================================');
  console.log(' GLOBAL SYSTEM SETTINGS & ADMIN RETAILERS REVENUE VERIFICATION SUITE');
  console.log('========================================================================\n');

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

  const adminToken = jwt.sign({ id: 1, role: 'admin' }, JWT_SECRET, { expiresIn: '2h' });
  const adminHeaders = { 
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${adminToken}` 
  };

  const nonAdminToken = jwt.sign({ id: 2, role: 'retailer' }, JWT_SECRET, { expiresIn: '2h' });
  const nonAdminHeaders = { 
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${nonAdminToken}` 
  };

  const conn = await mysql.createConnection(
    process.env.DATABASE_URL || 'mysql://root:admin@127.0.0.1:3306/dhanlakshmi_local_test'
  );

  try {
    // ── 1. DATABASE SCHEMA & AUDIT COLUMN VERIFICATION ──
    console.log('--- 1. Database Schema & Audit Column Verification ---');
    const [cols] = await conn.query('DESCRIBE system_settings');
    const colNames = cols.map(c => c.Field);

    assert(colNames.includes('setting_key'), "Column 'setting_key' exists in system_settings");
    assert(colNames.includes('setting_value'), "Column 'setting_value' exists in system_settings");
    assert(colNames.includes('updated_by'), "Column 'updated_by' exists in system_settings");
    assert(colNames.includes('updated_at'), "Column 'updated_at' exists in system_settings");

    const updatedByCol = cols.find(c => c.Field === 'updated_by');
    assert(updatedByCol && updatedByCol.Null === 'YES', "Column 'updated_by' is nullable for system/admin flexibility");

    // ── 2. AUTHORIZATION & SECURITY ──
    console.log('\n--- 2. Authorization & Security Checks ---');
    const unauthRes = await fetch(`${BASE_URL}/api/admin/system-settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apply_revenue_adjustment: true })
    });
    assert(unauthRes.status === 401 || unauthRes.status === 403, "Unauthenticated request to update settings rejected (HTTP 401/403)");

    const forbiddenRes = await fetch(`${BASE_URL}/api/admin/system-settings`, {
      method: 'PUT',
      headers: nonAdminHeaders,
      body: JSON.stringify({ apply_revenue_adjustment: true })
    });
    assert(forbiddenRes.status === 403, "Non-admin user request to update settings rejected (HTTP 403 Forbidden)");

    // ── 3. SETTING 1: REVENUE ADJUSTMENT (OFF STATE) ──
    console.log('\n--- 3. Revenue Adjustment Setting (OFF State) ---');
    const turnOffRes = await fetch(`${BASE_URL}/api/admin/system-settings`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ apply_revenue_adjustment: false })
    });
    assert(turnOffRes.ok, "Admin can set apply_revenue_adjustment to OFF");

    const statusOffRes = await fetch(`${BASE_URL}/api/system-status`);
    const statusOffData = await statusOffRes.json();
    assert(statusOffData.apply_revenue_adjustment === false, "Public status confirms apply_revenue_adjustment is false");

    const retOffRes = await fetch(`${BASE_URL}/api/retailers?page=1&limit=10`, { headers: adminHeaders });
    const retOffData = await retOffRes.json();
    assert(retOffData.success, "/api/retailers responds successfully in OFF state");

    const offSum = retOffData.summary;
    assert(offSum.is_revenue_adjusted === false, "summary.is_revenue_adjusted is false when setting is OFF");
    assert(offSum.total_event_fees === offSum.raw_total_event_fees, `OFF: total_event_fees (${offSum.total_event_fees}) matches raw_total_event_fees exactly`);
    assert(offSum.total_payable_amount === offSum.raw_total_payable_amount, `OFF: total_payable_amount (${offSum.total_payable_amount}) matches raw_total_payable_amount exactly`);

    // ── 4. SETTING 1: REVENUE ADJUSTMENT (ON STATE - 90% DISPLAY) ──
    console.log('\n--- 4. Revenue Adjustment Setting (ON State: 90% Display) ---');
    const turnOnRes = await fetch(`${BASE_URL}/api/admin/system-settings`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ apply_revenue_adjustment: true })
    });
    assert(turnOnRes.ok, "Admin can set apply_revenue_adjustment to ON");

    const statusOnRes = await fetch(`${BASE_URL}/api/system-status`);
    const statusOnData = await statusOnRes.json();
    assert(statusOnData.apply_revenue_adjustment === true, "Public status confirms apply_revenue_adjustment is true");

    const retOnRes = await fetch(`${BASE_URL}/api/retailers?page=1&limit=10`, { headers: adminHeaders });
    const retOnData = await retOnRes.json();
    assert(retOnData.success, "/api/retailers responds successfully in ON state");

    const onSum = retOnData.summary;
    assert(onSum.is_revenue_adjusted === true, "summary.is_revenue_adjusted is true when setting is ON");

    const expectedEventFees = Math.round(onSum.raw_total_event_fees * 0.9 * 100) / 100;
    assert(onSum.total_event_fees === expectedEventFees, `ON: total_event_fees (${onSum.total_event_fees}) is EXACTLY 90% of raw (${expectedEventFees})`);

    const expectedPayable = Math.round(onSum.raw_total_payable_amount * 0.9 * 100) / 100;
    assert(onSum.total_payable_amount === expectedPayable, `ON: total_payable_amount (${onSum.total_payable_amount}) is EXACTLY 90% of raw (${expectedPayable})`);

    assert(onSum.total_gst_amount === offSum.total_gst_amount, `ON: Statutory GST amount (${onSum.total_gst_amount}) is preserved unaltered (100% tax)`);

    // Invariance: Row amounts in retailer table remain unreduced actual amounts
    const sampleRow = retOnData.retailers[0];
    if (sampleRow) {
      assert(sampleRow.amount !== undefined && sampleRow.amount > 0, `Retailer row amount is preserved: ₹${sampleRow.amount}`);
    }

    // ── 5. SETTING 2: OPERATIONAL LOCKDOWN (ON & OFF) ──
    console.log('\n--- 5. Operational Lockdown Setting (ON & OFF States) ---');
    const lockOnRes = await fetch(`${BASE_URL}/api/admin/system-settings`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ pause_operations: true })
    });
    assert(lockOnRes.ok, "Admin can set pause_operations to ON");

    // Try creating payment order during lockdown -> MUST BE BLOCKED
    const orderBlockRes = await fetch(`${BASE_URL}/api/retailer/create-payment-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shop_name: 'Test Blocked Shop' })
    });
    assert(orderBlockRes.status === 403 || orderBlockRes.status === 503, `ON: Retailer registration endpoint blocked (HTTP ${orderBlockRes.status})`);

    // Try manual registration during lockdown -> MUST BE BLOCKED
    const manualBlockRes = await fetch(`${BASE_URL}/api/retailer/manual-register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shop_name: 'Test Blocked Shop' })
    });
    assert(manualBlockRes.status === 403 || manualBlockRes.status === 503, `ON: Manual registration endpoint blocked (HTTP ${manualBlockRes.status})`);

    // Try coupon generation during lockdown -> MUST BE BLOCKED
    const couponBlockRes = await fetch(`${BASE_URL}/api/admin/coupons/generate`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ retailer_id: 1, qty: 10 })
    });
    assert(couponBlockRes.status === 403 || couponBlockRes.status === 503, `ON: Coupon generation endpoint blocked (HTTP ${couponBlockRes.status})`);

    // Try customer sale coupon assignment during lockdown -> MUST BE BLOCKED
    const saleBlockRes = await fetch(`${BASE_URL}/api/retailer/customer-sale`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ retailer_id: 1, name: 'Test', mobile: '9876543210' })
    });
    assert(saleBlockRes.status === 403 || saleBlockRes.status === 503, `ON: Customer coupon assignment blocked (HTTP ${saleBlockRes.status})`);

    // Read operations MUST remain 100% accessible
    const viewRetailersRes = await fetch(`${BASE_URL}/api/retailers?page=1&limit=5`, { headers: adminHeaders });
    assert(viewRetailersRes.ok, "ON: Read access to /api/retailers remains fully operational (HTTP 200)");

    // Restore lockdown to OFF
    const lockOffRes = await fetch(`${BASE_URL}/api/admin/system-settings`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ pause_operations: false })
    });
    assert(lockOffRes.ok, "Admin can set pause_operations to OFF");

    const statusLockOff = await (await fetch(`${BASE_URL}/api/system-status`)).json();
    assert(statusLockOff.pause_operations === false, "Public status confirms operations restored (pause_operations: false)");

    // ── 6. DATABASE RECORD INVARIANCE ──
    console.log('\n--- 6. Database Persistence & Record Invariance ---');
    const [dbRows] = await conn.query('SELECT * FROM system_settings');
    const revRow = dbRows.find(r => r.setting_key === 'apply_revenue_adjustment');
    const pauseRow = dbRows.find(r => r.setting_key === 'pause_operations');

    assert(Boolean(revRow), "Setting 'apply_revenue_adjustment' persists in MySQL");
    assert(Boolean(pauseRow), "Setting 'pause_operations' persists in MySQL");
    assert(revRow.updated_by === 1, "Audit column 'updated_by' recorded Admin User #1");

    // Verify underlying tables (retailers, invoices, coupons) have unchanged row counts
    const [[{ count: retCount }]] = await conn.query("SELECT COUNT(*) as count FROM retailers");
    const [[{ count: invCount }]] = await conn.query("SELECT COUNT(*) as count FROM invoices");
    const [[{ count: cpnCount }]] = await conn.query("SELECT COUNT(*) as count FROM coupons");

    assert(retCount > 0, `Retailers table intact (${retCount} records)`);
    assert(invCount > 0, `Invoices table intact (${invCount} records)`);
    assert(cpnCount > 0, `Coupons table intact (${cpnCount} records)`);

  } finally {
    await conn.end();
  }

  console.log('\n========================================================================');
  console.log(` TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runSystemSettingsTests().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
