/**
 * Diamond (ZSM level) sub-draws.
 *
 * A Diamond draw can be split into several draws by CONFIGURATION: a gift in the ZSM rule's
 * gift_breakdown that carries `"separate_draw": "<KEY>"` (e.g. the Thar: "THAR") is drawn in its
 * own draw with its own spin and winners screen. Every other gift stays in the MAIN draw.
 *
 *   - Diamond order is ALWAYS on (independent of DRAW_ENFORCE_LEVEL_ORDER): first the MAIN
 *     (116-prize) draws of every active Diamond, in any order between them; a separate draw (the
 *     Thar) of ANY Diamond unlocks only when ALL Diamonds' MAIN draws are completed. Reverting a MAIN
 *     draw locks the separate draws that have not been drawn yet again (computed from the batches).
 *   - draw_batches.sub_draw ('MAIN' default) identifies the draw of a batch. Without that column
 *     (migration 20261204_001 not applied) or without any marker, everything behaves exactly as
 *     before: one Diamond draw with every gift.
 *   - Silver/Gold/Platinum (BSM/ASM/RSM) are always 'MAIN'.
 */
import type { Pool, PoolConnection } from 'mysql2/promise';
import { levelLabel } from '../utils/levelLabels';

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

/**
 * Display name of one Diamond draw, e.g. "Diamond — Sandip Karale: 116 prizes" /
 * "Diamond — Sandip Karale: Thar (grand prize)". `diamondName` = diamondDisplayName() of the Diamond.
 */
export function subDrawScopeName(diamondName: string, plan: SubDrawPlan): string {
  const head = String(diamondName || '').trim() || levelLabel('ZSM');
  if (plan.key === MAIN_SUB_DRAW) return `${head}: ${plan.total} prize${plan.total === 1 ? '' : 's'}`;
  const names = Array.from(new Set(plan.gifts.map((g) => String(g.name || 'Prize'))));
  if (plan.total === 1) return `${head}: ${names[0]} (grand prize)`;
  return `${head}: ${names.join(' + ')} (${plan.total} prizes)`;
}

/**
 * Visible name of a stored Diamond batch. Batches keep the scope name they were created with; older
 * ones read "Diamond #472: 116 prizes" or "Diamond (Sandip karale)". Shown with the Diamond's name
 * instead, keeping the sub-draw part ("…: 116 prizes"). New batches already carry the new name.
 */
export function diamondBatchDisplayName(stored: unknown, diamondName: string): string {
  const s = String(stored ?? '').trim();
  const name = String(diamondName || '').trim();
  if (!name) return s;
  if (!s) return name;
  if (s.startsWith(name)) return s;
  const colon = s.indexOf(':');
  const head = colon >= 0 ? s.slice(0, colon) : s;
  if (/#\s*\d+/.test(head) || /\(.*\)/.test(head)) return colon >= 0 ? `${name}${s.slice(colon)}` : name;
  return s;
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

/** Campaign-wide progress of the Diamond MAIN (116-prize) draws: completed / Diamonds that have one. */
export interface DiamondMainProgress {
  done: number;
  total: number;
}

/** "THAR" -> "Thar" */
const subDrawLabel = (key: string) => key.charAt(0).toUpperCase() + key.slice(1).toLowerCase();

/**
 * Lock reason of a separate Diamond draw (the Thar): locked until EVERY Diamond's MAIN draw is
 * completed. Always on (no DRAW_ENFORCE_LEVEL_ORDER). Null for MAIN draws and once all are done.
 * e.g. "Thar draws open after both Diamond 116-prize draws are complete (1/2)".
 */
export function separateDrawLockReason(
  plan: SubDrawPlan,
  plans: SubDrawPlan[],
  progress: DiamondMainProgress
): string | null {
  if (plan.key === MAIN_SUB_DRAW) return null;
  if (progress.total <= 0 || progress.done >= progress.total) return null;
  const main = plans.find((p) => p.key === MAIN_SUB_DRAW);
  const prizes = main ? `${main.total}-prize ` : '';
  const which =
    progress.total === 1
      ? `the ${levelLabel('ZSM')} ${prizes}draw is`
      : `${progress.total === 2 ? 'both' : `all ${progress.total}`} ${levelLabel('ZSM')} ${prizes}draws are`;
  return `${subDrawLabel(plan.key)} draws open after ${which} complete (${progress.done}/${progress.total})`;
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
