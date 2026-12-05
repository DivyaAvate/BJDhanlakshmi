/**
 * Previous-winner rule applied in code (src/server/previousWinners.ts) — TEST DB ONLY, read-only.
 *
 * Run:  npx tsx tests/previous_winner_rule_in_code.test.ts
 *
 *  1. Key handling mirrors MySQL: TRIM removes spaces only, comparisons ignore case and trailing spaces.
 *  2. Row-by-row equivalence on the whole test DB: for EVERY customer-assigned coupon row,
 *     isPreviousWinnerRow() === the SQL rule (IS_PREVIOUS_WINNER_SQL / notPreviousWinnerSql()).
 *  3. The draw pool, the authoritative status aggregates and the preview no longer embed the per-row
 *     NOT IN subquery; the draw loads its pool (and so the winner sets) on the transaction connection,
 *     after the global draw lock is taken.
 */
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import { IS_PREVIOUS_WINNER_SQL } from '../src/server/luckyDrawService';
import { loadPreviousWinnerSets, isPreviousWinnerRow, sqlLoanKey, sqlNullIfBlank } from '../src/server/previousWinners';

const REQUIRED_DB = 'dhanlakshmi_local_test';
let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? '✅ [PASS]' : '❌ [FAIL]'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

function fnBody(src: string, signature: string): string {
  const start = src.indexOf(signature);
  if (start < 0) return '';
  const next = src.slice(start + signature.length).search(/\n(export )?(async )?function /);
  return next < 0 ? src.slice(start) : src.slice(start, start + signature.length + next);
}

async function main() {
  // 1. Pure key handling
  console.log('--- MySQL-compatible keys ---');
  check('NULLIF(TRIM): spaces trimmed, blank -> null', sqlNullIfBlank('  AB123456789  ') === 'AB123456789' && sqlNullIfBlank('   ') === null && sqlNullIfBlank(null) === null);
  check('TRIM keeps tabs/newlines like MySQL', sqlNullIfBlank('\tAB1\t') === '\tAB1\t');
  check('loan key: customer_coupons loan first, customers loan as fallback, upper-cased',
    sqlLoanKey(' ab123456789 ', 'XY000000001') === 'AB123456789' && sqlLoanKey('  ', 'xy000000001') === 'XY000000001' && sqlLoanKey(null, '') === '');
  const sets = { customerIds: new Set([7]), couponIds: new Set(['CPN-A']), loans: new Set(['AB123456789']) };
  check('winner customer excluded', isPreviousWinnerRow({ customer_id: 7, coupon_id: 'X', cc_loan_number: null, customer_loan_number: null }, sets));
  check('winner coupon excluded (case-insensitive)', isPreviousWinnerRow({ customer_id: 1, coupon_id: 'cpn-a', cc_loan_number: null, customer_loan_number: null }, sets));
  check('excluded loan on customers.loan_number (case / spaces)', isPreviousWinnerRow({ customer_id: 1, coupon_id: 'X', cc_loan_number: '', customer_loan_number: ' ab123456789 ' }, sets));
  check('excluded loan on customer_coupons.loan_number even when customers.loan_number differs',
    isPreviousWinnerRow({ customer_id: 1, coupon_id: 'X', cc_loan_number: 'AB123456789', customer_loan_number: 'ZZ999999999' }, sets));
  check('unrelated row kept', !isPreviousWinnerRow({ customer_id: 2, coupon_id: 'Y', cc_loan_number: 'CD123456789', customer_loan_number: null }, sets));
  check('blank loans never match', !isPreviousWinnerRow({ customer_id: 2, coupon_id: 'Y', cc_loan_number: '  ', customer_loan_number: '' }, { ...sets, loans: new Set(['', 'AB123456789']) }));

  // 2. Row-by-row equivalence on the test DB
  console.log('--- SQL rule vs code rule, every customer-assigned row ---');
  const url = String(process.env.DATABASE_URL || '').replace(/^"|"$/g, '');
  const dbName = new URL(url).pathname.replace(/^\//, '');
  if (dbName !== REQUIRED_DB) throw new Error(`Refusing to run: DATABASE_URL must point to ${REQUIRED_DB} (got ${dbName}).`);
  const pool = mysql.createPool({ uri: url, connectionLimit: 3 });
  try {
    const winnerSets = await loadPreviousWinnerSets(pool);
    const [rows]: any = await pool.query(
      `SELECT cc.customer_id, cc.coupon_id, cc.loan_number AS cc_loan_number, c.loan_number AS customer_loan_number,
              1 AS n, (${IS_PREVIOUS_WINNER_SQL}) AS sql_prev
         FROM customer_coupons cc
         JOIN customers c ON c.id = cc.customer_id`
    );
    let total = 0, flagged = 0, mismatches = 0;
    const examples: string[] = [];
    for (const r of rows) {
      const code = isPreviousWinnerRow(r, winnerSets);
      const sql = Number(r.sql_prev) === 1;
      total += Number(r.n);
      if (sql) flagged += Number(r.n);
      if (code !== sql) {
        mismatches++;
        if (examples.length < 3) examples.push(JSON.stringify({ customer_id: r.customer_id, coupon_id: r.coupon_id, sql, code }));
      }
    }
    check(`code rule === SQL rule for every row (${total} rows, ${flagged} previous-winner rows, ${winnerSets.customerIds.size} winners)`,
      mismatches === 0 && total > 0, mismatches ? `${mismatches} mismatches e.g. ${examples.join(' ')}` : '');
    check('the test DB has previous-winner rows to compare (rule actually exercised)', flagged > 0, `${flagged}`);
  } finally {
    await pool.end();
  }

  // 3. Source checks
  console.log('--- draw path uses the code rule ---');
  const src = fs.readFileSync(path.join(process.cwd(), 'src', 'server', 'luckyDrawService.ts'), 'utf8');
  const noSqlRule = (body: string) => body.length > 0 && !/NOT_PREVIOUS_WINNER_SQL|IS_PREVIOUS_WINNER_SQL|notPreviousWinnerSql\(/.test(body);
  const pool_ = fnBody(src, 'export async function loadScopeLoanPool(');
  check('loadScopeLoanPool (draw pool): no per-row SQL rule, uses isPreviousWinnerRow', noSqlRule(pool_) && pool_.includes('isPreviousWinnerRow(') && pool_.includes('loadPreviousWinnerSets(db)'));
  const agg = fnBody(src, 'async function loadScopeAggregatesSql(');
  check('loadScopeAggregatesSql (authoritative status/list): no per-row SQL rule, uses isPreviousWinnerRow', noSqlRule(agg) && agg.includes('isPreviousWinnerRow('));
  const prev = fnBody(src, 'export async function previewDrawScope(');
  check('previewDrawScope: no per-row SQL rule; excluded-winner count from the pool load', noSqlRule(prev) && prev.includes('builtPool.previouslyExcludedWinners'));
  const exec = fnBody(src, 'async function executePoolSelectionAndInsert(');
  check('draw: pool (and winner sets) loaded on the transaction connection', /loadScopeLoanPool\(connection,/.test(exec));
  const complete = fnBody(src, 'export async function executeCompleteDrawBatch(');
  const iLock = complete.indexOf('acquireGlobalDrawLock(lockConn)');
  const iTx = complete.indexOf('beginTransaction()', iLock);
  const iSel = complete.indexOf('executePoolSelectionAndInsert(connection', iTx);
  check('draw: global lock -> transaction -> pool load + selection, in that order', iLock > 0 && iTx > iLock && iSel > iTx);

  console.log(`\nRESULTS: ${failures === 0 ? 'all passed' : `${failures} failed`}`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error('❌ [FAIL] FATAL', e);
  process.exit(1);
});
