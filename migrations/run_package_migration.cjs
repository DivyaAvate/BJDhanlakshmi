const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const fs = require('fs');
const path = require('path');

dotenv.config();

const dbUrl = process.env.DATABASE_URL || "mysql://root:admin@localhost:3306/latest_dhanalkshmi_db";

async function getPool() {
  return mysql.createPool(dbUrl);
}

async function getBaselineCounts(pool) {
  const [[{ count: retailers }]] = await pool.query('SELECT COUNT(*) as count FROM retailers');
  const [[{ count: invoices }]] = await pool.query('SELECT COUNT(*) as count FROM invoices');
  const [[{ count: coupons }]] = await pool.query('SELECT COUNT(*) as count FROM coupons');
  let packages = 0;
  try {
    const [[{ count: p }]] = await pool.query('SELECT COUNT(*) as count FROM event_packages');
    packages = p;
  } catch (e) {
    packages = 'N/A (table not yet created)';
  }
  return { retailers, invoices, coupons, packages };
}

async function up() {
  const pool = await getPool();
  console.log('>>> Running Event Packages Migration: UP...');
  const preCounts = await getBaselineCounts(pool);
  console.log('Pre-migration baseline:', preCounts);

  try {
    // 1. Create event_packages table
    console.log('1. Creating event_packages table...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS \`event_packages\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`name\` VARCHAR(100) NOT NULL,
        \`registration_base_fee\` DECIMAL(12, 2) NOT NULL,
        \`coupon_count\` INT NOT NULL DEFAULT 0,
        \`is_unlimited_coupons\` TINYINT(1) NOT NULL DEFAULT 0,
        \`single_coupon_price\` DECIMAL(10, 2) NOT NULL DEFAULT 200.00,
        \`gst_applicable\` TINYINT(1) NOT NULL DEFAULT 1,
        \`gst_rate\` DECIMAL(5, 2) NOT NULL DEFAULT 18.00,
        \`is_popular\` TINYINT(1) NOT NULL DEFAULT 0,
        \`display_order\` INT NOT NULL DEFAULT 0,
        \`status\` ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        KEY \`idx_package_status\` (\`status\`),
        KEY \`idx_package_order\` (\`display_order\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('   ✓ event_packages table created.');

    // 2. Add package_id to retailers
    console.log('2. Ensuring retailers.package_id exists...');
    const [retCol] = await pool.query("SHOW COLUMNS FROM retailers LIKE 'package_id'");
    if (retCol.length === 0) {
      await pool.query('ALTER TABLE `retailers` ADD COLUMN `package_id` INT DEFAULT NULL');
      console.log('   ✓ retailers.package_id added.');
    } else {
      console.log('   ✓ retailers.package_id already exists.');
    }

    // 3. Add package_id to invoices
    console.log('3. Ensuring invoices.package_id exists...');
    const [invCol] = await pool.query("SHOW COLUMNS FROM invoices LIKE 'package_id'");
    if (invCol.length === 0) {
      await pool.query('ALTER TABLE `invoices` ADD COLUMN `package_id` INT DEFAULT NULL');
      console.log('   ✓ invoices.package_id added.');
    } else {
      console.log('   ✓ invoices.package_id already exists.');
    }

    // 4. Add foreign keys with ON DELETE SET NULL
    console.log('4. Ensuring foreign keys exist...');
    const [retFk] = await pool.query(`
      SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'retailers' AND CONSTRAINT_NAME = 'fk_retailer_package'
    `);
    if (retFk.length === 0) {
      try {
        await pool.query(`
          ALTER TABLE \`retailers\`
          ADD CONSTRAINT \`fk_retailer_package\`
          FOREIGN KEY (\`package_id\`) REFERENCES \`event_packages\` (\`id\`) ON DELETE SET NULL
        `);
        console.log('   ✓ fk_retailer_package constraint added.');
      } catch (err) {
        console.log('   Note on fk_retailer_package:', err.message);
      }
    } else {
      console.log('   ✓ fk_retailer_package already exists.');
    }

    const [invFk] = await pool.query(`
      SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND CONSTRAINT_NAME = 'fk_invoice_package'
    `);
    if (invFk.length === 0) {
      try {
        await pool.query(`
          ALTER TABLE \`invoices\`
          ADD CONSTRAINT \`fk_invoice_package\`
          FOREIGN KEY (\`package_id\`) REFERENCES \`event_packages\` (\`id\`) ON DELETE SET NULL
        `);
        console.log('   ✓ fk_invoice_package constraint added.');
      } catch (err) {
        console.log('   Note on fk_invoice_package:', err.message);
      }
    } else {
      console.log('   ✓ fk_invoice_package already exists.');
    }

    // 5. Seed packages if table is empty
    const [[{ count: pkgCount }]] = await pool.query('SELECT COUNT(*) as count FROM event_packages');
    if (pkgCount === 0) {
      console.log('5. Seeding initial 6 active packages...');
      await pool.query(`
        INSERT INTO \`event_packages\` 
          (\`name\`, \`registration_base_fee\`, \`coupon_count\`, \`is_unlimited_coupons\`, \`single_coupon_price\`, \`gst_applicable\`, \`gst_rate\`, \`is_popular\`, \`display_order\`, \`status\`)
        VALUES
          ('Starter Package', 11000.00, 40, 0, 275.00, 1, 18.00, 0, 1, 'Active'),
          ('Silver Package', 21000.00, 105, 0, 200.00, 1, 18.00, 0, 2, 'Active'),
          ('Gold Package', 51000.00, 340, 0, 150.00, 1, 18.00, 1, 3, 'Active'),
          ('Platinum Package', 100000.00, 1000, 0, 100.00, 1, 18.00, 0, 4, 'Active'),
          ('Diamond Package', 150000.00, 2000, 0, 75.00, 1, 18.00, 0, 5, 'Active'),
          ('Elite Unlimited Package', 200000.00, 3333, 1, 200.00, 1, 18.00, 0, 6, 'Active');
      `);
      console.log('   ✓ Seeded 6 packages successfully.');
    } else {
      console.log(`5. event_packages table already contains ${pkgCount} packages. Skipping seed.`);
    }

    const postCounts = await getBaselineCounts(pool);
    console.log('Post-migration baseline:', postCounts);
    console.log('>>> Migration UP Completed Successfully.');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

async function verify() {
  const pool = await getPool();
  try {
    const [packages] = await pool.query('SELECT * FROM event_packages ORDER BY display_order ASC');
    console.log(`Found ${packages.length} event packages in database:`);
    console.table(packages.map(p => ({
      id: p.id,
      name: p.name,
      base_fee: p.registration_base_fee,
      coupons: p.is_unlimited_coupons ? 'Unlimited (init: ' + p.coupon_count + ')' : p.coupon_count,
      single_price: p.single_coupon_price,
      gst: p.gst_applicable ? p.gst_rate + '%' : 'Exempt',
      popular: p.is_popular ? 'Yes' : 'No',
      order: p.display_order,
      status: p.status
    })));
  } catch (err) {
    console.error('Verification failed:', err);
  } finally {
    await pool.end();
  }
}

async function down() {
  const pool = await getPool();
  console.log('>>> Running Event Packages Migration: DOWN...');
  try {
    try {
      await pool.query('ALTER TABLE `retailers` DROP FOREIGN KEY `fk_retailer_package`');
    } catch (e) {}
    try {
      await pool.query('ALTER TABLE `invoices` DROP FOREIGN KEY `fk_invoice_package`');
    } catch (e) {}
    try {
      await pool.query('ALTER TABLE `retailers` DROP COLUMN `package_id`');
    } catch (e) {}
    try {
      await pool.query('ALTER TABLE `invoices` DROP COLUMN `package_id`');
    } catch (e) {}
    await pool.query('DROP TABLE IF EXISTS `event_packages`');
    console.log('   ✓ event_packages dropped.');
    console.log('>>> Migration DOWN Completed.');
  } catch (err) {
    console.error('Migration DOWN failed:', err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

const action = process.argv[2] || 'verify';
if (action === 'up') up();
else if (action === 'down') down();
else if (action === 'verify') verify();
else {
  console.log('Usage: node migrations/run_package_migration.cjs [up|down|verify]');
  process.exit(1);
}
