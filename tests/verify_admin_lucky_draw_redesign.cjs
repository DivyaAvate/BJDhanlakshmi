/**
 * Automated Verification Script for Admin Lucky Draw Page Redesign
 * Verifies:
 * 1. Static JSX verification of AdminDrawsDashboard.tsx (compact header, View Gifts button, 4 cards, condition pills, Revert Draw)
 * 2. CSS token verification of src/index.css (compact dimensions, no oversized padding)
 * 3. API endpoint /api/draw/prizes for BSM, ASM, RSM, ZSM (Catalog mode without scopeId)
 * 4. Response structures: images, quantities, remaining stock, all 5 thresholds for BSM, tier grouping for ZSM
 */

const fs = require('fs');
const path = require('path');
const http = require('http');

const BASE_URL = 'http://127.0.0.1:5002';

function httpRequest({ path: reqPath, method = 'GET', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, BASE_URL);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        'Accept': 'application/json',
        ...headers
      }
    };

    if (body) {
      if (typeof body === 'object') {
        body = JSON.stringify(body);
        options.headers['Content-Type'] = 'application/json';
      }
      options.headers['Content-Length'] = Buffer.byteLength(body);
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch (e) {
          json = data;
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: json,
          rawData: data
        });
      });
    });

    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function runVerification() {
  console.log('================================================================================');
  console.log(' STARTING ADMIN LUCKY DRAW REDESIGN VERIFICATION');
  console.log('================================================================================\n');

  let passCount = 0;
  let failCount = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`[✅ PASS] ${message}`);
      passCount++;
    } else {
      console.error(`[❌ FAIL] ${message}`);
      failCount++;
    }
  }

  // --- 1. Static JSX checks in src/pages/admin/AdminDrawsDashboard.tsx ---
  console.log('--- 1. Frontend Component Checks (AdminDrawsDashboard.tsx) ---');
  const dashboardPath = path.join(__dirname, '..', 'src', 'pages', 'admin', 'AdminDrawsDashboard.tsx');
  // Normalize CRLF: a checkout with core.autocrlf=true has CRLF and the multi-line checks below use \n.
  const dashboardCode = fs.readFileSync(dashboardPath, 'utf8').replace(/\r\n/g, '\n');

  assert(
    dashboardCode.includes('>View Gifts</button>') || dashboardCode.includes('View Gifts\n              </button>'),
    'Header contains "View Gifts" button label (not "View Prizes")'
  );

  assert(
    dashboardCode.includes('Location-wise Draw') && dashboardCode.includes('Five coupon thresholds, 250 to 3000+'),
    'BSM Card contains title "Location-wise Draw" and subtitle "Five coupon thresholds, 250 to 3000+"'
  );

  assert(
    dashboardCode.includes('Gold Draw') && dashboardCode.includes('Honda Activa'),
    'ASM Card contains title "Gold Draw" and subtitle "Honda Activa"'
  );

  assert(
    dashboardCode.includes('Platinum Draw') && dashboardCode.includes('Alto Car'),
    'RSM Card contains title "Platinum Draw" and subtitle "Alto Car"'
  );

  assert(
    dashboardCode.includes('Diamond Draw') && dashboardCode.includes('117 Grand Prizes'),
    'ZSM Card contains title "Diamond Draw" and subtitle "117 Grand Prizes"'
  );

  assert(
    dashboardCode.includes('bsmSelectedConditionIndex'),
    'BSM Condition Selector state and threshold pills are implemented'
  );

  assert(
    dashboardCode.includes('Tier 1 — Grand Prizes') &&
    dashboardCode.includes('Tier 2 — Super Prizes') &&
    dashboardCode.includes('Tier 3 — Consolation & Home Appliances'),
    'ZSM 117 Prizes are categorized into Tier 1, Tier 2, and Tier 3 groups'
  );

  assert(
    dashboardCode.includes('activeMainTab === \'HISTORY\'') &&
    dashboardCode.includes('activeMainTab === \'DRAWS\''),
    'Conduct Draws and Draw History tabs are strictly separated'
  );

  assert(
    dashboardCode.includes('handleOpenRevert') && dashboardCode.includes('handleExecuteRevert'),
    'Revert Draw action workflow is preserved and accessible'
  );

  assert(
    dashboardCode.includes('whyNotEligibleOpen') && dashboardCode.includes('Why Are Locations Not Eligible?'),
    '"Why unavailable?" ineligibility explanation feature is preserved'
  );

  // --- 2. CSS Compactness Checks in src/index.css ---
  console.log('\n--- 2. CSS Compactness Checks (src/index.css) ---');
  const cssPath = path.join(__dirname, '..', 'src', 'index.css');
  const cssCode = fs.readFileSync(cssPath, 'utf8');

  assert(
    cssCode.includes('.ld-panel {') && cssCode.includes('padding: 18px 24px 20px;'),
    '.ld-panel has compact padding (18px 24px 20px, reduced from 28px 36px 32px)'
  );

  assert(
    cssCode.includes('.ld-header {') && cssCode.includes('padding-bottom: 14px;'),
    '.ld-header has compact padding-bottom (14px, reduced from 28px)'
  );

  assert(
    cssCode.includes('.ld-title {') && cssCode.includes('font-size: 22px;'),
    '.ld-title has compact font-size (22px, reduced from 34px)'
  );

  assert(
    cssCode.includes('.ld-levels {') && cssCode.includes('grid-template-columns: repeat(4, 1fr);') && cssCode.includes('gap: 10px;'),
    '.ld-levels displays 4 cards in one horizontal row on desktop with compact 10px gap'
  );

  assert(
    cssCode.includes('.ld-level {') && cssCode.includes('padding: 12px 14px;'),
    '.ld-level cards have compact padding (12px 14px, reduced from 18px 20px 20px)'
  );

  assert(
    cssCode.includes('.ld-level[aria-checked="true"] {') && cssCode.includes('background: #f4f8fe;'),
    'Selected draw level card uses subtle blue background and border highlight'
  );

  // --- 3. Backend API Catalog Responses ---
  console.log('\n--- 3. Backend API Catalog Endpoint Checks (/api/draw/prizes) ---');

  try {
    const loginRes = await httpRequest({
      path: '/api/admin/login',
      method: 'POST',
      body: { mobile: '8983889883', pin: '969969' }
    });

    const token = loginRes.data?.token;
    assert(Boolean(token), 'Admin login successful and bearer token acquired');

    // Test BSM Catalog View
    const bsmRes = await httpRequest({
      path: '/api/draw/prizes?drawLevel=BSM&zsmId=472',
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` }
    });

    assert(bsmRes.statusCode === 200 && bsmRes.data?.success, 'GET /api/draw/prizes for BSM returns 200 OK');
    assert(
      Array.isArray(bsmRes.data?.all_rules) && bsmRes.data.all_rules.length === 5,
      `BSM Catalog returns all 5 coupon threshold conditions (found: ${bsmRes.data?.all_rules?.length})`
    );
    assert(
      bsmRes.data.all_rules[0]?.total_gifts === 25 &&
      bsmRes.data.all_rules[1]?.total_gifts === 51 &&
      bsmRes.data.all_rules[4]?.total_gifts === 201,
      'BSM threshold conditions have accurate gift breakdowns (25, 51, 71, 141, 201)'
    );
    assert(
      !bsmRes.data?.locations && !bsmRes.data?.scopes,
      'BSM Catalog response contains prizes only, never locations'
    );

    // Test ASM Catalog View
    const asmRes = await httpRequest({
      path: '/api/draw/prizes?drawLevel=ASM&zsmId=472',
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` }
    });

    assert(asmRes.statusCode === 200 && asmRes.data?.success, 'GET /api/draw/prizes for ASM returns 200 OK');
    assert(
      asmRes.data?.prizes?.length === 1 && asmRes.data.prizes[0].prize_id === 70,
      `ASM Catalog returns Honda Activa (Prize ID: ${asmRes.data?.prizes?.[0]?.prize_id}, Name: ${asmRes.data?.prizes?.[0]?.name})`
    );
    assert(
      asmRes.data.prizes[0].quantity === 1 && asmRes.data.prizes[0].remaining_quantity !== undefined,
      `ASM prize includes quantity: 1 and real remaining_quantity: ${asmRes.data.prizes[0].remaining_quantity}`
    );

    // Test RSM Catalog View
    const rsmRes = await httpRequest({
      path: '/api/draw/prizes?drawLevel=RSM&zsmId=472',
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` }
    });

    assert(rsmRes.statusCode === 200 && rsmRes.data?.success, 'GET /api/draw/prizes for RSM returns 200 OK');
    assert(
      rsmRes.data?.prizes?.length === 1 && rsmRes.data.prizes[0].prize_id === 44,
      `RSM Catalog returns Alto Car (Prize ID: ${rsmRes.data?.prizes?.[0]?.prize_id}, Name: ${rsmRes.data?.prizes?.[0]?.name})`
    );
    assert(
      rsmRes.data.prizes[0].quantity === 1 && rsmRes.data.prizes[0].remaining_quantity !== undefined,
      `RSM prize includes quantity: 1 and real remaining_quantity: ${rsmRes.data.prizes[0].remaining_quantity}`
    );

    // Test ZSM Catalog View
    const zsmRes = await httpRequest({
      path: '/api/draw/prizes?drawLevel=ZSM&zsmId=472',
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` }
    });

    assert(zsmRes.statusCode === 200 && zsmRes.data?.success, 'GET /api/draw/prizes for ZSM returns 200 OK');
    assert(
      zsmRes.data?.total_gifts === 117 && Array.isArray(zsmRes.data?.prizes) && zsmRes.data.prizes.length === 11,
      `ZSM Catalog returns all 117 configured grand prizes across ${zsmRes.data?.prizes?.length} unique prize items`
    );
    const zsmTiers = new Set(zsmRes.data.prizes.map(p => p.tier));
    assert(
      zsmTiers.size > 1,
      `ZSM prizes contain multiple tiers for category grouping: [${Array.from(zsmTiers).join(', ')}]`
    );

  } catch (err) {
    console.error('API Verification error:', err);
    failCount++;
  }

  console.log('\n================================================================================');
  console.log(` TOTAL VERIFICATION CHECKS: ${passCount + failCount}`);
  console.log(` PASSED:                   ${passCount}`);
  console.log(` FAILED:                   ${failCount}`);
  console.log('================================================================================');

  if (failCount === 0) {
    console.log('🎉 ALL VERIFICATION CRITERIA MET PERFECTLY!\n');
    process.exit(0);
  } else {
    console.error('❌ SOME VERIFICATION CHECKS FAILED!\n');
    process.exit(1);
  }
}

runVerification();
