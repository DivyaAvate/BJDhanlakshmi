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
  console.log('🧪 SELF-SERVICE PROFILE EDITING TEST SUITE (ZSM, RSM, ASM, BSM)');
  console.log('========================================================================\n');

  const pool = mysql.createPool(dbUrl);

  // Setup standalone Express app for integration testing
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

  // Helper for API requests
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
  const TEST_ZSM_ID = 9701;
  const TEST_RSM_ID = 9702;
  const TEST_ASM_ID = 9703;
  const TEST_BSM_ID = 9704;
  const TEST_OTHER_ID = 9705;

  let tokenZSM = '';
  let tokenRSM = '';
  let tokenASM = '';
  let tokenBSM = '';

  try {
    // ── 0. CLEANUP & FIXTURE SETUP ──
    await pool.query('DELETE FROM hierarchy_users WHERE id IN (?, ?, ?, ?, ?)', [
      TEST_ZSM_ID, TEST_RSM_ID, TEST_ASM_ID, TEST_BSM_ID, TEST_OTHER_ID
    ]);

    const pwdHash = await hashPassword('1234');

    // Insert ZSM (Diamond)
    await pool.query(
      `INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path, password_hash)
       VALUES (?, 'ZSM', NULL, 'Diamond QA', 'ZSM Diamond Manager', '9876541001', 'zsm_qa@dhanlakshmi.com', '101 Diamond Hub, Mumbai', '400001', 'Active', '/9701/', ?)`,
      [TEST_ZSM_ID, pwdHash]
    );

    // Insert RSM (Platinum)
    await pool.query(
      `INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path, password_hash)
       VALUES (?, 'RSM', ?, 'Platinum QA', 'RSM Platinum Manager', '9876541002', 'rsm_qa@dhanlakshmi.com', '202 Platinum Park, Pune', '411001', 'Active', '/9701/9702/', ?)`,
      [TEST_RSM_ID, TEST_ZSM_ID, pwdHash]
    );

    // Insert ASM (Gold)
    await pool.query(
      `INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path, password_hash)
       VALUES (?, 'ASM', ?, 'Gold QA', 'ASM Gold Manager', '9876541003', 'asm_qa@dhanlakshmi.com', '303 Gold Court, Nashik', '422001', 'Active', '/9701/9702/9703/', ?)`,
      [TEST_ASM_ID, TEST_RSM_ID, pwdHash]
    );

    // Insert BSM (Silver)
    await pool.query(
      `INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path, password_hash)
       VALUES (?, 'BSM', ?, 'Silver QA', 'BSM Silver Manager', '9876541004', 'bsm_qa@dhanlakshmi.com', '404 Silver Square, Thane', '400601', 'Active', '/9701/9702/9703/9704/', ?)`,
      [TEST_BSM_ID, TEST_ASM_ID, pwdHash]
    );

    // Insert Other User for uniqueness collisions
    await pool.query(
      `INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, email, address, pin_code, status, path, password_hash)
       VALUES (?, 'BSM', ?, 'Silver Other', 'Other Person', '9876541005', 'other_user@dhanlakshmi.com', '505 Other Colony', '400701', 'Active', '/9701/9702/9703/9705/', ?)`,
      [TEST_OTHER_ID, TEST_ASM_ID, pwdHash]
    );

    tokenZSM = generateHierarchyToken({ id: TEST_ZSM_ID, role: 'ZSM' });
    tokenRSM = generateHierarchyToken({ id: TEST_RSM_ID, role: 'RSM' });
    tokenASM = generateHierarchyToken({ id: TEST_ASM_ID, role: 'ASM' });
    tokenBSM = generateHierarchyToken({ id: TEST_BSM_ID, role: 'BSM' });

    // =========================================================================
    // SECTION 1: PROFILE RETRIEVAL (GET /api/hierarchy/me & GET /api/profile/me)
    // =========================================================================
    console.log('\n--- SECTION 1: Profile Retrieval for All Roles ---');

    // 1.1 ZSM
    const resZsmMe = await apiRequest('/api/hierarchy/me', { token: tokenZSM });
    assert(resZsmMe.status === 200, 'ZSM can fetch own profile (200 OK)');
    assert(resZsmMe.data?.user?.full_name === 'ZSM Diamond Manager', 'ZSM profile returns correct full_name');
    assert(resZsmMe.data?.user?.phone === '9876541001', 'ZSM profile returns correct phone');
    assert(resZsmMe.data?.user?.email === 'zsm_qa@dhanlakshmi.com', 'ZSM profile returns correct email');
    assert(resZsmMe.data?.user?.address === '101 Diamond Hub, Mumbai', 'ZSM profile returns correct address');
    assert(resZsmMe.data?.user?.pin_code === '400001', 'ZSM profile returns correct pin_code');
    assert(resZsmMe.data?.user?.role === 'ZSM', 'ZSM profile reports correct role');

    // 1.2 RSM
    const resRsmMe = await apiRequest('/api/hierarchy/me', { token: tokenRSM });
    assert(resRsmMe.status === 200, 'RSM can fetch own profile (200 OK)');
    assert(resRsmMe.data?.user?.full_name === 'RSM Platinum Manager', 'RSM profile returns correct full_name');
    assert(resRsmMe.data?.user?.role === 'RSM', 'RSM profile reports correct role');

    // 1.3 ASM
    const resAsmMe = await apiRequest('/api/hierarchy/me', { token: tokenASM });
    assert(resAsmMe.status === 200, 'ASM can fetch own profile (200 OK)');
    assert(resAsmMe.data?.user?.full_name === 'ASM Gold Manager', 'ASM profile returns correct full_name');
    assert(resAsmMe.data?.user?.role === 'ASM', 'ASM profile reports correct role');

    // 1.4 BSM
    const resBsmMe = await apiRequest('/api/hierarchy/me', { token: tokenBSM });
    assert(resBsmMe.status === 200, 'BSM can fetch own profile (200 OK)');
    assert(resBsmMe.data?.user?.full_name === 'BSM Silver Manager', 'BSM profile returns correct full_name');
    assert(resBsmMe.data?.user?.role === 'BSM', 'BSM profile reports correct role');
    assert(Array.isArray(resBsmMe.data?.user?.locations), 'BSM profile includes locations array');

    // 1.5 Alias endpoint GET /api/profile/me
    const resProfileMe = await apiRequest('/api/profile/me', { token: tokenZSM });
    assert(resProfileMe.status === 200, 'GET /api/profile/me alias works identically');
    assert(resProfileMe.data?.user?.id === TEST_ZSM_ID, 'GET /api/profile/me returns correct user ID');

    // 1.6 Unauthenticated / Invalid token
    const resNoToken = await apiRequest('/api/hierarchy/me');
    assert(resNoToken.status === 401, 'Unauthenticated request is rejected with 401');

    const resBadToken = await apiRequest('/api/hierarchy/me', { token: 'invalid.jwt.token' });
    assert(resBadToken.status === 401, 'Invalid token is rejected with 401');

    // =========================================================================
    // SECTION 2: SELF-SERVICE PROFILE UPDATES & PERSISTENCE
    // =========================================================================
    console.log('\n--- SECTION 2: Profile Updates & Persistence Across Roles ---');

    // 2.1 ZSM update
    const zsmUpdatePayload = {
      full_name: 'ZSM Rajesh Kumar',
      address: '777 Marine Drive, Floor 12, Mumbai',
      email: 'rajesh.zsm@dhanlakshmi.com',
      pin_code: '400020',
      phone: '9820000001'
    };
    const resZsmUpdate = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: zsmUpdatePayload
    });
    assert(resZsmUpdate.status === 200, 'ZSM can successfully update own profile (200 OK)');
    assert(resZsmUpdate.data?.user?.full_name === 'ZSM Rajesh Kumar', 'Updated ZSM full_name returned');
    assert(resZsmUpdate.data?.user?.phone === '9820000001', 'Updated ZSM phone returned');
    assert(resZsmUpdate.data?.user?.email === 'rajesh.zsm@dhanlakshmi.com', 'Updated ZSM email returned');
    assert(resZsmUpdate.data?.user?.address === '777 Marine Drive, Floor 12, Mumbai', 'Updated ZSM address returned');
    assert(resZsmUpdate.data?.user?.pin_code === '400020', 'Updated ZSM pin_code returned');

    // Verify persistence after reload
    const resZsmReload = await apiRequest('/api/hierarchy/me', { token: tokenZSM });
    assert(resZsmReload.data?.user?.full_name === 'ZSM Rajesh Kumar', 'ZSM changes persisted after reload');
    assert(resZsmReload.data?.user?.phone === '9820000001', 'ZSM phone persisted after reload');

    // 2.2 RSM update
    const rsmUpdatePayload = {
      full_name: 'RSM Amit Patil',
      address: '12 FC Road, Pune',
      email: 'amit.rsm@dhanlakshmi.com',
      pin_code: '411004',
      phone: '9820000002'
    };
    const resRsmUpdate = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenRSM,
      body: rsmUpdatePayload
    });
    assert(resRsmUpdate.status === 200, 'RSM can successfully update own profile (200 OK)');
    assert(resRsmUpdate.data?.user?.full_name === 'RSM Amit Patil', 'Updated RSM full_name returned');

    // 2.3 ASM update
    const asmUpdatePayload = {
      full_name: 'ASM Sunita Deshmukh',
      address: '45 Gangapur Road, Nashik',
      email: 'sunita.asm@dhanlakshmi.com',
      pin_code: '422005',
      phone: '9820000003'
    };
    const resAsmUpdate = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenASM,
      body: asmUpdatePayload
    });
    assert(resAsmUpdate.status === 200, 'ASM can successfully update own profile (200 OK)');
    assert(resAsmUpdate.data?.user?.full_name === 'ASM Sunita Deshmukh', 'Updated ASM full_name returned');

    // 2.4 BSM update via PUT /api/profile/me alias
    const bsmUpdatePayload = {
      full_name: 'BSM Vikram Shinde',
      address: '88 Pokhran Road, Thane',
      email: 'vikram.bsm@dhanlakshmi.com',
      pin_code: '400610',
      phone: '9820000004'
    };
    const resBsmUpdate = await apiRequest('/api/profile/me', {
      method: 'PUT',
      token: tokenBSM,
      body: bsmUpdatePayload
    });
    assert(resBsmUpdate.status === 200, 'BSM can update profile via /api/profile/me alias');
    assert(resBsmUpdate.data?.user?.full_name === 'BSM Vikram Shinde', 'Updated BSM full_name returned');

    // 2.5 Partial update: only updating address and pin_code
    const partialPayload = {
      address: '99 New Office Towers, Pune',
      pin_code: '411016'
    };
    const resPartial = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenRSM,
      body: partialPayload
    });
    assert(resPartial.status === 200, 'Partial update succeeds without passing full payload');
    assert(resPartial.data?.user?.address === '99 New Office Towers, Pune', 'Address updated');
    assert(resPartial.data?.user?.pin_code === '411016', 'PIN code updated');
    assert(resPartial.data?.user?.full_name === 'RSM Amit Patil', 'Unmodified full_name preserved');
    assert(resPartial.data?.user?.phone === '9820000002', 'Unmodified phone preserved');

    // 2.6 Clearing optional fields (setting address and email to empty string / null)
    const clearPayload = {
      address: '',
      email: ''
    };
    const resClear = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenRSM,
      body: clearPayload
    });
    assert(resClear.status === 200, 'Clearing optional fields succeeds');
    assert(resClear.data?.user?.address === null, 'Address cleared to null');
    assert(resClear.data?.user?.email === null, 'Email cleared to null');

    // =========================================================================
    // SECTION 3: INPUT VALIDATION ENFORCEMENT
    // =========================================================================
    console.log('\n--- SECTION 3: Input Validation Enforcement ---');

    // 3.1 Invalid phone format
    const resBadPhone1 = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: { phone: '12345' }
    });
    assert(resBadPhone1.status === 400, 'Reject short phone number (400 Bad Request)');

    const resBadPhone2 = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: { phone: '2345678901' }
    });
    assert(resBadPhone2.status === 400, 'Reject phone number not starting with 6, 7, 8, or 9 (400 Bad Request)');

    const resBadPhone3 = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: { phone: '' }
    });
    assert(resBadPhone3.status === 400, 'Reject empty phone number (cannot clear mandatory login phone)');

    // 3.2 Invalid email format
    const resBadEmail = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: { email: 'not-an-email-address' }
    });
    assert(resBadEmail.status === 400, 'Reject invalid email format (400 Bad Request)');

    // 3.3 Full Name length boundaries
    const resShortName = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: { full_name: 'X' }
    });
    assert(resShortName.status === 400, 'Reject full_name shorter than 2 characters (400 Bad Request)');

    const resLongName = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: { full_name: 'A'.repeat(256) }
    });
    assert(resLongName.status === 400, 'Reject full_name exceeding 255 characters (400 Bad Request)');

    // 3.4 PIN code length boundaries
    const resLongPin = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: { pin_code: '12345678901' }
    });
    assert(resLongPin.status === 400, 'Reject pin_code exceeding 10 characters (400 Bad Request)');

    // 3.5 Address length boundaries
    const resLongAddress = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: { address: 'A'.repeat(501) }
    });
    assert(resLongAddress.status === 400, 'Reject address exceeding 500 characters (400 Bad Request)');

    // 3.6 No fields provided
    const resNoFields = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: {}
    });
    assert(resNoFields.status === 400, 'Reject empty payload with no profile fields (400 Bad Request)');

    // =========================================================================
    // SECTION 4: UNIQUENESS & CONFLICT PROTECTION
    // =========================================================================
    console.log('\n--- SECTION 4: Uniqueness & Conflict Protection ---');

    // 4.1 Duplicate phone check: ZSM attempts to claim Other User's phone (9876541005)
    const resDupPhone = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: { phone: '9876541005' }
    });
    assert(resDupPhone.status === 409, 'Reject phone number registered to another user (409 Conflict)');

    // 4.2 Duplicate email check: ZSM attempts to claim Other User's email
    const resDupEmail = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: { email: 'other_user@dhanlakshmi.com' }
    });
    assert(resDupEmail.status === 409, 'Reject email address registered to another user (409 Conflict)');

    // 4.3 Self-collision check: ZSM submits own existing phone and email -> MUST SUCCEED (no false 409)
    const resSelfCollision = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: {
        phone: '9820000001', // ZSM's current phone
        email: 'rajesh.zsm@dhanlakshmi.com', // ZSM's current email
        full_name: 'ZSM Rajesh Kumar Confirmed'
      }
    });
    assert(resSelfCollision.status === 200, 'Self-retaining existing phone/email succeeds without 409 conflict');

    // =========================================================================
    // SECTION 5: IDOR & MASS ASSIGNMENT SECURITY CONTROLS
    // =========================================================================
    console.log('\n--- SECTION 5: IDOR & Mass Assignment Security Rules ---');

    // 5.1 IDOR attempt: ZSM passes id: 9704 (BSM) in body attempting to change BSM's name
    const resIdorAttempt = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: {
        id: TEST_BSM_ID,
        full_name: 'Hacked BSM Name'
      }
    });
    // Rejected because 'id' is a disallowed unexpected field
    assert(resIdorAttempt.status === 400, 'Passing unauthorized "id" field in payload is rejected (400 Bad Request)');

    // Verify BSM's name was NOT modified in database
    const [bsmCheckRows]: any = await pool.query('SELECT full_name FROM hierarchy_users WHERE id = ?', [TEST_BSM_ID]);
    assert(bsmCheckRows[0]?.full_name === 'BSM Vikram Shinde', 'BSM profile remained untouched (IDOR blocked)');

    // 5.2 Mass Assignment: Attempting to escalate role to ADMIN
    const resEscalateRole = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenBSM,
      body: {
        full_name: 'BSM Vikram Shinde',
        role: 'ADMIN'
      }
    });
    assert(resEscalateRole.status === 400, 'Attempting to change role is rejected (400 Bad Request)');
    const [bsmRoleCheck]: any = await pool.query('SELECT role FROM hierarchy_users WHERE id = ?', [TEST_BSM_ID]);
    assert(bsmRoleCheck[0]?.role === 'BSM', 'BSM role remained strictly BSM');

    // 5.3 Mass Assignment: Attempting to modify parent_id (hierarchy relationship)
    const resChangeParent = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenBSM,
      body: {
        parent_id: null
      }
    });
    assert(resChangeParent.status === 400, 'Attempting to change parent_id is rejected (400 Bad Request)');
    const [bsmParentCheck]: any = await pool.query('SELECT parent_id FROM hierarchy_users WHERE id = ?', [TEST_BSM_ID]);
    assert(bsmParentCheck[0]?.parent_id === TEST_ASM_ID, 'BSM parent_id remains intact');

    // 5.4 Mass Assignment: Attempting to modify status
    const resChangeStatus = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenBSM,
      body: {
        status: 'Suspended'
      }
    });
    assert(resChangeStatus.status === 400, 'Attempting to change account status is rejected (400 Bad Request)');

    // 5.5 Mass Assignment: Attempting to modify materialized path
    const resChangePath = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenBSM,
      body: {
        path: '/'
      }
    });
    assert(resChangePath.status === 400, 'Attempting to change materialized path is rejected (400 Bad Request)');

    // 5.6 Mass Assignment: Attempting to modify password/PIN through profile endpoint
    const resChangePassword = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenBSM,
      body: {
        password: 'hacked_password',
        pin: '9999'
      }
    });
    assert(resChangePassword.status === 400, 'Attempting to alter password/PIN through profile form is rejected (400 Bad Request)');

    // 5.7 Mass Assignment: Attempting to inject system name (name)
    const resChangeSystemName = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenBSM,
      body: {
        name: 'Diamond 999'
      }
    });
    assert(resChangeSystemName.status === 400, 'Attempting to change system identifier name is rejected (400 Bad Request)');

    // 5.8 Ensure ZSM cannot edit RSM via self-service endpoint
    // Caller's identity is strictly taken from JWT (req.hierarchyUser.id).
    // Updating as ZSM updates ZSM #9701, never RSM #9702.
    const resZsmUpdateAgain = await apiRequest('/api/hierarchy/me', {
      method: 'PUT',
      token: tokenZSM,
      body: {
        full_name: 'ZSM Final Name'
      }
    });
    assert(resZsmUpdateAgain.status === 200, 'ZSM updates self');
    const [rsmFinalCheck]: any = await pool.query('SELECT full_name FROM hierarchy_users WHERE id = ?', [TEST_RSM_ID]);
    assert(rsmFinalCheck[0]?.full_name === 'RSM Amit Patil', 'RSM was not affected by ZSM self-service update');

  } finally {
    // ── TEARDOWN & CLEANUP ──
    try {
      await pool.query('DELETE FROM hierarchy_users WHERE id IN (?, ?, ?, ?, ?)', [
        TEST_ZSM_ID, TEST_RSM_ID, TEST_ASM_ID, TEST_BSM_ID, TEST_OTHER_ID
      ]);
      await pool.end();
      server.close();
    } catch (e) {
      // ignore teardown errors
    }
  }

  console.log('\n========================================================================');
  console.log(`TEST SUMMARY: Total: ${totalTests} | Passed: ${passedTests} | Failed: ${failedTests}`);
  console.log('========================================================================');

  if (failedTests > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTestSuite().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
