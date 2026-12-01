const mysql = require('mysql2/promise');
require('dotenv').config();

async function audit() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'dhanlakshmi_local_test',
    port: Number(process.env.DB_PORT) || 3306
  });

  console.log('=== WhatsApp Logs (Last 10) ===');
  try {
    const [waRows] = await connection.query(
      'SELECT id, mobile, status, created_at, SUBSTRING(message, 1, 150) as msg_preview FROM whatsapp_logs ORDER BY id DESC LIMIT 10'
    );
    console.table(waRows);
  } catch (e) {
    console.log('whatsapp_logs error:', e.message);
  }

  console.log('\n=== SMS Logs (Last 10) ===');
  try {
    const [smsRows] = await connection.query(
      'SELECT id, mobile, status, created_at, SUBSTRING(message, 1, 150) as msg_preview FROM sms_logs ORDER BY id DESC LIMIT 10'
    );
    console.table(smsRows);
  } catch (e) {
    console.log('sms_logs error or table absent:', e.message);
  }

  await connection.end();
}

audit();

