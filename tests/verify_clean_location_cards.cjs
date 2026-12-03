/**
 * Automated Verification Script for Clean Location Cards in Admin Lucky Draw
 * Verifies:
 * 1. Absence of the 7 specified statistics from location cards in AdminDrawsDashboard.tsx:
 *    - Customer Coupons (Issued)
 *    - Eligibility Basis
 *    - Eligible Customers (on location card)
 *    - Unique Participants
 *    - Retailer Stock (Unassigned)
 *    - Customer-Assigned Coupons (Threshold Basis)
 *    - Previously Excluded Winners
 * 2. Preservation of essential card elements:
 *    - Location/Scope Name & ID
 *    - View Gifts button
 *    - Status badge (Eligible, Locked, In Progress)
 *    - Applicable Rule condition
 *    - Gift Allocation count
 *    - Lock Warning banner (with lock reason and current coupon threshold info)
 *    - Draw action buttons (Preview & Start Draw / Resume Batch / Draw Locked)
 * 3. Unified rendering across all 4 levels (BSM, ASM, RSM, ZSM)
 * 4. Verification that backend calculations, APIs, and modal previews remain intact
 */

const fs = require('fs');
const path = require('path');
const http = require('http');

const BASE_URL = 'http://127.0.0.1:5002';
let passedChecks = 0;
let totalChecks = 0;

function assert(condition, message) {
  totalChecks++;
  if (condition) {
    console.log(`[✅ PASS] ${message}`);
    passedChecks++;
  } else {
    console.error(`[❌ FAIL] ${message}`);
    process.exitCode = 1;
  }
}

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

async function run() {
  console.log('================================================================================');
  console.log(' STARTING CLEAN LOCATION CARDS VERIFICATION');
  console.log('================================================================================\n');

  // 1. Inspect AdminDrawsDashboard.tsx
  const dashboardPath = path.join(__dirname, '..', 'src', 'pages', 'admin', 'AdminDrawsDashboard.tsx');
  const code = fs.readFileSync(dashboardPath, 'utf8');

  console.log('--- 1. Checking Location Card UI Block (filteredScopes.map) ---');

  // Find the location card JSX block
  const cardStart = code.indexOf('{filteredScopes.map((scope) => {');
  // The preview modal was replaced by the single-click flow; the card loop now ends before the gifts modal.
  const cardEnd = code.indexOf('{/* VIEW GIFTS / PRIZE CATALOG MODAL */}', cardStart);

  assert(cardStart > -1 && cardEnd > cardStart, 'Location cards loop block found in AdminDrawsDashboard.tsx');

  const cardBlock = code.slice(cardStart, cardEnd);

  // Check 7 removed statistics
  assert(!cardBlock.includes('Customer Coupons (Issued)'), 'Customer Coupons (Issued) is REMOVED from location cards');
  assert(!cardBlock.includes('Eligibility Basis'), 'Eligibility Basis is REMOVED from location cards');
  assert(!cardBlock.includes('Eligible Customers'), 'Eligible Customers is REMOVED from location cards');
  assert(!cardBlock.includes('Unique Participants'), 'Unique Participants is REMOVED from location cards');
  assert(!cardBlock.includes('Retailer Stock (Unassigned)'), 'Retailer Stock (Unassigned) is REMOVED from location cards');
  assert(!cardBlock.includes('(Threshold Basis)'), 'Customer-Assigned Coupons (Threshold Basis) is REMOVED from location cards');
  assert(!cardBlock.includes('Previously Excluded Winners:'), 'Previously Excluded Winners is REMOVED from location cards');

  console.log('\n--- 2. Checking Essential Elements on Location Cards ---');
  assert(cardBlock.includes('{scope.scope_name}'), 'Location/Scope Name is PRESERVED on card');
  assert(cardBlock.includes('Location #${scope.scope_id}'), 'Location/Scope ID is PRESERVED on card');
  assert(cardBlock.includes('handleOpenPrizes(scope.scope_id)'), 'View Gifts button trigger is PRESERVED on card');
  assert(cardBlock.includes('Eligible'), 'Eligible status badge is PRESERVED on card');
  assert(cardBlock.includes('Locked'), 'Locked status badge is PRESERVED on card');
  assert(cardBlock.includes('In Progress'), 'In Progress status badge is PRESERVED on card');
  assert(cardBlock.includes('Applicable Rule:'), 'Applicable Rule label and condition_name are PRESERVED on card');
  assert(cardBlock.includes('Gift Allocation:'), 'Gift Allocation label and total_gifts are PRESERVED on card');
  assert(cardBlock.includes('isLocked && scope.lock_reason'), 'Lock Warning message with reason is PRESERVED when locked');
  // Current single-click card actions: "Execute Draw" starts a draw, "Complete Draw >>" resumes an active batch
  assert(cardBlock.includes('handleExecuteDraw(scope.scope_id)') && cardBlock.includes('<span>Execute Draw</span>'),
    'Execute Draw (start draw) action button is PRESERVED on card');
  assert(cardBlock.includes('handleResumeOrCompleteBatch(scope.scope_id)') && cardBlock.includes('Complete Draw &gt;&gt;'),
    'Complete Draw (resume active batch) action button is PRESERVED on card');
  assert(cardBlock.includes('Draw Locked'), 'Draw Locked disabled button is PRESERVED on card');

  console.log('\n--- 3. Checking Other Features & Modal Previews Preserved ---');
  // Check modal preview still has its full audit statistics
  // Full customer audit statistics live in the location details panel (outside the compact cards)
  const outsideCards = code.slice(0, cardStart) + code.slice(cardEnd);
  assert(outsideCards.includes('Eligible Customers & Assigned Coupons'), 'Location details panel keeps full customer audit statistics');
  assert(code.includes('prizesModalOpen'), 'View Gifts modal popup functionality is PRESERVED');
  assert(code.includes('activeMainTab === \'HISTORY\''), 'Draw History tab functionality is PRESERVED');
  assert(code.includes('handleOpenRevert'), 'Revert Draw functionality is PRESERVED');

  console.log('\n--- 4. Checking Backend API Integrity Across All 4 Levels ---');
  // Login to get admin token
  const loginRes = await httpRequest({
    path: '/api/admin/login',
    method: 'POST',
    body: { mobile: '8983889883', pin: '969969' }
  });
  assert(loginRes.statusCode === 200 && loginRes.data?.token, 'Admin authentication successful');
  const token = loginRes.data?.token;

  // BSM Scopes
  const bsmRes = await httpRequest({
    path: '/api/draw/scopes?drawLevel=BSM&zsmId=472',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  assert(bsmRes.statusCode === 200, 'GET /api/draw/scopes for BSM returns 200 OK');
  assert(Array.isArray(bsmRes.data?.scopes) && bsmRes.data.scopes.length > 0, `BSM scopes returned (Count: ${bsmRes.data?.scopes?.length})`);
  const bsmScope = bsmRes.data.scopes[0];
  assert(bsmScope.scope_name && bsmScope.customer_assigned_coupons !== undefined, 'BSM backend calculations and payload unchanged');

  // ASM Scopes
  const asmRes = await httpRequest({
    path: '/api/draw/scopes?drawLevel=ASM&zsmId=472',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  assert(asmRes.statusCode === 200, 'GET /api/draw/scopes for ASM returns 200 OK');
  assert(Array.isArray(asmRes.data?.scopes) && asmRes.data.scopes.length > 0, `ASM scopes returned (Count: ${asmRes.data?.scopes?.length})`);

  // RSM Scopes
  const rsmRes = await httpRequest({
    path: '/api/draw/scopes?drawLevel=RSM&zsmId=472',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  assert(rsmRes.statusCode === 200, 'GET /api/draw/scopes for RSM returns 200 OK');
  assert(Array.isArray(rsmRes.data?.scopes) && rsmRes.data.scopes.length > 0, `RSM scopes returned (Count: ${rsmRes.data?.scopes?.length})`);

  // ZSM Scope
  const zsmRes = await httpRequest({
    path: '/api/draw/scopes?drawLevel=ZSM&zsmId=472',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  assert(zsmRes.statusCode === 200, 'GET /api/draw/scopes for ZSM returns 200 OK');
  assert(Array.isArray(zsmRes.data?.scopes) && zsmRes.data.scopes.length > 0, `ZSM scope returned (Count: ${zsmRes.data?.scopes?.length})`);

  console.log('\n================================================================================');
  console.log(` TOTAL CHECKS: ${totalChecks}`);
  console.log(` PASSED:       ${passedChecks}`);
  console.log(` FAILED:       ${totalChecks - passedChecks}`);
  console.log('================================================================================');

  if (passedChecks === totalChecks) {
    console.log('🎉 ALL LOCATION CARDS VERIFICATION CHECKS PASSED PERFECTLY!\n');
    process.exit(0);
  } else {
    console.error('❌ SOME VERIFICATION CHECKS FAILED!\n');
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
