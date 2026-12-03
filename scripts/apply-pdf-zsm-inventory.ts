/**
 * Idempotent, transactional PDF-approved prize allocation script for dhanlakshmi_live_local.
 *
 * Source of truth: C:\Users\Hp\Downloads\dhanlakshmi_single_page (1).pdf + live zsm_draw_rules & hierarchy_users.
 * Safety:
 * - Refuses to invent or modify global `prizes.total_quantity`.
 * - Never assigns the same global stock twice: SUM(allocated_quantity across ZSMs) <= prizes.total_quantity.
 * - Preserves all existing drawn_quantity values (never sets allocated_quantity < drawn_quantity).
 * - Repeat-run safe / idempotent (computes absolute target allocation, not additive += delta).
 * - Runs inside a single BEGIN/COMMIT transaction with FOR UPDATE locks.
 *
 * Usage:
 *   $env:DOTENV_CONFIG_PATH=".env.live-local"; npx tsx scripts/apply-pdf-zsm-inventory.ts          (dry run)
 *   $env:DOTENV_CONFIG_PATH=".env.live-local"; npx tsx scripts/apply-pdf-zsm-inventory.ts --apply  (apply)
 */
import dotenv from 'dotenv';
dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || '.env.live-local', override: true });
import mysql from 'mysql2/promise';
import { getBsmLocationEligibility } from '../src/server/luckyDrawService';

// Transcribed from C:\Users\Hp\Downloads\dhanlakshmi_single_page (1).pdf
const PDF_BSM_TIERS: Record<number, Record<number, number>> = {
  250:  { 47: 0, 64: 2, 46: 1, 57: 1, 56: 1, 52: 1, 51: 1, 54: 1, 58: 1, 53: 1, 50: 6,  49: 9 },
  500:  { 47: 0, 64: 5, 46: 1, 57: 1, 56: 1, 52: 2, 51: 2, 54: 1, 58: 1, 53: 1, 50: 13, 49: 23 },
  1000: { 47: 1, 64: 3, 46: 1, 57: 1, 56: 1, 52: 2, 51: 2, 54: 1, 58: 1, 53: 1, 50: 12, 49: 45 },
  2000: { 47: 2, 64: 6, 46: 2, 57: 2, 56: 2, 52: 4, 51: 4, 54: 2, 58: 2, 53: 2, 50: 24, 49: 89 },
  3000: { 47: 3, 64: 9, 46: 3, 57: 3, 56: 3, 52: 6, 51: 6, 54: 3, 58: 3, 53: 3, 50: 36, 49: 123 },
};

const PDF_DIAMOND_117: Record<number, number> = {
  42: 1, 65: 5, 59: 5, 66: 5, 60: 5, 48: 5, 61: 10, 67: 5, 62: 15, 68: 5, 63: 56,
};

async function main() {
  const apply = process.argv.includes('--apply');
  const dbUrl = String(process.env.DATABASE_URL || '').replace(/^"|"$/g, '');
  const u = new URL(dbUrl);
  const dbName = u.pathname.replace(/^\//, '');
  if (!['127.0.0.1', 'localhost'].includes(u.hostname) || dbName !== 'dhanlakshmi_live_local') {
    throw new Error(`Safety abort: expected localhost/dhanlakshmi_live_local, got ${u.hostname}/${dbName}`);
  }

  const pool = mysql.createPool({ uri: dbUrl, connectionLimit: 4 });
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [prizes]: any = await conn.query(
      'SELECT id, name, total_quantity, drawn_quantity FROM prizes ORDER BY id FOR UPDATE'
    );
    const [zpiRows]: any = await conn.query(
      'SELECT id, zsm_id, prize_id, allocated_quantity, drawn_quantity FROM zsm_prize_inventory FOR UPDATE'
    );
    const [rules]: any = await conn.query('SELECT zsm_id, tier_level, min_coupons, max_coupons, gift_breakdown FROM zsm_draw_rules');

    const prizeMap = new Map<number, { name: string; total: number; drawn: number }>(
      prizes.map((p: any) => [Number(p.id), { name: String(p.name), total: Number(p.total_quantity), drawn: Number(p.drawn_quantity) }])
    );
    const curInv = new Map<string, { id: number; alloc: number; drawn: number }>();
    for (const r of zpiRows) {
      curInv.set(`${r.zsm_id}:${r.prize_id}`, {
        id: Number(r.id),
        alloc: Number(r.allocated_quantity),
        drawn: Number(r.drawn_quantity),
      });
    }

    // 1. Compute PDF-approved requirements per ZSM from real live locations + hierarchy
    const pdfNeed: Record<number, Record<number, number>> = { 472: {}, 589: {} };
    for (const zsmId of [472, 589] as const) {
      const elig = await getBsmLocationEligibility(conn, zsmId);
      const bsmRules = rules.filter((r: any) => Number(r.zsm_id) === zsmId && r.tier_level === 'BSM');
      for (const loc of elig) {
        const tierRule = bsmRules.find(
          (r: any) => loc.customer_assigned_coupons >= r.min_coupons && (r.max_coupons === null || loc.customer_assigned_coupons <= r.max_coupons)
        );
        if (!tierRule) continue;
        const pdfTier = PDF_BSM_TIERS[Number(tierRule.min_coupons)];
        for (const [pidStr, qty] of Object.entries(pdfTier)) {
          if (qty <= 0) continue;
          const pid = Number(pidStr);
          pdfNeed[zsmId][pid] = (pdfNeed[zsmId][pid] || 0) + qty;
        }
      }
      const [[asmCnt]]: any = await conn.query("SELECT COUNT(*) AS cnt FROM hierarchy_users WHERE role='ASM' AND path LIKE ?", [`%/${zsmId}/%`]);
      const [[rsmCnt]]: any = await conn.query("SELECT COUNT(*) AS cnt FROM hierarchy_users WHERE role='RSM' AND path LIKE ?", [`%/${zsmId}/%`]);
      pdfNeed[zsmId][70] = (pdfNeed[zsmId][70] || 0) + Number(asmCnt.cnt);
      pdfNeed[zsmId][44] = (pdfNeed[zsmId][44] || 0) + Number(rsmCnt.cnt);
      for (const [pidStr, qty] of Object.entries(PDF_DIAMOND_117)) {
        const pid = Number(pidStr);
        pdfNeed[zsmId][pid] = (pdfNeed[zsmId][pid] || 0) + qty;
      }
    }

    // 2. Compute safe target allocations without exceeding global stock:
    // Allocate ZSM 472 (matching PDF Alto=6, Activa=16) first, then remaining unallocated global stock to ZSM 589.
    const updates: Array<{
      zsm_id: number;
      prize_id: number;
      prize_name: string;
      pdf_approved: number;
      current_allocated: number;
      already_drawn: number;
      target_allocated: number;
      delta: number;
      shortage_vs_pdf: number;
      action: 'SKIP_OK' | 'INSERT' | 'UPDATE' | 'SHORTFALL_0';
    }> = [];

    for (const [pid, pInfo] of prizeMap.entries()) {
      const n472 = pdfNeed[472][pid] || 0;
      const n589 = pdfNeed[589][pid] || 0;
      const cur472 = curInv.get(`472:${pid}`) || { id: 0, alloc: 0, drawn: 0 };
      const cur589 = curInv.get(`589:${pid}`) || { id: 0, alloc: 0, drawn: 0 };
      if (n472 === 0 && n589 === 0 && cur472.alloc === 0 && cur589.alloc === 0) continue;

      const t472 = Math.max(cur472.drawn, Math.min(n472, pInfo.total - cur589.drawn));
      const remFor589 = Math.max(0, pInfo.total - t472);
      const t589 = Math.max(cur589.drawn, Math.min(n589, remFor589));

      if (t472 + t589 > pInfo.total) {
        throw new Error(`Global invariant breach on prize ${pid} (${pInfo.name}): ${t472} + ${t589} > ${pInfo.total}`);
      }

      for (const [zId, needQty, cur, target] of [
        [472, n472, cur472, t472],
        [589, n589, cur589, t589],
      ] as const) {
        let action: 'SKIP_OK' | 'INSERT' | 'UPDATE' | 'SHORTFALL_0' = 'SKIP_OK';
        if (cur.id === 0) {
          action = target > 0 ? 'INSERT' : 'SHORTFALL_0';
        } else if (cur.alloc !== target) {
          action = 'UPDATE';
        }
        updates.push({
          zsm_id: zId,
          prize_id: pid,
          prize_name: pInfo.name,
          pdf_approved: needQty,
          current_allocated: cur.alloc,
          already_drawn: cur.drawn,
          target_allocated: target,
          delta: target - cur.alloc,
          shortage_vs_pdf: Math.max(0, needQty - target),
          action,
        });

        if (apply && (action === 'INSERT' || action === 'UPDATE')) {
          await conn.query(
            `INSERT INTO zsm_prize_inventory (zsm_id, prize_id, allocated_quantity, drawn_quantity)
             VALUES (?, ?, ?, 0)
             ON DUPLICATE KEY UPDATE allocated_quantity = GREATEST(drawn_quantity, VALUES(allocated_quantity))`,
            [zId, pid, target]
          );
        }
      }
    }

    if (apply) {
      // Final inside-tx invariant check: SUM(allocated_quantity) <= prizes.total_quantity for all prizes
      const [postCheck]: any = await conn.query(`
        SELECT p.id, p.name, p.total_quantity, COALESCE(SUM(zpi.allocated_quantity), 0) AS total_allocated
          FROM prizes p
          LEFT JOIN zsm_prize_inventory zpi ON zpi.prize_id = p.id
         GROUP BY p.id, p.name, p.total_quantity
        HAVING total_allocated > p.total_quantity
      `);
      if (postCheck.length > 0) {
        throw new Error(`Global over-allocation detected: ${JSON.stringify(postCheck)}`);
      }
      await conn.commit();
    } else {
      await conn.rollback();
    }

    console.log(`Database: ${dbName}   Mode: ${apply ? 'APPLIED (COMMITTED)' : 'DRY RUN (ROLLED BACK)'}\n`);
    for (const zId of [472, 589]) {
      console.log(`--- ZSM ${zId} ---`);
      console.table(
        updates
          .filter((u) => u.zsm_id === zId)
          .map(({ zsm_id, ...rest }) => rest)
      );
    }
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
