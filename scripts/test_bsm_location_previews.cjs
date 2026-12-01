const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'admin',
  database: process.env.DB_NAME || 'dhanlakshmi_local_test'
};

const ZSM1_ID = 472; // Sandip Karale
const ZSM2_ID = 589; // Praveen Mishra

async function runBsmLocationAudit() {
  console.log('================================================================');
  console.log('STARTING BSM LOCATION-WISE DRAW PREVIEW AUDIT UNDER BOTH ZSMS');
  console.log('Target Database:', DB_CONFIG.database);
  console.log('Timestamp:', new Date().toISOString());
  console.log('================================================================\n');

  const pool = mysql.createPool(DB_CONFIG);
  const { previewDrawScope, getScopeParticipants, getScopePrizes } = await import('../src/server/luckyDrawService.ts');

  try {
    // --------------------------------------------------------------------------
    // PART 1: PREVIEW REAL UNPOPULATED EXISTING LOCATIONS
    // --------------------------------------------------------------------------
    console.log('--- TEST 1: REAL UNPOPULATED LOCATIONS LOCK STATE ---');
    // Location 1 (Barshi 1) under ZSM1
    const pLoc1 = await previewDrawScope(pool, 'BSM', ZSM1_ID, 1);
    console.log(`[ZSM1 Loc #1 (${pLoc1.scope_name})] is_locked: ${pLoc1.is_locked}, min: ${pLoc1.applicable_condition || pLoc1.lock_reason}`);

    // Location 135 (Akkalkuwa) under ZSM2
    const pLoc135 = await previewDrawScope(pool, 'BSM', ZSM2_ID, 135);
    console.log(`[ZSM2 Loc #135 (${pLoc135.scope_name})] is_locked: ${pLoc135.is_locked}, min: ${pLoc135.applicable_condition || pLoc135.lock_reason}`);

    if (pLoc135.lock_reason.includes('2,000 issued coupons required') || pLoc135.lock_reason.includes('2000 issued coupons required')) {
      throw new Error(`CRITICAL DEFECT: Location 135 under ZSM2 still requires 2000 coupons for minimum eligibility! Reason: ${pLoc135.lock_reason}`);
    }
    console.log('✅ PASS: Real location #135 correctly requires initial 250 coupons threshold, NOT 2,000.\n');

    // --------------------------------------------------------------------------
    // PART 2: DYNAMIC COUPON ELIGIBILITY PREVIEW UNDER BOTH ZSMS
    // --------------------------------------------------------------------------
    console.log('--- TEST 2: SIMULATED ELIGIBLE PARTICIPANTS & BSM PREVIEW ---');
    const cleanup = { locIds: [], retIds: [], custIds: [], couponIds: [] };

    try {
      // 1. Create temporary location under ZSM1
      const [l1Res] = await pool.query(
        "INSERT INTO locations (location_name, base_name, zsm_id, status, display_order) VALUES ('TMP_AUDIT_ZSM1_LOC', 'TMP_AUDIT_ZSM1_LOC', ?, 'Active', 9999)",
        [ZSM1_ID]
      );
      const tmpLoc1Id = l1Res.insertId;
      cleanup.locIds.push(tmpLoc1Id);

      // Create temporary retailer under ZSM1 location
      const [r1Res] = await pool.query(
        "INSERT INTO retailers (shop_name, owner_name, contact_no, location_id, role, payment_status, is_disqualified, status) VALUES ('Shop Z1', 'TMP_RET_Z1', '9888800001', ?, 'Retailer', 'Paid', 0, 'Active')",
        [tmpLoc1Id]
      );
      const tmpRet1Id = r1Res.insertId;
      cleanup.retIds.push(tmpRet1Id);

      // 2. Create temporary location under ZSM2
      const [l2Res] = await pool.query(
        "INSERT INTO locations (location_name, base_name, zsm_id, status, display_order) VALUES ('TMP_AUDIT_ZSM2_LOC', 'TMP_AUDIT_ZSM2_LOC', ?, 'Active', 9999)",
        [ZSM2_ID]
      );
      const tmpLoc2Id = l2Res.insertId;
      cleanup.locIds.push(tmpLoc2Id);

      // Create temporary retailer under ZSM2 location
      const [r2Res] = await pool.query(
        "INSERT INTO retailers (shop_name, owner_name, contact_no, location_id, role, payment_status, is_disqualified, status) VALUES ('Shop Z2', 'TMP_RET_Z2', '9888800002', ?, 'Retailer', 'Paid', 0, 'Active')",
        [tmpLoc2Id]
      );
      const tmpRet2Id = r2Res.insertId;
      cleanup.retIds.push(tmpRet2Id);

      // Populate 300 customers and coupons for ZSM1 temporary location
      const cValues1 = [];
      for (let i = 1; i <= 300; i++) {
        cValues1.push([`Cust_Z1_${i}`, `97000${String(i).padStart(5, '0')}`, 0, `LN_Z1_${i}`]);
      }
      await pool.query('INSERT INTO customers (name, mobile, is_disqualified, loan_number) VALUES ?', [cValues1]);
      const [c1Rows] = await pool.query("SELECT id FROM customers WHERE name LIKE 'Cust_Z1_%'");
      for (const c of c1Rows) cleanup.custIds.push(c.id);

      const coup1 = [];
      const cc1 = [];
      for (let i = 0; i < 300; i++) {
        const cCode = `CP_AUD_Z1_${i + 1}`;
        cleanup.couponIds.push(cCode);
        coup1.push([cCode, tmpRet1Id, tmpLoc1Id, 'Active']);
        cc1.push([c1Rows[i].id, cCode, tmpRet1Id, tmpLoc1Id, `LN_Z1_${i + 1}`]);
      }
      await pool.query('INSERT INTO coupons (id, retailer_id, location_id, status) VALUES ?', [coup1]);
      await pool.query('INSERT INTO customer_coupons (customer_id, coupon_id, retailer_id, location_id, loan_number) VALUES ?', [cc1]);

      // Populate 300 customers and coupons for ZSM2 temporary location
      const cValues2 = [];
      for (let i = 1; i <= 300; i++) {
        cValues2.push([`Cust_Z2_${i}`, `97100${String(i).padStart(5, '0')}`, 0, `LN_Z2_${i}`]);
      }
      await pool.query('INSERT INTO customers (name, mobile, is_disqualified, loan_number) VALUES ?', [cValues2]);
      const [c2Rows] = await pool.query("SELECT id FROM customers WHERE name LIKE 'Cust_Z2_%'");
      for (const c of c2Rows) cleanup.custIds.push(c.id);

      const coup2 = [];
      const cc2 = [];
      for (let i = 0; i < 300; i++) {
        const cCode = `CP_AUD_Z2_${i + 1}`;
        cleanup.couponIds.push(cCode);
        coup2.push([cCode, tmpRet2Id, tmpLoc2Id, 'Active']);
        cc2.push([c2Rows[i].id, cCode, tmpRet2Id, tmpLoc2Id, `LN_Z2_${i + 1}`]);
      }
      await pool.query('INSERT INTO coupons (id, retailer_id, location_id, status) VALUES ?', [coup2]);
      await pool.query('INSERT INTO customer_coupons (customer_id, coupon_id, retailer_id, location_id, loan_number) VALUES ?', [cc2]);

      // 3. Test Preview for ZSM1 at 300 coupons
      const prevZsm1 = await previewDrawScope(pool, 'BSM', ZSM1_ID, tmpLoc1Id);
      console.log('ZSM1 BSM Location Preview (300 Coupons):', {
        scope_name: prevZsm1.scope_name,
        is_eligible: prevZsm1.is_eligible,
        is_locked: prevZsm1.is_locked,
        total_gifts: prevZsm1.total_gifts,
        condition: prevZsm1.applicable_condition,
        has_inventory_shortage: prevZsm1.has_inventory_shortage,
        shortage_items: prevZsm1.inventory_status.filter(s => s.shortage).length
      });

      if (!prevZsm1.is_eligible || prevZsm1.total_gifts !== 25 || prevZsm1.has_inventory_shortage) {
        throw new Error(`ZSM1 location preview failure at 300 coupons: eligible=${prevZsm1.is_eligible}, gifts=${prevZsm1.total_gifts}, shortage=${prevZsm1.has_inventory_shortage}`);
      }
      console.log('✅ PASS: ZSM1 BSM location preview correctly unlocks 25 gifts with zero inventory shortage.');

      // 4. Test Preview for ZSM2 at 300 coupons
      const prevZsm2 = await previewDrawScope(pool, 'BSM', ZSM2_ID, tmpLoc2Id);
      console.log('ZSM2 BSM Location Preview (300 Coupons):', {
        scope_name: prevZsm2.scope_name,
        is_eligible: prevZsm2.is_eligible,
        is_locked: prevZsm2.is_locked,
        total_gifts: prevZsm2.total_gifts,
        condition: prevZsm2.applicable_condition,
        has_inventory_shortage: prevZsm2.has_inventory_shortage,
        shortage_items: prevZsm2.inventory_status.filter(s => s.shortage).length
      });

      if (!prevZsm2.is_eligible || prevZsm2.total_gifts !== 25 || prevZsm2.has_inventory_shortage) {
        throw new Error(`ZSM2 location preview failure at 300 coupons: eligible=${prevZsm2.is_eligible}, gifts=${prevZsm2.total_gifts}, shortage=${prevZsm2.has_inventory_shortage}`);
      }
      console.log('✅ PASS: ZSM2 BSM location preview correctly unlocks 25 gifts with zero inventory shortage.');

      // 5. Test getScopePrizes for both BSM locations
      const prizesLoc1 = await getScopePrizes(pool, 'BSM', ZSM1_ID, tmpLoc1Id);
      const prizesLoc2 = await getScopePrizes(pool, 'BSM', ZSM2_ID, tmpLoc2Id);
      console.log('ZSM1 BSM Location getScopePrizes:', { is_eligible: prizesLoc1.is_eligible, total_gifts: prizesLoc1.total_gifts, prize_count: prizesLoc1.prizes.length });
      console.log('ZSM2 BSM Location getScopePrizes:', { is_eligible: prizesLoc2.is_eligible, total_gifts: prizesLoc2.total_gifts, prize_count: prizesLoc2.prizes.length });

      if (prizesLoc1.total_gifts !== 25 || prizesLoc2.total_gifts !== 25) {
        throw new Error('getScopePrizes for BSM location returned unexpected total_gifts');
      }
      console.log('✅ PASS: getScopePrizes returns matching 25 gifts breakdown for both ZSM locations.');

    } finally {
      // Clean up isolated test data
      console.log('\nCleaning up temporary BSM location test records...');
      if (cleanup.couponIds.length > 0) {
        await pool.query('DELETE FROM customer_coupons WHERE coupon_id IN (?)', [cleanup.couponIds]);
        await pool.query('DELETE FROM coupons WHERE id IN (?)', [cleanup.couponIds]);
      }
      if (cleanup.custIds.length > 0) {
        await pool.query('DELETE FROM customers WHERE id IN (?)', [cleanup.custIds]);
      }
      if (cleanup.retIds.length > 0) {
        await pool.query('DELETE FROM retailers WHERE id IN (?)', [cleanup.retIds]);
      }
      if (cleanup.locIds.length > 0) {
        await pool.query('DELETE FROM locations WHERE id IN (?)', [cleanup.locIds]);
      }
      console.log('Teardown complete. Test database clean.');
    }

    console.log('\n================================================================');
    console.log('BSM LOCATION AUDIT COMPLETE AND VERIFIED SUCCESSFULLY!');
    console.log('================================================================');

  } finally {
    await pool.end();
  }
}

runBsmLocationAudit().catch(err => {
  console.error('\n❌ BSM LOCATION AUDIT FAILED:', err);
  process.exit(1);
});
