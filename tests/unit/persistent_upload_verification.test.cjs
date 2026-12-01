const path = require('path');
const fs = require('fs');
const baseDir = 'c:/Users/Hp/Downloads/NewDhanLakshmi';
const mysql = require(path.join(baseDir, 'node_modules/mysql2/promise'));
const dotenv = require(path.join(baseDir, 'node_modules/dotenv'));
dotenv.config({ path: path.join(baseDir, '.env') });

const BASE_URL = 'http://127.0.0.1:5002';
const dbUrl = (process.env.DATABASE_URL || 'mysql://root:admin@127.0.0.1:3306/dhanlakshmi_local_test').replace('@localhost:', '@127.0.0.1:');

const {
  getPersistentUploadsDir,
  getBundledUploadsDir,
  getQrCodesDir,
  getPaymentProofsDir
} = require(path.join(baseDir, 'src/server/storageConfig.ts'));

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

// Minimal 1x1 valid PNG buffer (magic bytes: 89 50 4E 47 0D 0A 1A 0A)
function createValidPngBuffer(uniqueByte = 0xAA) {
  return Buffer.from([
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, // PNG signature
    0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, // IHDR chunk
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4,
    0x89, 0x00, 0x00, 0x00, 0x0A, 0x49, 0x44, 0x41, // IDAT chunk
    0x54, 0x78, 0x9C, 0x63, uniqueByte, 0x00, 0x00, 0x00,
    0x02, 0x00, 0x01, 0x45, 0x27, 0xD7, 0x0E, 0x00,
    0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE, // IEND chunk
    0x42, 0x60, 0x82
  ]);
}

async function runPersistentStorageTests() {
  console.log('================================================================');
  console.log('PERSISTENT UPLOADED IMAGES — STORAGE AUDIT & DEPLOYMENT TEST');
  console.log('================================================================\n');

  const conn = await mysql.createConnection(dbUrl);

  try {
    // -------------------------------------------------------------------------
    // 0. Environment & Path Resolution Audit
    // -------------------------------------------------------------------------
    console.log('--- 0. Storage Path Audit ---');
    const persistentDir = getPersistentUploadsDir();
    const qrDir = getQrCodesDir();
    const proofsDir = getPaymentProofsDir();
    const bundledDir = getBundledUploadsDir();

    console.log(`Persistent Uploads Dir: ${persistentDir}`);
    console.log(`QR Codes Dir:          ${qrDir}`);
    console.log(`Payment Proofs Dir:    ${proofsDir}`);
    console.log(`Bundled Assets Dir:    ${bundledDir}`);

    assert('Storage Audit: Persistent uploads directory exists on disk', fs.existsSync(persistentDir));
    assert('Storage Audit: QR codes directory exists in persistent storage', fs.existsSync(qrDir));
    assert('Storage Audit: Payment proofs directory exists in persistent storage', fs.existsSync(proofsDir));

    // -------------------------------------------------------------------------
    // 1. Admin Authentication
    // -------------------------------------------------------------------------
    console.log('\n--- 1. Admin Authentication ---');
    const adminLoginRes = await fetch(`${BASE_URL}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876543210', pin: '1234' })
    });
    const adminLoginData = await adminLoginRes.json();
    const adminToken = adminLoginData.token;
    assert('Admin Login: Authenticated successfully with token', adminLoginRes.status === 200 && !!adminToken);

    // -------------------------------------------------------------------------
    // 2. Upload Scanner / QR Code Image
    // -------------------------------------------------------------------------
    console.log('\n--- 2. Upload Scanner / QR Image ---');
    const testPngBuffer1 = createValidPngBuffer(0x11);
    const boundary = '----WebKitFormBoundary7MA4YWxkTrZu0gW';
    
    // Construct multipart/form-data payload
    const partHeader = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="scanner_qr_1.png"\r\nContent-Type: image/png\r\n\r\n`;
    const partFooter = `\r\n--${boundary}--\r\n`;
    const bodyBuffer1 = Buffer.concat([
      Buffer.from(partHeader, 'utf8'),
      testPngBuffer1,
      Buffer.from(partFooter, 'utf8')
    ]);

    const uploadRes1 = await fetch(`${BASE_URL}/api/admin/payment-settings/upload-qr`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': `multipart/form-data; boundary=${boundary}`
      },
      body: bodyBuffer1
    });
    const uploadData1 = await uploadRes1.json();
    assert(
      'Upload Test: POST /api/admin/payment-settings/upload-qr succeeds',
      uploadRes1.status === 200 && uploadData1.success === true && !!uploadData1.url,
      `Status: ${uploadRes1.status}, URL: ${uploadData1.url}`
    );

    const uploadedQrUrl1 = uploadData1.url;
    const filename1 = path.basename(uploadedQrUrl1);
    const persistentFile1 = path.join(qrDir, filename1);

    assert(
      'Upload Test: Uploaded QR file exists in persistent storage location',
      fs.existsSync(persistentFile1),
      `Path: ${persistentFile1}`
    );

    // -------------------------------------------------------------------------
    // 3. Update Database & Verify Consistency
    // -------------------------------------------------------------------------
    console.log('\n--- 3. Database Reference Consistency ---');
    const updateRes1 = await fetch(`${BASE_URL}/api/admin/payment-settings/manual`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        beneficiary_name: 'Dhanlakshmi Mahaevents',
        bank_name: 'Axis Bank',
        branch_name: 'Akluj',
        account_number: '926020029028853',
        ifsc_code: 'UTIB0001256',
        upi_id: '8983889883@axisbank',
        qr_code_path: uploadedQrUrl1,
        status: 'Active'
      })
    });
    const updateData1 = await updateRes1.json();
    assert(
      'Database Update: PUT /api/admin/payment-settings/manual succeeds',
      updateRes1.status === 200 && updateData1.success === true
    );

    // Direct MySQL Verification
    const [dbRows1] = await conn.query('SELECT qr_code_path FROM platform_payment_settings WHERE id = 1');
    assert(
      'Database Verification: platform_payment_settings.qr_code_path stores correct path',
      dbRows1[0].qr_code_path === uploadedQrUrl1,
      `Stored in DB: "${dbRows1[0].qr_code_path}" === "${uploadedQrUrl1}"`
    );

    // -------------------------------------------------------------------------
    // 4. Static File Serving from Persistent Storage
    // -------------------------------------------------------------------------
    console.log('\n--- 4. Static File Serving ---');
    const serveRes1 = await fetch(`${BASE_URL}${uploadedQrUrl1}`);
    const serveBuffer1 = Buffer.from(await serveRes1.arrayBuffer());
    assert(
      'File Serving: HTTP GET on uploaded QR URL returns 200',
      serveRes1.status === 200,
      `Status: ${serveRes1.status}`
    );
    assert(
      'File Serving: Correct Content-Type header (image/png)',
      serveRes1.headers.get('content-type') === 'image/png',
      `Content-Type: ${serveRes1.headers.get('content-type')}`
    );
    assert(
      'File Serving: X-Content-Type-Options: nosniff security header present',
      serveRes1.headers.get('x-content-type-options') === 'nosniff'
    );
    assert(
      'File Serving: Served byte content matches uploaded file',
      serveBuffer1.equals(testPngBuffer1),
      `Bytes matched: ${serveBuffer1.length} bytes`
    );

    // -------------------------------------------------------------------------
    // 5. Safe Replacement Flow (Old file cleaned up only after DB update)
    // -------------------------------------------------------------------------
    console.log('\n--- 5. File Replacement Flow ---');
    const testPngBuffer2 = createValidPngBuffer(0x22); // Distinct content
    const bodyBuffer2 = Buffer.concat([
      Buffer.from(partHeader.replace('scanner_qr_1.png', 'scanner_qr_2.png'), 'utf8'),
      testPngBuffer2,
      Buffer.from(partFooter, 'utf8')
    ]);

    const uploadRes2 = await fetch(`${BASE_URL}/api/admin/payment-settings/upload-qr`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': `multipart/form-data; boundary=${boundary}`
      },
      body: bodyBuffer2
    });
    const uploadData2 = await uploadRes2.json();
    const uploadedQrUrl2 = uploadData2.url;
    const filename2 = path.basename(uploadedQrUrl2);
    const persistentFile2 = path.join(qrDir, filename2);

    assert('Replacement: New QR file uploaded', uploadRes2.status === 200 && fs.existsSync(persistentFile2));
    assert('Replacement: Prior QR file still exists before DB update confirmation', fs.existsSync(persistentFile1));

    // Confirm update in database
    const updateRes2 = await fetch(`${BASE_URL}/api/admin/payment-settings/manual`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        beneficiary_name: 'Dhanlakshmi Mahaevents',
        bank_name: 'Axis Bank',
        branch_name: 'Akluj',
        account_number: '926020029028853',
        ifsc_code: 'UTIB0001256',
        upi_id: '8983889883@axisbank',
        qr_code_path: uploadedQrUrl2,
        status: 'Active'
      })
    });
    assert('Replacement: Database updated to new QR path', updateRes2.status === 200);

    const [dbRows2] = await conn.query('SELECT qr_code_path FROM platform_payment_settings WHERE id = 1');
    assert('Replacement: Database now points to new file', dbRows2[0].qr_code_path === uploadedQrUrl2);

    // Verify new file serves with 200
    const serveRes2 = await fetch(`${BASE_URL}${uploadedQrUrl2}`);
    assert('Replacement: New QR file serves successfully (200)', serveRes2.status === 200);

    // Verify old file was safely cleaned up to prevent orphan accumulation
    assert('Replacement: Replaced old QR file cleaned up after DB confirmation', !fs.existsSync(persistentFile1));

    // -------------------------------------------------------------------------
    // 6. Bundled Baseline Assets Fallback
    // -------------------------------------------------------------------------
    console.log('\n--- 6. Bundled Application Assets Fallback ---');
    const bundledAssetRes = await fetch(`${BASE_URL}/uploads/activa.png`);
    assert(
      'Dual-Layer Fallback: Bundled application asset (/uploads/activa.png) serves successfully',
      bundledAssetRes.status === 200,
      `Status: ${bundledAssetRes.status}`
    );

    // -------------------------------------------------------------------------
    // 7. Security Checks (SVG reject, Magic bytes validation, 5MB limit)
    // -------------------------------------------------------------------------
    console.log('\n--- 7. Security Hardening Checks ---');
    // 7a. Reject SVG
    const svgHeader = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="test.svg"\r\nContent-Type: image/svg+xml\r\n\r\n<svg xmlns="http://www.w3.org/2000/svg"><circle r="10"/></svg>\r\n--${boundary}--\r\n`;
    const svgRes = await fetch(`${BASE_URL}/api/admin/payment-settings/upload-qr`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': `multipart/form-data; boundary=${boundary}`
      },
      body: Buffer.from(svgHeader, 'utf8')
    });
    const svgData = await svgRes.json();
    assert(
      'Security: SVG file rejected with 400',
      svgRes.status === 400 && svgData.error.includes('SVG format is not permitted'),
      `Status: ${svgRes.status}, Error: "${svgData.error}"`
    );

    // 7b. Reject fake image (magic bytes mismatch)
    const fakeHeader = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="fake.png"\r\nContent-Type: image/png\r\n\r\nTHIS IS A FAKE TXT FILE NOT PNG\r\n--${boundary}--\r\n`;
    const fakeRes = await fetch(`${BASE_URL}/api/admin/payment-settings/upload-qr`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': `multipart/form-data; boundary=${boundary}`
      },
      body: Buffer.from(fakeHeader, 'utf8')
    });
    const fakeData = await fakeRes.json();
    assert(
      'Security: Invalid magic bytes rejected with 400',
      fakeRes.status === 400 && fakeData.error.includes('File content signature does not match'),
      `Status: ${fakeRes.status}, Error: "${fakeData.error}"`
    );

    // 7c. Non-existent asset returns 404
    const notFoundRes = await fetch(`${BASE_URL}/uploads/qr_codes/non_existent_image_123.png`);
    assert('Security: Non-existent asset returns 404', notFoundRes.status === 404);

    // -------------------------------------------------------------------------
    // 8. Deployment Simulation Test
    // -------------------------------------------------------------------------
    console.log('\n--- 8. Deployment Simulation Test ---');
    console.log('Simulating new code deployment (wiping disposable application web root or unzipping new bundle)...');

    // Current active QR image
    const activeQrUrl = uploadedQrUrl2;
    const activeFilename = path.basename(activeQrUrl);
    const activeFilePath = path.join(qrDir, activeFilename);

    console.log(`Active QR File in Persistent Storage: ${activeFilePath}`);
    assert('Pre-Deployment: Active QR file exists before deployment', fs.existsSync(activeFilePath));

    // Simulate deployment action:
    // In production, the deployment ZIP extracts only code into the application web root.
    // To simulate this, we simulate updating/wiping the application root's uploads/ folder.
    const simAppUploads = path.join(baseDir, 'uploads', 'qr_codes');
    if (fs.existsSync(simAppUploads)) {
      // Intentionally clear the local app directory's qr_codes (simulating clean deployment unpack)
      fs.rmSync(simAppUploads, { recursive: true, force: true });
      fs.mkdirSync(simAppUploads, { recursive: true });
      fs.writeFileSync(path.join(simAppUploads, '.gitkeep'), '# empty\n');
    }

    // VERIFY POST-DEPLOYMENT BEHAVIOR:
    // 1. Persistent storage is completely intact
    assert(
      'Post-Deployment Simulation: Active QR file STILL EXISTS in persistent storage',
      fs.existsSync(activeFilePath),
      `File verified at: ${activeFilePath}`
    );

    // 2. The application still loads the active QR image via HTTP GET
    const postDeployServe = await fetch(`${BASE_URL}${activeQrUrl}`);
    assert(
      'Post-Deployment Simulation: Application STILL LOADS active QR image via HTTP (200)',
      postDeployServe.status === 200,
      `Status: ${postDeployServe.status}`
    );

    // 3. Database reference remains completely intact
    const [dbRowsPost] = await conn.query('SELECT qr_code_path FROM platform_payment_settings WHERE id = 1');
    assert(
      'Post-Deployment Simulation: Database reference matches active QR file',
      dbRowsPost[0].qr_code_path === activeQrUrl,
      `DB qr_code_path: ${dbRowsPost[0].qr_code_path}`
    );

    console.log('\n================================================================');
    console.log(`TOTAL TESTS: ${passCount + failCount} | PASSED: ${passCount} | FAILED: ${failCount}`);
    console.log('================================================================');

    if (failCount > 0) {
      process.exit(1);
    } else {
      console.log('ALL PERSISTENT STORAGE & DEPLOYMENT TESTS PASSED SUCCESSFULLY!');
    }

  } finally {
    await conn.end();
  }
}

runPersistentStorageTests().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
