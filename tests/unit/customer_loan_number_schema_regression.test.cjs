const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

console.log('================================================================');
console.log('TEST SUITE: CUSTOMERS.LOAN_NUMBER SCHEMA & TRANSACTION REGRESSION');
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
  const dbUrl = process.env.DATABASE_URL || 'mysql://root:admin@127.0.0.1:3306/latest_dhanalkshmi_db';
  const conn = await mysql.createConnection(dbUrl);

  const {
    checkCustomerUniqueness,
    acquireCustomerLocks,
    releaseCustomerLocks
  } = await import('../../src/server/customerValidationService.ts');

  try {
    // -------------------------------------------------------------------------
    // TEST 1: COLUMN DEFINITION IN CUSTOMERS TABLE
    // -------------------------------------------------------------------------
    console.log('--- TEST 1: Column Schema Verification ---');
    const [cols] = await conn.query(`
      SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE, COLUMN_DEFAULT
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'customers' AND COLUMN_NAME = 'loan_number'
    `);
    assert(cols.length === 1, 'customers.loan_number column exists');
    assert(cols[0].DATA_TYPE === 'varchar', 'customers.loan_number is VARCHAR');
    assert(Number(cols[0].CHARACTER_MAXIMUM_LENGTH) >= 100, 'customers.loan_number length is at least 100');
    assert(cols[0].IS_NULLABLE === 'YES', 'customers.loan_number is NULLABLE (preserves historical customers)');

    // -------------------------------------------------------------------------
    // TEST 2: UNIQUE INDEX ON CUSTOMERS(LOAN_NUMBER)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 2: Unique Constraint Verification ---');
    const [indexes] = await conn.query(`
      SELECT INDEX_NAME, COLUMN_NAME, NON_UNIQUE
      FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'customers' AND INDEX_NAME = 'uq_customers_loan_number'
    `);
    assert(indexes.length === 1, 'uq_customers_loan_number index exists');
    assert(indexes[0].NON_UNIQUE === 0, 'uq_customers_loan_number is strictly UNIQUE');

    // -------------------------------------------------------------------------
    // TEST 3: APPLICATION QUERY VERIFICATION (NO "UNKNOWN COLUMN" ERROR)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 3: checkCustomerUniqueness Query Execution ---');
    const testLoan1 = 'LN-REGRESS-' + Date.now();
    const testPhone1 = '98765' + Math.floor(10000 + Math.random() * 90000);

    const checkRes = await checkCustomerUniqueness(conn, {
      mobile: testPhone1,
      loan_number: testLoan1
    });
    assert(checkRes.valid === true, 'checkCustomerUniqueness succeeds without SQL error');
    assert(!checkRes.errorMessage, 'Zero error message on unique loan and phone');

    // -------------------------------------------------------------------------
    // TEST 4: CUSTOMER CREATION & DUPLICATE REJECTION
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 4: Customer Creation & Duplicate Enforcement ---');
    const [insertCust] = await conn.query(
      'INSERT INTO customers (name, mobile, loan_number) VALUES (?, ?, ?)',
      ['Test Customer Regression', testPhone1, testLoan1]
    );
    const testCustId = insertCust.insertId;
    assert(testCustId > 0, `Customer created successfully with ID ${testCustId}`);

    // Re-check with same loan number
    const dupCheck = await checkCustomerUniqueness(conn, {
      mobile: '9876500099',
      loan_number: testLoan1
    });
    assert(dupCheck.valid === false, 'Duplicate loan number is detected');
    assert(dupCheck.loanError === 'Loan number already exists.', 'Returns authoritative loanError');

    // -------------------------------------------------------------------------
    // TEST 5: DATABASE-LEVEL UNIQUE INTEGRITY
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 5: Database Constraint Duplicate Rejection ---');
    try {
      await conn.query(
        'INSERT INTO customers (name, mobile, loan_number) VALUES (?, ?, ?)',
        ['Duplicate Insert', '9876500098', testLoan1]
      );
      assert(false, 'Database allowed duplicate loan number');
    } catch (dbErr) {
      assert(dbErr.code === 'ER_DUP_ENTRY', 'Database natively rejected duplicate loan with ER_DUP_ENTRY');
    }

    // -------------------------------------------------------------------------
    // TEST 6: TRANSACTION ROLLBACK INTEGRITY
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 6: Atomic Rollback Behavior ---');
    const rollbackLoan = 'LN-ROLLBACK-' + Date.now();
    const rollbackPhone = '98765' + Math.floor(10000 + Math.random() * 90000);

    await conn.beginTransaction();
    await conn.query(
      'INSERT INTO customers (name, mobile, loan_number) VALUES (?, ?, ?)',
      ['Rollback Customer', rollbackPhone, rollbackLoan]
    );
    await conn.rollback();

    const [rolledBack] = await conn.query('SELECT id FROM customers WHERE loan_number = ?', [rollbackLoan]);
    assert(rolledBack.length === 0, 'Rolled back customer record leaves zero dirty state in DB');

    // -------------------------------------------------------------------------
    // CLEANUP
    // -------------------------------------------------------------------------
    await conn.query('DELETE FROM customers WHERE id = ?', [testCustId]);
    console.log('\nCleaned up test customer ID', testCustId);

  } catch (err) {
    console.error('Fatal error during test run:', err);
    failed++;
  } finally {
    await conn.end();
  }

  console.log('\n================================================================');
  console.log(`TOTAL: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
})();
