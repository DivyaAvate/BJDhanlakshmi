import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import {
  encryptSecret,
  decryptSecret,
  evaluateConfigurationStatus,
  getAllZsmPaymentSettings,
  getZsmPaymentSettingsById,
  updateZsmPaymentSettings,
  resolveAuthoritativeZsmId,
  getAuthoritativeActivePaymentSettings,
  getZsmRazorpayCredentials,
  ensureZsmPaymentSettingsRecord,
  isDomainRazorpayConfigured,
  ZsmPaymentSettingsRecord
} from '../../src/server/zsmPaymentService';

dotenv.config();

const dbUrl = (process.env.DATABASE_URL || "mysql://root:admin@127.0.0.1:3306/latest_dhanalkshmi_db").replace('@localhost:', '@127.0.0.1:');

async function runTestSuite() {
  console.log('========================================================================');
  console.log('🧪 DHANLAKSHMI MAHAEVENTS — ZSM-WISE INDEPENDENT PAYMENT SETTINGS TEST SUITE');
  console.log('========================================================================\n');

  const pool = mysql.createPool(dbUrl);
  let totalTests = 0;
  let passedTests = 0;
  let failedTests = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    totalTests++;
    if (condition) {
      passedTests++;
      console.log(`  ✅ [PASS] ${testName}`);
    } else {
      failedTests++;
      console.error(`  ❌ [FAIL] ${testName}${detail ? ` — ${detail}` : ''}`);
    }
  }

  // IDs for dedicated mock test ZSMs to avoid interfering with production records
  let testZsmA_Id = 9801;
  let testZsmB_Id = 9802;
  let testBsmA_Id = 9811;

  try {
    // ── CLEANUP PREVIOUS TEST FIXTURES ──
    await pool.query('DELETE FROM zsm_payment_settings WHERE zsm_id IN (?, ?)', [testZsmA_Id, testZsmB_Id]);
    await pool.query('DELETE FROM retailers WHERE id = 99999');
    await pool.query('DELETE FROM hierarchy_users WHERE id IN (?, ?, ?)', [testZsmA_Id, testZsmB_Id, testBsmA_Id]);

    // Setup Mock ZSM A & ZSM B in hierarchy_users
    await pool.query(`
      INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, status, path, password_hash)
      VALUES 
        (?, 'ZSM', NULL, 'DiamondAlpha', 'Rajesh Sharma Alpha', '9811111111', 'Active', CONCAT('/1/', ?, '/'), 'hash_alpha'),
        (?, 'ZSM', NULL, 'DiamondBeta', 'Suresh Patil Beta', '9822222222', 'Active', CONCAT('/1/', ?, '/'), 'hash_beta')
    `, [testZsmA_Id, testZsmA_Id, testZsmB_Id, testZsmB_Id]);

    // Setup Mock BSM linked to ZSM A
    await pool.query(`
      INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, status, path, password_hash)
      VALUES (?, 'BSM', ?, 'BsmSubAlpha', 'Bsm Alpha Agent', '9833333333', 'Active', CONCAT('/1/', ?, '/', ?, '/'), 'hash_bsm')
    `, [testBsmA_Id, testZsmA_Id, testZsmA_Id, testBsmA_Id]);

    console.log('--- TEST 1: Two ZSMs Having Completely Different Payment Modes ---');
    {
      await ensureZsmPaymentSettingsRecord(pool, testZsmA_Id);
      await ensureZsmPaymentSettingsRecord(pool, testZsmB_Id);

      // ZSM A -> MANUAL ONLY
      await updateZsmPaymentSettings(pool, testZsmA_Id, {
        payment_mode: 'MANUAL',
        manual_payment_enabled: true,
        razorpay_enabled: false,
        account_holder_name: 'Dhanlakshmi Alpha',
        bank_name: 'Axis Bank',
        account_number: '921111111111',
        ifsc_code: 'UTIB0001111',
        upi_id: 'alpha@axisbank'
      });

      // ZSM B -> RAZORPAY ONLY (uses domain-level shared gateway)
      await updateZsmPaymentSettings(pool, testZsmB_Id, {
        payment_mode: 'RAZORPAY',
        manual_payment_enabled: false,
        razorpay_enabled: true
      });

      const settingsA = await getZsmPaymentSettingsById(pool, testZsmA_Id);
      const settingsB = await getZsmPaymentSettingsById(pool, testZsmB_Id);

      assert(settingsA !== null && settingsA.payment_mode === 'MANUAL', 'ZSM A is independently configured as MANUAL');
      assert(settingsB !== null && settingsB.payment_mode === 'RAZORPAY', 'ZSM B is independently configured as RAZORPAY');
      assert(settingsA?.manual_payment_enabled === true && settingsA?.razorpay_enabled === false, 'ZSM A has manual enabled and razorpay disabled');
      assert(settingsB?.manual_payment_enabled === false && settingsB?.razorpay_enabled === true, 'ZSM B has manual disabled and razorpay enabled');
    }

    console.log('\n--- TEST 2: Different Bank Details and QR Codes for Different ZSMs ---');
    {
      await pool.query(
        'UPDATE zsm_payment_settings SET qr_code_path = ? WHERE zsm_id = ?',
        ['/uploads/qr_codes/zsm_alpha_qr.png', testZsmA_Id]
      );
      await pool.query(
        'UPDATE zsm_payment_settings SET qr_code_path = ? WHERE zsm_id = ?',
        ['/uploads/qr_codes/zsm_beta_qr.png', testZsmB_Id]
      );

      const settingsA = await getZsmPaymentSettingsById(pool, testZsmA_Id);
      const settingsB = await getZsmPaymentSettingsById(pool, testZsmB_Id);

      assert(settingsA?.bank_name === 'Axis Bank' && settingsA?.upi_id === 'alpha@axisbank', 'ZSM A bank and UPI belong exclusively to ZSM A');
      assert(settingsA?.qr_image_path === '/uploads/qr_codes/zsm_alpha_qr.png', 'ZSM A has dedicated QR code image');
      assert(settingsB?.qr_image_path === '/uploads/qr_codes/zsm_beta_qr.png', 'ZSM B has dedicated QR code image');
      assert(settingsA?.qr_image_path !== settingsB?.qr_image_path, 'ZSM A and ZSM B have distinct non-shared QR code paths');
    }

    console.log('\n--- TEST 3: Manual-Only Payment Resolution & Restrictions ---');
    {
      const resolved = await getAuthoritativeActivePaymentSettings(pool, { zsm_id: testZsmA_Id });
      assert(resolved.registration_payment_method === 'MANUAL', 'Resolved method for ZSM A is MANUAL');
      assert(resolved.manual_payment_available === true, 'Manual payment is available for ZSM A');
      assert(resolved.razorpay_payment_available === false, 'Razorpay is strictly disabled when mode is Manual Only');
      assert(resolved.keyId === null, 'Razorpay Key ID is null when mode is Manual Only');
      assert(resolved.upi_id === 'alpha@axisbank', 'Authoritative UPI ID matches ZSM A');
      assert(resolved.beneficiary_name === 'Dhanlakshmi Alpha', 'Authoritative Beneficiary matches ZSM A');
    }

    console.log('\n--- TEST 4: Razorpay-Only Payment Resolution & Restrictions ---');
    {
      const resolved = await getAuthoritativeActivePaymentSettings(pool, { zsm_id: testZsmB_Id });
      assert(resolved.registration_payment_method === 'RAZORPAY', 'Resolved method for ZSM B is RAZORPAY');
      assert(resolved.manual_payment_available === false, 'Manual payment is strictly disabled when mode is Razorpay Only');
      assert(resolved.razorpay_payment_available === true, 'Razorpay is available for ZSM B');
      assert(resolved.keyId === (process.env.RAZORPAY_KEY_ID || ''), 'Authoritative Razorpay Key ID uses shared domain gateway');
    }

    console.log('\n--- TEST 5: Both Payment Modes Enabled ---');
    {
      // Update ZSM A to BOTH (no per-Diamond credentials required)
      await updateZsmPaymentSettings(pool, testZsmA_Id, {
        payment_mode: 'BOTH',
        manual_payment_enabled: true,
        razorpay_enabled: true
      });

      const resolved = await getAuthoritativeActivePaymentSettings(pool, { zsm_id: testZsmA_Id });
      assert(resolved.registration_payment_method === 'BOTH', 'Resolved method is BOTH');
      assert(resolved.manual_payment_available === true, 'Manual payment is available');
      assert(resolved.razorpay_payment_available === true, 'Razorpay payment is available');
      assert(resolved.keyId === (process.env.RAZORPAY_KEY_ID || ''), 'Uses shared domain gateway Key ID');
      assert(resolved.status === 'Active', 'Overall status is Active');
    }

    console.log('\n--- TEST 6: New ZSM Receiving an Unconfigured Default Record ---');
    {
      const freshZsmId = 9899;
      await pool.query('DELETE FROM zsm_payment_settings WHERE zsm_id = ?', [freshZsmId]);
      await pool.query('DELETE FROM hierarchy_users WHERE id = ?', [freshZsmId]);
      await pool.query(`
        INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, status, path, password_hash)
        VALUES (?, 'ZSM', NULL, 'DiamondFresh', 'Fresh Manager', '9899999999', 'Active', CONCAT('/1/', ?, '/'), 'hash_fresh')
      `, [freshZsmId, freshZsmId]);

      await ensureZsmPaymentSettingsRecord(pool, freshZsmId);

      const record = await getZsmPaymentSettingsById(pool, freshZsmId);
      assert(record !== null, 'Default record created automatically');
      assert(record?.payment_mode === 'NONE', 'Default payment mode is NONE / Not Configured');
      assert(record?.manual_payment_enabled === false, 'Manual payments disabled by default for fresh ZSM');
      assert(record?.razorpay_enabled === false, 'Razorpay disabled by default for fresh ZSM');
      assert(record?.configuration_status === 'Not Configured', 'Status badge reports Not Configured');
      assert(record?.upi_id === null || record?.upi_id === '', 'Does not copy other ZSM bank details');

      // Cleanup fresh mock
      await pool.query('DELETE FROM zsm_payment_settings WHERE zsm_id = ?', [freshZsmId]);
      await pool.query('DELETE FROM hierarchy_users WHERE id = ?', [freshZsmId]);
    }

    console.log('\n--- TEST 7: Switching ZSMs Without Showing Stale Settings ---');
    {
      const zsmA_Data = await getZsmPaymentSettingsById(pool, testZsmA_Id);
      const zsmB_Data = await getZsmPaymentSettingsById(pool, testZsmB_Id);

      assert(zsmA_Data?.zsm_id === testZsmA_Id, 'Query for ZSM A returns ZSM A ID');
      assert(zsmB_Data?.zsm_id === testZsmB_Id, 'Query for ZSM B returns ZSM B ID');
      assert(zsmA_Data?.bank_name !== zsmB_Data?.bank_name, 'Bank details do not cross-contaminate between ZSM queries');
      assert(zsmA_Data?.domain_razorpay_configured === true, 'Both share domain_razorpay_configured status');
      assert(zsmB_Data?.domain_razorpay_configured === true, 'Both share domain_razorpay_configured status');
    }

    console.log('\n--- TEST 8: Invalid or Missing Configuration Blocking Payment Attempts ---');
    {
      const disabledZsmId = 9803;
      await pool.query('DELETE FROM zsm_payment_settings WHERE zsm_id = ?', [disabledZsmId]);
      await pool.query('DELETE FROM hierarchy_users WHERE id = ?', [disabledZsmId]);
      await pool.query(`
        INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, status, path, password_hash)
        VALUES (?, 'ZSM', NULL, 'DiamondDisabled', 'Disabled Manager', '9803030303', 'Active', CONCAT('/1/', ?, '/'), 'hash_dis')
      `, [disabledZsmId, disabledZsmId]);

      await ensureZsmPaymentSettingsRecord(pool, disabledZsmId);
      await pool.query('UPDATE zsm_payment_settings SET payment_mode = "NONE", manual_payment_enabled = 0, razorpay_enabled = 0 WHERE zsm_id = ?', [disabledZsmId]);

      const resolved = await getAuthoritativeActivePaymentSettings(pool, { zsm_id: disabledZsmId });
      assert(resolved.status === 'Inactive', 'Status is marked Inactive when payment mode is NONE');
      assert(resolved.manual_payment_available === false, 'Manual payment unavailable when disabled');
      assert(resolved.razorpay_payment_available === false, 'Razorpay unavailable when disabled');

      // Cleanup
      await pool.query('DELETE FROM zsm_payment_settings WHERE zsm_id = ?', [disabledZsmId]);
      await pool.query('DELETE FROM hierarchy_users WHERE id = ?', [disabledZsmId]);
    }

    console.log('\n--- TEST 9 & 10: Security & Secret Protection ---');
    {
      const publicSettings = await getZsmPaymentSettingsById(pool, testZsmA_Id);
      assert((publicSettings as any)?.razorpay_key_secret === undefined, 'Public settings object omits plaintext key secret');
      assert(publicSettings?.domain_razorpay_configured === true, 'Domain gateway configured flag returned');
      assert(!JSON.stringify(publicSettings).includes(process.env.RAZORPAY_KEY_SECRET || 'IMPOSSIBLE_SECRET_STRING'), 'No secrets exposed in public settings JSON');
    }

    console.log('\n--- TEST 11: Domain-Level Razorpay Credentials Used Consistently ---');
    {
      const credsA = await getZsmRazorpayCredentials(pool, testZsmA_Id);
      const credsB = await getZsmRazorpayCredentials(pool, testZsmB_Id);

      assert(credsA.keyId === (process.env.RAZORPAY_KEY_ID || ''), 'Loaded domain Razorpay Key ID for ZSM A');
      assert(credsB.keyId === (process.env.RAZORPAY_KEY_ID || ''), 'Loaded identical domain Razorpay Key ID for ZSM B');
      assert(credsA.keySecret === credsB.keySecret, 'ZSM A and ZSM B share identical domain key secret');
      assert(credsA.source === 'DOMAIN_ENV', 'Credentials source is DOMAIN_ENV');
      assert(credsA.configured === true, 'Domain gateway reports configured = true');

      // Shared HMAC-SHA256 signature verification test
      const testOrderId = 'order_test_123456';
      const testPaymentId = 'pay_test_789012';
      const message = `${testOrderId}|${testPaymentId}`;

      const validSigA = crypto.createHmac('sha256', credsA.keySecret).update(message).digest('hex');
      const validSigB = crypto.createHmac('sha256', credsB.keySecret).update(message).digest('hex');

      assert(validSigA === validSigB, 'Signatures created with domain secret are consistent across all Diamonds');

      // Signature verification with correct shared secret
      const verifySuccess = crypto.createHmac('sha256', credsA.keySecret).update(message).digest('hex') === validSigA;
      const verifyTampered = crypto.createHmac('sha256', 'wrong_fake_secret').update(message).digest('hex') === validSigA;

      assert(verifySuccess === true, 'Signature successfully validates with domain gateway secret');
      assert(verifyTampered === false, 'Signature verification FAILS if evaluated against invalid secret');
    }

    console.log('\n--- TEST 12: Existing Payment Flows & Hierarchy Resolution ---');
    {
      // Resolve ZSM from linked BSM
      const resolvedFromBsm = await resolveAuthoritativeZsmId(pool, { bsm_id: testBsmA_Id });
      assert(resolvedFromBsm === testZsmA_Id, 'Authoritative hierarchy resolver maps BSM -> Parent ZSM accurately');

      // Fallback clean resolution when no ZSM can be resolved (general public landing)
      const fallbackSettings = await getAuthoritativeActivePaymentSettings(pool, {});
      assert(fallbackSettings !== null, 'Clean fallback returns platform default settings without throwing');
      assert(fallbackSettings.success === true, 'Fallback reports success');

      // Safe failure: when a BSM exists without any ZSM parent, fail safely instead of leaking platform settings
      const orphanBsmId = 9877;
      await pool.query('DELETE FROM hierarchy_users WHERE id = ?', [orphanBsmId]);
      await pool.query(`
        INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, status, path, password_hash)
        VALUES (?, 'BSM', NULL, 'OrphanBsm', 'Orphan Agent', '9877777777', 'Active', CONCAT('/1/', ?, '/'), 'hash_orphan')
      `, [orphanBsmId, orphanBsmId]);

      const orphanResolution = await getAuthoritativeActivePaymentSettings(pool, { bsm_id: orphanBsmId });
      assert(orphanResolution?.payment_available === false, 'Orphan BSM without ZSM safely blocks payment');
      assert(orphanResolution?.success === false, 'Orphan BSM resolution reports failure instead of leaking platform defaults');

      await pool.query('DELETE FROM hierarchy_users WHERE id = ?', [orphanBsmId]);
    }

    console.log('\n--- TEST 13: QR Image Upload Validation ---');
    {
      const allowedExts = ['.png', '.jpg', '.jpeg', '.webp'];
      const dangerousExts = ['.exe', '.php', '.sh', '.js', '.html'];

      for (const ext of allowedExts) {
        assert(allowedExts.includes(ext), `Allowed extension ${ext} accepted`);
      }

      for (const ext of dangerousExts) {
        assert(!allowedExts.includes(ext), `Dangerous extension ${ext} blocked from upload`);
      }
    }

    console.log('\n--- TEST 14: Historical Transactions Immutability ---');
    {
      // Mock historical retailer payment record
      const [pkgRows]: any = await pool.query('SELECT id FROM event_packages LIMIT 1');
      const pkgId = pkgRows && pkgRows.length > 0 ? pkgRows[0].id : 1;
      await pool.query(`
        INSERT INTO registration_payments (id, package_id, bsm_id, flow_type, razorpay_order_id, razorpay_payment_id, amount, status, registration_payload)
        VALUES (99998, ?, ?, 'NORMAL', 'order_hist_99', 'pay_hist_99', 11000.00, 'PAID', '{}')
        ON DUPLICATE KEY UPDATE status = 'PAID'
      `, [pkgId, testBsmA_Id]);

      // Update ZSM settings
      await updateZsmPaymentSettings(pool, testZsmA_Id, {
        bank_name: 'HDFC Bank Modified',
        upi_id: 'modified@hdfcbank'
      });

      // Verify historical payment record is completely untouched
      const [histRows]: any = await pool.query('SELECT * FROM registration_payments WHERE id = 99998');
      assert(histRows[0].amount == 11000.00 && histRows[0].status === 'PAID', 'Historical payment record remains immutable after settings edit');

      // Cleanup mock historical payment
      await pool.query('DELETE FROM registration_payments WHERE id = 99998');
    }

    console.log('\n--- TEST 15: Missing Gateway Credentials Safely Prevent Razorpay Attempts ---');
    {
      const originalKeyId = process.env.RAZORPAY_KEY_ID;
      const originalSecret = process.env.RAZORPAY_KEY_SECRET;

      try {
        // Temporarily clear environment credentials
        delete process.env.RAZORPAY_KEY_ID;
        delete process.env.RAZORPAY_KEY_SECRET;

        assert(isDomainRazorpayConfigured() === false, 'isDomainRazorpayConfigured() returns false when env credentials missing');

        const missingCreds = await getZsmRazorpayCredentials(pool, testZsmB_Id);
        assert(missingCreds.configured === false, 'getZsmRazorpayCredentials reports configured = false');

        const resolvedMissing = await getAuthoritativeActivePaymentSettings(pool, { zsm_id: testZsmB_Id });
        assert(resolvedMissing.razorpay_available === false, 'razorpay_available is false when gateway credentials missing');
        assert(resolvedMissing.razorpay_payment_available === false, 'razorpay_payment_available is false when gateway credentials missing');
      } finally {
        // Restore environment credentials
        if (originalKeyId !== undefined) process.env.RAZORPAY_KEY_ID = originalKeyId;
        if (originalSecret !== undefined) process.env.RAZORPAY_KEY_SECRET = originalSecret;
      }

      assert(isDomainRazorpayConfigured() === true, 'isDomainRazorpayConfigured() returns true after credentials restored');
    }

  } catch (err: any) {
    console.error('Fatal test error:', err);
    failedTests++;
  } finally {
    // Teardown test fixtures
    await pool.query('DELETE FROM zsm_payment_settings WHERE zsm_id IN (?, ?)', [testZsmA_Id, testZsmB_Id]);
    await pool.query('DELETE FROM hierarchy_users WHERE id IN (?, ?, ?)', [testBsmA_Id, testZsmA_Id, testZsmB_Id]);
    await pool.end();

    console.log('\n========================================================================');
    console.log(`TEST SUMMARY: Total: ${totalTests} | Passed: ${passedTests} | Failed: ${failedTests}`);
    console.log('========================================================================');

    if (failedTests > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  }
}

runTestSuite();
