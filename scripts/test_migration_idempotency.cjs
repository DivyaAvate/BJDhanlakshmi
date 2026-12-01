const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'admin',
  database: process.env.DB_NAME || 'dhanlakshmi_local_test',
  multipleStatements: true
};

async function testMigrationIdempotency() {
  console.log('--- TESTING MIGRATION IDEMPOTENCY ---');
  const pool = mysql.createPool(DB_CONFIG);
  try {
    const sqlPath = path.join(__dirname, '..', 'migrations', '20261102_001_zsm_independent_prize_inventory.up.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    console.log('Re-running 20261102_001_zsm_independent_prize_inventory.up.sql...');
    await pool.query(sql);
    console.log('✅ PASS: Migration re-executed with zero errors (Safe & Idempotent).');

    // Verify row counts and values in zsm_prize_inventory
    const [z1] = await pool.query("SELECT COUNT(*) as cnt, SUM(allocated_quantity) as total_alloc FROM zsm_prize_inventory WHERE zsm_id = 472");
    const [z2] = await pool.query("SELECT COUNT(*) as cnt, SUM(allocated_quantity) as total_alloc FROM zsm_prize_inventory WHERE zsm_id = 589");
    console.log('ZSM1 rows:', z1[0].cnt, 'total_alloc:', z1[0].total_alloc);
    console.log('ZSM2 rows:', z2[0].cnt, 'total_alloc:', z2[0].total_alloc);

    if (z1[0].cnt !== 11 || z1[0].total_alloc !== '117' || z2[0].cnt !== 11 || z2[0].total_alloc !== '117') {
      throw new Error('Migration re-execution corrupted or duplicated zsm_prize_inventory data');
    }
    console.log('✅ PASS: Exactly 11 rows and 117 allocations preserved per ZSM.');

  } finally {
    await pool.end();
  }
}

testMigrationIdempotency().catch(err => {
  console.error('❌ IDEMPOTENCY TEST FAILED:', err);
  process.exit(1);
});

