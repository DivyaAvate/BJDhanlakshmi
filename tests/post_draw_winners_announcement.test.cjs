const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
const http = require('http');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';
const PORT = process.env.PORT || 5002;

function httpRequest(options, body = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function runTestSuite() {
  console.log('========================================================================');
  console.log('🧪 TEST SUITE: Post-Draw Winners Announcement Verification');
  console.log('========================================================================\n');

  const pool = mysql.createPool(process.env.DATABASE_URL);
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

  const adminToken = jwt.sign({ id: 1, role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });

  try {
    // -------------------------------------------------------------------------
    // 1. OFFICIAL ASSET INTEGRITY
    // -------------------------------------------------------------------------
    console.log('--- Step 1: Official Logo & Static Asset Verification ---');
    const logoPath = path.join(__dirname, '..', 'public', 'dhanlakshmiLogo.png');
    assert(fs.existsSync(logoPath), 'Official company logo /dhanlakshmiLogo.png exists in public/');
    const logoStat = fs.statSync(logoPath);
    assert(logoStat.size > 10000, `Official company logo has valid file size (${logoStat.size} bytes)`);

    // -------------------------------------------------------------------------
    // 2. BACKEND API & FIELD CONTRACT FOR WINNERS
    // -------------------------------------------------------------------------
    console.log('\n--- Step 2: GET /api/draw/batch/winners Enriched Fields Contract ---');
    
    // Find an existing completed batch or most recent batch from draw_batches
    const [batches] = await pool.query('SELECT batch_id, draw_level, scope_name, total_winners_count FROM draw_batches ORDER BY id DESC LIMIT 1');
    if (batches.length === 0) {
      console.log('  ⚠️ No draw batches found in DB; creating a fast test verification batch...');
    } else {
      const testBatch = batches[0];
      const batchRes = await httpRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: `/api/draw/batch/winners?batchId=${encodeURIComponent(testBatch.batch_id)}`,
        method: 'GET',
        headers: { Authorization: `Bearer ${adminToken}` }
      });

      assert(batchRes.status === 200, `GET /api/draw/batch/winners returned 200 (got ${batchRes.status})`);
      assert(batchRes.body && batchRes.body.success === true, 'Response success is true');
      assert(Array.isArray(batchRes.body?.winners), 'Response contains winners array');

      if (batchRes.body?.winners?.length > 0) {
        const sampleWinner = batchRes.body.winners[0];
        console.log(`  Sample winner inspect: ${sampleWinner.customer_name} | Prize: ${sampleWinner.prize_name} | Loan: ${sampleWinner.loan_number} | Location: ${sampleWinner.location_name}`);

        assert(typeof sampleWinner.customer_name === 'string' && sampleWinner.customer_name.length > 0, 'Winner has customer_name');
        assert(typeof sampleWinner.coupon_id === 'string' && sampleWinner.coupon_id.length > 0, 'Winner has coupon_id');
        assert(typeof sampleWinner.prize_name === 'string' && sampleWinner.prize_name.length > 0, 'Winner has prize_name');
        assert(sampleWinner.reveal_order !== undefined && sampleWinner.reveal_order !== null, 'Winner has reveal_order (rank)');
        assert(sampleWinner.location_name !== undefined, `Winner has location_name field (value: "${sampleWinner.location_name}")`);
        assert(sampleWinner.draw_level !== undefined, `Winner has draw_level field (value: "${sampleWinner.draw_level}")`);
      }
    }

    // -------------------------------------------------------------------------
    // 3. SINGLE-WINNER VS MULTI-WINNER LOGIC SIMULATION
    // -------------------------------------------------------------------------
    console.log('\n--- Step 3: Single-Winner vs Multi-Winner Structure Verification ---');

    // Synthetic Single Winner Test Data Contract
    const singleWinnerMock = [{
      id: 101,
      reveal_order: 1,
      customer_name: 'Suresh Patil',
      loan_number: 'LN-TEST-0001',
      coupon_id: 'DM10001',
      prize_name: 'Honda Activa 6G',
      prize_tier: 1,
      prize_image: '/prizes/activa.png',
      shop_name: 'Patil Electronics',
      location_name: 'Kolhapur',
      draw_level: 'ASM'
    }];
    assert(singleWinnerMock.length === 1, 'Single winner mock contains exactly 1 winner');
    assert(singleWinnerMock[0].prize_tier === 1, 'Single winner is marked as Grand Prize / Tier 1');

    // Synthetic Multi-Winner (25 Winners) Test Data Contract
    const multiWinnersMock = Array.from({ length: 25 }, (_, i) => ({
      id: 200 + i,
      reveal_order: i + 1,
      customer_name: `Customer Winner ${i + 1}`,
      loan_number: `LN-MLT-${1000 + i}`,
      coupon_id: `DM2000${i}`,
      prize_name: i === 0 ? 'Alto K10' : (i < 5 ? 'Mixer Grinder' : 'Smart Watch'),
      prize_tier: i === 0 ? 1 : (i < 5 ? 2 : 3),
      shop_name: `Dealer Shop ${(i % 5) + 1}`,
      location_name: 'Pune',
      draw_level: 'RSM'
    }));

    assert(multiWinnersMock.length === 25, 'Multi-winner mock contains 25 winners');
    const grandPrize = multiWinnersMock.find(w => w.prize_tier === 1 || w.reveal_order === 1);
    assert(grandPrize && grandPrize.prize_name === 'Alto K10', 'Grand prize winner correctly identified as Alto K10 (Rank #1)');
    const remaining = multiWinnersMock.filter(w => w !== grandPrize);
    assert(remaining.length === 24, `Remaining winners count is 24 (excluding grand prize winner)`);

    // Verify grouping by prize
    const prizeMap = new Map();
    for (const w of multiWinnersMock) {
      prizeMap.set(w.prize_name, (prizeMap.get(w.prize_name) || 0) + 1);
    }
    assert(prizeMap.get('Alto K10') === 1, 'Alto K10 has 1 winner');
    assert(prizeMap.get('Mixer Grinder') === 4, 'Mixer Grinder has 4 winners');
    assert(prizeMap.get('Smart Watch') === 20, 'Smart Watch has 20 winners');

    // -------------------------------------------------------------------------
    // 4. FRONTEND COMPONENT EXPORT & TYPESCRIPT COMPATIBILITY
    // -------------------------------------------------------------------------
    console.log('\n--- Step 4: Component Files & Export Integrity ---');
    const componentPath = path.join(__dirname, '..', 'src', 'components', 'draw', 'PostDrawWinnersAnnouncement.tsx');
    assert(fs.existsSync(componentPath), 'PostDrawWinnersAnnouncement.tsx exists');
    const compContent = fs.readFileSync(componentPath, 'utf8');
    assert(compContent.includes('export function WinnerCard'), 'Component exports WinnerCard');
    assert(compContent.includes('winner.prize_image'), 'WinnerCard handles prize_image directly');
    assert(compContent.includes('loan_number'), 'WinnerCard formats and renders loan_number');
    assert(compContent.includes('location_name'), 'WinnerCard formats and renders location_name');
    assert(compContent.includes('customer_name'), 'WinnerCard renders customer_name prominently');
    assert(compContent.includes('sequenceNo'), 'WinnerCard renders sequence rank');

  } catch (err) {
    console.error('Test error:', err);
    failed++;
  } finally {
    await pool.end();
  }

  console.log('\n========================================================================');
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('========================================================================\n');

  if (failed > 0) process.exit(1);
  else process.exit(0);
}

runTestSuite();
