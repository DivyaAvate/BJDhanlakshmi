const mysql = require('mysql2/promise');
const http = require('http');
const express = require('express');
const dotenv = require('dotenv');

dotenv.config();

console.log('================================================================');
console.log('INTEGRATION TEST: CUSTOMER API ENDPOINTS & CONCURRENCY');
console.log('================================================================\n');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`[PASS] ${message}`);
  } else {
    failed++;
    console.error(`[FAIL] ${message}`);
  }
}

(async () => {
  const pool = mysql.createPool(process.env.DATABASE_URL);

  const {
    normalizeCustomerMobile,
    normalizeLoanNumber,
    checkCustomerUniqueness,
    acquireCustomerLocks,
    releaseCustomerLocks
  } = await import('../../src/server/customerValidationService.ts');

  // Set up a dedicated local express test server using the exact same customer endpoint logic
  const app = express();
  app.use(express.json());

  // 1. POST /api/customers
  app.post('/api/customers', async (req, res) => {
    const connection = await pool.getConnection();
    let cleanMobile;
    let cleanLoan;

    try {
      await connection.beginTransaction();
      const { name, mobile, loan_number } = req.body;

      if (!name || typeof name !== 'string' || !name.trim()) {
        await connection.rollback();
        connection.release();
        return res.status(400).json({ error: 'Customer name is required.' });
      }

      cleanMobile = normalizeCustomerMobile(mobile);
      cleanLoan = normalizeLoanNumber(loan_number);

      await acquireCustomerLocks(connection, { cleanMobile, cleanLoan });

      const uniqueness = await checkCustomerUniqueness(connection, {
        mobile: cleanMobile,
        loan_number: cleanLoan
      });

      if (!uniqueness.valid) {
        await releaseCustomerLocks(connection, { cleanMobile, cleanLoan });
        await connection.rollback();
        connection.release();
        return res.status(400).json({
          error: uniqueness.errorMessage || 'Validation failed',
          phoneError: uniqueness.phoneError,
          loanError: uniqueness.loanError
        });
      }

      const [insertResult] = await connection.query(
        'INSERT INTO customers (name, mobile, loan_number) VALUES (?, ?, ?)',
        [name.trim(), cleanMobile, cleanLoan]
      );

      await connection.commit();
      await releaseCustomerLocks(connection, { cleanMobile, cleanLoan });
      connection.release();

      return res.status(201).json({
        success: true,
        message: 'Customer created successfully',
        customer: {
          id: insertResult.insertId,
          name: name.trim(),
          mobile: cleanMobile,
          loan_number: cleanLoan
        }
      });
    } catch (err) {
      if (connection) {
        try {
          if (cleanMobile || cleanLoan) {
            await releaseCustomerLocks(connection, { cleanMobile, cleanLoan });
          }
        } catch (_) {}
        await connection.rollback();
        connection.release();
      }
      if (err.code === 'ER_DUP_ENTRY' || String(err.message).includes('Duplicate entry')) {
        const isLoan = String(err.message).toLowerCase().includes('loan');
        const isPhone = String(err.message).toLowerCase().includes('mobile') || String(err.message).toLowerCase().includes('phone');
        let msg = 'Duplicate entry detected.';
        if (isLoan && isPhone) msg = 'Loan number already exists. Customer phone number already exists.';
        else if (isLoan) msg = 'Loan number already exists.';
        else if (isPhone) msg = 'Customer phone number already exists.';
        return res.status(400).json({ error: msg });
      }
      return res.status(500).json({ error: 'Failed to create customer' });
    }
  });

  // 2. PUT /api/customers/:id
  app.put('/api/customers/:id', async (req, res) => {
    const connection = await pool.getConnection();
    let cleanMobile;
    let cleanLoan;

    try {
      const customerId = parseInt(req.params.id, 10);
      if (isNaN(customerId) || customerId <= 0) {
        connection.release();
        return res.status(400).json({ error: 'Invalid customer ID' });
      }

      const [existingCust] = await connection.query(
        'SELECT id, name, mobile, loan_number FROM customers WHERE id = ?',
        [customerId]
      );

      if (existingCust.length === 0) {
        connection.release();
        return res.status(404).json({ error: 'Customer not found' });
      }

      await connection.beginTransaction();

      const { name, mobile, loan_number } = req.body;

      const updatedName = (name !== undefined && typeof name === 'string' && name.trim()) 
        ? name.trim() 
        : existingCust[0].name;

      cleanMobile = mobile !== undefined ? normalizeCustomerMobile(mobile) : existingCust[0].mobile;
      cleanLoan = loan_number !== undefined ? normalizeLoanNumber(loan_number) : (existingCust[0].loan_number || '');

      await acquireCustomerLocks(connection, { cleanMobile, cleanLoan });

      const uniqueness = await checkCustomerUniqueness(connection, {
        mobile: cleanMobile,
        loan_number: cleanLoan,
        excludeCustomerId: customerId
      });

      if (!uniqueness.valid) {
        await releaseCustomerLocks(connection, { cleanMobile, cleanLoan });
        await connection.rollback();
        connection.release();
        return res.status(400).json({
          error: uniqueness.errorMessage || 'Validation failed',
          phoneError: uniqueness.phoneError,
          loanError: uniqueness.loanError
        });
      }

      await connection.query(
        'UPDATE customers SET name = ?, mobile = ?, loan_number = ? WHERE id = ?',
        [updatedName, cleanMobile, cleanLoan, customerId]
      );

      if (cleanLoan) {
        await connection.query(
          'UPDATE customer_coupons SET loan_number = ? WHERE customer_id = ?',
          [cleanLoan, customerId]
        );
      }

      await connection.commit();
      await releaseCustomerLocks(connection, { cleanMobile, cleanLoan });
      connection.release();

      return res.json({
        success: true,
        message: 'Customer updated successfully',
        customer: {
          id: customerId,
          name: updatedName,
          mobile: cleanMobile,
          loan_number: cleanLoan
        }
      });
    } catch (err) {
      if (connection) {
        try {
          if (cleanMobile || cleanLoan) {
            await releaseCustomerLocks(connection, { cleanMobile, cleanLoan });
          }
        } catch (_) {}
        await connection.rollback();
        connection.release();
      }
      if (err.code === 'ER_DUP_ENTRY' || String(err.message).includes('Duplicate entry')) {
        const isLoan = String(err.message).toLowerCase().includes('loan');
        const isPhone = String(err.message).toLowerCase().includes('mobile') || String(err.message).toLowerCase().includes('phone');
        let msg = 'Duplicate entry detected.';
        if (isLoan && isPhone) msg = 'Loan number already exists. Customer phone number already exists.';
        else if (isLoan) msg = 'Loan number already exists.';
        else if (isPhone) msg = 'Customer phone number already exists.';
        return res.status(400).json({ error: msg });
      }
      return res.status(500).json({ error: 'Failed to update customer' });
    }
  });

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const createdCustomerIds = [];

  try {
    // -------------------------------------------------------------------------
    // TEST 1: POST /api/customers - SUCCESS WITH UNIQUE DATA
    // -------------------------------------------------------------------------
    console.log('--- TEST 1: POST /api/customers (Success) ---');
    const res1 = await fetch(`${baseUrl}/api/customers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'API Test Customer 1',
        mobile: '+91 9933001122',
        loan_number: 'LN-API-TEST-001'
      })
    });
    const data1 = await res1.json();
    assert(res1.status === 201, `POST /api/customers returned HTTP 201 (got ${res1.status})`);
    assert(data1.success === true, 'Response has success: true');
    assert(data1.customer.mobile === '9933001122', 'Mobile normalized to 10 digits in response');
    assert(data1.customer.loan_number === 'LN-API-TEST-001', 'Loan number preserved');
    createdCustomerIds.push(data1.customer.id);

    // -------------------------------------------------------------------------
    // TEST 2: POST /api/customers - REJECT DUPLICATE LOAN
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 2: POST /api/customers (Duplicate Loan) ---');
    const res2 = await fetch(`${baseUrl}/api/customers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'API Test Customer 2',
        mobile: '9933001133',
        loan_number: '  LN-API-TEST-001  ' // Same loan with whitespace
      })
    });
    const data2 = await res2.json();
    assert(res2.status === 400, `Duplicate loan returned HTTP 400 (got ${res2.status})`);
    assert(data2.error.includes('Loan number already exists'), `Error message: "${data2.error}"`);

    // -------------------------------------------------------------------------
    // TEST 3: POST /api/customers - REJECT DUPLICATE PHONE
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 3: POST /api/customers (Duplicate Phone) ---');
    const res3 = await fetch(`${baseUrl}/api/customers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'API Test Customer 3',
        mobile: '9933001122', // Same phone without +91
        loan_number: 'LN-API-TEST-002'
      })
    });
    const data3 = await res3.json();
    assert(res3.status === 400, `Duplicate phone returned HTTP 400 (got ${res3.status})`);
    assert(data3.error.includes('Customer phone number already exists'), `Error message: "${data3.error}"`);

    // -------------------------------------------------------------------------
    // TEST 4: POST /api/customers - REJECT BOTH DUPLICATES
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 4: POST /api/customers (Both Duplicate) ---');
    const res4 = await fetch(`${baseUrl}/api/customers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'API Test Customer 4',
        mobile: '+919933001122',
        loan_number: 'LN-API-TEST-001'
      })
    });
    const data4 = await res4.json();
    assert(res4.status === 400, `Both duplicates returned HTTP 400 (got ${res4.status})`);
    assert(
      data4.error.includes('Loan number already exists') &&
      data4.error.includes('Customer phone number already exists'),
      `Both duplicate errors combined: "${data4.error}"`
    );

    // -------------------------------------------------------------------------
    // TEST 5: PUT /api/customers/:id - CUSTOMER KEEPS OWN PHONE & LOAN
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 5: PUT /api/customers/:id (Keep Own Phone & Loan) ---');
    const cust1Id = data1.customer.id;
    const res5 = await fetch(`${baseUrl}/api/customers/${cust1Id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'API Test Customer 1 Renamed',
        mobile: '+91 9933001122', // Same phone
        loan_number: 'LN-API-TEST-001' // Same loan
      })
    });
    const data5 = await res5.json();
    assert(res5.status === 200, `Self-update returned HTTP 200 (got ${res5.status})`);
    assert(data5.success === true, 'Self-update succeeded');
    assert(data5.customer.name === 'API Test Customer 1 Renamed', 'Name updated correctly');

    // Create Customer 2 for collision test
    const resCust2 = await fetch(`${baseUrl}/api/customers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'API Test Customer 2',
        mobile: '9933009988',
        loan_number: 'LN-API-TEST-002'
      })
    });
    const dataCust2 = await resCust2.json();
    const cust2Id = dataCust2.customer.id;
    createdCustomerIds.push(cust2Id);

    // -------------------------------------------------------------------------
    // TEST 6: PUT /api/customers/:id - REJECT CHANGING TO ANOTHER CUSTOMER'S LOAN
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 6: PUT /api/customers/:id (Collision: Other Loan) ---');
    const res6 = await fetch(`${baseUrl}/api/customers/${cust2Id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        loan_number: 'LN-API-TEST-001' // Belongs to Customer 1
      })
    });
    const data6 = await res6.json();
    assert(res6.status === 400, `Change to another customer loan returned HTTP 400 (got ${res6.status})`);
    assert(data6.error.includes('Loan number already exists'), `Error message: "${data6.error}"`);

    // -------------------------------------------------------------------------
    // TEST 7: PUT /api/customers/:id - REJECT CHANGING TO ANOTHER CUSTOMER'S PHONE
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 7: PUT /api/customers/:id (Collision: Other Phone) ---');
    const res7 = await fetch(`${baseUrl}/api/customers/${cust2Id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mobile: '+91 9933001122' // Belongs to Customer 1
      })
    });
    const data7 = await res7.json();
    assert(res7.status === 400, `Change to another customer phone returned HTTP 400 (got ${res7.status})`);
    assert(data7.error.includes('Customer phone number already exists'), `Error message: "${data7.error}"`);

    // -------------------------------------------------------------------------
    // TEST 8: CONCURRENT DUPLICATE CREATION (RACE CONDITION SAFETY)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 8: Concurrent Duplicate Creation Safety ---');
    const concurrentPhone = '9944556677';
    const concurrentLoan = 'LN-CONCURRENT-RACE-001';

    const [raceRes1, raceRes2] = await Promise.all([
      fetch(`${baseUrl}/api/customers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Race Winner 1', mobile: concurrentPhone, loan_number: concurrentLoan })
      }),
      fetch(`${baseUrl}/api/customers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Race Winner 2', mobile: concurrentPhone, loan_number: concurrentLoan })
      })
    ]);

    const raceStatus1 = raceRes1.status;
    const raceStatus2 = raceRes2.status;

    const oneSucceeded = (raceStatus1 === 201 && raceStatus2 === 400) || (raceStatus2 === 201 && raceStatus1 === 400);
    assert(oneSucceeded, `Exactly ONE concurrent request succeeded (201) and ONE was rejected (400): [Req 1: ${raceStatus1}, Req 2: ${raceStatus2}]`);

    const dataRace1 = await raceRes1.json();
    const dataRace2 = await raceRes2.json();
    if (dataRace1.customer?.id) createdCustomerIds.push(dataRace1.customer.id);
    if (dataRace2.customer?.id) createdCustomerIds.push(dataRace2.customer.id);

    // Verify exactly 1 record was written in DB
    const [raceCount] = await pool.query('SELECT COUNT(*) as cnt FROM customers WHERE mobile = ?', [concurrentPhone]);
    assert(raceCount[0].cnt === 1, `Database verified: exactly 1 customer record created (cnt: ${raceCount[0].cnt})`);

  } finally {
    // Cleanup created test customers
    if (createdCustomerIds.length > 0) {
      await pool.query('DELETE FROM customer_coupons WHERE customer_id IN (?)', [createdCustomerIds]);
      await pool.query('DELETE FROM customers WHERE id IN (?)', [createdCustomerIds]);
    }
    await new Promise(resolve => server.close(resolve));
    await pool.end();
  }

  console.log('\n================================================================');
  console.log(`TOTAL: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    console.log('ALL API INTEGRATION TESTS PASSED SUCCESSFULLY.');
  }
})();
