import 'dotenv/config';
import mysql from 'mysql2/promise';
import { verifyDrawBatchProof } from '../src/server/luckyDrawService';

function getPool() {
  const dbHost = (process.env.DB_HOST || '127.0.0.1').replace('localhost', '127.0.0.1');
  const dbPort = process.env.DB_PORT || '3306';
  const dbUser = process.env.DB_USER || 'root';
  const dbPassword = process.env.DB_PASSWORD || '';
  const dbName = process.env.DB_NAME || 'latest_dhanalkshmi_db';
  const fallbackDbUrl = `mysql://${encodeURIComponent(dbUser)}:${encodeURIComponent(dbPassword)}@${dbHost}:${dbPort}/${dbName}`;
  const dbUrl = (process.env.DATABASE_URL || fallbackDbUrl).replace('@localhost:', '@127.0.0.1:');
  return mysql.createPool(dbUrl);
}

async function main() {
  const batchId = process.argv[2]?.trim();
  if (!batchId) {
    console.error('Usage: npx tsx scripts/verify-draw.ts <batchId>');
    process.exit(2);
  }

  const pool = getPool();
  try {
    const result = await verifyDrawBatchProof(pool, batchId);

    console.log('\n=== LUCKY DRAW CRYPTOGRAPHIC PROOF VERIFICATION ===');
    console.log(`Batch ID:                 ${result.batch_id}`);
    console.log(`Result:                   ${result.status}`);
    console.log(`Batch Status:             ${result.batch_status || 'UNKNOWN'}`);
    console.log(`Algorithm Version:        ${result.algorithm_version || 'NONE'}`);
    console.log(`Winner Source Table:      ${result.winner_source_table}`);
    console.log(`Candidate Tickets:        ${result.candidate_count}`);
    console.log(`Expected / DB Winners:    ${result.expected_winners_count} / ${result.actual_winners_count}`);
    console.log(`Stored Candidates Hash:   ${result.candidates_hash || 'NONE'}`);
    console.log(`Recomputed Cand. Hash:    ${result.recomputed_candidates_hash || 'NONE'} (match=${result.candidates_hash_match})`);
    console.log(`Stored Winners Hash:      ${result.stored_winners_hash || 'NONE'}`);
    console.log(`Recomputed Winners Hash:  ${result.recomputed_winners_hash || 'NONE'} (match=${result.recomputed_winners_hash_match})`);
    console.log(`DB Winners Hash:          ${result.db_winners_hash || 'NONE'} (match=${result.db_winners_hash_match})`);
    console.log(`Summary:                  ${result.message}`);

    if (result.diffs.length > 0) {
      console.log('\nDiscrepancies detected:');
      for (const diff of result.diffs.slice(0, 20)) {
        console.log(`  - [index=${diff.index}] ${diff.reason}`);
        console.log(`    expected=${JSON.stringify(diff.expected)}`);
        console.log(`    actual=  ${JSON.stringify(diff.actual)}`);
      }
      if (result.diffs.length > 20) {
        console.log(`  ... and ${result.diffs.length - 20} more discrepancies.`);
      }
    }

    process.exit(result.verified ? 0 : 1);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Verification error:', err?.message || err);
  process.exit(1);
});
