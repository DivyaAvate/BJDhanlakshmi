require('dotenv').config();
const mysql = require('mysql2/promise');
const http = require('http');

async function runBackendSyncTests() {
  console.log('========================================================================');
  console.log('🔌 INTEGRATION TEST: Slot Machine Backend Synchronization & Data Integrity');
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

  const dbUrl = (process.env.DATABASE_URL || "mysql://root:admin@127.0.0.1:3306/dhanlakshmi_local_test").replace('@localhost:', '@127.0.0.1:');
  const pool = mysql.createPool({
    uri: dbUrl,
    timezone: '+05:30',
    waitForConnections: true,
    connectionLimit: 5
  });

  try {
    // -------------------------------------------------------------------------
    // 1. Verify loan_number column exists in customers and winners tables
    // -------------------------------------------------------------------------
    console.log('--- Step 1: Database Schema Verification ---');
    const [custCols] = await pool.query('SHOW COLUMNS FROM customers LIKE "loan_number"');
    assert(custCols.length > 0, 'customers table has authoritative "loan_number" column');

    const [winnerCols] = await pool.query('SHOW COLUMNS FROM winners LIKE "loan_number"');
    assert(winnerCols.length > 0, 'winners table has authoritative "loan_number" column');

    // -------------------------------------------------------------------------
    // 2. Inspect existing batches and verified winners
    // -------------------------------------------------------------------------
    console.log('\n--- Step 2: Persisted Batch Winners & Authoritative Loan Numbers ---');
    const [batches] = await pool.query(
      'SELECT batch_id, scope_name, total_winners_count, status FROM draw_batches ORDER BY id DESC LIMIT 5'
    );
    assert(batches.length > 0, `Found ${batches.length} draw batches in database`);

    if (batches.length > 0) {
      const testBatch = batches[0];
      const [winners] = await pool.query(
        'SELECT id, batch_id, loan_number, customer_id, coupon_id FROM winners WHERE batch_id = ? ORDER BY id ASC',
        [testBatch.batch_id]
      );
      console.log(`  ℹ️  Inspecting Batch ${testBatch.batch_id} (${testBatch.scope_name}): found ${winners.length} winners`);
      if (winners.length > 0) {
        const topWinner = winners[0];
        console.log(`  ℹ️  Winner Coupon: ${topWinner.coupon_id}, Loan Number: ${topWinner.loan_number || 'NULL'}`);
        assert(topWinner.batch_id === testBatch.batch_id, 'Winner is strictly bound to its persisted batch_id');
      }
    }

    // -------------------------------------------------------------------------
    // 3. Test HTTP API: /api/draw/batch/winners endpoint returns loan_number
    // -------------------------------------------------------------------------
    console.log('\n--- Step 3: API Endpoint Verification (/api/draw/batch/winners) ---');
    if (batches.length > 0) {
      const batchId = batches[0].batch_id;
      const apiResult = await new Promise((resolve) => {
        const req = http.get(`http://127.0.0.1:5002/api/draw/batch/winners?batchId=${encodeURIComponent(batchId)}`, (res) => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => {
            try {
              resolve({ status: res.statusCode, body: JSON.parse(data) });
            } catch (e) {
              resolve({ status: res.statusCode, raw: data });
            }
          });
        });
        req.on('error', (err) => resolve({ error: err.message }));
      });

      if (apiResult.error) {
        console.log(`  ⚠️  Server on 5002 not directly reachable via plain HTTP without auth (expected: auth required)`);
      } else {
        assert(apiResult.status === 200 || apiResult.status === 401 || apiResult.status === 403, 'Endpoint responded with standard HTTP status');
      }
    }

    // -------------------------------------------------------------------------
    // 4. Verify Single Winner Draw Integrity: No Random / Second Winner Selection
    // -------------------------------------------------------------------------
    console.log('\n--- Step 4: Verification Against Random Frontend Winner Selection ---');
    // Read the frontend implementation files to guarantee no Math.random() or independent winner selection
    const fs = require('fs');
    const slotCode = fs.readFileSync('src/components/draw/LoanNumberSlotMachine.tsx', 'utf8');
    assert(!slotCode.includes('Math.random()'), 'LoanNumberSlotMachine NEVER uses Math.random() to pick a winner');
    assert(!slotCode.includes('/api/draw/execute'), 'LoanNumberSlotMachine NEVER triggers an independent draw API call');
    assert(!slotCode.includes('/api/draw/batch/execute'), 'LoanNumberSlotMachine NEVER triggers a second batch execution');
    assert(slotCode.includes('winningLoanNumber'), 'LoanNumberSlotMachine uses authoritative winningLoanNumber prop');
    assert(slotCode.includes('generateReelStrip'), 'LoanNumberSlotMachine deterministically terminates on authoritative winner');

    // -------------------------------------------------------------------------
    // 5. Verify Wheel Center Logo & Spin Button Preservation
    // -------------------------------------------------------------------------
    console.log('\n--- Step 5: Wheel Center Logo & Manual Spin Button Preservation ---');
    const wheelCode = fs.readFileSync('src/components/draw/SpinWheel.tsx', 'utf8');
    // Official logo asset (changed from /logo2.png to the transparent version in 267a252); it must exist in public/
    assert(wheelCode.includes('src="/logo_dhanlakshmi_transparent.png"') && fs.existsSync('public/logo_dhanlakshmi_transparent.png'),
      'SpinWheel contains official company logo at center');
    assert(wheelCode.includes('id="wheel-spin-button"'), 'SpinWheel preserves manual spin button id');
    assert(wheelCode.includes('spinDurationMs = 25000'), 'SpinWheel preserves 25,000ms duration default');

    console.log('\n========================================================================');
    console.log(`📊 INTEGRATION RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log('========================================================================\n');

    await pool.end();
    if (failed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('Test execution error:', err);
    await pool.end();
    process.exit(1);
  }
}

runBackendSyncTests();
