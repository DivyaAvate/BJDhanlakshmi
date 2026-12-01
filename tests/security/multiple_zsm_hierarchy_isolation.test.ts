/**
 * Comprehensive Security & Isolation Test Suite
 * Multiple Independent Hierarchies under Multiple ZSMs (Diamond Managers)
 *
 * Verifies that Tree A and Tree B are completely isolated across all roles,
 * API endpoints, database lookups, reports, coupon distributions, and IDOR attacks.
 */

import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

dotenv.config();

const API_BASE = process.env.API_BASE || 'http://127.0.0.1:5002';
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';

let passedAssertions = 0;
let failedAssertions = 0;
const failureDetails: string[] = [];

function assert(condition: boolean, message: string) {
  if (condition) {
    passedAssertions++;
    console.log(`  [PASS] ${message}`);
  } else {
    failedAssertions++;
    console.error(`  [FAIL] ${message}`);
    failureDetails.push(message);
  }
}

async function apiRequest(endpoint: string, options: {
  method?: string;
  token?: string;
  body?: any;
} = {}): Promise<{ status: number; data: any }> {
  const url = `${API_BASE}${endpoint}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const fetchOptions: RequestInit = {
    method: options.method || 'GET',
    headers,
  };
  if (options.body) {
    fetchOptions.body = JSON.stringify(options.body);
  }

  try {
    const res = await fetch(url, fetchOptions);
    let data: any = null;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json();
    } else {
      data = await res.text();
    }
    return { status: res.status, data };
  } catch (err: any) {
    return { status: 0, data: { error: err.message } };
  }
}

async function main() {
  console.log('================================================================================');
  console.log(' AUDIT + TEST: MULTIPLE INDEPENDENT HIERARCHIES UNDER MULTIPLE ZSMs');
  console.log(' Target API: ' + API_BASE);
  console.log('================================================================================\n');

  const pool = mysql.createPool(process.env.DATABASE_URL || 'mysql://root:admin@127.0.0.1:3306/latest_dhanalkshmi_db');

  // Verify DB connection
  const [dbTest]: any = await pool.query('SELECT 1 as connected');
  assert(dbTest[0]?.connected === 1, 'Database connection established successfully');

  // ----------------------------------------------------------------------------
  // CLEANUP PREVIOUS TEST DATA (if any)
  // ----------------------------------------------------------------------------
  const testPhones = [
    '9800000001', '9800000002', '9800000003', '9800000004', '9800000005', '9800000006',
    '9800000007', '9800000008', '9800000009', '9800000010', '9800000011',
    '9800000021', '9800000022', '9800000023', '9800000024', '9800000025', '9800000026',
    '9800000027', '9800000028', '9800000029', '9800000030', '9800000031'
  ];
  const testCoupons = ['DMTESTA1001', 'DMTESTA2001', 'DMTESTB1001', 'DMTESTB2001'];

  async function cleanTestData() {
    await pool.query('DELETE FROM customer_coupons WHERE coupon_id IN (?)', [testCoupons]);
    await pool.query('DELETE FROM coupons WHERE id IN (?)', [testCoupons]);
    await pool.query('DELETE FROM customers WHERE mobile IN (?)', [
      ['9800000006', '9800000011', '9800000026', '9800000031']
    ]);
    await pool.query('DELETE FROM shop_assignment_audits WHERE retailer_id IN (SELECT id FROM retailers WHERE contact_no IN (?))', [
      ['9800000005', '9800000010', '9800000025', '9800000030']
    ]);
    await pool.query('DELETE FROM retailers WHERE contact_no IN (?)', [
      ['9800000005', '9800000010', '9800000025', '9800000030']
    ]);
    await pool.query('DELETE FROM bsm_locations WHERE bsm_id IN (SELECT id FROM hierarchy_users WHERE phone IN (?))', [testPhones]);
    await pool.query('DELETE FROM hierarchy_users WHERE phone IN (?)', [testPhones]);
  }

  await cleanTestData();
  console.log('[Setup] Prior test fixtures cleaned cleanly.\n');

  // ----------------------------------------------------------------------------
  // SECTION 2: CREATE TEST HIERARCHY (TREE A & TREE B)
  // ----------------------------------------------------------------------------
  console.log('--- SECTION 2: CREATING TWO INDEPENDENT ZSM TREES ---');
  const passwordHash = await bcrypt.hash('1234', 12);

  // Helper to insert hierarchy user
  async function insertUser(role: string, parentId: number | null, name: string, phone: string, parentPath: string | null = null) {
    const [res]: any = await pool.query(
      `INSERT INTO hierarchy_users (role, parent_id, name, full_name, phone, email, password_hash, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Active')`,
      [role, parentId, name, name + ' Operator', phone, `${phone}@test.com`, passwordHash]
    );
    const id = res.insertId;
    let path = `/${id}/`;
    if (parentPath) {
      path = `${parentPath}${id}/`;
    }
    await pool.query('UPDATE hierarchy_users SET path = ? WHERE id = ?', [path, id]);
    return { id, role, parent_id: parentId, name, phone, path };
  }

  // TREE A SEEDING
  const zsmA = await insertUser('ZSM', null, 'Diamond_TestA', '9800000001');
  const rsmA1 = await insertUser('RSM', zsmA.id, 'Platinum_TestA1', '9800000002', zsmA.path);
  const asmA1 = await insertUser('ASM', rsmA1.id, 'Gold_TestA1', '9800000003', rsmA1.path);
  const bsmA1 = await insertUser('BSM', asmA1.id, 'Silver_TestA1', '9800000004', asmA1.path);
  await pool.query('INSERT INTO bsm_locations (bsm_id, location_id) VALUES (?, ?)', [bsmA1.id, 31]); // Location 31

  const rsmA2 = await insertUser('RSM', zsmA.id, 'Platinum_TestA2', '9800000007', zsmA.path);
  const asmA2 = await insertUser('ASM', rsmA2.id, 'Gold_TestA2', '9800000008', rsmA2.path);
  const bsmA2 = await insertUser('BSM', asmA2.id, 'Silver_TestA2', '9800000009', asmA2.path);
  await pool.query('INSERT INTO bsm_locations (bsm_id, location_id) VALUES (?, ?)', [bsmA2.id, 32]); // Location 32

  // TREE B SEEDING
  const zsmB = await insertUser('ZSM', null, 'Diamond_TestB', '9800000021');
  const rsmB1 = await insertUser('RSM', zsmB.id, 'Platinum_TestB1', '9800000022', zsmB.path);
  const asmB1 = await insertUser('ASM', rsmB1.id, 'Gold_TestB1', '9800000023', rsmB1.path);
  const bsmB1 = await insertUser('BSM', asmB1.id, 'Silver_TestB1', '9800000024', asmB1.path);
  await pool.query('INSERT INTO bsm_locations (bsm_id, location_id) VALUES (?, ?)', [bsmB1.id, 31]); // SHARED Location 31!

  const rsmB2 = await insertUser('RSM', zsmB.id, 'Platinum_TestB2', '9800000027', zsmB.path);
  const asmB2 = await insertUser('ASM', rsmB2.id, 'Gold_TestB2', '9800000028', rsmB2.path);
  const bsmB2 = await insertUser('BSM', asmB2.id, 'Silver_TestB2', '9800000029', asmB2.path);
  await pool.query('INSERT INTO bsm_locations (bsm_id, location_id) VALUES (?, ?)', [bsmB2.id, 33]); // Location 33

  // Helper to insert retailer shop
  async function insertShop(shopName: string, contactNo: string, bsmId: number, locationId: number) {
    const [res]: any = await pool.query(
      `INSERT INTO retailers (shop_name, owner_name, contact_no, address, city, district, state, pin, role, status, payment_status, bsm_id, location_id)
       VALUES (?, ?, ?, '123 Market Rd', 'Pune', 'Pune', 'Maharashtra', '1234', 'Retailer', 'Active', 'Paid', ?, ?)`,
      [shopName, shopName + ' Owner', contactNo, bsmId, locationId]
    );
    return { id: res.insertId, shop_name: shopName, contact_no: contactNo, bsm_id: bsmId, location_id: locationId };
  }

  const shopA1 = await insertShop('Shop_Alpha_1', '9800000005', bsmA1.id, 31);
  const shopA2 = await insertShop('Shop_Alpha_2', '9800000010', bsmA2.id, 32);

  const shopB1 = await insertShop('Shop_Beta_1', '9800000025', bsmB1.id, 31); // SHARED Location 31!
  const shopB2 = await insertShop('Shop_Beta_2', '9800000030', bsmB2.id, 33);

  // Helper to insert customer & assigned coupon
  async function insertCustomerAndCoupon(custName: string, custMobile: string, couponId: string, shopId: number, bsmId: number, locationId: number, loanNo: string, amount: number) {
    const [custRes]: any = await pool.query(
      `INSERT INTO customers (name, mobile) VALUES (?, ?)`,
      [custName, custMobile]
    );
    const customerId = custRes.insertId;

    await pool.query(
      `INSERT INTO coupons (id, serial_no, retailer_id, bsm_id, location_id, status)
       VALUES (?, ?, ?, ?, ?, 'Assigned')`,
      [couponId, couponId, shopId, bsmId, locationId]
    );

    await pool.query(
      `INSERT INTO customer_coupons (customer_id, coupon_id, loan_number, amount, assigned_at)
       VALUES (?, ?, ?, ?, NOW())`,
      [customerId, couponId, loanNo, amount]
    );

    return { id: customerId, name: custName, mobile: custMobile, coupon_id: couponId };
  }

  const customerA1 = await insertCustomerAndCoupon('Customer_Alpha_1', '9800000006', 'DMTESTA1001', shopA1.id, bsmA1.id, 31, 'LN-A1', 1500);
  const customerA2 = await insertCustomerAndCoupon('Customer_Alpha_2', '9800000011', 'DMTESTA2001', shopA2.id, bsmA2.id, 32, 'LN-A2', 2500);

  const customerB1 = await insertCustomerAndCoupon('Customer_Beta_1', '9800000026', 'DMTESTB1001', shopB1.id, bsmB1.id, 31, 'LN-B1', 1800);
  const customerB2 = await insertCustomerAndCoupon('Customer_Beta_2', '9800000031', 'DMTESTB2001', shopB2.id, bsmB2.id, 33, 'LN-B2', 2800);

  console.log(`[Setup] Tree A created: ZSM-A (ID ${zsmA.id}) -> RSM-A1 (${rsmA1.id}), RSM-A2 (${rsmA2.id}) -> Shops (${shopA1.id}, ${shopA2.id})`);
  console.log(`[Setup] Tree B created: ZSM-B (ID ${zsmB.id}) -> RSM-B1 (${rsmB1.id}), RSM-B2 (${rsmB2.id}) -> Shops (${shopB1.id}, ${shopB2.id})\n`);

  // ----------------------------------------------------------------------------
  // SECTION 3: DATABASE OWNERSHIP TEST
  // ----------------------------------------------------------------------------
  console.log('--- SECTION 3: DATABASE RELATIONSHIP & PATH VERIFICATION ---');
  assert(zsmA.path === `/${zsmA.id}/`, `ZSM-A path is root materialized path: ${zsmA.path}`);
  assert(rsmA1.path === `/${zsmA.id}/${rsmA1.id}/`, `RSM-A1 path reflects parent ZSM-A: ${rsmA1.path}`);
  assert(asmA1.path === `/${zsmA.id}/${rsmA1.id}/${asmA1.id}/`, `ASM-A1 path reflects RSM-A1: ${asmA1.path}`);
  assert(bsmA1.path === `/${zsmA.id}/${rsmA1.id}/${asmA1.id}/${bsmA1.id}/`, `BSM-A1 path reflects ASM-A1: ${bsmA1.path}`);

  assert(zsmB.path === `/${zsmB.id}/`, `ZSM-B path is root materialized path: ${zsmB.path}`);
  assert(rsmB1.path === `/${zsmB.id}/${rsmB1.id}/`, `RSM-B1 path reflects parent ZSM-B: ${rsmB1.path}`);
  assert(asmB1.path === `/${zsmB.id}/${rsmB1.id}/${asmB1.id}/`, `ASM-B1 path reflects RSM-B1: ${asmB1.path}`);
  assert(bsmB1.path === `/${zsmB.id}/${rsmB1.id}/${asmB1.id}/${bsmB1.id}/`, `BSM-B1 path reflects ASM-B1: ${bsmB1.path}`);

  assert(!rsmA1.path.startsWith(zsmB.path), 'Tree A nodes do not start with Tree B path');
  assert(!rsmB1.path.startsWith(zsmA.path), 'Tree B nodes do not start with Tree A path');

  // Verify Shop to BSM links
  assert(shopA1.bsm_id === bsmA1.id, `Shop-A1 linked directly to BSM-A1 (${bsmA1.id})`);
  assert(shopB1.bsm_id === bsmB1.id, `Shop-B1 linked directly to BSM-B1 (${bsmB1.id})`);
  assert(shopA1.bsm_id !== shopB1.bsm_id, 'Shop-A1 and Shop-B1 have distinct BSM ownership');

  // ----------------------------------------------------------------------------
  // AUTHENTICATION FOR TEST OPERATORS
  // ----------------------------------------------------------------------------
  console.log('\n--- AUTHENTICATING TEST OPERATORS VIA API ---');
  async function loginOperator(phone: string) {
    const res = await apiRequest('/api/hierarchy/login', {
      method: 'POST',
      body: { mobile: phone, password: '1234' }
    });
    return res.data?.token as string;
  }

  const tokenZsmA = await loginOperator('9800000001');
  const tokenZsmB = await loginOperator('9800000021');
  const tokenRsmA1 = await loginOperator('9800000002');
  const tokenAsmA1 = await loginOperator('9800000003');
  const tokenBsmA1 = await loginOperator('9800000004');
  const tokenBsmB1 = await loginOperator('9800000024');

  // Admin token
  const tokenAdmin = jwt.sign({ id: 1, role: 'admin' }, JWT_SECRET, { expiresIn: '8h' });

  assert(Boolean(tokenZsmA), 'ZSM-A successfully authenticated via /api/hierarchy/login');
  assert(Boolean(tokenZsmB), 'ZSM-B successfully authenticated via /api/hierarchy/login');
  assert(Boolean(tokenBsmA1), 'BSM-A1 successfully authenticated via /api/hierarchy/login');
  assert(Boolean(tokenBsmB1), 'BSM-B1 successfully authenticated via /api/hierarchy/login');

  // ----------------------------------------------------------------------------
  // SECTION 4: ZSM-A ISOLATION TEST
  // ----------------------------------------------------------------------------
  console.log('\n--- SECTION 4: ZSM-A ISOLATION TESTS (ALLOW TREE A, DENY TREE B) ---');

  // 4.1 ZSM-A /api/hierarchy/me/children
  const zsmAChildren = await apiRequest('/api/hierarchy/me/children', { token: tokenZsmA });
  const aChildIds = (zsmAChildren.data?.children || []).map((c: any) => c.id);
  assert(aChildIds.includes(rsmA1.id) && aChildIds.includes(rsmA2.id), 'ZSM-A /me/children returns RSM-A1 and RSM-A2');
  assert(!aChildIds.includes(rsmB1.id) && !aChildIds.includes(rsmB2.id), 'ZSM-A /me/children strictly EXCLUDES RSM-B1 and RSM-B2');

  // 4.2 ZSM-A /api/hierarchy/me/tree
  const zsmATree = await apiRequest('/api/hierarchy/me/tree', { token: tokenZsmA });
  const treeAStr = JSON.stringify(zsmATree.data);
  assert(treeAStr.includes(rsmA1.name) && treeAStr.includes(bsmA1.name), 'ZSM-A tree includes Tree A descendants');
  assert(!treeAStr.includes('Diamond_TestB') && !treeAStr.includes('Platinum_TestB'), 'ZSM-A tree strictly EXCLUDES all Tree B nodes');

  // 4.3 ZSM-A /api/hierarchy/shops
  const zsmAShops = await apiRequest('/api/hierarchy/shops', { token: tokenZsmA });
  const aShopIds = (zsmAShops.data?.shops || []).map((s: any) => s.id);
  assert(aShopIds.includes(shopA1.id) && aShopIds.includes(shopA2.id), 'ZSM-A /shops lists Shop-A1 and Shop-A2');
  assert(!aShopIds.includes(shopB1.id) && !aShopIds.includes(shopB2.id), 'ZSM-A /shops strictly EXCLUDES Shop-B1 and Shop-B2');

  // 4.4 ZSM-A /api/hierarchy/customers
  const zsmACustomers = await apiRequest('/api/hierarchy/customers', { token: tokenZsmA });
  const aCustMobiles = (zsmACustomers.data?.customers || []).map((c: any) => c.mobile);
  assert(aCustMobiles.includes('9800000006') && aCustMobiles.includes('9800000011'), 'ZSM-A /customers lists Customer-A1 and Customer-A2');
  assert(!aCustMobiles.includes('9800000026') && !aCustMobiles.includes('9800000031'), 'ZSM-A /customers strictly EXCLUDES Customer-B1 and Customer-B2');

  // 4.5 ZSM-A /api/hierarchy/reports/overview
  const zsmAOverview = await apiRequest('/api/hierarchy/reports/overview', { token: tokenZsmA });
  assert(zsmAOverview.data?.hierarchy?.direct_children === 2, 'ZSM-A overview reports direct_children = 2 (RSM-A1, RSM-A2 only)');
  assert(zsmAOverview.data?.hierarchy?.rsm === 2, 'ZSM-A overview reports rsm = 2');
  assert(zsmAOverview.data?.hierarchy?.asm === 2, 'ZSM-A overview reports asm = 2');
  assert(zsmAOverview.data?.hierarchy?.bsm === 2, 'ZSM-A overview reports bsm = 2');

  // ----------------------------------------------------------------------------
  // SECTION 5: ZSM-B ISOLATION TEST
  // ----------------------------------------------------------------------------
  console.log('\n--- SECTION 5: ZSM-B ISOLATION TESTS (ALLOW TREE B, DENY TREE A) ---');

  // 5.1 ZSM-B /api/hierarchy/me/children
  const zsmBChildren = await apiRequest('/api/hierarchy/me/children', { token: tokenZsmB });
  const bChildIds = (zsmBChildren.data?.children || []).map((c: any) => c.id);
  assert(bChildIds.includes(rsmB1.id) && bChildIds.includes(rsmB2.id), 'ZSM-B /me/children returns RSM-B1 and RSM-B2');
  assert(!bChildIds.includes(rsmA1.id) && !bChildIds.includes(rsmA2.id), 'ZSM-B /me/children strictly EXCLUDES RSM-A1 and RSM-A2');

  // 5.2 ZSM-B /api/hierarchy/shops
  const zsmBShops = await apiRequest('/api/hierarchy/shops', { token: tokenZsmB });
  const bShopIds = (zsmBShops.data?.shops || []).map((s: any) => s.id);
  assert(bShopIds.includes(shopB1.id) && bShopIds.includes(shopB2.id), 'ZSM-B /shops lists Shop-B1 and Shop-B2');
  assert(!bShopIds.includes(shopA1.id) && !bShopIds.includes(shopA2.id), 'ZSM-B /shops strictly EXCLUDES Shop-A1 and Shop-A2');

  // 5.3 ZSM-B /api/hierarchy/customers
  const zsmBCustomers = await apiRequest('/api/hierarchy/customers', { token: tokenZsmB });
  const bCustMobiles = (zsmBCustomers.data?.customers || []).map((c: any) => c.mobile);
  assert(bCustMobiles.includes('9800000026') && bCustMobiles.includes('9800000031'), 'ZSM-B /customers lists Customer-B1 and Customer-B2');
  assert(!bCustMobiles.includes('9800000006') && !bCustMobiles.includes('9800000011'), 'ZSM-B /customers strictly EXCLUDES Customer-A1 and Customer-A2');

  // ----------------------------------------------------------------------------
  // SECTION 6: IDOR / DIRECT URL SECURITY TEST
  // ----------------------------------------------------------------------------
  console.log('\n--- SECTION 6: IDOR / DIRECT URL CROSS-TREE ATTACK TESTS ---');

  // 6.1 ZSM-A requesting Tree B users directly
  const idorRsmB = await apiRequest(`/api/hierarchy/users/${rsmB1.id}`, { token: tokenZsmA });
  assert(idorRsmB.status === 403, `ZSM-A -> GET /users/${rsmB1.id} (RSM-B1) denied with HTTP 403 (${idorRsmB.data?.message})`);

  const idorAsmB = await apiRequest(`/api/hierarchy/users/${asmB1.id}`, { token: tokenZsmA });
  assert(idorAsmB.status === 403, `ZSM-A -> GET /users/${asmB1.id} (ASM-B1) denied with HTTP 403`);

  const idorBsmB = await apiRequest(`/api/hierarchy/users/${bsmB1.id}`, { token: tokenZsmA });
  assert(idorBsmB.status === 403, `ZSM-A -> GET /users/${bsmB1.id} (BSM-B1) denied with HTTP 403`);

  // 6.2 ZSM-A requesting Tree B shops directly
  const idorShopB = await apiRequest(`/api/hierarchy/shops/${shopB1.id}`, { token: tokenZsmA });
  assert(idorShopB.status === 403, `ZSM-A -> GET /shops/${shopB1.id} (Shop-B1) denied with HTTP 403 (${idorShopB.data?.message})`);

  const idorShopReportB = await apiRequest(`/api/hierarchy/reports/shops/${shopB1.id}`, { token: tokenZsmA });
  assert(idorShopReportB.status === 403, `ZSM-A -> GET /reports/shops/${shopB1.id} denied with HTTP 403`);

  // 6.3 ZSM-A requesting Tree B customer details directly
  const idorCustReportB = await apiRequest(`/api/hierarchy/reports/customers/${customerB1.id}`, { token: tokenZsmA });
  assert(idorCustReportB.status === 403, `ZSM-A -> GET /reports/customers/${customerB1.id} denied with HTTP 403`);

  // 6.4 ZSM-A requesting Tree B coupon customer assignments directly
  const idorCpnDistCustB = await apiRequest(`/api/hierarchy/coupons/distribution/customers?retailer_id=${shopB1.id}`, { token: tokenZsmA });
  assert(idorCpnDistCustB.status === 403, `ZSM-A -> GET /coupons/distribution/customers?retailer_id=${shopB1.id} denied with HTTP 403`);

  // 6.5 ZSM-A requesting Tree B shop assignment history
  const idorHistB = await apiRequest(`/api/hierarchy/shops/${shopB1.id}/assignment-history`, { token: tokenZsmA });
  assert(idorHistB.status === 403, `ZSM-A -> GET /shops/${shopB1.id}/assignment-history denied with HTTP 403`);

  // 6.6 Symmetrical test: ZSM-B requesting Tree A entities directly
  const idorRsmA = await apiRequest(`/api/hierarchy/users/${rsmA1.id}`, { token: tokenZsmB });
  assert(idorRsmA.status === 403, `ZSM-B -> GET /users/${rsmA1.id} (RSM-A1) denied with HTTP 403`);

  const idorShopA = await apiRequest(`/api/hierarchy/shops/${shopA1.id}`, { token: tokenZsmB });
  assert(idorShopA.status === 403, `ZSM-B -> GET /shops/${shopA1.id} (Shop-A1) denied with HTTP 403`);

  const idorCustReportA = await apiRequest(`/api/hierarchy/reports/customers/${customerA1.id}`, { token: tokenZsmB });
  assert(idorCustReportA.status === 403, `ZSM-B -> GET /reports/customers/${customerA1.id} denied with HTTP 403`);

  // ----------------------------------------------------------------------------
  // SECTION 7: CREATE CHILD SECURITY TEST
  // ----------------------------------------------------------------------------
  console.log('\n--- SECTION 7: CREATE CHILD CROSS-TREE SECURITY TESTS ---');

  // ZSM cannot create an ASM directly (violates role hierarchy: ZSM can only create RSM)
  const invalidRoleCreate = await apiRequest('/api/hierarchy/children', {
    method: 'POST',
    token: tokenZsmA,
    body: {
      role: 'ASM',
      name: 'Illegal_ASM',
      full_name: 'Illegal ASM',
      phone: '9899999901',
      pin: '1234'
    }
  });
  assert(invalidRoleCreate.status === 403, `ZSM-A attempting to create ASM directly rejected with HTTP 403 (${invalidRoleCreate.data?.message})`);

  // BSM attempting to create any child
  const bsmCreateChild = await apiRequest('/api/hierarchy/children', {
    method: 'POST',
    token: tokenBsmA1,
    body: {
      role: 'RSM',
      name: 'BSM_Child',
      phone: '9899999902',
      pin: '1234'
    }
  });
  assert(bsmCreateChild.status === 403, `BSM-A1 attempting to create child rejected with HTTP 403 (${bsmCreateChild.data?.message})`);

  // ----------------------------------------------------------------------------
  // SECTION 8: EDIT SECURITY TEST
  // ----------------------------------------------------------------------------
  console.log('\n--- SECTION 8: CROSS-TREE PROFILE EDIT SECURITY TESTS ---');

  // ZSM-A attempts to edit RSM-B1
  const editRsmB = await apiRequest(`/api/hierarchy/users/${rsmB1.id}`, {
    method: 'PUT',
    token: tokenZsmA,
    body: { full_name: 'Hacked Name' }
  });
  assert(editRsmB.status === 403, `ZSM-A -> PUT /users/${rsmB1.id} denied with HTTP 403 (${editRsmB.data?.message})`);

  // ZSM-A attempts to edit Shop-B1
  const editShopB = await apiRequest(`/api/hierarchy/shops/${shopB1.id}`, {
    method: 'PUT',
    token: tokenZsmA,
    body: { shop_name: 'Hacked Shop Name' }
  });
  assert(editShopB.status === 403, `ZSM-A -> PUT /shops/${shopB1.id} denied with HTTP 403 (${editShopB.data?.message})`);

  // ZSM-B attempts to edit RSM-A1
  const editRsmA = await apiRequest(`/api/hierarchy/users/${rsmA1.id}`, {
    method: 'PUT',
    token: tokenZsmB,
    body: { full_name: 'Hacked Name' }
  });
  assert(editRsmA.status === 403, `ZSM-B -> PUT /users/${rsmA1.id} denied with HTTP 403`);

  // ----------------------------------------------------------------------------
  // SECTION 9: DEACTIVATE / STATUS SECURITY TEST
  // ----------------------------------------------------------------------------
  console.log('\n--- SECTION 9: CROSS-TREE STATUS CHANGE SECURITY TESTS ---');

  // ZSM-A attempts to suspend RSM-B1
  const statusRsmB = await apiRequest(`/api/hierarchy/users/${rsmB1.id}/status`, {
    method: 'PUT',
    token: tokenZsmA,
    body: { status: 'Suspended' }
  });
  assert(statusRsmB.status === 403, `ZSM-A -> PUT /users/${rsmB1.id}/status denied with HTTP 403`);

  // ZSM-A attempts self-deactivation
  const selfDeactivate = await apiRequest(`/api/hierarchy/users/${zsmA.id}/status`, {
    method: 'PUT',
    token: tokenZsmA,
    body: { status: 'Inactive' }
  });
  assert(selfDeactivate.status === 403, `ZSM-A self-deactivation denied with HTTP 403 (${selfDeactivate.data?.message})`);

  // ----------------------------------------------------------------------------
  // SECTION 10: PIN RESET SECURITY TEST
  // ----------------------------------------------------------------------------
  console.log('\n--- SECTION 10: PIN RESET SECURITY TESTS ---');

  // 10.1 ZSM-A resets own direct subordinate RSM-A1 (ALLOWED)
  const pinResetOwn = await apiRequest(`/api/hierarchy/users/${rsmA1.id}/pin`, {
    method: 'PUT',
    token: tokenZsmA,
    body: { pin: '9876' }
  });
  assert(pinResetOwn.status === 200, `ZSM-A -> reset direct child RSM-A1 PIN allowed (HTTP 200)`);

  // 10.2 ZSM-A resets cross-tree RSM-B1 (DENIED)
  const pinResetCross = await apiRequest(`/api/hierarchy/users/${rsmB1.id}/pin`, {
    method: 'PUT',
    token: tokenZsmA,
    body: { pin: '9876' }
  });
  assert(pinResetCross.status === 403, `ZSM-A -> reset cross-tree RSM-B1 PIN denied with HTTP 403 (${pinResetCross.data?.message})`);

  // 10.3 ZSM-A resets non-direct subordinate ASM-A1 (DENIED - ZSM can only reset direct Platinum/RSM)
  const pinResetNonDirect = await apiRequest(`/api/hierarchy/users/${asmA1.id}/pin`, {
    method: 'PUT',
    token: tokenZsmA,
    body: { pin: '9876' }
  });
  assert(pinResetNonDirect.status === 403, `ZSM-A -> reset non-direct ASM-A1 PIN denied with HTTP 403 (${pinResetNonDirect.data?.message})`);

  // 10.4 ZSM-A resets shop PIN directly (DENIED - Only Silver or Admin can reset shop PIN)
  const pinResetShopZsm = await apiRequest(`/api/hierarchy/shops/${shopA1.id}/pin`, {
    method: 'PUT',
    token: tokenZsmA,
    body: { pin: '9876' }
  });
  assert(pinResetShopZsm.status === 403, `ZSM-A -> reset Shop-A1 PIN denied with HTTP 403 (${pinResetShopZsm.data?.message})`);

  // 10.5 BSM-A1 resets own Shop-A1 PIN (ALLOWED)
  const pinResetShopBsmOwn = await apiRequest(`/api/hierarchy/shops/${shopA1.id}/pin`, {
    method: 'PUT',
    token: tokenBsmA1,
    body: { pin: '4321' }
  });
  assert(pinResetShopBsmOwn.status === 200, `BSM-A1 -> reset own Shop-A1 PIN allowed (HTTP 200)`);

  // 10.6 BSM-A1 resets cross-tree Shop-B1 PIN (DENIED)
  const pinResetShopBsmCross = await apiRequest(`/api/hierarchy/shops/${shopB1.id}/pin`, {
    method: 'PUT',
    token: tokenBsmA1,
    body: { pin: '4321' }
  });
  assert(pinResetShopBsmCross.status === 403, `BSM-A1 -> reset cross-tree Shop-B1 PIN denied with HTTP 403 (${pinResetShopBsmCross.data?.message})`);

  // ----------------------------------------------------------------------------
  // SECTION 11 & 18: COUPON DISTRIBUTION & LOCATION ISOLATION
  // ----------------------------------------------------------------------------
  console.log('\n--- SECTION 11 & 18: COUPON DISTRIBUTION & LOCATION ISOLATION TESTS ---');

  // Level 1: Location Summary
  const distLocA = await apiRequest('/api/hierarchy/coupons/distribution/locations', { token: tokenZsmA });
  const aSummary = distLocA.data?.summary;
  assert(aSummary?.total_coupons === 2, `ZSM-A coupon distribution locations summary total_coupons = 2 (only Tree A coupons)`);

  const distLocB = await apiRequest('/api/hierarchy/coupons/distribution/locations', { token: tokenZsmB });
  const bSummary = distLocB.data?.summary;
  assert(bSummary?.total_coupons === 2, `ZSM-B coupon distribution locations summary total_coupons = 2 (only Tree B coupons)`);

  // Level 2: Shared Location 31 Retailers query
  // Both Shop-A1 and Shop-B1 are assigned Location ID 31!
  const distRetA31 = await apiRequest('/api/hierarchy/coupons/distribution/retailers?location_id=31', { token: tokenZsmA });
  const retA31List = (distRetA31.data?.retailers || []).map((r: any) => r.retailer_id);
  assert(retA31List.includes(shopA1.id), 'ZSM-A queries shared location 31: returns own Shop-A1');
  assert(!retA31List.includes(shopB1.id), 'ZSM-A queries shared location 31: strictly EXCLUDES cross-tree Shop-B1');

  const distRetB31 = await apiRequest('/api/hierarchy/coupons/distribution/retailers?location_id=31', { token: tokenZsmB });
  const retB31List = (distRetB31.data?.retailers || []).map((r: any) => r.retailer_id);
  assert(retB31List.includes(shopB1.id), 'ZSM-B queries shared location 31: returns own Shop-B1');
  assert(!retB31List.includes(shopA1.id), 'ZSM-B queries shared location 31: strictly EXCLUDES cross-tree Shop-A1');

  // Level 3: Retailer customer coupons
  const distCustA1 = await apiRequest(`/api/hierarchy/coupons/distribution/customers?retailer_id=${shopA1.id}`, { token: tokenZsmA });
  assert(distCustA1.status === 200, `ZSM-A accesses own Shop-A1 customer coupons (HTTP 200)`);
  assert(distCustA1.data?.summary?.total_customer_coupons === 1, `ZSM-A Shop-A1 summary shows 1 coupon`);

  const distCustCross = await apiRequest(`/api/hierarchy/coupons/distribution/customers?retailer_id=${shopB1.id}`, { token: tokenZsmA });
  assert(distCustCross.status === 403, `ZSM-A requesting cross-tree Shop-B1 customer coupons denied with HTTP 403`);

  // ----------------------------------------------------------------------------
  // SECTION 12: CUSTOMER TRACEABILITY TEST
  // ----------------------------------------------------------------------------
  console.log('\n--- SECTION 12: CUSTOMER TRACEABILITY TESTS ---');
  const [traceA]: any = await pool.query(`
    SELECT
      cust.name as customer_name,
      r.shop_name,
      bsm.name as bsm_name,
      asm.name as asm_name,
      rsm.name as rsm_name,
      zsm.name as zsm_name
    FROM customer_coupons cc
    JOIN customers cust ON cc.customer_id = cust.id
    JOIN coupons c ON cc.coupon_id = c.id
    JOIN retailers r ON c.retailer_id = r.id
    JOIN hierarchy_users bsm ON r.bsm_id = bsm.id
    JOIN hierarchy_users asm ON bsm.parent_id = asm.id
    JOIN hierarchy_users rsm ON asm.parent_id = rsm.id
    JOIN hierarchy_users zsm ON rsm.parent_id = zsm.id
    WHERE cust.id = ?
  `, [customerA1.id]);

  assert(traceA.length === 1, 'Traceability path fully resolved from Customer-A1 to ZSM-A');
  assert(traceA[0]?.zsm_name === 'Diamond_TestA', `Customer-A1 traces strictly to Diamond_TestA (${traceA[0]?.zsm_name})`);
  assert(traceA[0]?.bsm_name === 'Silver_TestA1', `Customer-A1 traces through Silver_TestA1`);

  const [traceB]: any = await pool.query(`
    SELECT
      cust.name as customer_name,
      r.shop_name,
      bsm.name as bsm_name,
      asm.name as asm_name,
      rsm.name as rsm_name,
      zsm.name as zsm_name
    FROM customer_coupons cc
    JOIN customers cust ON cc.customer_id = cust.id
    JOIN coupons c ON cc.coupon_id = c.id
    JOIN retailers r ON c.retailer_id = r.id
    JOIN hierarchy_users bsm ON r.bsm_id = bsm.id
    JOIN hierarchy_users asm ON bsm.parent_id = asm.id
    JOIN hierarchy_users rsm ON asm.parent_id = rsm.id
    JOIN hierarchy_users zsm ON rsm.parent_id = zsm.id
    WHERE cust.id = ?
  `, [customerB1.id]);

  assert(traceB.length === 1, 'Traceability path fully resolved from Customer-B1 to ZSM-B');
  assert(traceB[0]?.zsm_name === 'Diamond_TestB', `Customer-B1 traces strictly to Diamond_TestB (${traceB[0]?.zsm_name})`);
  assert(traceB[0]?.bsm_name === 'Silver_TestB1', `Customer-B1 traces through Silver_TestB1`);

  // ----------------------------------------------------------------------------
  // SECTION 13: SHOP ISOLATION TEST (BSM-A1 vs BSM-B1)
  // ----------------------------------------------------------------------------
  console.log('\n--- SECTION 13: SHOP ISOLATION (BSM-A1 vs BSM-B1) ---');

  const bsmAOwnShop = await apiRequest(`/api/hierarchy/shops/${shopA1.id}`, { token: tokenBsmA1 });
  assert(bsmAOwnShop.status === 200, `BSM-A1 accesses own Shop-A1 (HTTP 200)`);

  const bsmACrossShop = await apiRequest(`/api/hierarchy/shops/${shopB1.id}`, { token: tokenBsmA1 });
  assert(bsmACrossShop.status === 403, `BSM-A1 -> GET /shops/${shopB1.id} denied with HTTP 403 (${bsmACrossShop.data?.message})`);

  const bsmACrossShopEdit = await apiRequest(`/api/hierarchy/shops/${shopB1.id}`, {
    method: 'PUT',
    token: tokenBsmA1,
    body: { shop_name: 'Hacked Shop' }
  });
  assert(bsmACrossShopEdit.status === 403, `BSM-A1 -> PUT /shops/${shopB1.id} denied with HTTP 403`);

  const bsmACrossShopReport = await apiRequest(`/api/hierarchy/reports/shops/${shopB1.id}`, { token: tokenBsmA1 });
  assert(bsmACrossShopReport.status === 403, `BSM-A1 -> GET /reports/shops/${shopB1.id} denied with HTTP 403`);

  // ----------------------------------------------------------------------------
  // SECTION 14: LOWER-LEVEL ISOLATION
  // ----------------------------------------------------------------------------
  console.log('\n--- SECTION 14: LOWER-LEVEL ISOLATION (RSM-A1, ASM-A1, BSM-A1) ---');

  // RSM-A1 accessing RSM-A2 (peer subordinate under same ZSM)
  const rsmPeerAccess = await apiRequest(`/api/hierarchy/users/${rsmA2.id}`, { token: tokenRsmA1 });
  assert(rsmPeerAccess.status === 403, `RSM-A1 accessing peer RSM-A2 denied with HTTP 403 (${rsmPeerAccess.data?.message})`);

  // RSM-A1 accessing Tree B RSM-B1
  const rsmCrossTree = await apiRequest(`/api/hierarchy/users/${rsmB1.id}`, { token: tokenRsmA1 });
  assert(rsmCrossTree.status === 403, `RSM-A1 accessing Tree B RSM-B1 denied with HTTP 403`);

  // ASM-A1 accessing ASM-A2 (peer under different RSM)
  const asmPeerAccess = await apiRequest(`/api/hierarchy/users/${asmA2.id}`, { token: tokenAsmA1 });
  assert(asmPeerAccess.status === 403, `ASM-A1 accessing ASM-A2 denied with HTTP 403`);

  // ASM-A1 accessing Tree B ASM-B1
  const asmCrossTree = await apiRequest(`/api/hierarchy/users/${asmB1.id}`, { token: tokenAsmA1 });
  assert(asmCrossTree.status === 403, `ASM-A1 accessing Tree B ASM-B1 denied with HTTP 403`);

  // BSM-A1 accessing BSM-A2
  const bsmPeerAccess = await apiRequest(`/api/hierarchy/users/${bsmA2.id}`, { token: tokenBsmA1 });
  assert(bsmPeerAccess.status === 403, `BSM-A1 accessing BSM-A2 denied with HTTP 403`);

  // BSM-A1 accessing Tree B BSM-B1
  const bsmCrossTree = await apiRequest(`/api/hierarchy/users/${bsmB1.id}`, { token: tokenBsmA1 });
  assert(bsmCrossTree.status === 403, `BSM-A1 accessing Tree B BSM-B1 denied with HTTP 403`);

  // ----------------------------------------------------------------------------
  // SECTION 15: ADMIN ACCESS TEST
  // ----------------------------------------------------------------------------
  console.log('\n--- SECTION 15: ADMIN ACCESS TESTS (FULL VISIBILITY ACROSS TREES) ---');

  const adminTree = await apiRequest('/api/admin/hierarchy/tree', { token: tokenAdmin });
  assert(adminTree.status === 200, `Admin successfully retrieves complete hierarchy tree (HTTP 200)`);

  const rootNodes = adminTree.data?.tree || [];
  const rootZsmNames = rootNodes.map((n: any) => n.name);
  assert(rootZsmNames.includes('Diamond_TestA'), `Admin tree contains Diamond_TestA root`);
  assert(rootZsmNames.includes('Diamond_TestB'), `Admin tree contains Diamond_TestB root`);

  // Verify Admin can drill down Tree A
  const treeANode = rootNodes.find((n: any) => n.name === 'Diamond_TestA');
  const treeAChildrenNames = (treeANode?.children || []).map((c: any) => c.name);
  assert(treeAChildrenNames.includes('Platinum_TestA1') && treeAChildrenNames.includes('Platinum_TestA2'), 'Admin drills into Tree A: sees Platinum_TestA1 and Platinum_TestA2');
  assert(!treeAChildrenNames.includes('Platinum_TestB1'), 'Admin tree does NOT contaminate Tree A with Tree B nodes');

  // Verify Admin can drill down Tree B
  const treeBNode = rootNodes.find((n: any) => n.name === 'Diamond_TestB');
  const treeBChildrenNames = (treeBNode?.children || []).map((c: any) => c.name);
  assert(treeBChildrenNames.includes('Platinum_TestB1') && treeBChildrenNames.includes('Platinum_TestB2'), 'Admin drills into Tree B: sees Platinum_TestB1 and Platinum_TestB2');
  assert(!treeBChildrenNames.includes('Platinum_TestA1'), 'Admin tree does NOT contaminate Tree B with Tree A nodes');

  // Admin access to individual entities across both trees
  const adminGetA = await apiRequest(`/api/hierarchy/users/${rsmA1.id}`, { token: tokenAdmin });
  assert(adminGetA.status === 200, `Admin can access Tree A user (HTTP 200)`);

  const adminGetB = await apiRequest(`/api/hierarchy/users/${rsmB1.id}`, { token: tokenAdmin });
  assert(adminGetB.status === 200, `Admin can access Tree B user (HTTP 200)`);

  // ----------------------------------------------------------------------------
  // SECTION 16 & 17: STATISTICS & LIST LEAK TEST
  // ----------------------------------------------------------------------------
  console.log('\n--- SECTION 16 & 17: STATISTICS & METRIC ISOLATION TESTS ---');

  const statsA = await apiRequest('/api/hierarchy/me/stats', { token: tokenZsmA });
  const aSt = statsA.data?.stats;
  assert(aSt?.rsm === 2, `ZSM-A stats: rsm count is exactly 2 (got: ${aSt?.rsm})`);
  assert(aSt?.asm === 2, `ZSM-A stats: asm count is exactly 2 (got: ${aSt?.asm})`);
  assert(aSt?.bsm === 2, `ZSM-A stats: bsm count is exactly 2 (got: ${aSt?.bsm})`);
  assert(aSt?.shops === 2, `ZSM-A stats: shops count is exactly 2 (got: ${aSt?.shops})`);
  assert(aSt?.customers === 2, `ZSM-A stats: customers count is exactly 2 (got: ${aSt?.customers})`);

  const statsB = await apiRequest('/api/hierarchy/me/stats', { token: tokenZsmB });
  const bSt = statsB.data?.stats;
  assert(bSt?.rsm === 2, `ZSM-B stats: rsm count is exactly 2 (got: ${bSt?.rsm})`);
  assert(bSt?.asm === 2, `ZSM-B stats: asm count is exactly 2 (got: ${bSt?.asm})`);
  assert(bSt?.bsm === 2, `ZSM-B stats: bsm count is exactly 2 (got: ${bSt?.bsm})`);
  assert(bSt?.shops === 2, `ZSM-B stats: shops count is exactly 2 (got: ${bSt?.shops})`);
  assert(bSt?.customers === 2, `ZSM-B stats: customers count is exactly 2 (got: ${bSt?.customers})`);

  // ----------------------------------------------------------------------------
  // CLEANUP POST-TEST FIXTURES
  // ----------------------------------------------------------------------------
  await cleanTestData();
  console.log('\n[Teardown] Test fixtures cleaned up completely.');

  await pool.end();

  // ----------------------------------------------------------------------------
  // FINAL TEST SUITE SUMMARY
  // ----------------------------------------------------------------------------
  console.log('\n================================================================================');
  console.log('MULTI-ZSM HIERARCHY ISOLATION TEST SUITE SUMMARY:');
  console.log(`TOTAL ASSERTIONS : ${passedAssertions + failedAssertions}`);
  console.log(`PASSED           : ${passedAssertions}`);
  console.log(`FAILED           : ${failedAssertions}`);
  if (failedAssertions === 0) {
    console.log('STATUS           : 100% PASS — MULTI-ZSM ISOLATION PROVEN BEYOND DOUBT');
  } else {
    console.log('STATUS           : FAILURES DETECTED:');
    failureDetails.forEach(f => console.log('  - ' + f));
  }
  console.log('================================================================================\n');

  if (failedAssertions > 0) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
