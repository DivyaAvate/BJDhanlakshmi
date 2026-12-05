/**
 * Diamond (ZSM level) sub-draws.
 *
 * A Diamond draw can be split into several draws by CONFIGURATION: a gift in the ZSM rule's
 * gift_breakdown that carries `"separate_draw": "<KEY>"` (e.g. the Thar: "THAR") is drawn in its
 * own draw with its own spin and winners screen. Every other gift stays in the MAIN draw.
 *
 *   - With DRAW_ENFORCE_LEVEL_ORDER=true the MAIN draw runs first and a separate draw unlocks only
 *     after the MAIN draw of the same Diamond is COMPLETED. With the flag false (default) the draws
 *     are independent: either can go first (one-win rule: earlier winners are excluded either way).
 *   - draw_batches.sub_draw ('MAIN' default) identifies the draw of a batch. Without that column
 *     (migration 20261204_001 not applied) or without any marker, everything behaves exactly as
 *     before: one Diamond draw with every gift.
 *   - Silver/Gold/Platinum (BSM/ASM/RSM) are always 'MAIN'.
 */
import type { Pool, PoolConnection } from 'mysql2/promise';
import { levelLabel } from '../utils/levelLabels';
import { isLevelOrderEnforced } from './drawLevelOrder';

export const MAIN_SUB_DRAW = 'MAIN';

export interface SubDrawGift {
  prize_id: number;
  name: string;
  quantity: number;
  tier: number;
  separate_draw?: string | null;
}

export interface SubDrawPlan {
  /** 'MAIN' or the separate_draw marker (upper case) */
  key: string;
  gifts: SubDrawGift[];
  /** number of winners of this draw */
  total: number;
}

/** 'MAIN' for every non-Diamond level; for Diamond the upper-cased key, or 'MAIN' when empty/invalid. */
export function normalizeSubDraw(drawLevel: string, raw: unknown): string {
  if (String(drawLevel || '').toUpperCase() !== 'ZSM') return MAIN_SUB_DRAW;
  const s = String(raw ?? '').trim().toUpperCase();
  return /^[A-Z0-9_]{1,20}$/.test(s) ? s : MAIN_SUB_DRAW;
}

/** The marker of one gift ('' when the gift belongs to the MAIN draw). */
export function giftSubDrawKey(g: any): string {
  const raw = g?.separate_draw;
  if (raw === undefined || raw === null || raw === false || raw === '') return '';
  const s = String(raw === true ? 'SEPARATE' : raw).trim().toUpperCase();
  return s && s !== MAIN_SUB_DRAW && /^[A-Z0-9_]{1,20}$/.test(s) ? s : '';
}

/**
 * Splits a ZSM gift breakdown into its draws: MAIN first (every unmarked gift), then each marker in
 * the order it first appears. A breakdown without markers gives a single MAIN plan (= no split).
 */
export function splitZsmBreakdown(breakdown: any[] | null | undefined): SubDrawPlan[] {
  const plans = new Map<string, SubDrawPlan>();
  plans.set(MAIN_SUB_DRAW, { key: MAIN_SUB_DRAW, gifts: [], total: 0 });
  for (const g of Array.isArray(breakdown) ? breakdown : []) {
    const key = giftSubDrawKey(g) || MAIN_SUB_DRAW;
    if (!plans.has(key)) plans.set(key, { key, gifts: [], total: 0 });
    const plan = plans.get(key)!;
    plan.gifts.push(g);
    plan.total += Number(g?.quantity || 0);
  }
  const list = Array.from(plans.values());
  // MAIN without gifts (everything marked) is dropped; the rest still run in marker order
  return list.filter((p) => p.key !== MAIN_SUB_DRAW || p.gifts.length > 0 || list.length === 1);
}

/** True when the breakdown is split into more than one draw. */
export const isSplitBreakdown = (breakdown: any[] | null | undefined): boolean =>
  splitZsmBreakdown(breakdown).length > 1;

/** Display name of one Diamond draw, e.g. "Diamond #472: 116 prizes" / "Diamond #472: Thar (grand prize)". */
export function subDrawScopeName(zsmId: number, plan: SubDrawPlan): string {
  const head = `${levelLabel('ZSM')} #${zsmId}`;
  if (plan.key === MAIN_SUB_DRAW) return `${head}: ${plan.total} prize${plan.total === 1 ? '' : 's'}`;
  const names = Array.from(new Set(plan.gifts.map((g) => String(g.name || 'Prize'))));
  if (plan.total === 1) return `${head}: ${names[0]} (grand prize)`;
  return `${head}: ${names.join(' + ')} (${plan.total} prizes)`;
}

// ---------------------------------------------------------------- draw_batches.sub_draw column

let columnCache: { value: boolean; at: number } | null = null;
const NEGATIVE_TTL_MS = 30_000;

/**
 * Whether draw_batches.sub_draw exists (migration 20261204_001). A positive answer is cached for the
 * process lifetime, a negative one for 30 s (so applying the migration needs no restart).
 */
export async function hasSubDrawColumn(db: Pool | PoolConnection): Promise<boolean> {
  if (columnCache && (columnCache.value || Date.now() - columnCache.at < NEGATIVE_TTL_MS)) return columnCache.value;
  try {
    const [[row]]: any = await db.query(
      `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_batches' AND COLUMN_NAME = 'sub_draw'`
    );
    columnCache = { value: Number(row?.n || 0) > 0, at: Date.now() };
  } catch {
    columnCache = { value: false, at: Date.now() };
  }
  return columnCache.value;
}

/** Tests only. */
export function resetSubDrawColumnCache(): void {
  columnCache = null;
}

/** `AND sub_draw = ?` for Diamond lookups when the column exists, else nothing. */
export function subDrawWhere(
  enabled: boolean,
  drawLevel: string,
  subDraw: string,
  alias = ''
): { sql: string; params: any[] } {
  if (!enabled || String(drawLevel).toUpperCase() !== 'ZSM') return { sql: '', params: [] };
  return { sql: ` AND ${alias}sub_draw = ?`, params: [normalizeSubDraw('ZSM', subDraw)] };
}

// ---------------------------------------------------------------- per-draw batch state

export interface SubDrawState {
  key: string;
  active: any | null;
  completed: any | null;
  /** completed through a legacy single Diamond batch that already contained this draw's gifts */
  legacy: boolean;
}

const isDone = (b: any): boolean =>
  Boolean(
    b &&
      String(b.status || '').toUpperCase() === 'COMPLETED' &&
      Number(b.total_winners_count || 0) > 0 &&
      Number(b.revealed_winners_count || 0) >= Number(b.total_winners_count || 0)
  );

/**
 * Latest IN_PROGRESS / COMPLETED batch per draw. `batches` are one Diamond's ZSM batches, newest first
 * (rows without sub_draw count as MAIN). Legacy: a MAIN batch planned with more winners than the MAIN
 * draw now has (the old single 117-prize draw) already covers the separate draws too.
 */
export function resolveSubDrawStates(plans: SubDrawPlan[], batches: any[]): Map<string, SubDrawState> {
  const out = new Map<string, SubDrawState>();
  for (const p of plans) out.set(p.key, { key: p.key, active: null, completed: null, legacy: false });
  for (const b of batches || []) {
    const key = normalizeSubDraw('ZSM', b?.sub_draw);
    const st = out.get(key);
    if (!st) continue;
    const status = String(b.status || '').toUpperCase();
    if (status === 'IN_PROGRESS' && !st.active) st.active = b;
    else if (status === 'COMPLETED' && !st.completed) st.completed = b;
  }
  const main = out.get(MAIN_SUB_DRAW);
  const mainPlan = plans.find((p) => p.key === MAIN_SUB_DRAW);
  if (main && mainPlan && plans.length > 1) {
    const legacyCovers = (b: any) => b && Number(b.total_winners_count || 0) > mainPlan.total;
    for (const p of plans) {
      if (p.key === MAIN_SUB_DRAW) continue;
      const st = out.get(p.key)!;
      if (!st.completed && !st.active) {
        if (main.completed && legacyCovers(main.completed)) {
          st.completed = main.completed;
          st.legacy = true;
        } else if (main.active && legacyCovers(main.active)) {
          st.active = main.active;
          st.legacy = true;
        }
      }
    }
  }
  return out;
}

/** True when the MAIN draw of this Diamond is fully completed. */
export function isMainDrawDone(states: Map<string, SubDrawState>): boolean {
  const main = states.get(MAIN_SUB_DRAW);
  return Boolean(main && !main.active && isDone(main.completed));
}

/** Lock reason of a separate draw while its MAIN draw is not completed (null when unlocked or MAIN). */
export function separateDrawLockReason(
  zsmId: number,
  plan: SubDrawPlan,
  plans: SubDrawPlan[],
  states: Map<string, SubDrawState>
): string | null {
  if (plan.key === MAIN_SUB_DRAW) return null;
  // DRAW_ENFORCE_LEVEL_ORDER=false (default): the 116-prize draw and the Thar draw are independent
  if (!isLevelOrderEnforced()) return null;
  if (isMainDrawDone(states)) return null;
  const main = plans.find((p) => p.key === MAIN_SUB_DRAW);
  const name = subDrawScopeName(zsmId, plan).replace(/^.*?:\s*/, '');
  return `${name} is locked: complete the ${main ? `${main.total}-prize ` : ''}draw of ${levelLabel('ZSM')} #${zsmId} first.`;
}

/** One Diamond's ZSM batches (IN_PROGRESS/COMPLETED, newest first) with their sub_draw. */
export async function loadZsmBatchesWithSubDraw(db: Pool | PoolConnection, zsmId: number): Promise<any[]> {
  const col = await hasSubDrawColumn(db);
  const [rows]: any = await db.query(
    `SELECT batch_id, scope_id, ${col ? 'sub_draw' : `'MAIN' AS sub_draw`}, total_winners_count, revealed_winners_count,
            status, created_at, completed_at
       FROM draw_batches
      WHERE zsm_id = ? AND draw_level = 'ZSM' AND status IN ('IN_PROGRESS', 'COMPLETED')
      ORDER BY created_at DESC`,
    [zsmId]
  );
  return rows || [];
}
