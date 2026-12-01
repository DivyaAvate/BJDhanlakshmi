import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import express from 'express';
import http from 'http';
import {
  getActivePaymentSettings,
  getAdminPaymentSettings,
  updatePaymentVisibilitySettings,
  updateManualPaymentDetails,
  parseVisibilityFlag
} from '../src/server/manualPaymentService';

dotenv.config();

const dbUrl = (process.env.DATABASE_URL || "mysql://root:admin@127.0.0.1:3306/latest_dhanalkshmi_db").replace('@localhost:', '@127.0.0.1:');
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';

async function runPaymentVisibilityTests() {
  console.log('================================================================');
  console.log('PAYMENT DETAILS VISIBILITY CONTROLS TEST SUITE');
  console.log('================================================================\n');

  const pool = mysql.createPool(dbUrl);

  try {
    // -------------------------------------------------------------------------
    // 1. DATABASE SCHEMA VERIFICATION
    // -------------------------------------------------------------------------
    console.log('>>> 1. Verifying Database Schema for platform_payment_settings...');
    const [cols]: any = await pool.query('DESCRIBE platform_payment_settings');
    const colMap = new Map(cols.map((c: any) => [c.Field, c]));

    const showQrCol = colMap.get('show_qr_code');
    const showUpiCol = colMap.get('show_upi_id');

    if (!showQrCol) {
      throw new Error('FAIL: show_qr_code column does not exist on platform_payment_settings');
    }
    if (!showUpiCol) {
      throw new Error('FAIL: show_upi_id column does not exist on platform_payment_settings');
    }

    console.log(`[PASS] show_qr_code exists: Type=${showQrCol.Type}, Null=${showQrCol.Null}, Default=${showQrCol.Default}`);
    console.log(`[PASS] show_upi_id exists: Type=${showUpiCol.Type}, Null=${showUpiCol.Null}, Default=${showUpiCol.Default}`);

    // Verify existing bank detail columns remain intact
    const requiredCols = ['beneficiary_name', 'bank_name', 'account_number', 'ifsc_code', 'branch_name', 'upi_id', 'qr_code_string', 'status'];
    for (const c of requiredCols) {
      if (!colMap.has(c)) {
        throw new Error(`FAIL: Core payment column ${c} is missing!`);
      }
    }
    console.log('[PASS] Core platform payment bank & status columns remain completely intact.\n');

    // -------------------------------------------------------------------------
    // 2. PARSE VISIBILITY FLAG UNIT TESTS
    // -------------------------------------------------------------------------
    console.log('>>> 2. Testing parseVisibilityFlag validation...');
    const validTrueCases = [true, 1, '1', 'true', 'TRUE', 'on', 'ON'];
    for (const val of validTrueCases) {
      const res = parseVisibilityFlag(val, 'test_field');
      if (!res.valid || res.value !== true) {
        throw new Error(`FAIL: parseVisibilityFlag(${JSON.stringify(val)}) expected { valid: true, value: true }, got ${JSON.stringify(res)}`);
      }
    }
    console.log('[PASS] All truthy flag values correctly evaluated to true.');

    const validFalseCases = [false, 0, '0', 'false', 'FALSE', 'off', 'OFF'];
    for (const val of validFalseCases) {
      const res = parseVisibilityFlag(val, 'test_field');
      if (!res.valid || res.value !== false) {
        throw new Error(`FAIL: parseVisibilityFlag(${JSON.stringify(val)}) expected { valid: true, value: false }, got ${JSON.stringify(res)}`);
      }
    }
    console.log('[PASS] All falsy flag values correctly evaluated to false.');

    const invalidCases = ['invalid', 99, -1, {}, []];
    for (const val of invalidCases) {
      const res = parseVisibilityFlag(val, 'test_field');
      if (res.valid) {
        throw new Error(`FAIL: parseVisibilityFlag(${JSON.stringify(val)}) should be invalid, but returned valid`);
      }
    }
    console.log('[PASS] Invalid values correctly rejected with validation error message.\n');

    // -------------------------------------------------------------------------
    // 3. TEST MATRIX EXECUTION (QR x UPI)
    // -------------------------------------------------------------------------
    console.log('>>> 3. Executing Payment Details Visibility Test Matrix...');

    // TEST 1: QR = ON, UPI = ON
    console.log('--- Test 1: QR = ON, UPI = ON ---');
    const res1 = await updatePaymentVisibilitySettings(pool, { show_qr_code: true, show_upi_id: true });
    if (!res1.success || !res1.settings) throw new Error(`Test 1 failed: ${res1.error}`);
    if (res1.settings.show_qr_code !== true || res1.settings.show_upi_id !== true) {
      throw new Error(`Test 1 expected both true, got QR=${res1.settings.show_qr_code}, UPI=${res1.settings.show_upi_id}`);
    }
    // Verify direct DB persistence
    const [dbRows1]: any = await pool.query('SELECT show_qr_code, show_upi_id FROM platform_payment_settings WHERE id = 1');
    if (dbRows1[0].show_qr_code !== 1 || dbRows1[0].show_upi_id !== 1) {
      throw new Error(`Test 1 DB row mismatch: ${JSON.stringify(dbRows1[0])}`);
    }
    console.log('[PASS] Test 1: QR=ON, UPI=ON verified in service and persisted in DB (1, 1).');

    // TEST 2: QR = OFF, UPI = ON
    console.log('--- Test 2: QR = OFF, UPI = ON ---');
    const res2 = await updatePaymentVisibilitySettings(pool, { show_qr_code: false, show_upi_id: true });
    if (!res2.success || !res2.settings) throw new Error(`Test 2 failed: ${res2.error}`);
    if (res2.settings.show_qr_code !== false || res2.settings.show_upi_id !== true) {
      throw new Error(`Test 2 expected QR=false, UPI=true, got QR=${res2.settings.show_qr_code}, UPI=${res2.settings.show_upi_id}`);
    }
    const [dbRows2]: any = await pool.query('SELECT show_qr_code, show_upi_id FROM platform_payment_settings WHERE id = 1');
    if (dbRows2[0].show_qr_code !== 0 || dbRows2[0].show_upi_id !== 1) {
      throw new Error(`Test 2 DB row mismatch: ${JSON.stringify(dbRows2[0])}`);
    }
    console.log('[PASS] Test 2: QR=OFF, UPI=ON verified in service and persisted in DB (0, 1).');

    // TEST 3: QR = ON, UPI = OFF
    console.log('--- Test 3: QR = ON, UPI = OFF ---');
    const res3 = await updatePaymentVisibilitySettings(pool, { show_qr_code: true, show_upi_id: false });
    if (!res3.success || !res3.settings) throw new Error(`Test 3 failed: ${res3.error}`);
    if (res3.settings.show_qr_code !== true || res3.settings.show_upi_id !== false) {
      throw new Error(`Test 3 expected QR=true, UPI=false, got QR=${res3.settings.show_qr_code}, UPI=${res3.settings.show_upi_id}`);
    }
    const [dbRows3]: any = await pool.query('SELECT show_qr_code, show_upi_id FROM platform_payment_settings WHERE id = 1');
    if (dbRows3[0].show_qr_code !== 1 || dbRows3[0].show_upi_id !== 0) {
      throw new Error(`Test 3 DB row mismatch: ${JSON.stringify(dbRows3[0])}`);
    }
    console.log('[PASS] Test 3: QR=ON, UPI=OFF verified in service and persisted in DB (1, 0).');

    // TEST 4: QR = OFF, UPI = OFF
    console.log('--- Test 4: QR = OFF, UPI = OFF ---');
    const res4 = await updatePaymentVisibilitySettings(pool, { show_qr_code: false, show_upi_id: false });
    if (!res4.success || !res4.settings) throw new Error(`Test 4 failed: ${res4.error}`);
    if (res4.settings.show_qr_code !== false || res4.settings.show_upi_id !== false) {
      throw new Error(`Test 4 expected QR=false, UPI=false, got QR=${res4.settings.show_qr_code}, UPI=${res4.settings.show_upi_id}`);
    }
    const [dbRows4]: any = await pool.query('SELECT show_qr_code, show_upi_id FROM platform_payment_settings WHERE id = 1');
    if (dbRows4[0].show_qr_code !== 0 || dbRows4[0].show_upi_id !== 0) {
      throw new Error(`Test 4 DB row mismatch: ${JSON.stringify(dbRows4[0])}`);
    }
    console.log('[PASS] Test 4: QR=OFF, UPI=OFF verified in service and persisted in DB (0, 0).\n');

    // -------------------------------------------------------------------------
    // 4. PRESERVATION OF BANK DETAILS IN updateManualPaymentDetails
    // -------------------------------------------------------------------------
    console.log('>>> 4. Testing that updating manual details preserves bank details & visibility...');
    const manualUpdate = await updateManualPaymentDetails(pool, {
      beneficiary_name: 'Dhanlakshmi Mahaevents',
      bank_name: 'Axis Bank',
      branch_name: 'Akluj',
      account_number: '926020029028853',
      ifsc_code: 'UTIB0001256',
      upi_id: '8983889883@axisbank',
      show_qr_code: true,
      show_upi_id: true,
      status: 'Active'
    });
    if (!manualUpdate.success || !manualUpdate.settings) {
      throw new Error(`updateManualPaymentDetails failed: ${manualUpdate.error}`);
    }
    if (manualUpdate.settings.bank_name !== 'Axis Bank' || manualUpdate.settings.account_number !== '926020029028853') {
      throw new Error('Bank details were altered unexpectedly');
    }
    if (manualUpdate.settings.show_qr_code !== true || manualUpdate.settings.show_upi_id !== true) {
      throw new Error('Visibility settings were not correctly applied in updateManualPaymentDetails');
    }
    console.log('[PASS] Bank details and visibility updated and verified via updateManualPaymentDetails.\n');

    // -------------------------------------------------------------------------
    // 5. SECURITY & AUTHORIZATION TESTS
    // -------------------------------------------------------------------------
    console.log('>>> 5. Testing Security & Authorization Enforcement on API routes...');
    const app = express();
    app.use(express.json());

    // Middleware replicating authenticateToken from server.ts
    function authenticateToken(req: any, res: any, next: any) {
      const authHeader = req.headers['authorization'];
      const token = (authHeader && authHeader.split(' ')[1]) || req.query?.token;
      if (!token) {
        return res.status(401).json({ success: false, error: 'Unauthorized: Authentication token required' });
      }
      jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
        if (err) {
          return res.status(403).json({ success: false, error: 'Forbidden: Invalid or expired token' });
        }
        const role = (user?.role || '').toLowerCase();
        if (role !== 'admin') {
          return res.status(403).json({ success: false, error: 'Forbidden: Admin role required' });
        }
        req.user = user;
        next();
      });
    }

    app.get('/api/payment-settings/active', async (req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      const settings = await getActivePaymentSettings(pool);
      res.json({ success: true, settings });
    });

    app.put('/api/admin/payment-settings/visibility', authenticateToken, async (req: any, res: any) => {
      const result = await updatePaymentVisibilitySettings(pool, req.body || {});
      if (!result.success) return res.status(400).json(result);
      res.json(result);
    });

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(5099, '127.0.0.1', () => resolve()));
    const TEST_URL = 'http://127.0.0.1:5099';

    try {
      // 5a. Public read access to /api/payment-settings/active
      const pubRes = await fetch(`${TEST_URL}/api/payment-settings/active`);
      const pubData: any = await pubRes.json();
      if (pubRes.status !== 200 || !pubData.success || pubData.settings.show_qr_code === undefined) {
        throw new Error('Public endpoint failed to serve active payment settings');
      }
      console.log(`[PASS] Public endpoint /api/payment-settings/active accessible without auth: QR=${pubData.settings.show_qr_code}, UPI=${pubData.settings.show_upi_id}`);
      console.log(`[PASS] Cache-Control header enforced: "${pubRes.headers.get('cache-control')}"`);

      // 5b. Unauthenticated update attempt -> 401 Unauthorized
      const noAuthRes = await fetch(`${TEST_URL}/api/admin/payment-settings/visibility`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ show_qr_code: false })
      });
      if (noAuthRes.status !== 401) {
        throw new Error(`Expected 401 for unauthenticated request, got ${noAuthRes.status}`);
      }
      console.log('[PASS] Unauthenticated update correctly rejected with HTTP 401.');

      // 5c. Invalid token update attempt -> 403 Forbidden
      const badTokenRes = await fetch(`${TEST_URL}/api/admin/payment-settings/visibility`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer invalid_signature_token'
        },
        body: JSON.stringify({ show_qr_code: false })
      });
      if (badTokenRes.status !== 403) {
        throw new Error(`Expected 403 for invalid token, got ${badTokenRes.status}`);
      }
      console.log('[PASS] Invalid token update correctly rejected with HTTP 403.');

      // 5d. Non-admin roles (Retailer, Reseller, BSM, ASM, RSM, ZSM) -> 403 Forbidden
      const nonAdminRoles = ['retailer', 'reseller', 'bsm', 'asm', 'rsm', 'zsm'];
      for (const role of nonAdminRoles) {
        const token = jwt.sign({ id: 99, role, name: `Test ${role}` }, JWT_SECRET);
        const nonAdminRes = await fetch(`${TEST_URL}/api/admin/payment-settings/visibility`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ show_qr_code: false })
        });
        if (nonAdminRes.status !== 403) {
          throw new Error(`Expected 403 for role ${role}, got ${nonAdminRes.status}`);
        }
      }
      console.log('[PASS] All non-admin roles (Retailer, Reseller, BSM, ASM, RSM, ZSM) strictly forbidden with HTTP 403.');

      // 5e. Authorized Admin token -> 200 OK
      const adminToken = jwt.sign({ id: 1, role: 'admin', username: 'admin' }, JWT_SECRET);
      const adminRes = await fetch(`${TEST_URL}/api/admin/payment-settings/visibility`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({ show_qr_code: false, show_upi_id: false })
      });
      const adminData: any = await adminRes.json();
      if (adminRes.status !== 200 || !adminData.success || adminData.settings.show_qr_code !== false) {
        throw new Error('Authorized Admin update failed');
      }
      console.log('[PASS] Authorized Admin update succeeded with HTTP 200 and updated DB.');

      // Restore to both visible (default state)
      await updatePaymentVisibilitySettings(pool, { show_qr_code: true, show_upi_id: true });
      console.log('[PASS] Restored payment visibility settings to default (QR=true, UPI=true).\n');

    } finally {
      server.close();
    }

    console.log('================================================================');
    console.log('ALL PAYMENT DETAILS VISIBILITY TESTS PASSED SUCCESSFULLY! (100%)');
    console.log('================================================================\n');

  } finally {
    await pool.end();
  }
}

runPaymentVisibilityTests().catch((err) => {
  console.error('\n[FATAL TEST ERROR]:', err);
  process.exit(1);
});
