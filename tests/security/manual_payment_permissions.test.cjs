const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
const axios = require('axios');
require('dotenv').config();

const BASE_URL = `http://127.0.0.1:${process.env.PORT || 5002}`;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

async function runTests() {
  console.log('====================================================');
  console.log('MANUAL PAYMENT PERMISSIONS REGRESSION TEST SUITE');
  console.log('Target URL:', BASE_URL);
  console.log('====================================================\n');

  const pool = mysql.createPool(process.env.DATABASE_URL);

  let adminUser, bsmUser, asmUser, rsmUser, zsmUser;
  let testRetailer1Id, testRetailer2Id, testRetailer3Id;

  try {
    // 1. Fetch valid users for testing
    const [admins] = await pool.query('SELECT id, username FROM admins LIMIT 1');
    if (!admins.length) throw new Error('No admin user found in database');
    adminUser = admins[0];

    const [hierarchyUsers] = await pool.query(`
      SELECT id, role, name 
      FROM hierarchy_users 
      WHERE status = 'Active' AND role IN ('BSM', 'ASM', 'RSM', 'ZSM')
    `);

    bsmUser = hierarchyUsers.find(u => u.role === 'BSM');
    asmUser = hierarchyUsers.find(u => u.role === 'ASM');
    rsmUser = hierarchyUsers.find(u => u.role === 'RSM');
    zsmUser = hierarchyUsers.find(u => u.role === 'ZSM');

    if (!bsmUser) throw new Error('No active BSM user found in database');

    console.log('Test Accounts Resolved:');
    console.log(`- Admin: ID ${adminUser.id} (${adminUser.username})`);
    console.log(`- BSM: ID ${bsmUser.id} (${bsmUser.name})`);
    if (asmUser) console.log(`- ASM: ID ${asmUser.id} (${asmUser.name})`);
    if (rsmUser) console.log(`- RSM: ID ${rsmUser.id} (${rsmUser.name})`);
    if (zsmUser) console.log(`- ZSM: ID ${zsmUser.id} (${zsmUser.name})`);

    // 2. Generate Tokens
    const adminToken = jwt.sign({ id: adminUser.id, role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });
    const bsmToken = jwt.sign({ id: bsmUser.id, role: 'BSM' }, JWT_SECRET, { expiresIn: '1h' });
    const asmToken = asmUser ? jwt.sign({ id: asmUser.id, role: 'ASM' }, JWT_SECRET, { expiresIn: '1h' }) : null;
    const rsmToken = rsmUser ? jwt.sign({ id: rsmUser.id, role: 'RSM' }, JWT_SECRET, { expiresIn: '1h' }) : null;
    const zsmToken = zsmUser ? jwt.sign({ id: zsmUser.id, role: 'ZSM' }, JWT_SECRET, { expiresIn: '1h' }) : null;
    const retailerToken = jwt.sign({ id: 999999, role: 'retailer' }, JWT_SECRET, { expiresIn: '1h' });

    // 3. Create a temporary manual payment retailer for testing
    const [pkgRows] = await pool.query('SELECT id, registration_base_fee, coupon_count FROM event_packages WHERE status = "Active" LIMIT 1');
    const testPkg = pkgRows[0] || { id: 1, registration_base_fee: 5000, coupon_count: 10 };

    const cleanContact1 = `91${Date.now().toString().slice(-8)}`;
    const [ret1] = await pool.query(`
      INSERT INTO retailers 
        (shop_name, owner_name, contact_no, pin, address, status, payment_status, payment_method, package_id, bsm_id, event_fees, total_payable)
      VALUES 
        ('SecTest Shop 1', 'Sec Owner 1', ?, '1234', 'Test Addr', 'Pending', 'Pending', 'MANUAL', ?, ?, ?, ?)
    `, [cleanContact1, testPkg.id, bsmUser.id, testPkg.registration_base_fee, testPkg.registration_base_fee]);
    testRetailer1Id = ret1.insertId;

    await pool.query(`
      INSERT INTO manual_retailer_payments 
        (retailer_id, transaction_id, payment_proof, amount, payment_status, submitted_at)
      VALUES 
        (?, 'UTR_TEST_123456', '/uploads/test_proof.jpg', ?, 'Pending', NOW())
    `, [testRetailer1Id, testPkg.registration_base_fee]);

    console.log(`\nCreated temporary test retailer 1: ID ${testRetailer1Id} (Pending/MANUAL)`);

    // ── TEST 1: Unauthenticated request to approve-payment returns 401 ──
    try {
      await axios.post(`${BASE_URL}/api/admin/retailers/${testRetailer1Id}/approve-payment`, {});
      console.error('FAIL: Test 1 - Unauthenticated request did not return 401!');
      process.exitCode = 1;
    } catch (err) {
      if (err.response && err.response.status === 401) {
        console.log('PASS: Test 1 - Unauthenticated approve-payment request returned HTTP 401');
      } else {
        console.error('FAIL: Test 1 - Expected HTTP 401, got', err.response?.status, err.message);
        process.exitCode = 1;
      }
    }

    // ── TEST 2: Unauthenticated request to reject-payment returns 401 ──
    try {
      await axios.post(`${BASE_URL}/api/admin/retailers/${testRetailer1Id}/reject-payment`, { reason: 'Test' });
      console.error('FAIL: Test 2 - Unauthenticated reject-payment did not return 401!');
      process.exitCode = 1;
    } catch (err) {
      if (err.response && err.response.status === 401) {
        console.log('PASS: Test 2 - Unauthenticated reject-payment request returned HTTP 401');
      } else {
        console.error('FAIL: Test 2 - Expected HTTP 401, got', err.response?.status, err.message);
        process.exitCode = 1;
      }
    }

    // ── TEST 3: BSM request to approve-payment returns HTTP 403 ──
    try {
      await axios.post(
        `${BASE_URL}/api/admin/retailers/${testRetailer1Id}/approve-payment`,
        {},
        { headers: { Authorization: `Bearer ${bsmToken}` } }
      );
      console.error('FAIL: Test 3 - BSM approve-payment request succeeded instead of 403!');
      process.exitCode = 1;
    } catch (err) {
      if (err.response && err.response.status === 403) {
        console.log('PASS: Test 3 - BSM approve-payment request returned HTTP 403 Forbidden');
      } else {
        console.error('FAIL: Test 3 - Expected HTTP 403, got', err.response?.status, err.response?.data);
        process.exitCode = 1;
      }
    }

    // ── TEST 4: BSM request to reject-payment returns HTTP 403 ──
    try {
      await axios.post(
        `${BASE_URL}/api/admin/retailers/${testRetailer1Id}/reject-payment`,
        { rejection_reason: 'BSM unauthorized rejection' },
        { headers: { Authorization: `Bearer ${bsmToken}` } }
      );
      console.error('FAIL: Test 4 - BSM reject-payment request succeeded instead of 403!');
      process.exitCode = 1;
    } catch (err) {
      if (err.response && err.response.status === 403) {
        console.log('PASS: Test 4 - BSM reject-payment request returned HTTP 403 Forbidden');
      } else {
        console.error('FAIL: Test 4 - Expected HTTP 403, got', err.response?.status, err.response?.data);
        process.exitCode = 1;
      }
    }

    // ── TEST 5: Non-Admin roles (ASM, RSM, ZSM, Retailer) return HTTP 403 ──
    const nonAdminTokens = [
      { role: 'Retailer', token: retailerToken },
      ...(asmToken ? [{ role: 'ASM', token: asmToken }] : []),
      ...(rsmToken ? [{ role: 'RSM', token: rsmToken }] : []),
      ...(zsmToken ? [{ role: 'ZSM', token: zsmToken }] : [])
    ];

    for (const item of nonAdminTokens) {
      try {
        await axios.post(
          `${BASE_URL}/api/admin/retailers/${testRetailer1Id}/approve-payment`,
          {},
          { headers: { Authorization: `Bearer ${item.token}` } }
        );
        console.error(`FAIL: Test 5 - ${item.role} request succeeded instead of 403!`);
        process.exitCode = 1;
      } catch (err) {
        if (err.response && err.response.status === 403) {
          console.log(`PASS: Test 5 - ${item.role} approve-payment request returned HTTP 403 Forbidden`);
        } else {
          console.error(`FAIL: Test 5 - Expected HTTP 403 for ${item.role}, got`, err.response?.status);
          process.exitCode = 1;
        }
      }
    }

    // ── TEST 6: Invariant verification - failed authorization did not alter DB state ──
    const [ret1Check] = await pool.query('SELECT status, payment_status FROM retailers WHERE id = ?', [testRetailer1Id]);
    const [mrp1Check] = await pool.query('SELECT payment_status, reviewed_by, reviewed_at FROM manual_retailer_payments WHERE retailer_id = ?', [testRetailer1Id]);
    const [cpn1Check] = await pool.query('SELECT COUNT(*) as cnt FROM coupons WHERE retailer_id = ?', [testRetailer1Id]);

    if (
      ret1Check[0].status === 'Pending' &&
      ret1Check[0].payment_status === 'Pending' &&
      mrp1Check[0].payment_status === 'Pending' &&
      mrp1Check[0].reviewed_by === null &&
      Number(cpn1Check[0].cnt) === 0
    ) {
      console.log('PASS: Test 6 - Invariant holds: Failed unauthorized attempts did not change status or generate coupons');
    } else {
      console.error('FAIL: Test 6 - DB state modified after unauthorized calls!', {
        retailer: ret1Check[0],
        mrp: mrp1Check[0],
        coupons: cpn1Check[0]
      });
      process.exitCode = 1;
    }

    // ── TEST 7: Legacy endpoint PUT /api/retailers/:id/payment rejects bypass on manual retailer ──
    try {
      await axios.put(
        `${BASE_URL}/api/retailers/${testRetailer1Id}/payment`,
        { payment_status: 'Paid' },
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
      console.error('FAIL: Test 7 - PUT /api/retailers/:id/payment allowed bypass on manual retailer!');
      process.exitCode = 1;
    } catch (err) {
      if (err.response && err.response.status === 400 && err.response.data?.error?.includes('manual payment approval workflow')) {
        console.log('PASS: Test 7 - PUT /api/retailers/:id/payment correctly blocked direct bypass on MANUAL retailer (HTTP 400)');
      } else {
        console.error('FAIL: Test 7 - Expected HTTP 400 with bypass error, got', err.response?.status, err.response?.data);
        process.exitCode = 1;
      }
    }

    // ── TEST 8: Admin CAN successfully approve a valid manual payment ──
    const approveRes = await axios.post(
      `${BASE_URL}/api/admin/retailers/${testRetailer1Id}/approve-payment`,
      {},
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    if (approveRes.data.success) {
      const [ret1Approved] = await pool.query('SELECT status, payment_status FROM retailers WHERE id = ?', [testRetailer1Id]);
      const [mrp1Approved] = await pool.query('SELECT payment_status, reviewed_by, reviewed_by_role, reviewed_at FROM manual_retailer_payments WHERE retailer_id = ?', [testRetailer1Id]);
      const [cpn1Approved] = await pool.query('SELECT COUNT(*) as cnt FROM coupons WHERE retailer_id = ?', [testRetailer1Id]);

      if (
        ret1Approved[0].status === 'Active' &&
        ret1Approved[0].payment_status === 'Paid' &&
        mrp1Approved[0].payment_status === 'Paid' &&
        Number(mrp1Approved[0].reviewed_by) === Number(adminUser.id) &&
        mrp1Approved[0].reviewed_by_role === 'ADMIN' &&
        Number(cpn1Approved[0].cnt) > 0
      ) {
        console.log(`PASS: Test 8 - Admin successfully approved manual payment: Retailer is Active, Paid, reviewed_by=${adminUser.id} (ADMIN), ${cpn1Approved[0].cnt} coupons generated`);
      } else {
        console.error('FAIL: Test 8 - DB values mismatch after Admin approval:', {
          retailer: ret1Approved[0],
          mrp: mrp1Approved[0],
          coupons: cpn1Approved[0]
        });
        process.exitCode = 1;
      }
    } else {
      console.error('FAIL: Test 8 - Admin approval failed:', approveRes.data);
      process.exitCode = 1;
    }

    // ── TEST 9: Create test retailer 2 to test Admin rejection ──
    const cleanContact2 = `92${Date.now().toString().slice(-8)}`;
    const [ret2] = await pool.query(`
      INSERT INTO retailers 
        (shop_name, owner_name, contact_no, pin, address, status, payment_status, payment_method, package_id, bsm_id, event_fees, total_payable)
      VALUES 
        ('SecTest Shop 2', 'Sec Owner 2', ?, '1234', 'Test Addr 2', 'Pending', 'Pending', 'MANUAL', ?, ?, ?, ?)
    `, [cleanContact2, testPkg.id, bsmUser.id, testPkg.registration_base_fee, testPkg.registration_base_fee]);
    testRetailer2Id = ret2.insertId;

    await pool.query(`
      INSERT INTO manual_retailer_payments 
        (retailer_id, transaction_id, payment_proof, amount, payment_status, submitted_at)
      VALUES 
        (?, 'UTR_TEST_REJECT_654', '/uploads/test_proof2.jpg', ?, 'Pending', NOW())
    `, [testRetailer2Id, testPkg.registration_base_fee]);

    const rejectRes = await axios.post(
      `${BASE_URL}/api/admin/retailers/${testRetailer2Id}/reject-payment`,
      { rejection_reason: 'Invalid bank UTR receipt provided' },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    if (rejectRes.data.success) {
      const [ret2Rejected] = await pool.query('SELECT status, payment_status FROM retailers WHERE id = ?', [testRetailer2Id]);
      const [mrp2Rejected] = await pool.query('SELECT payment_status, rejection_reason, reviewed_by, reviewed_by_role FROM manual_retailer_payments WHERE retailer_id = ?', [testRetailer2Id]);
      const [cpn2Rejected] = await pool.query('SELECT COUNT(*) as cnt FROM coupons WHERE retailer_id = ?', [testRetailer2Id]);

      if (
        ret2Rejected[0].status === 'Pending' &&
        ret2Rejected[0].payment_status === 'Rejected' &&
        mrp2Rejected[0].payment_status === 'Rejected' &&
        mrp2Rejected[0].rejection_reason === 'Invalid bank UTR receipt provided' &&
        Number(mrp2Rejected[0].reviewed_by) === Number(adminUser.id) &&
        mrp2Rejected[0].reviewed_by_role === 'ADMIN' &&
        Number(cpn2Rejected[0].cnt) === 0
      ) {
        console.log(`PASS: Test 9 - Admin successfully rejected manual payment: Status remains Pending, payment_status=Rejected, reason logged, 0 coupons generated`);
      } else {
        console.error('FAIL: Test 9 - DB values mismatch after Admin rejection:', {
          retailer: ret2Rejected[0],
          mrp: mrp2Rejected[0],
          coupons: cpn2Rejected[0]
        });
        process.exitCode = 1;
      }
    } else {
      console.error('FAIL: Test 9 - Admin rejection failed:', rejectRes.data);
      process.exitCode = 1;
    }

  } catch (error) {
    console.error('Unexpected test error:', error);
    process.exitCode = 1;
  } finally {
    // Teardown: Clean up our temporary test retailers
    try {
      if (testRetailer1Id) {
        await pool.query('DELETE FROM coupons WHERE retailer_id = ?', [testRetailer1Id]);
        await pool.query('DELETE FROM invoices WHERE retailer_id = ?', [testRetailer1Id]);
        await pool.query('DELETE FROM manual_retailer_payments WHERE retailer_id = ?', [testRetailer1Id]);
        await pool.query('DELETE FROM retailers WHERE id = ?', [testRetailer1Id]);
      }
      if (testRetailer2Id) {
        await pool.query('DELETE FROM coupons WHERE retailer_id = ?', [testRetailer2Id]);
        await pool.query('DELETE FROM invoices WHERE retailer_id = ?', [testRetailer2Id]);
        await pool.query('DELETE FROM manual_retailer_payments WHERE retailer_id = ?', [testRetailer2Id]);
        await pool.query('DELETE FROM retailers WHERE id = ?', [testRetailer2Id]);
      }
      console.log('\nTeardown complete: Cleaned up temporary test records from database.');
    } catch (cleanErr) {
      console.error('Teardown warning:', cleanErr);
    }
    await pool.end();
  }

  console.log('\n====================================================');
  if (process.exitCode === 1) {
    console.log('REGRESSION TEST SUITE FAILED!');
  } else {
    console.log('ALL REGRESSION TESTS PASSED SUCCESSFULLY (9/9)');
  }
  console.log('====================================================');
}

runTests();
