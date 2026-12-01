import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const dbUrl = process.env.DATABASE_URL || "mysql://root:admin@localhost:3306/latest_dhanalkshmi_db";

async function getPool() {
  return mysql.createPool(dbUrl);
}

async function getCounts(pool) {
  const [[{ count: retailers }]] = await pool.query('SELECT COUNT(*) as count FROM retailers');
  const [[{ count: resellers }]] = await pool.query("SELECT COUNT(*) as count FROM retailers WHERE role = 'Reseller'");
  const [[{ count: customers }]] = await pool.query('SELECT COUNT(*) as count FROM customers');
  const [[{ count: coupons }]] = await pool.query('SELECT COUNT(*) as count FROM coupons');
  const [[{ count: customer_coupons }]] = await pool.query('SELECT COUNT(*) as count FROM customer_coupons');
  const [[{ count: invoices }]] = await pool.query('SELECT COUNT(*) as count FROM invoices');
  const [[{ count: admins }]] = await pool.query('SELECT COUNT(*) as count FROM admins');

  let hierarchy_users = 0;
  try {
    const [[{ count: hu }]] = await pool.query('SELECT COUNT(*) as count FROM hierarchy_users');
    hierarchy_users = hu;
  } catch (e) {
    hierarchy_users = 'N/A (table does not exist)';
  }

  return {
    retailers,
    resellers,
    customers,
    coupons,
    customer_coupons,
    invoices,
    admins,
    hierarchy_users
  };
}

export async function up() {
  const pool = await getPool();
  console.log('>>> Running Migration: UP (Phase H2 Hierarchy Setup)...');
  const preCounts = await getCounts(pool);
  console.log('Pre-migration counts:', JSON.stringify(preCounts, null, 2));

  try {
    // 1. Create hierarchy_users table if not exists
    console.log('1. Ensuring hierarchy_users table exists...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS \`hierarchy_users\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`role\` enum('ZSM','RSM','ASM','BSM') NOT NULL,
        \`parent_id\` int DEFAULT NULL,
        \`name\` varchar(255) NOT NULL,
        \`email\` varchar(255) DEFAULT NULL,
        \`phone\` varchar(20) NOT NULL,
        \`address\` text DEFAULT NULL,
        \`pin_code\` varchar(10) DEFAULT NULL,
        \`password_hash\` varchar(255) NOT NULL,
        \`status\` enum('Active','Inactive','Suspended') DEFAULT 'Active',
        \`path\` varchar(255) DEFAULT NULL,
        \`created_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`phone\` (\`phone\`),
        KEY \`idx_parent\` (\`parent_id\`),
        KEY \`idx_role\` (\`role\`),
        KEY \`idx_path\` (\`path\`),
        CONSTRAINT \`fk_hierarchy_parent\` FOREIGN KEY (\`parent_id\`) REFERENCES \`hierarchy_users\` (\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('   ✓ hierarchy_users table ready.');

    // 2. Check and add bsm_id column to retailers
    console.log('2. Ensuring retailers.bsm_id column exists...');
    const [bsmCol] = await pool.query("SHOW COLUMNS FROM retailers LIKE 'bsm_id'");
    if (bsmCol.length === 0) {
      await pool.query(`
        ALTER TABLE \`retailers\`
        ADD COLUMN \`bsm_id\` int DEFAULT NULL;
      `);
      console.log('   ✓ retailers.bsm_id column added.');
    } else {
      console.log('   ✓ retailers.bsm_id column already exists.');
    }

    // 3. Check and add index idx_retailer_bsm
    console.log('3. Ensuring idx_retailer_bsm index exists...');
    const [bsmIdx] = await pool.query("SHOW INDEX FROM retailers WHERE Key_name = 'idx_retailer_bsm'");
    if (bsmIdx.length === 0) {
      await pool.query(`
        ALTER TABLE \`retailers\`
        ADD INDEX \`idx_retailer_bsm\` (\`bsm_id\`);
      `);
      console.log('   ✓ idx_retailer_bsm index added.');
    } else {
      console.log('   ✓ idx_retailer_bsm index already exists.');
    }

    // 4. Check and add foreign key fk_retailer_bsm
    console.log('4. Ensuring fk_retailer_bsm foreign key exists...');
    const [fks] = await pool.query(`
      SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'retailers'
        AND (CONSTRAINT_NAME = 'fk_retailer_bsm' OR COLUMN_NAME = 'bsm_id')
        AND REFERENCED_TABLE_NAME IS NOT NULL
    `);
    if (fks.length === 0) {
      await pool.query(`
        ALTER TABLE \`retailers\`
        ADD CONSTRAINT \`fk_retailer_bsm\` FOREIGN KEY (\`bsm_id\`) REFERENCES \`hierarchy_users\` (\`id\`) ON DELETE SET NULL;
      `);
      console.log('   ✓ fk_retailer_bsm foreign key added.');
    } else {
      console.log(`   ✓ Foreign key already exists: ${fks[0].CONSTRAINT_NAME}`);
    }

    const postCounts = await getCounts(pool);
    console.log('\nPost-migration counts:', JSON.stringify(postCounts, null, 2));

    // Assert counts did not decrease
    for (const key of ['retailers', 'resellers', 'customers', 'coupons', 'customer_coupons', 'invoices', 'admins']) {
      if (postCounts[key] < preCounts[key]) {
        throw new Error(`Data integrity violation! ${key} count decreased from ${preCounts[key]} to ${postCounts[key]}`);
      }
    }

    console.log('\n>>> MIGRATION UP SUCCESSFUL! Data integrity verified.');
  } catch (err) {
    console.error('Migration UP failed:', err);
    throw err;
  } finally {
    await pool.end();
  }
}

export async function down() {
  const pool = await getPool();
  console.log('>>> Running Migration: DOWN / ROLLBACK (Phase H2)...');
  const preCounts = await getCounts(pool);
  console.log('Pre-rollback counts:', JSON.stringify(preCounts, null, 2));

  try {
    // 1. Drop foreign key from retailers if exists
    console.log('1. Checking and dropping foreign keys from retailers.bsm_id...');
    const [fks] = await pool.query(`
      SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'retailers'
        AND COLUMN_NAME = 'bsm_id' AND REFERENCED_TABLE_NAME IS NOT NULL
    `);
    for (const fk of fks) {
      console.log(`   Dropping foreign key: ${fk.CONSTRAINT_NAME}...`);
      await pool.query(`ALTER TABLE \`retailers\` DROP FOREIGN KEY \`${fk.CONSTRAINT_NAME}\``);
    }

    // 2. Drop index idx_retailer_bsm if exists
    console.log('2. Checking and dropping index idx_retailer_bsm...');
    const [bsmIdx] = await pool.query("SHOW INDEX FROM retailers WHERE Key_name = 'idx_retailer_bsm'");
    if (bsmIdx.length > 0) {
      await pool.query("ALTER TABLE `retailers` DROP INDEX `idx_retailer_bsm`");
      console.log('   ✓ idx_retailer_bsm index dropped.');
    }

    // 3. Drop column bsm_id from retailers if exists
    console.log('3. Checking and dropping column retailers.bsm_id...');
    const [bsmCol] = await pool.query("SHOW COLUMNS FROM retailers LIKE 'bsm_id'");
    if (bsmCol.length > 0) {
      await pool.query("ALTER TABLE `retailers` DROP COLUMN `bsm_id`");
      console.log('   ✓ retailers.bsm_id column dropped.');
    }

    // 4. Drop hierarchy_users table
    console.log('4. Dropping table hierarchy_users...');
    await pool.query("DROP TABLE IF EXISTS `hierarchy_users`");
    console.log('   ✓ hierarchy_users table dropped.');

    const postCounts = await getCounts(pool);
    console.log('\nPost-rollback counts:', JSON.stringify(postCounts, null, 2));

    // Assert counts of existing entities did not decrease
    for (const key of ['retailers', 'resellers', 'customers', 'coupons', 'customer_coupons', 'invoices', 'admins']) {
      if (postCounts[key] < preCounts[key]) {
        throw new Error(`Data integrity violation during rollback! ${key} count decreased!`);
      }
    }

    console.log('\n>>> ROLLBACK SUCCESSFUL! All existing records intact.');
  } catch (err) {
    console.error('Rollback DOWN failed:', err);
    throw err;
  } finally {
    await pool.end();
  }
}

export async function verify() {
  const pool = await getPool();
  console.log('========================================================');
  console.log('PHASE H2 DATABASE SCHEMA VERIFICATION');
  console.log('========================================================');

  try {
    // 1. Verify hierarchy_users
    const [tables] = await pool.query("SHOW TABLES LIKE 'hierarchy_users'");
    const huExists = tables.length > 0;
    console.log(`1. hierarchy_users table exists: ${huExists ? 'PASS' : 'FAIL'}`);

    if (huExists) {
      const [createHu] = await pool.query('SHOW CREATE TABLE hierarchy_users');
      console.log('\n--- SHOW CREATE TABLE hierarchy_users ---');
      console.log(createHu[0]['Create Table']);
    }

    // 2. Verify retailers.bsm_id
    const [bsmCol] = await pool.query("SHOW COLUMNS FROM retailers LIKE 'bsm_id'");
    const bsmExists = bsmCol.length > 0;
    console.log(`\n2. retailers.bsm_id exists: ${bsmExists ? 'PASS' : 'FAIL'}`);
    if (bsmExists) {
      console.log(`   Type: ${bsmCol[0].Type}, Nullable: ${bsmCol[0].Null === 'YES' ? 'PASS (YES)' : 'FAIL (NOT NULL)'}`);
    }

    // 3. Verify Foreign Keys
    const [fks] = await pool.query(`
      SELECT TABLE_NAME, COLUMN_NAME, CONSTRAINT_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME
      FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME IN ('retailers', 'hierarchy_users')
        AND REFERENCED_TABLE_NAME IS NOT NULL
    `);
    console.log('\n3. Foreign Keys:');
    fks.forEach(fk => {
      console.log(`   ✓ ${fk.TABLE_NAME}.${fk.COLUMN_NAME} -> ${fk.REFERENCED_TABLE_NAME}.${fk.REFERENCED_COLUMN_NAME} [${fk.CONSTRAINT_NAME}]`);
    });

    // 4. Verify existing retailers bsm_id status
    const [nullBsm] = await pool.query('SELECT COUNT(*) as count FROM retailers WHERE bsm_id IS NULL');
    const [nonNullBsm] = await pool.query('SELECT COUNT(*) as count FROM retailers WHERE bsm_id IS NOT NULL');
    console.log(`\n4. Existing retailers with bsm_id = NULL: ${nullBsm[0].count} (All existing retailers)`);
    console.log(`   Existing retailers with bsm_id != NULL: ${nonNullBsm[0].count}`);

    // 5. Data Counts
    const counts = await getCounts(pool);
    console.log('\n5. Data Counts Verification:');
    console.log(JSON.stringify(counts, null, 2));

    return true;
  } catch (err) {
    console.error('Verification failed:', err);
    return false;
  } finally {
    await pool.end();
  }
}

// CLI Execution
const action = process.argv[2] || 'verify';
if (action === 'up') {
  up().catch(() => process.exit(1));
} else if (action === 'down') {
  down().catch(() => process.exit(1));
} else if (action === 'verify') {
  verify().catch(() => process.exit(1));
} else {
  console.log('Usage: node migrations/migrate.js [up|down|verify]');
  process.exit(1);
}
