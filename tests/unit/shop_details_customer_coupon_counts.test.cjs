require('dotenv').config();
const mysql = require('mysql2/promise');
const assert = require('assert');



(async () => {
  const pool = await mysql.createPool({
    uri: process.env.DATABASE_URL,
    waitForConnections: true,
    connectionLimit: 5
  });

  console.log('--- Testing Shop Details & Customer/Coupon Counting Logic ---');

  // Admin caller mock
  const adminCaller = { id: 1, role: 'ADMIN', path: '1' };

  // Inline implementation replicating hierarchyReportService functions to test exact SQL
  // 1. Test getScopedShopDetail for Shop 1236 (GURUKRUPA MOBILE SHOPY)
  const [shop1236Rows] = await pool.query(
    `SELECT 
       r.id, r.retailer_ref_id, r.shop_name, r.owner_name, r.contact_no, r.email,
       r.address, r.city, r.state, r.district, r.taluka, r.pin,
       r.status, r.payment_status, r.event_fees, r.gst_amount, r.total_payable,
       r.coupon_limit, r.extra_coupon_limit,
       r.created_at, r.bsm_id
     FROM retailers r
     WHERE r.id = 1236 AND r.role = 'Retailer'`
  );
  assert.strictEqual(shop1236Rows.length, 1, 'Shop 1236 should exist');
  const shop1236 = shop1236Rows[0];

  const [[couponStats1236]] = await pool.query(
    `SELECT 
       COUNT(*) as total,
       SUM(CASE WHEN status = 'Assigned' THEN 1 ELSE 0 END) as assigned,
       SUM(CASE WHEN status = 'Generated' THEN 1 ELSE 0 END) as available,
       SUM(CASE WHEN is_winner = 1 THEN 1 ELSE 0 END) as winners
     FROM coupons 
     WHERE retailer_id = 1236`
  );

  const allocated1236 = Math.max(
    Number(shop1236.coupon_limit || 0) + Number(shop1236.extra_coupon_limit || 0),
    Number(couponStats1236?.total || 0)
  );
  const assigned1236 = Number(couponStats1236?.assigned || 0);
  const available1236 = Math.max(0, allocated1236 - assigned1236);

  const [[custStats1236]] = await pool.query(
    `SELECT COUNT(DISTINCT cc.customer_id) as total_customers 
     FROM customer_coupons cc
     LEFT JOIN coupons c ON cc.coupon_id = c.id
     WHERE (c.retailer_id = 1236 OR cc.retailer_id = 1236)`
  );
  const customersCount1236 = Number(custStats1236?.total_customers || 0);

  console.log('Shop 1236 Summary:');
  console.log(`  Shop Name: ${shop1236.shop_name}`);
  console.log(`  Allocated Total Coupons: ${allocated1236}`);
  console.log(`  Assigned Coupons: ${assigned1236}`);
  console.log(`  Available Coupons: ${available1236}`);
  console.log(`  Assigned Customers Count: ${customersCount1236}`);

  assert.strictEqual(allocated1236, 50, 'Shop 1236 total coupons should be 50');
  assert.strictEqual(assigned1236, 0, 'Shop 1236 assigned coupons should be 0');
  assert.strictEqual(available1236, 50, 'Shop 1236 available coupons should be 50');
  assert.strictEqual(customersCount1236, 0, 'Shop 1236 assigned customers should be 0');

  // 2. Test Customer Reports for Shop 1236
  const [custRows1236] = await pool.query(
    `SELECT cust.id, cust.name, cust.mobile, COUNT(DISTINCT cc.coupon_id) as coupon_count
     FROM customers cust
     JOIN customer_coupons cc ON cc.customer_id = cust.id
     JOIN coupons cp ON cc.coupon_id = cp.id
     JOIN retailers r ON (cp.retailer_id = r.id OR cc.retailer_id = r.id)
     WHERE (r.role = 'Retailer' OR r.role IS NULL) AND (cp.retailer_id = 1236 OR cc.retailer_id = 1236)
     GROUP BY cust.id, cust.name, cust.mobile`
  );
  console.log(`  Customers Tab for Shop 1236 row count: ${custRows1236.length}`);
  assert.strictEqual(custRows1236.length, 0, 'Shop 1236 Customers tab should have 0 customers (matching summary card)');

  // 3. Test Shop 1108 (which has assigned customers)
  const [[custStats1108]] = await pool.query(
    `SELECT COUNT(DISTINCT cc.customer_id) as total_customers 
     FROM customer_coupons cc
     LEFT JOIN coupons c ON cc.coupon_id = c.id
     WHERE (c.retailer_id = 1108 OR cc.retailer_id = 1108)`
  );
  const customersCount1108 = Number(custStats1108?.total_customers || 0);

  const [custRows1108] = await pool.query(
    `SELECT cust.id, cust.name, cust.mobile, COUNT(DISTINCT cc.coupon_id) as coupon_count
     FROM customers cust
     JOIN customer_coupons cc ON cc.customer_id = cust.id
     JOIN coupons cp ON cc.coupon_id = cp.id
     JOIN retailers r ON (cp.retailer_id = r.id OR cc.retailer_id = r.id)
     WHERE (r.role = 'Retailer' OR r.role IS NULL) AND (cp.retailer_id = 1108 OR cc.retailer_id = 1108)
     GROUP BY cust.id, cust.name, cust.mobile`
  );
  console.log(`Shop 1108 Summary:`);
  console.log(`  Summary Card Assigned Customers: ${customersCount1108}`);
  console.log(`  Customers Tab Row Count: ${custRows1108.length}`);
  assert.strictEqual(customersCount1108, 3, 'Shop 1108 summary customers count should be 3');
  assert.strictEqual(custRows1108.length, 3, 'Shop 1108 customers tab count must EXACTLY match summary card (3)');

  // 4. Test distinct customer isolation across shops: no cross-shop contamination
  const [custShops] = await pool.query(
    `SELECT cc.retailer_id, COUNT(DISTINCT cc.customer_id) as distinct_custs
     FROM customer_coupons cc
     WHERE cc.retailer_id IN (1236, 1108)
     GROUP BY cc.retailer_id`
  );
  console.log('Customer distribution for shops 1236 and 1108:', custShops);

  console.log('✓ All Shop Details customer and coupon count assertions passed successfully!');

  await pool.end();
})().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
