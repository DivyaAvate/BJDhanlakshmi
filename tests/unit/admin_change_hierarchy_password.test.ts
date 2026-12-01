import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { hashPassword, comparePassword } from '../../src/server/hierarchy/hierarchyAuth';

dotenv.config();

const dbUrl = (process.env.DATABASE_URL || "mysql://root:admin@127.0.0.1:3306/dhanlakshmi_local_test").replace('@localhost:', '@127.0.0.1:');
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';
const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:5002';

async function runTestSuite() {
  console.log('========================================================================');
  console.log('🧪 ADMIN CHANGE ASM, BSM, RSM 4-DIGIT PIN TEST SUITE');
  console.log('========================================================================\n');

  const pool = mysql.createPool(dbUrl);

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
    headers?: Record<string, string>;
    body?: any;
  } = {}) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };
    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`;
    }
    const res = await fetch(`${BASE_URL}${endpoint}`, {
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
  const TEST_ZSM_ID = 8801;
  const TEST_RSM_ID = 8802;
  const TEST_ASM_ID = 8803;
  const TEST_BSM_ID = 8804;
  const TEST_OTHER_ZSM_ID = 8805;
  const TEST_OTHER_BSM_ID = 8806;

  const INITIAL_PIN = '1234';
  let initialHash = '';
  let adminToken = '';
  let bsmToken = '';
  let otherZsmToken = '';

  try {
    // 0. Setup and Fixtures
    await pool.query('DELETE FROM hierarchy_users WHERE id IN (?, ?, ?, ?, ?, ?)', [
      TEST_ZSM_ID, TEST_RSM_ID, TEST_ASM_ID, TEST_BSM_ID, TEST_OTHER_ZSM_ID, TEST_OTHER_BSM_ID
    ]);

    initialHash = await hashPassword(INITIAL_PIN);

    // Verify Cost Factor is 12
    const hashParts = initialHash.split('$');
    assert(hashParts[2] === '12', `Existing hierarchy password/PIN cost factor is 12 (Found $${hashParts[1]}$${hashParts[2]}$)`);

    // Insert Hierarchy 1: ZSM 8801 -> RSM 8802 -> ASM 8803 -> BSM 8804
    await pool.query(
      `INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path, password_hash)
       VALUES (?, 'ZSM', NULL, 'Diamond Tester', 'Diamond Executive', '9111118801', 'zsm_test@dhanlakshmi.com', 'Mumbai', '400001', 'Active', '/8801/', ?)`,
      [TEST_ZSM_ID, initialHash]
    );

    await pool.query(
      `INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path, password_hash)
       VALUES (?, 'RSM', ?, 'Platinum Tester', 'RSM Regional Lead', '9111118802', 'rsm_test@dhanlakshmi.com', 'Pune', '411001', 'Active', '/8801/8802/', ?)`,
      [TEST_RSM_ID, TEST_ZSM_ID, initialHash]
    );

    await pool.query(
      `INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path, password_hash)
       VALUES (?, 'ASM', ?, 'Gold Tester', 'ASM Area Leader', '9111118803', 'asm_test@dhanlakshmi.com', 'Nashik', '422001', 'Active', '/8801/8802/8803/', ?)`,
      [TEST_ASM_ID, TEST_RSM_ID, initialHash]
    );

    await pool.query(
      `INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path, password_hash)
       VALUES (?, 'BSM', ?, 'Silver Tester', 'BSM Branch Lead', '9111118804', 'bsm_test@dhanlakshmi.com', 'Thane', '400601', 'Active', '/8801/8802/8803/8804/', ?)`,
      [TEST_BSM_ID, TEST_ASM_ID, initialHash]
    );

    // Insert Hierarchy 2 (Independent Diamond Territory): ZSM 8805 -> BSM 8806
    await pool.query(
      `INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path, password_hash)
       VALUES (?, 'ZSM', NULL, 'Other Diamond', 'ZSM Other Zone', '9111118805', 'zsm_other@dhanlakshmi.com', 'Nagpur', '440001', 'Active', '/8805/', ?)`,
      [TEST_OTHER_ZSM_ID, initialHash]
    );

    await pool.query(
      `INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path, password_hash)
       VALUES (?, 'BSM', ?, 'Other Silver', 'BSM Other Branch', '9111118806', 'bsm_other@dhanlakshmi.com', 'Wardha', '442001', 'Active', '/8805/8806/', ?)`,
      [TEST_OTHER_BSM_ID, TEST_OTHER_ZSM_ID, initialHash]
    );

    // Fetch Super Admin token from login API
    const adminLoginRes = await apiRequest('/api/admin/login', {
      method: 'POST',
      body: { mobile: '8983889883', pin: '969969' }
    });
    adminToken = adminLoginRes.data?.token;
    assert(adminLoginRes.status === 200 && !!adminToken, 'Admin authenticates and receives JWT token');

    // Generate tokens for non-admin test users
    bsmToken = jwt.sign({ id: TEST_BSM_ID, role: 'BSM' }, JWT_SECRET, { expiresIn: '1h' });
    otherZsmToken = jwt.sign({ id: TEST_OTHER_ZSM_ID, role: 'ZSM' }, JWT_SECRET, { expiresIn: '1h' });

    console.log('\n--- 1. Admin Changes ASM 4-Digit PIN (using { pin, confirmPin }) ---');
    const newAsmPin = '3456';
    const changeAsmRes = await apiRequest(`/api/admin/hierarchy/users/${TEST_ASM_ID}/password`, {
      method: 'PUT',
      token: adminToken,
      body: {
        pin: newAsmPin,
        confirmPin: newAsmPin
      }
    });

    assert(changeAsmRes.status === 200 && changeAsmRes.data?.success === true,
      'Admin successfully changes an ASM 4-digit PIN (HTTP 200)');
    assert(!changeAsmRes.data?.pin && !changeAsmRes.data?.password && !changeAsmRes.data?.password_hash,
      'API response never returns PIN, password or password hash');

    const [asmDbRows]: any = await pool.query('SELECT password_hash FROM hierarchy_users WHERE id = ?', [TEST_ASM_ID]);
    const asmDbHash = asmDbRows[0].password_hash;
    assert(asmDbHash.startsWith('$2b$12$'), 'ASM PIN hash uses bcryptjs with cost factor 12 ($2b$12$)');
    assert(await bcrypt.compare(newAsmPin, asmDbHash), 'Updated ASM password_hash in DB matches new 4-digit PIN');

    console.log('\n--- 2. Admin Changes BSM 4-Digit PIN (using { newPin, confirmPin }) ---');
    const newBsmPin = '4567';
    const changeBsmRes = await apiRequest(`/api/admin/hierarchy/users/${TEST_BSM_ID}/password`, {
      method: 'PUT',
      token: adminToken,
      body: {
        newPin: newBsmPin,
        confirmPin: newBsmPin
      }
    });

    assert(changeBsmRes.status === 200 && changeBsmRes.data?.success === true,
      'Admin successfully changes a BSM 4-digit PIN (HTTP 200)');

    const [bsmDbRows]: any = await pool.query('SELECT password_hash FROM hierarchy_users WHERE id = ?', [TEST_BSM_ID]);
    assert(await bcrypt.compare(newBsmPin, bsmDbRows[0].password_hash), 'Updated BSM password_hash in DB matches new 4-digit PIN');

    console.log('\n--- 3. Admin Changes RSM 4-Digit PIN (using backward-compatible { password, confirmPassword }) ---');
    const newRsmPin = '2345';
    const changeRsmRes = await apiRequest(`/api/admin/hierarchy/users/${TEST_RSM_ID}/password`, {
      method: 'PUT',
      token: adminToken,
      body: {
        password: newRsmPin,
        confirmPassword: newRsmPin
      }
    });

    assert(changeRsmRes.status === 200 && changeRsmRes.data?.success === true,
      'Admin successfully changes an RSM 4-digit PIN via backward-compatible payload (HTTP 200)');

    const [rsmDbRows]: any = await pool.query('SELECT password_hash FROM hierarchy_users WHERE id = ?', [TEST_RSM_ID]);
    assert(await bcrypt.compare(newRsmPin, rsmDbRows[0].password_hash), 'Updated RSM password_hash in DB matches new 4-digit PIN');

    console.log('\n--- 4. New 4-Digit PINs Work Through Existing Hierarchy Login API ---');
    // ASM login with { mobile, pin }
    const asmLoginRes = await apiRequest('/api/hierarchy/login', {
      method: 'POST',
      body: { mobile: '9111118803', pin: newAsmPin }
    });
    assert(asmLoginRes.status === 200 && asmLoginRes.data?.success === true && !!asmLoginRes.data?.token,
      'ASM logs in successfully via /api/hierarchy/login using the new 4-digit PIN (payload.pin)');

    // BSM login with { mobile, password }
    const bsmLoginRes = await apiRequest('/api/hierarchy/login', {
      method: 'POST',
      body: { mobile: '9111118804', password: newBsmPin }
    });
    assert(bsmLoginRes.status === 200 && bsmLoginRes.data?.success === true && !!bsmLoginRes.data?.token,
      'BSM logs in successfully via /api/hierarchy/login using the new 4-digit PIN (payload.password)');

    // RSM login with { mobile, pin }
    const rsmLoginRes = await apiRequest('/api/hierarchy/login', {
      method: 'POST',
      body: { mobile: '9111118802', pin: newRsmPin }
    });
    assert(rsmLoginRes.status === 200 && rsmLoginRes.data?.success === true && !!rsmLoginRes.data?.token,
      'RSM logs in successfully via /api/hierarchy/login using the new 4-digit PIN');

    console.log('\n--- 5. Old PINs No Longer Work ---');
    const asmOldLoginRes = await apiRequest('/api/hierarchy/login', {
      method: 'POST',
      body: { mobile: '9111118803', pin: INITIAL_PIN }
    });
    assert(asmOldLoginRes.status === 401 && asmOldLoginRes.data?.success === false,
      'Old PIN (1234) is completely rejected by the existing hierarchy login API (HTTP 401)');

    const bsmOldLoginRes = await apiRequest('/api/hierarchy/login', {
      method: 'POST',
      body: { mobile: '9111118804', pin: INITIAL_PIN }
    });
    assert(bsmOldLoginRes.status === 401 && bsmOldLoginRes.data?.success === false,
      'Old BSM PIN (1234) is completely rejected by the existing hierarchy login API (HTTP 401)');

    console.log('\n--- 6. Input Validation: Invalid Formats Rejected ---');
    // Non-numeric PIN rejected
    const nonNumericRes = await apiRequest(`/api/admin/hierarchy/users/${TEST_ASM_ID}/password`, {
      method: 'PUT',
      token: adminToken,
      body: { pin: 'abcd', confirmPin: 'abcd' }
    });
    assert(nonNumericRes.status === 400 && nonNumericRes.data?.message?.includes('4 numeric digits'),
      'Non-numeric PIN (abcd) is rejected with HTTP 400 Bad Request');

    // Too short (< 4 digits) rejected
    const tooShortRes = await apiRequest(`/api/admin/hierarchy/users/${TEST_ASM_ID}/password`, {
      method: 'PUT',
      token: adminToken,
      body: { pin: '123', confirmPin: '123' }
    });
    assert(tooShortRes.status === 400 && tooShortRes.data?.message?.includes('4 numeric digits'),
      'PIN shorter than 4 digits (123) is rejected with HTTP 400 Bad Request');

    // Too long (> 4 digits) rejected
    const tooLongRes = await apiRequest(`/api/admin/hierarchy/users/${TEST_ASM_ID}/password`, {
      method: 'PUT',
      token: adminToken,
      body: { pin: '12345', confirmPin: '12345' }
    });
    assert(tooLongRes.status === 400 && tooLongRes.data?.message?.includes('4 numeric digits'),
      'PIN longer than 4 digits (12345) is rejected with HTTP 400 Bad Request');

    // Confirmation mismatch rejected
    const mismatchRes = await apiRequest(`/api/admin/hierarchy/users/${TEST_ASM_ID}/password`, {
      method: 'PUT',
      token: adminToken,
      body: { pin: '3456', confirmPin: '9999' }
    });
    assert(mismatchRes.status === 400 && mismatchRes.data?.message?.includes('not match'),
      'Mismatched confirmation PIN is rejected with HTTP 400 Bad Request');

    // Empty body rejected
    const emptyBodyRes = await apiRequest(`/api/admin/hierarchy/users/${TEST_ASM_ID}/password`, {
      method: 'PUT',
      token: adminToken,
      body: {}
    });
    assert(emptyBodyRes.status === 400,
      'Empty request body is rejected with HTTP 400 Bad Request');

    console.log('\n--- 7. Deduplication: Single Canonical Endpoint & No Duplicate Route ---');
    // Verify canonical endpoint is functional
    const canonicalRes = await apiRequest(`/api/admin/hierarchy/users/${TEST_ASM_ID}/password`, {
      method: 'PUT',
      token: adminToken,
      body: { pin: '9876', confirmPin: '9876' }
    });
    assert(canonicalRes.status === 200,
      'Canonical endpoint PUT /api/admin/hierarchy/users/:id/password is active and operational (HTTP 200)');

    // Verify duplicate endpoint PUT /api/hierarchy/users/:id/password does NOT exist or handle admin updates
    const duplicateRes = await apiRequest(`/api/hierarchy/users/${TEST_ASM_ID}/password`, {
      method: 'PUT',
      token: adminToken,
      body: { pin: '9876', confirmPin: '9876' }
    });
    assert(duplicateRes.status === 404,
      'Removed duplicate endpoint PUT /api/hierarchy/users/:id/password cleanly returns HTTP 404 Not Found');

    console.log('\n--- 8. Invalid or Nonexistent User IDs Rejected ---');
    const notFoundRes = await apiRequest('/api/admin/hierarchy/users/9999999/password', {
      method: 'PUT',
      token: adminToken,
      body: { pin: '5555', confirmPin: '5555' }
    });
    assert(notFoundRes.status === 404 && notFoundRes.data?.success === false,
      'Nonexistent user ID is rejected with HTTP 404 Not Found');

    const invalidIdRes = await apiRequest('/api/admin/hierarchy/users/abc/password', {
      method: 'PUT',
      token: adminToken,
      body: { pin: '5555', confirmPin: '5555' }
    });
    assert(invalidIdRes.status === 400 && invalidIdRes.data?.success === false,
      'Invalid non-numeric user ID is rejected with HTTP 400 Bad Request');

    const negativeIdRes = await apiRequest('/api/admin/hierarchy/users/-10/password', {
      method: 'PUT',
      token: adminToken,
      body: { pin: '5555', confirmPin: '5555' }
    });
    assert(negativeIdRes.status === 400 && negativeIdRes.data?.success === false,
      'Negative user ID is rejected with HTTP 400 Bad Request');

    console.log('\n--- 9. Unauthorized Users Cannot Change Hierarchy PINs ---');
    // No token
    const noTokenRes = await apiRequest(`/api/admin/hierarchy/users/${TEST_ASM_ID}/password`, {
      method: 'PUT',
      body: { pin: '5555', confirmPin: '5555' }
    });
    assert(noTokenRes.status === 401,
      'Unauthenticated request without token is rejected with HTTP 401 Unauthorized');

    // BSM token attempting to change PIN
    const bsmUnauthorizedRes = await apiRequest(`/api/admin/hierarchy/users/${TEST_ASM_ID}/password`, {
      method: 'PUT',
      token: bsmToken,
      body: { pin: '5555', confirmPin: '5555' }
    });
    assert(bsmUnauthorizedRes.status === 403,
      'Non-admin (BSM) token is rejected with HTTP 403 Forbidden');

    // Fake tampered token
    const fakeToken = jwt.sign({ id: 1, role: 'admin' }, 'wrong_secret');
    const fakeTokenRes = await apiRequest(`/api/admin/hierarchy/users/${TEST_ASM_ID}/password`, {
      method: 'PUT',
      token: fakeToken,
      body: { pin: '5555', confirmPin: '5555' }
    });
    assert(fakeTokenRes.status === 401,
      'Tampered or invalid token signature is rejected with HTTP 401');

    console.log('\n--- 10. Admin Cannot Change a User Outside Authorized Territory Scope ---');
    // Scope header set to Diamond 8801, but target is BSM 8806 (under Diamond 8805)
    const outOfScopeRes = await apiRequest(`/api/admin/hierarchy/users/${TEST_OTHER_BSM_ID}/password`, {
      method: 'PUT',
      token: adminToken,
      headers: { 'X-Diamond-Scope': String(TEST_ZSM_ID) },
      body: { pin: '5555', confirmPin: '5555' }
    });
    assert(outOfScopeRes.status === 403 && outOfScopeRes.data?.message?.includes('outside selected Diamond territory'),
      'Admin request with active Diamond scope is rejected with HTTP 403 when user is outside scope');

    // In-scope change with Diamond scope works
    const inScopeRes = await apiRequest(`/api/admin/hierarchy/users/${TEST_BSM_ID}/password`, {
      method: 'PUT',
      token: adminToken,
      headers: { 'X-Diamond-Scope': String(TEST_ZSM_ID) },
      body: { pin: '7777', confirmPin: '7777' }
    });
    assert(inScopeRes.status === 200 && inScopeRes.data?.success === true,
      'Admin request with active Diamond scope succeeds for user inside the territory');

    console.log('\n--- 11. Super Admin and Protected Accounts (ZSM) Cannot Be Modified ---');
    // ZSM cannot be modified via this ASM/BSM/RSM endpoint
    const zsmProtectRes = await apiRequest(`/api/admin/hierarchy/users/${TEST_ZSM_ID}/password`, {
      method: 'PUT',
      token: adminToken,
      body: { pin: '6666', confirmPin: '6666' }
    });
    assert(zsmProtectRes.status === 400 && zsmProtectRes.data?.message?.includes('only permitted for ASM, BSM, and RSM'),
      'ZSM accounts are protected from modification through this endpoint (HTTP 400)');

    // Attempting to target admin ID in hierarchy endpoint
    const adminProtectRes = await apiRequest('/api/admin/hierarchy/users/1/password', {
      method: 'PUT',
      token: adminToken,
      body: { pin: '6666', confirmPin: '6666' }
    });
    assert(adminProtectRes.status === 404,
      'Super Admin account in admins table cannot be targeted via hierarchy_users endpoint (HTTP 404)');

    console.log('\n--- 12. Existing Hierarchy Login and Other APIs Continue Working ---');
    // ZSM login with original PIN continues working
    const zsmLoginRes = await apiRequest('/api/hierarchy/login', {
      method: 'POST',
      body: { mobile: '9111118801', pin: INITIAL_PIN }
    });
    assert(zsmLoginRes.status === 200 && zsmLoginRes.data?.success === true && !!zsmLoginRes.data?.token,
      'Existing ZSM login continues functioning seamlessly');

    // Hierarchy /api/hierarchy/me works with newly logged in ASM token
    const newAsmToken = asmLoginRes.data.token;
    const meRes = await apiRequest('/api/hierarchy/me', {
      method: 'GET',
      token: newAsmToken
    });
    assert(meRes.status === 200 && meRes.data?.user?.id === TEST_ASM_ID,
      'Existing /api/hierarchy/me endpoint works seamlessly with updated credentials');

    // General public APIs continue working
    const locationsRes = await apiRequest('/api/locations');
    assert(locationsRes.status === 200 && Array.isArray(locationsRes.data?.locations),
      'Public /api/locations endpoint continues working uninterrupted');

    console.log('\n--- 13. Unrelated User PINs Remain Untouched ---');
    const [zsmAfterRows]: any = await pool.query('SELECT password_hash FROM hierarchy_users WHERE id = ?', [TEST_ZSM_ID]);
    assert(zsmAfterRows[0].password_hash === initialHash,
      'Unrelated ZSM password_hash remains strictly unchanged and unmodified in DB');

    const [otherZsmAfterRows]: any = await pool.query('SELECT password_hash FROM hierarchy_users WHERE id = ?', [TEST_OTHER_ZSM_ID]);
    assert(otherZsmAfterRows[0].password_hash === initialHash,
      'Unrelated Diamond in other territory remains strictly unchanged and unmodified in DB');

  } finally {
    // Cleanup fixtures
    await pool.query('DELETE FROM hierarchy_users WHERE id IN (?, ?, ?, ?, ?, ?)', [
      TEST_ZSM_ID, TEST_RSM_ID, TEST_ASM_ID, TEST_BSM_ID, TEST_OTHER_ZSM_ID, TEST_OTHER_BSM_ID
    ]);
    await pool.end();
  }

  console.log('\n========================================================================');
  console.log(`📊 RESULTS: Total: ${totalTests} | Passed: ${passedTests} | Failed: ${failedTests}`);
  console.log('========================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Unhandled test suite error:', err);
  process.exit(1);
});
