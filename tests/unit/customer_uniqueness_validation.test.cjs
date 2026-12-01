const mysql = require('mysql2/promise');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

console.log('================================================================');
console.log('TEST SUITE: CUSTOMER LOAN & PHONE NUMBER GLOBAL UNIQUENESS');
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
  const conn = await mysql.createConnection(process.env.DATABASE_URL);

  const {
    normalizeCustomerMobile,
    normalizeLoanNumber,
    isValidCustomerMobile,
    checkCustomerUniqueness,
    acquireCustomerLocks,
    releaseCustomerLocks
  } = await import('../../src/server/customerValidationService.ts');

  try {
    // -------------------------------------------------------------------------
    // TEST SECTION 1: NORMALIZATION OF PHONE NUMBERS
    // -------------------------------------------------------------------------
    console.log('\n--- SECTION 1: Phone Normalization ---');

    assert(normalizeCustomerMobile('9876543210') === '9876543210', 'Plain 10-digit mobile normalizes correctly');
    assert(normalizeCustomerMobile('+91 9876543210') === '9876543210', '+91 with space normalizes correctly');
    assert(normalizeCustomerMobile('+919876543210') === '9876543210', '+91 without space normalizes correctly');
    assert(normalizeCustomerMobile('919876543210') === '9876543210', '12-digit Indian prefix normalizes correctly');
    assert(normalizeCustomerMobile('+91-98765-43210') === '9876543210', 'Formatted +91 with hyphens normalizes correctly');
    assert(normalizeCustomerMobile('  98765 43210  ') === '9876543210', 'Surrounding and internal spaces normalize correctly');
    assert(normalizeLoanNumber('  LN-TEST-12345  ') === 'LN-TEST-12345', 'Loan number whitespace trims correctly');

    // -------------------------------------------------------------------------
    // TEST SECTION 2: CREATE - UNIQUE LOAN + UNIQUE PHONE (SUCCEEDS)
    // -------------------------------------------------------------------------
    console.log('\n--- SECTION 2: Customer Creation - Unique Data ---');

    const uniquePhone1 = '9911223344';
    const uniqueLoan1 = 'LN-TEST-UQ-001';

    const checkUnique = await checkCustomerUniqueness(conn, {
      mobile: uniquePhone1,
      loan_number: uniqueLoan1
    });
    assert(checkUnique.valid === true, 'Unique loan + unique phone check succeeds');
    assert(!checkUnique.phoneError && !checkUnique.loanError, 'No error messages on unique data');

    // Insert test customer A
    const [insA] = await conn.query(
      'INSERT INTO customers (name, mobile, loan_number) VALUES (?, ?, ?)',
      ['Test Customer A', uniquePhone1, uniqueLoan1]
    );
    const customerAId = insA.insertId;
    assert(customerAId > 0, `Customer A created successfully with ID ${customerAId}`);

    // Verify in DB
    const [rowsA] = await conn.query('SELECT * FROM customers WHERE id = ?', [customerAId]);
    assert(rowsA[0].mobile === uniquePhone1, 'Customer A mobile stored normalized');
    assert(rowsA[0].loan_number === uniqueLoan1, 'Customer A loan_number stored correctly');

    // -------------------------------------------------------------------------
    // TEST SECTION 3: CREATE - DUPLICATE REJECTIONS
    // -------------------------------------------------------------------------
    console.log('\n--- SECTION 3: Customer Creation - Duplicate Rejections ---');

    // Duplicate Loan only
    const uniquePhone2 = '9911223355';
    const checkDupLoan = await checkCustomerUniqueness(conn, {
      mobile: uniquePhone2,
      loan_number: uniqueLoan1 // existing loan
    });
    assert(checkDupLoan.valid === false, 'Duplicate loan is rejected');
    assert(checkDupLoan.loanError === 'Loan number already exists.', 'Correct loan error: "Loan number already exists."');
    assert(!checkDupLoan.phoneError, 'No phone error when only loan is duplicate');

    // Duplicate Phone only (with formatting variation)
    const uniqueLoan2 = 'LN-TEST-UQ-002';
    const checkDupPhone = await checkCustomerUniqueness(conn, {
      mobile: `+91 ${uniquePhone1}`, // existing phone with formatting
      loan_number: uniqueLoan2
    });
    assert(checkDupPhone.valid === false, 'Duplicate normalized phone is rejected');
    assert(checkDupPhone.phoneError === 'Customer phone number already exists.', 'Correct phone error: "Customer phone number already exists."');
    assert(!checkDupPhone.loanError, 'No loan error when only phone is duplicate');

    // Both Duplicate Loan + Duplicate Phone
    const checkDupBoth = await checkCustomerUniqueness(conn, {
      mobile: `+91${uniquePhone1}`,
      loan_number: `  ${uniqueLoan1}  `
    });
    assert(checkDupBoth.valid === false, 'Both duplicate loan + phone rejected');
    assert(checkDupBoth.loanError === 'Loan number already exists.', 'Both: loanError present');
    assert(checkDupBoth.phoneError === 'Customer phone number already exists.', 'Both: phoneError present');
    assert(
      checkDupBoth.errorMessage.includes('Loan number already exists') &&
      checkDupBoth.errorMessage.includes('Customer phone number already exists'),
      'Combined error message includes both loan and phone errors'
    );

    // -------------------------------------------------------------------------
    // TEST SECTION 4: GLOBAL UNIQUENESS ACROSS SHOPS / HIERARCHIES
    // -------------------------------------------------------------------------
    console.log('\n--- SECTION 4: Global Hierarchy & Cross-Shop Rejection ---');

    // Fetch two distinct shops/retailers
    const [retailers] = await conn.query('SELECT id, bsm_id FROM retailers LIMIT 2');
    if (retailers.length >= 2) {
      const shop1 = retailers[0].id;
      const shop2 = retailers[1].id;

      // Ensure customer A has a coupon assigned under Shop 1
      const [cpn1] = await conn.query('SELECT id FROM coupons WHERE retailer_id = ? AND status = "Available" LIMIT 1', [shop1]);
      if (cpn1.length > 0) {
        await conn.query(
          'INSERT INTO customer_coupons (customer_id, coupon_id, amount, loan_number) VALUES (?, ?, 100, ?)',
          [customerAId, cpn1[0].id, uniqueLoan1]
        );
      }

      // Check whether same loan/phone can be registered under Shop 2 (different shop, different BSM/ZSM)
      const checkCrossShopLoan = await checkCustomerUniqueness(conn, {
        mobile: '9922334455',
        loan_number: uniqueLoan1 // Same loan
      });
      assert(checkCrossShopLoan.valid === false, 'Same loan number under different shop/BSM is globally rejected');

      const checkCrossShopPhone = await checkCustomerUniqueness(conn, {
        mobile: uniquePhone1, // Same phone
        loan_number: 'LN-DIFF-SHOP-999'
      });
      assert(checkCrossShopPhone.valid === false, 'Same phone number under different shop/BSM is globally rejected');
    } else {
      console.log('Skipping cross-shop query (less than 2 retailers in DB)');
    }

    // -------------------------------------------------------------------------
    // TEST SECTION 5: CUSTOMER UPDATE / EDIT VALIDATION
    // -------------------------------------------------------------------------
    console.log('\n--- SECTION 5: Customer Update / Edit Validation ---');

    // Customer keeps own loan and own phone (SUCCEEDS)
    const checkSelfUpdate = await checkCustomerUniqueness(conn, {
      mobile: uniquePhone1,
      loan_number: uniqueLoan1,
      excludeCustomerId: customerAId
    });
    assert(checkSelfUpdate.valid === true, 'Customer keeping own loan and phone succeeds');

    // Customer updates to a new, unused loan and phone (SUCCEEDS)
    const checkNewUpdate = await checkCustomerUniqueness(conn, {
      mobile: '9988776655',
      loan_number: 'LN-NEW-UPDATED-001',
      excludeCustomerId: customerAId
    });
    assert(checkNewUpdate.valid === true, 'Customer updating to brand new loan and phone succeeds');

    // Create a Customer B to test collision during edit
    const uniquePhoneB = '9911223366';
    const uniqueLoanB = 'LN-TEST-UQ-B01';
    const [insB] = await conn.query(
      'INSERT INTO customers (name, mobile, loan_number) VALUES (?, ?, ?)',
      ['Test Customer B', uniquePhoneB, uniqueLoanB]
    );
    const customerBId = insB.insertId;

    // Customer B tries to change to Customer A's loan (REJECTED)
    const checkBChangeToALoan = await checkCustomerUniqueness(conn, {
      loan_number: uniqueLoan1,
      excludeCustomerId: customerBId
    });
    assert(checkBChangeToALoan.valid === false, "Changing to another customer's loan number is rejected");
    assert(checkBChangeToALoan.loanError === 'Loan number already exists.', 'Correct rejection error for duplicate loan on edit');

    // Customer B tries to change to Customer A's phone (REJECTED)
    const checkBChangeToAPhone = await checkCustomerUniqueness(conn, {
      mobile: `+91 ${uniquePhone1}`,
      excludeCustomerId: customerBId
    });
    assert(checkBChangeToAPhone.valid === false, "Changing to another customer's phone number is rejected");
    assert(checkBChangeToAPhone.phoneError === 'Customer phone number already exists.', 'Correct rejection error for duplicate phone on edit');

    // -------------------------------------------------------------------------
    // TEST SECTION 6: DATABASE-LEVEL UNIQUE CONSTRAINT ON customers.loan_number
    // -------------------------------------------------------------------------
    console.log('\n--- SECTION 6: Database-Level Constraint Protection ---');

    let dbConstraintBlocked = false;
    try {
      // Attempt direct raw SQL INSERT with duplicate loan_number
      await conn.query(
        'INSERT INTO customers (name, mobile, loan_number) VALUES (?, ?, ?)',
        ['Rogue Customer', '9933445566', uniqueLoan1]
      );
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY' || String(err.message).includes('Duplicate entry')) {
        dbConstraintBlocked = true;
      }
    }
    assert(dbConstraintBlocked === true, 'Database UNIQUE constraint uq_customers_loan_number directly blocks duplicate loan INSERT');

    // -------------------------------------------------------------------------
    // TEST SECTION 7: CONCURRENCY & RACE CONDITION PROTECTION (NAMED LOCKS)
    // -------------------------------------------------------------------------
    console.log('\n--- SECTION 7: Concurrency & Named Lock Protection ---');

    const connLock1 = await mysql.createConnection(process.env.DATABASE_URL);
    const connLock2 = await mysql.createConnection(process.env.DATABASE_URL);

    const testMobile = '9977665544';
    const testLoan = 'LN-CONCURRENCY-001';

    // Conn 1 acquires lock
    const locked1 = await acquireCustomerLocks(connLock1, { cleanMobile: testMobile, cleanLoan: testLoan }, 2);
    assert(locked1 === true, 'Connection 1 successfully acquired customer locks');

    // Conn 2 attempts to acquire lock on same phone/loan with 1s timeout -> MUST TIMEOUT / FAIL
    const locked2 = await acquireCustomerLocks(connLock2, { cleanMobile: testMobile, cleanLoan: testLoan }, 1);
    assert(locked2 === false, 'Connection 2 blocked by Connection 1 lock (race condition prevented)');

    // Conn 1 releases locks
    await releaseCustomerLocks(connLock1, { cleanMobile: testMobile, cleanLoan: testLoan });

    // Conn 2 can now acquire lock
    const locked2After = await acquireCustomerLocks(connLock2, { cleanMobile: testMobile, cleanLoan: testLoan }, 2);
    assert(locked2After === true, 'Connection 2 acquired lock after Connection 1 released');
    await releaseCustomerLocks(connLock2, { cleanMobile: testMobile, cleanLoan: testLoan });

    await connLock1.end();
    await connLock2.end();

    // -------------------------------------------------------------------------
    // CLEANUP TEST DATA
    // -------------------------------------------------------------------------
    console.log('\n--- CLEANUP: Removing Test Customer Records ---');
    await conn.query('DELETE FROM customer_coupons WHERE customer_id IN (?, ?)', [customerAId, customerBId]);
    await conn.query('DELETE FROM customers WHERE id IN (?, ?)', [customerAId, customerBId]);
    console.log('Test customers cleanly deleted.');

  } finally {
    await conn.end();
  }

  console.log('\n================================================================');
  console.log(`TOTAL: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    console.log('ALL CUSTOMER UNIQUENESS TESTS PASSED SUCCESSFULLY.');
  }
})();
