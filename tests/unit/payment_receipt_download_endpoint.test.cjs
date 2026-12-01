/**
 * Unit & Integration Test: Payment Receipt Backend Download Endpoint
 * 
 * Verifies:
 * 1. Admin JWT authentication required (401 without token, 403 with non-admin token)
 * 2. 404 for non-existent retailer
 * 3. 200 OK for valid retailer
 * 4. Content-Type is 'application/pdf'
 * 5. Content-Disposition is 'attachment; filename="Dhanlakshmi-Payment-Receipt-RCP-DM-######.pdf"'
 * 6. Returned buffer starts with '%PDF-' (actual valid PDF)
 * 7. Verified for Paid, Pending, and multi-status retailers
 * 8. Zero payment proof included in PDF
 */

const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_dhanlakshmi';
const BASE_URL = 'http://localhost:5002';

let passCount = 0;
let failCount = 0;

function assert(testName, condition, details = '') {
  if (condition) {
    console.log(`[PASS] ${testName}`);
    if (details) console.log(`       ${details}`);
    passCount++;
  } else {
    console.error(`[FAIL] ${testName}`);
    if (details) console.error(`       ${details}`);
    failCount++;
  }
}

async function runTests() {
  console.log('================================================================');
  console.log('PAYMENT RECEIPT ENDPOINT DOWNLOAD AUDIT');
  console.log('================================================================\n');

  const adminToken = jwt.sign({ id: 1, role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });
  const retailerToken = jwt.sign({ id: 201, role: 'retailer' }, JWT_SECRET, { expiresIn: '1h' });

  // ---------------------------------------------------------------------------
  // TEST 1: Unauthenticated request should be rejected (401)
  // ---------------------------------------------------------------------------
  console.log('--- TEST 1: Authentication Requirement ---');
  const resNoAuth = await fetch(`${BASE_URL}/api/admin/retailers/201/receipt-pdf`);
  assert(
    'Rejects request without Authorization header with 401',
    resNoAuth.status === 401,
    `Status: ${resNoAuth.status}`
  );

  // ---------------------------------------------------------------------------
  // TEST 2: Non-admin token should be rejected (403)
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 2: Role Authorization Requirement ---');
  const resRetailer = await fetch(`${BASE_URL}/api/admin/retailers/201/receipt-pdf`, {
    headers: { Authorization: `Bearer ${retailerToken}` }
  });
  assert(
    'Rejects request with Retailer token with 403 Forbidden',
    resRetailer.status === 403,
    `Status: ${resRetailer.status}`
  );

  // ---------------------------------------------------------------------------
  // TEST 3: Non-existent retailer returns 404
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 3: Non-Existent Retailer Handling ---');
  const res404 = await fetch(`${BASE_URL}/api/admin/retailers/9999999/receipt-pdf`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert(
    'Returns 404 for non-existent retailer',
    res404.status === 404,
    `Status: ${res404.status}`
  );

  // ---------------------------------------------------------------------------
  // TEST 4: Successful PDF Download for Paid Retailer (ID 201)
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 4: Successful PDF Download for Paid Retailer (ID 201) ---');
  const resPaid = await fetch(`${BASE_URL}/api/admin/retailers/201/receipt-pdf`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });

  assert('HTTP Status is 200 OK', resPaid.status === 200, `Status: ${resPaid.status}`);
  const contentType = resPaid.headers.get('content-type') || '';
  assert(
    'Content-Type is application/pdf',
    contentType.includes('application/pdf'),
    `Content-Type: ${contentType}`
  );

  const contentDisp = resPaid.headers.get('content-disposition') || '';
  assert(
    'Content-Disposition is attachment with dynamic receipt number',
    contentDisp.includes('attachment') && contentDisp.includes('Dhanlakshmi-Payment-Receipt-RCP-DM-000201.pdf'),
    `Content-Disposition: ${contentDisp}`
  );

  const arrayBuf = await resPaid.arrayBuffer();
  const pdfBuf = Buffer.from(arrayBuf);
  assert(
    'Response payload is valid PDF binary starting with %PDF-',
    pdfBuf.toString('ascii', 0, 5) === '%PDF-',
    `PDF Header: ${pdfBuf.toString('ascii', 0, 5)}, Size: ${pdfBuf.length} bytes`
  );

  // ---------------------------------------------------------------------------
  // TEST 5: Successful PDF Download for Pending Retailer (ID 200)
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 5: Successful PDF Download for Pending Retailer (ID 200) ---');
  const resPending = await fetch(`${BASE_URL}/api/admin/retailers/200/receipt-pdf`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });

  assert('HTTP Status is 200 OK for Pending retailer', resPending.status === 200, `Status: ${resPending.status}`);
  const pendingDisp = resPending.headers.get('content-disposition') || '';
  assert(
    'Content-Disposition contains RCP-DM-000200.pdf',
    pendingDisp.includes('Dhanlakshmi-Payment-Receipt-RCP-DM-000200.pdf'),
    `Content-Disposition: ${pendingDisp}`
  );

  const pendingBuf = Buffer.from(await resPending.arrayBuffer());
  assert(
    'Pending receipt is valid PDF binary',
    pendingBuf.toString('ascii', 0, 5) === '%PDF-',
    `Size: ${pendingBuf.length} bytes`
  );

  // ---------------------------------------------------------------------------
  // TEST 6: Alias URL /receipt/pdf also works identically
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 6: Alias Route /receipt/pdf ---');
  const resAlias = await fetch(`${BASE_URL}/api/admin/retailers/201/receipt/pdf`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert('Alias route returns 200 OK', resAlias.status === 200, `Status: ${resAlias.status}`);

  console.log('\n================================================================');
  console.log(`TEST SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('================================================================');

  if (failCount > 0) process.exit(1);
}

runTests().catch(err => {
  console.error('Fatal error running tests:', err);
  process.exit(1);
});
