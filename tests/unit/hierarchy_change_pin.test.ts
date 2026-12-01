import express from 'express';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import http from 'http';
import { setupHierarchyRoutes } from '../../src/server/hierarchy/hierarchyRoutes';
import { generateHierarchyToken, hashPassword } from '../../src/server/hierarchy/hierarchyAuth';

dotenv.config();

const dbUrl = (process.env.DATABASE_URL || "mysql://root:admin@127.0.0.1:3306/latest_dhanalkshmi_db").replace('@localhost:', '@127.0.0.1:');

async function runTestSuite() {
  console.log('========================================================================');
  console.log('🧪 HIERARCHY CHANGE PIN VERIFICATION TEST SUITE (ZSM, RSM, ASM, BSM)');
  console.log('========================================================================\n');

  const pool = mysql.createPool(dbUrl);

  const app = express();
  app.use(express.json());
  setupHierarchyRoutes(app, pool);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let totalTests = 0;
  let passedTests = 0;
  let failedTests = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    totalTests++;
    if (condition) {
      passedTests++;
      console.log(`  ✅ [PASS] ${testName}`);
    } else {
      failedTests++;
      console.error(`  ❌ [FAIL] ${testName}${detail ? ` — ${detail}` : ''}`);
    }
  }

  async function apiRequest(endpoint: string, options: {
    method?: string;
    token?: string;
    body?: any;
  } = {}) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`;
    }
    const res = await fetch(`${baseUrl}${endpoint}`, {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    let data: any = null;
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      data = await res.json();
    }
    return { status: res.status, data };
  }

  // Test fixture IDs
  const TEST_ZSM_ID = 9801;
  const TEST_RSM_ID = 9802;
  const TEST_ASM_ID = 9803;
  const TEST_BSM_ID = 9804;

  let tokenZSM = '';
  let tokenRSM = '';
  let tokenASM = '';
  let tokenBSM = '';

  try {
    // 0. Cleanup and setup fixtures
    await pool.query('DELETE FROM hierarchy_users WHERE id IN (?, ?, ?, ?)', [
      TEST_ZSM_ID, TEST_RSM_ID, TEST_ASM_ID, TEST_BSM_ID
    ]);

    const initialPin = '1234';
    const pwdHash = await hashPassword(initialPin);

    // ZSM (Diamond)
    await pool.query(
      `INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path, password_hash)
       VALUES (?, 'ZSM', NULL, 'Diamond Tester', 'ZSM Diamond Manager', '9876542001', 'zsm_pin@dhanlakshmi.com', '101 Diamond Hub, Mumbai', '400001', 'Active', '/9801/', ?)`,
      [TEST_ZSM_ID, pwdHash]
    );

    // RSM (Platinum)
    await pool.query(
      `INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path, password_hash)
       VALUES (?, 'RSM', ?, 'Platinum Tester', 'RSM Platinum Manager', '9876542002', 'rsm_pin@dhanlakshmi.com', '202 Platinum Park, Pune', '411001', 'Active', '/9801/9802/', ?)`,
      [TEST_RSM_ID, TEST_ZSM_ID, pwdHash]
    );

    // ASM (Gold)
    await pool.query(
      `INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path, password_hash)
       VALUES (?, 'ASM', ?, 'Gold Tester', 'ASM Gold Manager', '9876542003', 'asm_pin@dhanlakshmi.com', '303 Gold Square, Nashik', '422001', 'Active', '/9801/9802/9803/', ?)`,
      [TEST_ASM_ID, TEST_RSM_ID, pwdHash]
    );

    // BSM (Silver)
    await pool.query(
      `INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path, password_hash)
       VALUES (?, 'BSM', ?, 'Silver Tester', 'BSM Silver Manager', '9876542004', 'bsm_pin@dhanlakshmi.com', '404 Silver Point, Thane', '400601', 'Active', '/9801/9802/9803/9804/', ?)`,
      [TEST_BSM_ID, TEST_ASM_ID, pwdHash]
    );

    // Generate valid tokens
    tokenZSM = generateHierarchyToken({ id: TEST_ZSM_ID, role: 'ZSM', name: 'Diamond Tester', path: '/9801/', status: 'Active' });
    tokenRSM = generateHierarchyToken({ id: TEST_RSM_ID, role: 'RSM', name: 'Platinum Tester', path: '/9801/9802/', status: 'Active' });
    tokenASM = generateHierarchyToken({ id: TEST_ASM_ID, role: 'ASM', name: 'Gold Tester', path: '/9801/9802/9803/', status: 'Active' });
    tokenBSM = generateHierarchyToken({ id: TEST_BSM_ID, role: 'BSM', name: 'Silver Tester', path: '/9801/9802/9803/9804/', status: 'Active' });

    console.log('--- TEST GROUP 1: AUTHENTICATION & ACCESS CONTROL ---');

    // 1.1 Unauthenticated requests are rejected
    const unauthRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'PUT',
      body: { current_pin: '1234', new_pin: '5678', confirm_pin: '5678' }
    });
    assert(unauthRes.status === 401, 'Unauthenticated request to PUT /api/hierarchy/me/pin is rejected (401)');

    // 1.2 Invalid HTTP method rejected
    const invalidMethodRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'DELETE',
      token: tokenZSM
    });
    assert(invalidMethodRes.status === 405, 'Disallowed HTTP method (DELETE) is rejected (405)');

    console.log('\n--- TEST GROUP 2: INPUT VALIDATION & CONSTRAINTS ---');

    // 2.1 Empty payload
    const emptyPayloadRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'PUT',
      token: tokenZSM,
      body: {}
    });
    assert(emptyPayloadRes.status === 400, 'Empty body payload is rejected (400)');

    // 2.2 Missing current_pin
    const missingCurrentRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'PUT',
      token: tokenZSM,
      body: { new_pin: '5678', confirm_pin: '5678' }
    });
    assert(missingCurrentRes.status === 400 && missingCurrentRes.data?.message?.includes('Current PIN is required'),
      'Missing current_pin is rejected with clear error message (400)');

    // 2.3 Missing new_pin
    const missingNewRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'PUT',
      token: tokenZSM,
      body: { current_pin: '1234' }
    });
    assert(missingNewRes.status === 400 && missingNewRes.data?.message?.includes('New PIN is required'),
      'Missing new_pin is rejected with clear error message (400)');

    // 2.4 Non-numeric new PIN
    const nonNumericRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'PUT',
      token: tokenZSM,
      body: { current_pin: '1234', new_pin: 'abcd', confirm_pin: 'abcd' }
    });
    assert(nonNumericRes.status === 400 && nonNumericRes.data?.message?.includes('exactly 4 numeric digits'),
      'Non-numeric new PIN is rejected (400)');

    // 2.5 Too short new PIN (3 digits)
    const shortPinRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'PUT',
      token: tokenZSM,
      body: { current_pin: '1234', new_pin: '123', confirm_pin: '123' }
    });
    assert(shortPinRes.status === 400, 'Too short new PIN (< 4 digits) is rejected (400)');

    // 2.6 Too long new PIN (5 digits)
    const longPinRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'PUT',
      token: tokenZSM,
      body: { current_pin: '1234', new_pin: '12345', confirm_pin: '12345' }
    });
    assert(longPinRes.status === 400, 'Too long new PIN (> 4 digits) is rejected (400)');

    // 2.7 Mismatched new_pin and confirm_pin
    const mismatchRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'PUT',
      token: tokenZSM,
      body: { current_pin: '1234', new_pin: '5678', confirm_pin: '9999' }
    });
    assert(mismatchRes.status === 400 && mismatchRes.data?.message?.includes('do not match'),
      'Mismatched New PIN and Confirm New PIN are rejected (400)');

    // 2.8 Same new PIN as current PIN
    const samePinRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'PUT',
      token: tokenZSM,
      body: { current_pin: '1234', new_pin: '1234', confirm_pin: '1234' }
    });
    assert(samePinRes.status === 400 && samePinRes.data?.message?.includes('different from current PIN'),
      'Setting new PIN identical to current PIN is rejected (400)');

    console.log('\n--- TEST GROUP 3: SERVER-SIDE CURRENT PIN VERIFICATION ---');

    // 3.1 Incorrect current PIN
    const wrongCurrentRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'PUT',
      token: tokenZSM,
      body: { current_pin: '9999', new_pin: '5678', confirm_pin: '5678' }
    });
    assert(wrongCurrentRes.status === 400 && wrongCurrentRes.data?.message?.includes('Current PIN is incorrect'),
      'Incorrect current PIN is rejected (400)');

    console.log('\n--- TEST GROUP 4: SUCCESSFUL PIN CHANGE & LOGIN VERIFICATION (ZSM) ---');

    // 4.1 Successful PIN change for ZSM
    const successZsmRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'PUT',
      token: tokenZSM,
      body: { current_pin: '1234', new_pin: '5678', confirm_pin: '5678' }
    });
    assert(successZsmRes.status === 200 && successZsmRes.data?.success === true,
      'ZSM can successfully change own PIN from 1234 to 5678');

    // 4.2 Verify old PIN no longer works for login
    const oldLoginRes = await apiRequest('/api/hierarchy/login', {
      method: 'POST',
      body: { mobile: '9876542001', pin: '1234' }
    });
    assert(oldLoginRes.status === 401, 'Old PIN (1234) no longer allows login for ZSM (401)');

    // 4.3 Verify new PIN works for login
    const newLoginRes = await apiRequest('/api/hierarchy/login', {
      method: 'POST',
      body: { mobile: '9876542001', pin: '5678' }
    });
    assert(newLoginRes.status === 200 && newLoginRes.data?.success === true && !!newLoginRes.data?.token,
      'New PIN (5678) successfully logs in ZSM and issues new session token');

    console.log('\n--- TEST GROUP 5: ROLE COVERAGE (RSM, ASM, BSM) ---');

    // 5.1 RSM (Platinum) PIN change
    const rsmChangeRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'PUT',
      token: tokenRSM,
      body: { current_pin: '1234', new_pin: '2345', confirm_pin: '2345' }
    });
    assert(rsmChangeRes.status === 200 && rsmChangeRes.data?.success === true,
      'RSM (Platinum) can successfully change own PIN to 2345');

    const rsmNewLogin = await apiRequest('/api/hierarchy/login', {
      method: 'POST',
      body: { mobile: '9876542002', pin: '2345' }
    });
    assert(rsmNewLogin.status === 200 && rsmNewLogin.data?.success === true,
      'RSM successfully logs in with new PIN 2345');

    // 5.2 ASM (Gold) PIN change
    const asmChangeRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'PUT',
      token: tokenASM,
      body: { current_pin: '1234', new_pin: '3456', confirm_pin: '3456' }
    });
    assert(asmChangeRes.status === 200 && asmChangeRes.data?.success === true,
      'ASM (Gold) can successfully change own PIN to 3456');

    const asmNewLogin = await apiRequest('/api/hierarchy/login', {
      method: 'POST',
      body: { mobile: '9876542003', pin: '3456' }
    });
    assert(asmNewLogin.status === 200 && asmNewLogin.data?.success === true,
      'ASM successfully logs in with new PIN 3456');

    // 5.3 BSM (Silver) PIN change
    const bsmChangeRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'PUT',
      token: tokenBSM,
      body: { current_pin: '1234', new_pin: '4567', confirm_pin: '4567' }
    });
    assert(bsmChangeRes.status === 200 && bsmChangeRes.data?.success === true,
      'BSM (Silver) can successfully change own PIN to 4567');

    const bsmNewLogin = await apiRequest('/api/hierarchy/login', {
      method: 'POST',
      body: { mobile: '9876542004', pin: '4567' }
    });
    assert(bsmNewLogin.status === 200 && bsmNewLogin.data?.success === true,
      'BSM successfully logs in with new PIN 4567');

    console.log('\n--- TEST GROUP 6: SECURITY & TAMPER ISOLATION ---');

    // 6.1 BSM tries to manipulate body with another user's ID
    const tamperRes = await apiRequest('/api/hierarchy/me/pin', {
      method: 'PUT',
      token: tokenBSM,
      body: {
        id: TEST_ZSM_ID,
        userId: TEST_ZSM_ID,
        target_id: TEST_ZSM_ID,
        current_pin: '4567', // BSM's current PIN
        new_pin: '8888',
        confirm_pin: '8888'
      }
    });
    assert(tamperRes.status === 200, 'Tampered request processes only for token holder (BSM)');

    // Verify ZSM's PIN was NOT changed by BSM's request
    const zsmLoginStillWorks = await apiRequest('/api/hierarchy/login', {
      method: 'POST',
      body: { mobile: '9876542001', pin: '5678' }
    });
    assert(zsmLoginStillWorks.status === 200 && zsmLoginStillWorks.data?.success === true,
      "ZSM's PIN was completely unaffected by BSM's manipulated request (Target Isolation confirmed)");

    // Verify BSM's PIN was changed to 8888
    const bsmLogin8888 = await apiRequest('/api/hierarchy/login', {
      method: 'POST',
      body: { mobile: '9876542004', pin: '8888' }
    });
    assert(bsmLogin8888.status === 200 && bsmLogin8888.data?.success === true,
      "BSM's own PIN was updated to 8888 strictly bound to authenticated session identity");

    console.log('\n--- TEST GROUP 7: PRESERVATION OF PROFILE & EXISTING DATA ---');

    // 7.1 Verify user columns were NOT modified by PIN changes
    const [dbRows]: any = await pool.query(
      'SELECT id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path FROM hierarchy_users WHERE id = ?',
      [TEST_ZSM_ID]
    );
    const zsmRow = dbRows[0];
    assert(zsmRow.full_name === 'ZSM Diamond Manager' &&
           zsmRow.phone === '9876542001' &&
           zsmRow.email === 'zsm_pin@dhanlakshmi.com' &&
           zsmRow.address === '101 Diamond Hub, Mumbai' &&
           zsmRow.pin_code === '400001' &&
           zsmRow.role === 'ZSM' &&
           zsmRow.path === '/9801/' &&
           zsmRow.status === 'Active',
      'All non-credential profile fields, hierarchy lineage, roles, and status preserved intact');

    // 7.2 Verify existing profile editing (/api/hierarchy/me) still works normally
    const profileEditRes = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: {
        full_name: 'ZSM Diamond Manager Updated',
        phone: '9876542001',
        address: '102 Diamond Hub, Mumbai'
      }
    });
    assert(profileEditRes.status === 200 && profileEditRes.data?.user?.full_name === 'ZSM Diamond Manager Updated',
      'Existing self profile update (/api/hierarchy/me) remains fully functional');

  } finally {
    // Cleanup fixtures
    await pool.query('DELETE FROM hierarchy_users WHERE id IN (?, ?, ?, ?)', [
      TEST_ZSM_ID, TEST_RSM_ID, TEST_ASM_ID, TEST_BSM_ID
    ]);
    await pool.end();
    server.close();
  }

  console.log('\n========================================================================');
  console.log(`📊 RESULTS: Total: ${totalTests} | Passed: ${passedTests} | Failed: ${failedTests}`);
  console.log('========================================================================');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Unhandled test suite error:', err);
  process.exit(1);
});
