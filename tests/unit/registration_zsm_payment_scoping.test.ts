import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import express from 'express';
import {
  ensureZsmPaymentSettingsRecord,
  updateZsmPaymentSettings,
  getAuthoritativeActivePaymentSettings,
  resolveAuthoritativeZsmId
} from '../../src/server/zsmPaymentService';
import { resolveHierarchyLineage } from '../../src/server/hierarchy/hierarchyService';
import { setupHierarchyRoutes } from '../../src/server/hierarchy/hierarchyRoutes';

dotenv.config();

const dbUrl = (process.env.DATABASE_URL || 'mysql://root:admin@127.0.0.1:3306/latest_dhanalkshmi_db').replace('@localhost:', '@127.0.0.1:');
const JWT_SECRET = process.env.JWT_SECRET || 'dhanlakshmi_hierarchy_jwt_secret_key_2026';

async function runTestSuite() {
  console.log('========================================================================');
  console.log('🧪 VERIFY: RETAILER REGISTRATION ZSM PAYMENT SCOPING TEST SUITE');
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

  // Dedicated test IDs:
  // ZSM A: 8801 -> RSM A: 8802 -> ASM A: 8803 -> BSM A: 8804
  // ZSM B: 8811 -> RSM B: 8812 -> ASM B: 8813 -> BSM B: 8814
  // Orphan BSM: 8899 (no parent)
  const zsmA_id = 8801;
  const rsmA_id = 8802;
  const asmA_id = 8803;
  const bsmA_id = 8804;

  const zsmB_id = 8811;
  const rsmB_id = 8812;
  const asmB_id = 8813;
  const bsmB_id = 8814;

  const orphanBsm_id = 8899;

  try {
    // ── CLEANUP PREVIOUS TEST FIXTURES ──
    await pool.query('DELETE FROM zsm_payment_settings WHERE zsm_id IN (?, ?)', [zsmA_id, zsmB_id]);
    await pool.query('DELETE FROM hierarchy_users WHERE id IN (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
      zsmA_id, rsmA_id, asmA_id, bsmA_id,
      zsmB_id, rsmB_id, asmB_id, bsmB_id,
      orphanBsm_id
    ]);

    // ── SETUP HIERARCHY TREE A (BSM A -> ASM A -> RSM A -> ZSM A) ──
    await pool.query(`
      INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, status, path, password_hash)
      VALUES 
        (?, 'ZSM', NULL, 'Diamond Alpha', 'Rajesh Alpha', '9901000001', 'Active', CONCAT('/', ?, '/'), 'hash'),
        (?, 'RSM', ?, 'Platinum Alpha', 'Pravin Alpha', '9901000002', 'Active', CONCAT('/', ?, '/', ?, '/'), 'hash'),
        (?, 'ASM', ?, 'Gold Alpha', 'Girish Alpha', '9901000003', 'Active', CONCAT('/', ?, '/', ?, '/', ?, '/'), 'hash'),
        (?, 'BSM', ?, 'Silver Alpha', 'Sachin Alpha', '9901000004', 'Active', CONCAT('/', ?, '/', ?, '/', ?, '/', ?, '/'), 'hash')
    `, [
      zsmA_id, zsmA_id,
      rsmA_id, zsmA_id, zsmA_id, rsmA_id,
      asmA_id, rsmA_id, zsmA_id, rsmA_id, asmA_id,
      bsmA_id, asmA_id, zsmA_id, rsmA_id, asmA_id, bsmA_id
    ]);

    // ── SETUP HIERARCHY TREE B (BSM B -> ASM B -> RSM B -> ZSM B) ──
    await pool.query(`
      INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, status, path, password_hash)
      VALUES 
        (?, 'ZSM', NULL, 'Diamond Beta', 'Kailash Beta', '9902000001', 'Active', CONCAT('/', ?, '/'), 'hash'),
        (?, 'RSM', ?, 'Platinum Beta', 'Pankaj Beta', '9902000002', 'Active', CONCAT('/', ?, '/', ?, '/'), 'hash'),
        (?, 'ASM', ?, 'Gold Beta', 'Ganesh Beta', '9902000003', 'Active', CONCAT('/', ?, '/', ?, '/', ?, '/'), 'hash'),
        (?, 'BSM', ?, 'Silver Beta', 'Sunil Beta', '9902000004', 'Active', CONCAT('/', ?, '/', ?, '/', ?, '/', ?, '/'), 'hash')
    `, [
      zsmB_id, zsmB_id,
      rsmB_id, zsmB_id, zsmB_id, rsmB_id,
      asmB_id, rsmB_id, zsmB_id, rsmB_id, asmB_id,
      bsmB_id, asmB_id, zsmB_id, rsmB_id, asmB_id, bsmB_id
    ]);

    // ── SETUP ORPHAN BSM (NO PARENT) ──
    await pool.query(`
      INSERT INTO hierarchy_users (id, role, parent_id, name, full_name, phone, status, path, password_hash)
      VALUES (?, 'BSM', NULL, 'Silver Orphan', 'Orphan Manager', '9909000001', 'Active', CONCAT('/', ?, '/'), 'hash')
    `, [orphanBsm_id, orphanBsm_id]);

    // ── CONFIGURE ZSM A PAYMENT SETTINGS (MANUAL ONLY) ──
    await ensureZsmPaymentSettingsRecord(pool, zsmA_id);
    await updateZsmPaymentSettings(pool, zsmA_id, {
      payment_mode: 'MANUAL',
      manual_payment_enabled: true,
      razorpay_enabled: false,
      account_holder_name: 'ALPHA REGISTRATION TRUST',
      bank_name: 'State Bank of India',
      account_number: '11112222333344',
      ifsc_code: 'SBIN0001111',
      branch: 'Akluj Main Branch',
      upi_id: 'alpha@sbi',
      payment_instructions: 'Pay to SBI account and enter 12-digit UTR.',
      qr_display_enabled: true,
      show_upi_id: true,
      qr_code_path: '/uploads/qr/zsm_alpha.png'
    });

    // ── CONFIGURE ZSM B PAYMENT SETTINGS (RAZORPAY ONLY) ──
    await ensureZsmPaymentSettingsRecord(pool, zsmB_id);
    await updateZsmPaymentSettings(pool, zsmB_id, {
      payment_mode: 'RAZORPAY',
      manual_payment_enabled: false,
      razorpay_enabled: true,
      account_holder_name: 'BETA DIGITAL COMMERCE',
      bank_name: 'HDFC Bank',
      account_number: '55556666777788',
      ifsc_code: 'HDFC0005555',
      branch: 'Solapur City Branch',
      upi_id: 'beta@hdfc',
      payment_instructions: 'Pay via Razorpay instant gateway.',
      qr_display_enabled: false,
      show_upi_id: false,
      qr_code_path: '/uploads/qr/zsm_beta.png'
    });

    console.log('--- TEST 1: BSM Under ZSM A Resolves ZSM A Bank Details & QR ---');
    {
      const lineageA = await resolveHierarchyLineage(pool, bsmA_id);
      assert(lineageA.zsm_id === zsmA_id, 'BSM A maps correctly to ZSM A', `Expected ${zsmA_id}, got ${lineageA.zsm_id}`);
      assert(lineageA.rsm_id === rsmA_id, 'BSM A maps correctly to RSM A');
      assert(lineageA.asm_id === asmA_id, 'BSM A maps correctly to ASM A');

      const settingsA: any = await getAuthoritativeActivePaymentSettings(pool, { bsm_id: bsmA_id });
      assert(settingsA.success === true, 'Settings request succeeds for BSM A');
      assert(settingsA.zsm_id === zsmA_id, 'Returned ZSM ID is ZSM A');
      assert(settingsA.registration_payment_method === 'MANUAL', 'Registration payment method is MANUAL');
      assert(settingsA.manual_payment_available === true, 'Manual payment is available');
      assert(settingsA.razorpay_available === false, 'Razorpay is disabled for ZSM A');
      assert(settingsA.bank_name === 'State Bank of India', 'Bank name matches ZSM A (SBI)');
      assert(settingsA.account_number === '11112222333344', 'Account number matches ZSM A');
      assert(settingsA.beneficiary_name === 'ALPHA REGISTRATION TRUST', 'Beneficiary matches ZSM A');
      assert(settingsA.upi_id === 'alpha@sbi', 'UPI ID matches ZSM A');
      assert(settingsA.qr_code_path === '/uploads/qr/zsm_alpha.png', 'QR path matches ZSM A');
      assert(settingsA.payment_instructions === 'Pay to SBI account and enter 12-digit UTR.', 'Payment instructions match ZSM A');
    }

    console.log('\n--- TEST 2: BSM Under ZSM B Resolves ZSM B Different Details ---');
    {
      const lineageB = await resolveHierarchyLineage(pool, bsmB_id);
      assert(lineageB.zsm_id === zsmB_id, 'BSM B maps correctly to ZSM B', `Expected ${zsmB_id}, got ${lineageB.zsm_id}`);

      const settingsB: any = await getAuthoritativeActivePaymentSettings(pool, { bsm_id: bsmB_id });
      assert(settingsB.success === true, 'Settings request succeeds for BSM B');
      assert(settingsB.zsm_id === zsmB_id, 'Returned ZSM ID is ZSM B');
      assert(settingsB.registration_payment_method === 'RAZORPAY', 'Registration payment method is RAZORPAY');
      assert(settingsB.manual_payment_available === false, 'Manual payment is disabled for ZSM B');
      assert(settingsB.razorpay_available === true, 'Razorpay is available for ZSM B');
      assert(settingsB.bank_name === 'HDFC Bank', 'Bank name matches ZSM B (HDFC)');
      assert(settingsB.account_number === '55556666777788', 'Account number matches ZSM B');
      assert(settingsB.beneficiary_name === 'BETA DIGITAL COMMERCE', 'Beneficiary matches ZSM B');
      assert(settingsB.upi_id === 'beta@hdfc', 'UPI ID matches ZSM B');
      assert(settingsB.qr_code_path === '/uploads/qr/zsm_beta.png', 'QR path matches ZSM B');
      assert(settingsB.qr_display_enabled === false, 'QR display toggle is false for ZSM B');
      assert(settingsB.show_upi_id === false, 'Show UPI toggle is false for ZSM B');
    }

    console.log('\n--- TEST 3 & 4: Switching Between BSMs & Complete Isolation ---');
    {
      const firstCall: any = await getAuthoritativeActivePaymentSettings(pool, { bsm_id: bsmA_id });
      const secondCall: any = await getAuthoritativeActivePaymentSettings(pool, { bsm_id: bsmB_id });
      const thirdCall: any = await getAuthoritativeActivePaymentSettings(pool, { bsm_id: bsmA_id });

      assert(firstCall.zsm_id === zsmA_id && secondCall.zsm_id === zsmB_id && thirdCall.zsm_id === zsmA_id, 'BSM switching accurately alternates between ZSM A and ZSM B');
      assert(secondCall.account_number !== firstCall.account_number, 'No account number cross-contamination');
      assert(secondCall.upi_id !== firstCall.upi_id, 'No UPI ID cross-contamination');
      assert(secondCall.qr_code_path !== firstCall.qr_code_path, 'No QR code path cross-contamination');
      assert(secondCall.beneficiary_name !== firstCall.beneficiary_name, 'No beneficiary cross-contamination');
    }

    console.log('\n--- TEST 5: QR Display and UPI Visibility Toggles ---');
    {
      const settingsA: any = await getAuthoritativeActivePaymentSettings(pool, { bsm_id: bsmA_id });
      assert(settingsA.qr_display_enabled === true && settingsA.show_qr_code === true, 'ZSM A has QR display enabled');
      assert(settingsA.show_upi_id === true, 'ZSM A has UPI ID display enabled');

      const settingsB: any = await getAuthoritativeActivePaymentSettings(pool, { bsm_id: bsmB_id });
      assert(settingsB.qr_display_enabled === false && settingsB.show_qr_code === false, 'ZSM B has QR display disabled');
      assert(settingsB.show_upi_id === false, 'ZSM B has UPI ID display disabled');
    }

    console.log('\n--- TEST 6: MANUAL, RAZORPAY, BOTH, and NONE Behavior ---');
    {
      // Test BOTH mode on ZSM A
      await updateZsmPaymentSettings(pool, zsmA_id, {
        payment_mode: 'BOTH',
        manual_payment_enabled: true,
        razorpay_enabled: true
      });
      const settingsBoth: any = await getAuthoritativeActivePaymentSettings(pool, { bsm_id: bsmA_id });
      assert(settingsBoth.registration_payment_method === 'BOTH', 'Payment mode BOTH correctly reported');
      assert(settingsBoth.manual_payment_available === true, 'Both mode offers manual payment');
      assert(settingsBoth.razorpay_available === true, 'Both mode offers Razorpay payment');

      // Test NONE mode on ZSM A
      await updateZsmPaymentSettings(pool, zsmA_id, {
        payment_mode: 'NONE',
        manual_payment_enabled: false,
        razorpay_enabled: false
      });
      const settingsNone: any = await getAuthoritativeActivePaymentSettings(pool, { bsm_id: bsmA_id });
      assert(settingsNone.registration_payment_method === 'NONE', 'Payment mode NONE correctly reported');
      assert(settingsNone.payment_available === false, 'Payment available is false when mode is NONE');
      assert(settingsNone.status === 'Inactive', 'Status is Inactive when mode is NONE');
      assert(settingsNone.manual_payment_available === false, 'Manual payment unavailable in NONE mode');
      assert(settingsNone.razorpay_available === false, 'Razorpay unavailable in NONE mode');
      assert(typeof settingsNone.error === 'string' && settingsNone.error.length > 0, 'Clear error message provided when mode is NONE');
    }

    console.log('\n--- TEST 7: Unassigned Orphan BSM Handled Safely ---');
    {
      const orphanLineage = await resolveHierarchyLineage(pool, orphanBsm_id);
      assert(orphanLineage.zsm_id === null, 'Orphan BSM has no ZSM in lineage');

      const orphanSettings: any = await getAuthoritativeActivePaymentSettings(pool, { bsm_id: orphanBsm_id });
      assert(orphanSettings.success === false, 'Settings request fails safely for orphan BSM');
      assert(orphanSettings.payment_available === false, 'Payment available is false for orphan BSM');
      assert(orphanSettings.registration_payment_method === 'NONE', 'Method is NONE for orphan BSM');
      assert(orphanSettings.is_zsm_scoped === true, 'Preserves scoping flag');
      assert(orphanSettings.error?.includes('Diamond parent unassigned'), 'Returns explicit unassigned diamond error');
      assert(orphanSettings.bank_name === undefined, 'Does NOT leak platform default bank details');
    }

    console.log('\n--- TEST 8: Public Registration vs Authenticated BSM Registration ---');
    {
      // Flow A: Public registration with NO BSM selected initially falls back safely to platform defaults
      const publicDefaultSettings: any = await getAuthoritativeActivePaymentSettings(pool, {});
      assert(publicDefaultSettings !== null, 'Public registration without BSM loads platform settings');
      assert(publicDefaultSettings.is_zsm_scoped === false, 'Public fallback is marked is_zsm_scoped = false');
      assert(publicDefaultSettings.payment_available === true, 'Platform fallback is available');

      // Flow B: Authenticated BSM shop registration via JWT token
      // Simulate token generation for BSM A
      const bsmToken = jwt.sign(
        { id: bsmA_id, role: 'BSM', name: 'Silver Alpha' },
        JWT_SECRET,
        { expiresIn: '1h' }
      );
      const decoded: any = jwt.verify(bsmToken, JWT_SECRET);
      assert(decoded.id === bsmA_id && decoded.role === 'BSM', 'BSM JWT token accurately decoded');

      // Re-enable ZSM A as MANUAL
      await updateZsmPaymentSettings(pool, zsmA_id, {
        payment_mode: 'MANUAL',
        manual_payment_enabled: true,
        razorpay_enabled: false
      });

      // Context resolution using decoded token's bsm_id
      const bsmContextSettings: any = await getAuthoritativeActivePaymentSettings(pool, { bsm_id: decoded.id });
      assert(bsmContextSettings.success === true, 'Authenticated BSM context loads settings successfully');
      assert(bsmContextSettings.zsm_id === zsmA_id, 'Authenticated BSM maps to its parent ZSM A');
      assert(bsmContextSettings.bank_name === 'State Bank of India', 'Authenticated BSM receives ZSM A bank details');
    }

    // ── MOUNT EXPRESS APP FOR ROUTE TESTS ──
    const app = express();
    app.use(express.json());
    setupHierarchyRoutes(app, pool);
    const server = app.listen(0);
    const address = server.address() as any;
    const baseUrl = `http://127.0.0.1:${address.port}`;

    try {
      console.log('\n--- TEST 9: Production BSM 555 Locations & Authoritative Diamond ID Resolution ---');
      {
        const res = await fetch(`${baseUrl}/api/locations?bsm_id=555`);
        assert(res.status === 200, 'GET /api/locations?bsm_id=555 returns HTTP 200');
        const data = await res.json();
        assert(data.success === true, 'Response success is true for BSM 555');
        assert(data.zsm_id === 472, `Response top-level zsm_id is authoritative Diamond 472 (actual: ${data.zsm_id})`);
        assert(Array.isArray(data.locations) && data.locations.length >= 2, 'Returns assigned locations array');

        const loc14 = data.locations.find((l: any) => l.id === 14);
        assert(Boolean(loc14), 'Location 14 (Ratnagiri 1) present in returned locations');
        assert(loc14?.zsm_id === 472, `Location 14 has authoritative zsm_id = 472 (not null, actual: ${loc14?.zsm_id})`);

        const loc85 = data.locations.find((l: any) => l.id === 85);
        assert(Boolean(loc85), 'Location 85 (Lanja) present in returned locations');
        assert(loc85?.zsm_id === 472, `Location 85 has authoritative zsm_id = 472 (not null, actual: ${loc85?.zsm_id})`);

        // Verify active payment settings endpoint for BSM 555 and location 14
        const payRes: any = await getAuthoritativeActivePaymentSettings(pool, { bsm_id: 555, location_id: 14 });
        assert(payRes.success === true, 'Payment settings resolved for BSM 555 & location 14');
        assert(payRes.zsm_id === 472, `Payment settings zsm_id matches Diamond 472 (actual: ${payRes.zsm_id})`);
        assert(payRes.payment_available === true, 'Payment is available for Diamond 472');
        assert(payRes.status === 'Active', 'Payment settings status is Active for Diamond 472');
      }

      console.log('\n--- TEST 10: Dynamic Derivation With NULL locations.zsm_id, Isolation & Unassigned Error Handling ---');
      {
        // Create mock locations with explicit zsm_id = NULL in the DB
        const testLocA = 9981;
        const testLocB = 9982;
        await pool.query('DELETE FROM bsm_locations WHERE location_id IN (?, ?)', [testLocA, testLocB]);
        await pool.query('DELETE FROM locations WHERE id IN (?, ?)', [testLocA, testLocB]);

        await pool.query(`
          INSERT INTO locations (id, location_name, base_name, status, display_order, zsm_id)
          VALUES 
            (?, 'Mock Territory Alpha', 'Territory Alpha', 'active', 1, NULL),
            (?, 'Mock Territory Beta', 'Territory Beta', 'active', 2, NULL)
        `, [testLocA, testLocB]);

        // Assign testLocA -> BSM A (Diamond A: 8801)
        // Assign testLocB -> BSM B (Diamond B: 8811)
        await pool.query(`
          INSERT INTO bsm_locations (bsm_id, location_id)
          VALUES (?, ?), (?, ?)
        `, [bsmA_id, testLocA, bsmB_id, testLocB]);

        // 1. Fetch locations for BSM A: Even though stored locations.zsm_id is NULL, effective zsm_id must be 8801
        const resA = await fetch(`${baseUrl}/api/locations?bsm_id=${bsmA_id}`);
        const dataA = await resA.json();
        assert(dataA.success === true, 'BSM A locations query succeeded');
        assert(dataA.zsm_id === zsmA_id, `BSM A top-level zsm_id dynamically resolved to ZSM A (8801, actual: ${dataA.zsm_id})`);
        const itemA = dataA.locations.find((l: any) => l.id === testLocA);
        assert(Boolean(itemA), 'Test location A found in BSM A response');
        assert(itemA?.zsm_id === zsmA_id, `Test location A has effective zsm_id = ${zsmA_id} despite NULL in DB (actual: ${itemA?.zsm_id})`);

        // 2. Fetch locations for BSM B: Must resolve to 8811
        const resB = await fetch(`${baseUrl}/api/locations?bsm_id=${bsmB_id}`);
        const dataB = await resB.json();
        assert(dataB.success === true, 'BSM B locations query succeeded');
        assert(dataB.zsm_id === zsmB_id, `BSM B top-level zsm_id dynamically resolved to ZSM B (8811, actual: ${dataB.zsm_id})`);
        const itemB = dataB.locations.find((l: any) => l.id === testLocB);
        assert(Boolean(itemB), 'Test location B found in BSM B response');
        assert(itemB?.zsm_id === zsmB_id, `Test location B has effective zsm_id = ${zsmB_id} (actual: ${itemB?.zsm_id})`);

        // 3. Complete isolation: BSM A cannot see testLocB, BSM B cannot see testLocA
        assert(!dataA.locations.some((l: any) => l.id === testLocB), 'Cross-territory isolation: BSM A does NOT contain location B');
        assert(!dataB.locations.some((l: any) => l.id === testLocA), 'Cross-territory isolation: BSM B does NOT contain location A');

        // 4. Test unassigned orphan BSM
        const resOrphan = await fetch(`${baseUrl}/api/locations?bsm_id=${orphanBsm_id}`);
        const dataOrphan = await resOrphan.json();
        assert(dataOrphan.success === true, 'Orphan BSM locations query returns success');
        assert(dataOrphan.zsm_id === null, 'Orphan BSM returns zsm_id: null at top level');

        // 5. Test unassigned location in payment settings -> reports clear error without platform fallback
        const unassignedLocId = 9989;
        await pool.query('DELETE FROM bsm_locations WHERE location_id = ?', [unassignedLocId]);
        await pool.query('DELETE FROM locations WHERE id = ?', [unassignedLocId]);
        await pool.query(
          "INSERT INTO locations (id, location_name, base_name, status, display_order, zsm_id) VALUES (?, 'Unassigned Territory', 'Unassigned', 'active', 99, NULL)",
          [unassignedLocId]
        );

        const unassignedLocSettings: any = await getAuthoritativeActivePaymentSettings(pool, { location_id: unassignedLocId });
        assert(unassignedLocSettings.success === false, 'Unassigned location payment settings fails safely (success = false)');
        assert(unassignedLocSettings.is_zsm_scoped === true, 'Unassigned location preserves scoping guard');
        assert(unassignedLocSettings.error.includes('unassigned'), 'Unassigned location returns explicit unassigned error');

        // Cleanup mock test locations
        await pool.query('DELETE FROM bsm_locations WHERE location_id IN (?, ?, ?)', [testLocA, testLocB, unassignedLocId]);
        await pool.query('DELETE FROM locations WHERE id IN (?, ?, ?)', [testLocA, testLocB, unassignedLocId]);
      }
    } finally {
      server.close();
    }

  } catch (err: any) {
    console.error('Fatal test error:', err);
    assert(false, 'Suite execution without fatal errors', err.message);
  } finally {
    // ── CLEANUP TEST FIXTURES ──
    try {
      await pool.query('DELETE FROM zsm_payment_settings WHERE zsm_id IN (?, ?)', [zsmA_id, zsmB_id]);
      await pool.query('DELETE FROM hierarchy_users WHERE id IN (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
        zsmA_id, rsmA_id, asmA_id, bsmA_id,
        zsmB_id, rsmB_id, asmB_id, bsmB_id,
        orphanBsm_id
      ]);
      await pool.end();
    } catch { }
  }

  console.log('\n========================================================================');
  console.log(`TEST SUMMARY: Total: ${totalTests} | Passed: ${passedTests} | Failed: ${failedTests}`);
  console.log('========================================================================');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runTestSuite();
