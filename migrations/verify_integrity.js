import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

const dbUrl = process.env.DATABASE_URL || "mysql://root:admin@localhost:3306/latest_dhanalkshmi_db";

async function verifyIntegrity() {
  const pool = mysql.createPool(dbUrl);

  const [resellers] = await pool.query("SELECT id, shop_name, role, referred_by, bsm_id FROM retailers WHERE role = 'Reseller'");
  console.log('Total Resellers in DB:', resellers.length);
  console.log('Sample Reseller records (first 5):');
  resellers.slice(0, 5).forEach(r => {
    console.log(`  ID: ${r.id}, Name: ${r.shop_name}, Role: ${r.role}, ReferredBy: ${r.referred_by}, bsm_id: ${r.bsm_id}`);
  });

  const [nonNullBsm] = await pool.query('SELECT COUNT(*) as count FROM retailers WHERE bsm_id IS NOT NULL');
  console.log('\nRetailers with bsm_id != NULL (must be 0):', nonNullBsm[0].count);

  const [huCount] = await pool.query('SELECT COUNT(*) as count FROM hierarchy_users');
  console.log('Total hierarchy_users rows (must be 0, no seed data):', huCount[0].count);

  await pool.end();
}

verifyIntegrity();
