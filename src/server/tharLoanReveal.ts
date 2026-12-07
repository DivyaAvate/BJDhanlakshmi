/**
 * Thar draw only: the spin screen's slider shows FULL loan numbers (operator, live screen, synced devices).
 *
 * Wheel segments are always built / relayed with masked loan numbers (maskWheelSegments). For a batch
 * that IS the Diamond Thar sub-draw (draw_batches: draw_level = 'ZSM' AND sub_draw = 'THAR', read from
 * the database, never from the client), revealTharLoans() puts the full loan number back into each
 * segment, looked up by the segment's coupon id (the same loan key as the draw pool:
 * customer_coupons.loan_number, else customers.loan_number; the batch's winner row first). A value is
 * only replaced when the full number masks to exactly what the segment showed. Every other batch is
 * left untouched, so no other draw ever carries a full loan number in its wheel.
 *
 * The slider (LoanNumberSlotMachine) shows full numbers only when every candidate it receives is
 * unmasked, i.e. only for these segments.
 */
import { maskLoanNumber } from '../utils/maskLoanNumber';

export const THAR_SUB_DRAW = 'THAR';

export const isTharDraw = (drawLevel: unknown, subDraw: unknown): boolean =>
  String(drawLevel || '').toUpperCase() === 'ZSM' && String(subDraw || '').trim().toUpperCase() === THAR_SUB_DRAW;

const tharCache = new Map<string, boolean>();

/** True when the batch is the Diamond Thar sub-draw (cached: a batch's level / sub-draw never change). */
export async function isTharBatch(pool: any, batchId: unknown): Promise<boolean> {
  const id = String(batchId || '').trim();
  if (!id) return false;
  const hit = tharCache.get(id);
  if (hit !== undefined) return hit;
  try {
    const [rows]: any = await pool.query('SELECT draw_level, sub_draw FROM draw_batches WHERE batch_id = ? LIMIT 1', [id]);
    if (!rows?.[0]) return false; // unknown batch: not cached (it may be created a moment later)
    const thar = isTharDraw(rows[0].draw_level, rows[0].sub_draw);
    tharCache.set(id, thar);
    return thar;
  } catch {
    return false; // no sub_draw column (old schema) -> no Thar sub-draw
  }
}

type Segment = { couponId?: unknown; loanNumber?: unknown; [k: string]: any };

function segmentArrays(target: any): Segment[][] {
  if (Array.isArray(target)) return [target];
  if (!target || typeof target !== 'object') return [];
  return [target.wheel_segments, target.wheelSegments, target.segments].filter(Array.isArray);
}

/**
 * Thar batch: fills the full loan numbers into the given segment arrays / payload objects (their
 * wheel_segments / wheelSegments / segments), in place. Returns true when the batch is the Thar draw.
 * Any other batch: nothing changes. Never throws.
 */
export async function revealTharLoans(pool: any, batchId: unknown, ...targets: any[]): Promise<boolean> {
  try {
    if (!(await isTharBatch(pool, batchId))) return false;
    const arrays = targets.flatMap(segmentArrays);
    const coupons = [...new Set(arrays.flat().map((s) => String(s?.couponId || '').trim()).filter(Boolean))];
    if (!coupons.length) return true;
    const ph = coupons.map(() => '?').join(',');
    const [rows]: any = await pool.query(
      `SELECT cc.coupon_id,
              UPPER(COALESCE(NULLIF(TRIM(w.loan_number), ''), NULLIF(TRIM(cc.loan_number), ''), NULLIF(TRIM(c.loan_number), ''))) AS loan
         FROM customer_coupons cc
         LEFT JOIN customers c ON c.id = cc.customer_id
         LEFT JOIN winners w ON w.coupon_id = cc.coupon_id AND w.batch_id = ?
        WHERE cc.coupon_id IN (${ph})`,
      [String(batchId), ...coupons]
    );
    const full = new Map<string, string>();
    for (const r of rows || []) if (r.loan) full.set(String(r.coupon_id), String(r.loan));
    for (const arr of arrays) {
      for (const seg of arr) {
        if (!seg || typeof seg !== 'object') continue;
        const loan = full.get(String(seg.couponId || '').trim());
        if (!loan || !seg.loanNumber) continue;
        // Only the same loan: its masked form must be what the segment showed
        if (maskLoanNumber(loan) === maskLoanNumber(seg.loanNumber)) seg.loanNumber = loan;
      }
    }
    return true;
  } catch (err: any) {
    console.error('[thar loans] lookup failed:', err?.message || err);
    return false;
  }
}
