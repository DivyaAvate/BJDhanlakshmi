/**
 * Import approved per-ZSM prize allocations into zsm_prize_inventory.
 *
 * USAGE (PowerShell; the DB comes from DATABASE_URL in the file DOTENV_CONFIG_PATH names, default .env)
 *   Dry run (no flags needed, writes nothing, prints host + DB first):
 *     $env:DOTENV_CONFIG_PATH=".env.live-local"; npx tsx scripts/import-zsm-allocation.ts docs/allocation_zsm472.csv
 *   Apply, local DB (--db must equal the connected database name exactly):
 *     $env:DOTENV_CONFIG_PATH=".env.live-local"; npx tsx scripts/import-zsm-allocation.ts docs/allocation_zsm472.csv --apply --db dhanlakshmi_live_local
 *   Apply, non-local host (also needs --confirm-production; prints host, DB, per-ZSM totals and waits 10 s; Ctrl+C aborts):
 *     $env:DOTENV_CONFIG_PATH=".env.production"; npx tsx scripts/import-zsm-allocation.ts docs/allocation_zsm472.csv --apply --db <prod_db_name> --confirm-production
 * See docs/ZSM_ALLOCATION_IMPORT.md.
 *
 * CSV columns (header required; extra columns are ignored):
 *   zsm_id, prize_id, allocated_quantity
 * Rows with an EMPTY allocated_quantity are skipped (existing allocation left untouched).
 * Start from docs/allocation_template.csv. Quantities must come from the approved allocation sheet
 * (DRAW_RULES.md §10) — this script never invents or defaults a quantity.
 *
 * Validation (any error => nothing is written):
 *   - zsm_id is an existing ZSM, prize_id an existing prize
 *   - allocated_quantity is a non-negative integer
 *   - allocated_quantity >= quantity already drawn for that ZSM/prize (per Diamond; other Diamonds play no part)
 * Stock: each Diamond (ZSM) has its own independent stock. prizes.total_quantity is only the sum of all
 * Diamonds' allocations: when that sum goes above it, the import RAISES it to the sum (never lowers it,
 * never touches drawn_quantity) instead of rejecting. See src/server/zsmStockPlan.ts.
 * Report: per ZSM, the quantity the CURRENT data would need (BSM locations per tier x tier
 * composition + one ASM/RSM draw per scope + the ZSM draw) versus what is allocated, and a
 * WARNING (non-fatal) for every ZSM whose allocation is below that requirement.
 */
import 'dotenv/config';
import fs from 'fs';
import mysql from 'mysql2/promise';
import { planZsmStock } from '../src/server/zsmStockPlan';

type Row = { line: number; zsm_id: number; prize_id: number; qty: number | null };

function parseCsv(text: string): { header: string[]; rows: string[][] } {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#'));
  const parseLine = (l: string) => {
    const out: string[] = []; let cur = ''; let q = false;
    for (let i = 0; i < l.length; i++) {
      const ch = l[i];
      if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur); return out.map((s) => s.trim());
  };
  const [h, ...rest] = lines;
  return { header: parseLine(h || '').map((s) => s.toLowerCase()), rows: rest.map(parseLine) };
}

const USAGE =
  'Usage: npx tsx scripts/import-zsm-allocation.ts <file.csv> [--apply --db <database_name> [--confirm-production]]';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const COUNTDOWN_SECONDS = 10;

function parseArgs(argv: string[]) {
  const positional: string[] = [];
  let apply = false;
  let confirmProduction = false;
  let db: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--apply') apply = true;
    else if (a === '--confirm-production') confirmProduction = true;
    else if (a === '--db') {
      const v = argv[i + 1];
      if (!v || v.startsWith('--')) { console.error(`--db needs a database name.\n${USAGE}`); process.exit(2); }
      db = v; i++;
    } else if (a.startsWith('--db=')) db = a.slice(5);
    else if (a.startsWith('--')) { console.error(`Unknown option ${a}\n${USAGE}`); process.exit(2); }
    else positional.push(a);
  }
  return { file: positional[0], apply, confirmProduction, db };
}

async function main() {
  const { file, apply, confirmProduction, db: dbFlag } = parseArgs(process.argv.slice(2));
  if (!file || !fs.existsSync(file)) {
    console.error(USAGE);
    process.exit(2);
  }
  if (apply && !dbFlag) {
    console.error(`REFUSED: --apply requires --db <database_name> matching the connected database.\n${USAGE}`);
    process.exit(2);
  }
  const { header, rows: raw } = parseCsv(fs.readFileSync(file, 'utf8'));
  const idx = (n: string) => header.indexOf(n);
  for (const col of ['zsm_id', 'prize_id', 'allocated_quantity']) {
    if (idx(col) < 0) { console.error(`CSV is missing required column "${col}"`); process.exit(2); }
  }

  const errors: string[] = [];
  const rows: Row[] = raw.map((r, i) => {
    const line = i + 2;
    const zsm = Number(r[idx('zsm_id')]); const prize = Number(r[idx('prize_id')]);
    const qRaw = (r[idx('allocated_quantity')] ?? '').trim();
    if (!Number.isInteger(zsm) || zsm <= 0) errors.push(`line ${line}: invalid zsm_id "${r[idx('zsm_id')]}"`);
    if (!Number.isInteger(prize) || prize <= 0) errors.push(`line ${line}: invalid prize_id "${r[idx('prize_id')]}"`);
    let qty: number | null = null;
    if (qRaw !== '') {
      qty = Number(qRaw);
      if (!/^\d+$/.test(qRaw)) { errors.push(`line ${line}: allocated_quantity must be a non-negative integer (got "${qRaw}")`); qty = null; }
    }
    return { line, zsm_id: zsm, prize_id: prize, qty };
  });
  const dupKey = new Map<string, number>();
  for (const r of rows) {
    const k = `${r.zsm_id}:${r.prize_id}`;
    if (dupKey.has(k)) errors.push(`line ${r.line}: duplicate zsm_id/prize_id ${k} (first on line ${dupKey.get(k)})`);
    else dupKey.set(k, r.line);
  }

  const url = String(process.env.DATABASE_URL || '').replace(/^"|"$/g, '');
  let host = '';
  try { host = new URL(url).hostname; } catch { console.error('DATABASE_URL is missing or not a valid URL.'); process.exit(2); }
  const isLocal = LOCAL_HOSTS.has(host.toLowerCase());
  const pool = mysql.createPool({ uri: url, connectionLimit: 3 });
  const [[{ db }]]: any = await pool.query('SELECT DATABASE() AS db');
  console.log(`Host: ${host}${isLocal ? '' : '   (NOT LOCAL)'}   Database: ${db}   Mode: ${apply ? 'APPLY' : 'DRY RUN (no changes)'}\n`);

  try {
    if (apply && dbFlag !== db) {
      console.error(`REFUSED: --db "${dbFlag}" does not match the connected database "${db}". Nothing written.`);
      process.exitCode = 2;
      return;
    }
    if (apply && !isLocal && !confirmProduction) {
      console.error(`REFUSED: host "${host}" is not localhost/127.0.0.1. Re-run with --confirm-production to write to it. Nothing written.`);
      process.exitCode = 2;
      return;
    }

    const [zsms]: any = await pool.query("SELECT id, name, full_name FROM hierarchy_users WHERE role = 'ZSM'");
    const zsmName = new Map<number, string>(zsms.map((z: any) => [Number(z.id), `${z.name}${z.full_name ? ` (${z.full_name})` : ''}`]));
    const [prizes]: any = await pool.query('SELECT id, name, tier, total_quantity FROM prizes');
    const prizeById = new Map<number, any>(prizes.map((p: any) => [Number(p.id), p]));
    const [inv]: any = await pool.query('SELECT zsm_id, prize_id, allocated_quantity, drawn_quantity FROM zsm_prize_inventory');
    const current = new Map<string, { alloc: number; drawn: number }>();
    for (const r of inv) current.set(`${r.zsm_id}:${r.prize_id}`, { alloc: Number(r.allocated_quantity), drawn: Number(r.drawn_quantity) });

    const toApply = rows.filter((r) => r.qty !== null);
    const skipped = rows.filter((r) => r.qty === null);
    for (const r of toApply) {
      if (!zsmName.has(r.zsm_id)) errors.push(`line ${r.line}: zsm_id ${r.zsm_id} is not an existing ZSM`);
      if (!prizeById.has(r.prize_id)) errors.push(`line ${r.line}: prize_id ${r.prize_id} does not exist`);
    }

    // Per-Diamond stock: allocated >= drawn for THAT Diamond; prizes.total_quantity is raised to the
    // sum of all Diamonds' allocations (never lowered), so one Diamond never blocks another.
    const plan = planZsmStock(
      inv.map((r: any) => ({ zsm_id: Number(r.zsm_id), prize_id: Number(r.prize_id), allocated_quantity: Number(r.allocated_quantity), drawn_quantity: Number(r.drawn_quantity) })),
      toApply.map((r) => ({ line: r.line, zsm_id: r.zsm_id, prize_id: r.prize_id, qty: r.qty! })),
      prizes.map((p: any) => ({ id: Number(p.id), name: String(p.name), total_quantity: Number(p.total_quantity || 0) }))
    );
    errors.push(...plan.errors);
    const finalAlloc = plan.finalAlloc;

    // ----- Requirement report from CURRENT data -----
    const [rules]: any = await pool.query('SELECT zsm_id, tier_level, min_coupons, max_coupons, total_gifts, gift_breakdown FROM zsm_draw_rules ORDER BY zsm_id, tier_level, min_coupons');
    const [locCounts]: any = await pool.query(
      `SELECT l.zsm_id, r.location_id, COUNT(DISTINCT cc.coupon_id) AS assigned
         FROM customer_coupons cc
         JOIN customers c ON c.id = cc.customer_id AND c.is_disqualified = FALSE
         JOIN coupons cou ON cou.id = cc.coupon_id
         JOIN retailers r ON r.id = cou.retailer_id AND r.role = 'Retailer' AND r.payment_status = 'Paid' AND r.is_disqualified = FALSE
         JOIN hierarchy_users b ON b.id = r.bsm_id AND b.role = 'BSM' AND b.status = 'Active'
         JOIN bsm_locations bl ON bl.bsm_id = r.bsm_id AND bl.location_id = r.location_id
         JOIN locations l ON l.id = r.location_id
        GROUP BY l.zsm_id, r.location_id`
    );
    const [scopeCounts]: any = await pool.query(
      `SELECT z.id AS zsm_id, h.role, COUNT(*) AS n
         FROM hierarchy_users z JOIN hierarchy_users h ON h.path LIKE CONCAT(z.path, '%') AND h.role IN ('ASM','RSM') AND h.status = 'Active'
        WHERE z.role = 'ZSM' GROUP BY z.id, h.role`
    );
    console.log('REQUIREMENT AT CURRENT DATA vs ALLOCATION (after this import)');
    const shortfallWarnings: string[] = [];
    for (const zId of Array.from(new Set(rules.map((r: any) => Number(r.zsm_id)))) as number[]) {
      const need = new Map<number, number>();
      const zRules = rules.filter((r: any) => Number(r.zsm_id) === zId);
      const bsmRules = zRules.filter((r: any) => r.tier_level === 'BSM');
      const tierCount = new Map<number, number>();
      for (const lc of locCounts.filter((x: any) => Number(x.zsm_id) === zId)) {
        const n = Number(lc.assigned);
        let match: any = null;
        for (const r of bsmRules) if (n >= r.min_coupons && (r.max_coupons === null || n <= r.max_coupons)) match = r;
        if (!match) { const open = bsmRules.filter((r: any) => n >= r.min_coupons); match = open[open.length - 1] || null; }
        if (match) tierCount.set(match.min_coupons, (tierCount.get(match.min_coupons) || 0) + 1);
      }
      const add = (gb: any, times: number) => {
        const list = typeof gb === 'string' ? JSON.parse(gb) : gb;
        for (const g of list || []) need.set(Number(g.prize_id), (need.get(Number(g.prize_id)) || 0) + Number(g.quantity) * times);
      };
      for (const r of bsmRules) add(r.gift_breakdown, tierCount.get(r.min_coupons) || 0);
      for (const lvl of ['ASM', 'RSM']) {
        const n = Number(scopeCounts.find((s: any) => Number(s.zsm_id) === zId && s.role === lvl)?.n || 0);
        for (const r of zRules.filter((x: any) => x.tier_level === lvl)) add(r.gift_breakdown, n);
      }
      for (const r of zRules.filter((x: any) => x.tier_level === 'ZSM')) add(r.gift_breakdown, 1);
      console.log(`\nZSM ${zId} ${zsmName.get(zId) || ''}`);
      console.log(`  BSM locations per tier: ${bsmRules.map((r: any) => `${r.min_coupons}+ -> ${tierCount.get(r.min_coupons) || 0} loc x ${r.total_gifts} gifts`).join(', ')}`);
      console.log('  prize_id  prize                    needed  allocated  gap');
      for (const [pid, n] of Array.from(need.entries()).sort((a, b) => a[0] - b[0])) {
        const a = finalAlloc.get(`${zId}:${pid}`) ?? 0;
        console.log(`  ${String(pid).padEnd(8)}  ${String(prizeById.get(pid)?.name || '?').padEnd(23)} ${String(n).padStart(6)}  ${String(a).padStart(9)}  ${a >= n ? 'ok' : `SHORT ${n - a}`}`);
      }
      const short = Array.from(need.entries()).filter(([pid, n]) => (finalAlloc.get(`${zId}:${pid}`) ?? 0) < n);
      if (short.length) {
        const totalNeed = Array.from(need.values()).reduce((s, n) => s + n, 0);
        const totalAlloc = Array.from(need.keys()).reduce((s, pid) => s + (finalAlloc.get(`${zId}:${pid}`) ?? 0), 0);
        shortfallWarnings.push(
          `ZSM ${zId} ${zsmName.get(zId) || ''}: allocation is below the current requirement for ${short.length} prize(s) ` +
            `(needed ${totalNeed}, allocated ${totalAlloc}): ` +
            short.map(([pid, n]) => `${prizeById.get(pid)?.name || pid} short ${n - (finalAlloc.get(`${zId}:${pid}`) ?? 0)}`).join(', ')
        );
      }
    }
    // Not an error: tiers move up as more coupons are assigned, so a shortfall can appear after an
    // allocation was imported. Draws for the affected scopes will be blocked until it is topped up.
    if (shortfallWarnings.length) {
      console.warn(
        `\nWARNING — allocation below current required total (tiers rise as coupons get assigned):\n  - ${shortfallWarnings.join('\n  - ')}`
      );
    }

    console.log(`\nRows with a quantity: ${toApply.length}   Rows left empty (skipped): ${skipped.length}`);
    if (plan.totalRaises.length) {
      console.log(`\nprizes.total_quantity raised to the sum of all Diamonds' allocations (${plan.totalRaises.length} prize(s); never lowered):`);
      for (const t of plan.totalRaises) console.log(`  ${String(t.prize_id).padEnd(4)} ${t.name.padEnd(23)} ${String(t.from).padStart(6)} -> ${t.to}`);
    } else {
      console.log("\nprizes.total_quantity: already >= the sum of all Diamonds' allocations for every prize (no change).");
    }
    if (errors.length) {
      console.error(`\n${errors.length} VALIDATION ERROR(S) — nothing written:\n  - ${errors.join('\n  - ')}`);
      process.exitCode = 1;
      return;
    }
    if (!apply) { console.log('\nValidation passed. Re-run with --apply --db <database_name> to write these allocations.'); return; }

    // What will be written, per ZSM, before touching anything.
    console.log(`\nABOUT TO WRITE to host ${host}, database ${db}:`);
    for (const zId of Array.from(new Set(toApply.map((r) => r.zsm_id))).sort((a, b) => a - b)) {
      const zRows = toApply.filter((r) => r.zsm_id === zId);
      const units = zRows.reduce((s, r) => s + r.qty!, 0);
      const before = zRows.reduce((s, r) => s + (current.get(`${r.zsm_id}:${r.prize_id}`)?.alloc ?? 0), 0);
      console.log(`  ZSM ${zId} ${zsmName.get(zId) || ''}: ${zRows.length} row(s), ${units} unit(s) (these rows currently hold ${before})`);
    }
    if (!isLocal) {
      console.log(`\nPRODUCTION WRITE (host ${host}, database ${db}). Press Ctrl+C to abort.`);
      for (let s = COUNTDOWN_SECONDS; s > 0; s--) {
        process.stdout.write(`  writing in ${s}s...\n`);
        await new Promise((res) => setTimeout(res, 1000));
      }
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      for (const r of toApply) {
        await conn.query(
          `INSERT INTO zsm_prize_inventory (zsm_id, prize_id, allocated_quantity, drawn_quantity)
           VALUES (?, ?, ?, 0)
           ON DUPLICATE KEY UPDATE allocated_quantity = VALUES(allocated_quantity)`,
          [r.zsm_id, r.prize_id, r.qty]
        );
      }
      for (const t of plan.totalRaises) {
        // raise only: the WHERE keeps a value that is already higher
        await conn.query('UPDATE prizes SET total_quantity = ? WHERE id = ? AND total_quantity < ?', [t.to, t.prize_id, t.to]);
      }
      await conn.commit();
      console.log(`\nAPPLIED: ${toApply.length} allocation row(s) upserted into zsm_prize_inventory; ${plan.totalRaises.length} prizes.total_quantity raise(s).`);
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  } finally {
    await pool.end();
  }
}

main().catch((e) => { console.error('FAILED:', e?.message || e); process.exit(1); });
