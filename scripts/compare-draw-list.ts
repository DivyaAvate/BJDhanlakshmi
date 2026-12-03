/**
 * Old vs new /admin/draws location list: compares getWorkflowStatus() from the authoritative SQL path
 * (source 'sql') with the cached list snapshot (source 'snapshot') and exits 1 on ANY difference.
 * The whole status payload is compared: every level's scopes (names, coupon counts, eligible loans,
 * tiers/condition names, gifts, completed/eligible/locked status, lock reasons, batches) and the
 * unmapped-retailer list. The snapshot is compared twice: cold (fresh load) and warm (from cache).
 *
 * Read-only. Usage:
 *   DOTENV_CONFIG_PATH=.env.live-local npx tsx scripts/compare-draw-list.ts [zsmIds=472,589]
 */
import dotenv from 'dotenv';
dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || '.env', override: true });
import mysql from 'mysql2/promise';
import { getWorkflowStatus } from '../src/server/drawWorkflowService';
import { invalidateDrawListSnapshot } from '../src/server/drawListSnapshot';

const url = String(process.env.DATABASE_URL || '').replace(/^"|"$/g, '');
const host = new URL(url).hostname;
if (!['127.0.0.1', 'localhost'].includes(host)) {
  console.error(`Refusing to run against non-local database host ${host}.`);
  process.exit(2);
}
const zsmIds = (process.argv[2] || '472,589').split(',').map((s) => Number(s.trim())).filter(Boolean);

function diff(a: any, b: any, path: string, out: string[]) {
  if (out.length >= 25) return;
  if (a === b) return;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') {
    if (Number.isNaN(a) && Number.isNaN(b)) return;
    out.push(`${path}: sql=${JSON.stringify(a)} snapshot=${JSON.stringify(b)}`);
    return;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    out.push(`${path}: array/object mismatch`);
    return;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) diff(a[k], b[k], `${path}.${k}`, out);
}

(async () => {
  const pool = mysql.createPool({ uri: url, timezone: '+05:30', connectionLimit: 10 });
  pool.on('connection', (c: any) => c.query("SET time_zone = '+05:30'"));
  let failed = false;
  console.log(`Database: ${new URL(url).pathname.slice(1)}`);
  for (const zsmId of zsmIds) {
    let t = Date.now();
    const oldStatus = JSON.parse(JSON.stringify(await getWorkflowStatus(pool, { zsmId }, { source: 'sql' })));
    const sqlMs = Date.now() - t;
    invalidateDrawListSnapshot();
    t = Date.now();
    const cold = JSON.parse(JSON.stringify(await getWorkflowStatus(pool, { zsmId }, { source: 'snapshot' })));
    const coldMs = Date.now() - t;
    t = Date.now();
    const warm = JSON.parse(JSON.stringify(await getWorkflowStatus(pool, { zsmId }, { source: 'snapshot' })));
    const warmMs = Date.now() - t;

    for (const [label, s] of [['cold', cold], ['warm', warm]] as const) {
      const out: string[] = [];
      diff(oldStatus, s, 'status', out);
      const locs = s.bsm.allLocations.length;
      const scopes = s.asm.scopes.length + s.rsm.scopes.length + s.zsm.scopes.length;
      if (out.length) {
        failed = true;
        console.log(`ZSM ${zsmId} [${label}] DIFFERENT (${out.length}${out.length >= 25 ? '+' : ''} differences):`);
        for (const line of out) console.log(`   ${line}`);
      } else {
        console.log(`ZSM ${zsmId} [${label}] IDENTICAL: ${locs} BSM locations, ${scopes} ASM/RSM/ZSM scopes, ${s.unmapped_retailers_count} unmapped retailers`);
      }
    }
    console.log(`ZSM ${zsmId} timing: sql ${sqlMs} ms | snapshot cold ${coldMs} ms | snapshot warm ${warmMs} ms`);
  }
  await pool.end();
  if (failed) {
    console.error('FAIL: snapshot output differs from the SQL path.');
    process.exit(1);
  }
  console.log('PASS: snapshot output is identical to the SQL path.');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
