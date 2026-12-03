import 'dotenv/config';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

const BCRYPT_SALT_ROUNDS = 10;

function isBcryptHash(val: string | null | undefined): boolean {
  return typeof val === 'string' && /^\$2[aby]\$\d{2}\$/.test(val);
}

async function main() {
  const dbHost = (process.env.DB_HOST || '127.0.0.1').replace('localhost', '127.0.0.1');
  const dbPort = process.env.DB_PORT || '3306';
  const dbUser = process.env.DB_USER || 'root';
  const dbPassword = process.env.DB_PASSWORD || '';
  const dbName = process.env.DB_NAME || 'latest_dhanalkshmi_db';
  const fallbackDbUrl = `mysql://${encodeURIComponent(dbUser)}:${encodeURIComponent(dbPassword)}@${dbHost}:${dbPort}/${dbName}`;
  const dbUrl = (process.env.DATABASE_URL || fallbackDbUrl).replace('@localhost:', '@127.0.0.1:');

  const pool = mysql.createPool(dbUrl);

  try {
    // Ensure pin column can store 60-character bcrypt hashes (schema previously had VARCHAR(20))
    const [colRows]: any = await pool.query(
      `SELECT CHARACTER_MAXIMUM_LENGTH AS max_len
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admins' AND COLUMN_NAME = 'pin'`
    );
    const maxLen = Number(colRows?.[0]?.max_len || 0);
    if (maxLen > 0 && maxLen < 64) {
      await pool.query(`ALTER TABLE admins MODIFY COLUMN pin VARCHAR(255) NULL`);
      console.log(`Widened admins.pin from VARCHAR(${maxLen}) to VARCHAR(255).`);
    }

    const [admins]: any = await pool.query(`SELECT id, username, password, pin FROM admins ORDER BY id ASC`);
    if (!admins || admins.length === 0) {
      console.log('No rows found in admins table.');
      return;
    }

    let updatedCount = 0;
    for (const admin of admins) {
      const updates: string[] = [];
      const params: any[] = [];

      if (admin.password && !isBcryptHash(admin.password)) {
        const hashedPassword = bcrypt.hashSync(String(admin.password).trim(), BCRYPT_SALT_ROUNDS);
        updates.push('password = ?');
        params.push(hashedPassword);
      }

      if (admin.pin && !isBcryptHash(admin.pin)) {
        const hashedPin = bcrypt.hashSync(String(admin.pin).trim(), BCRYPT_SALT_ROUNDS);
        updates.push('pin = ?');
        params.push(hashedPin);
      }

      if (updates.length > 0) {
        params.push(admin.id);
        await pool.query(`UPDATE admins SET ${updates.join(', ')} WHERE id = ?`, params);
        updatedCount++;
        console.log(`Hashed credentials for admin id=${admin.id} (${admin.username || 'unknown'}).`);
      } else {
        console.log(`Admin id=${admin.id} (${admin.username || 'unknown'}) already uses bcrypt hashes.`);
      }
    }

    console.log(`Done. Updated ${updatedCount} admin account(s).`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Failed to hash admin credentials:', err);
  process.exit(1);
});
