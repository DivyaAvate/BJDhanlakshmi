/**
 * DRAW_ENFORCE_LEVEL_ORDER (default false).
 *
 *  - false (default, business decision): no level order. Silver, Gold, Platinum and Diamond can each
 *    be drawn at any time, in any order; a Diamond's 116-prize draw and its Thar draw are independent
 *    (either can go first).
 *  - true: the campaign-wide order Silver -> Gold -> Platinum -> Diamond across every active Diamond
 *    (and the Thar only after the 116-prize draw), exactly as before.
 *
 * Every other safeguard is independent of this flag (one draw at a time, one win per customer across
 * all levels, each scope once unless reverted, own Diamond stock, allocation check, proofs, revert).
 * Read on every call so tests can switch it per process.
 */
export function isLevelOrderEnforced(): boolean {
  return String(process.env.DRAW_ENFORCE_LEVEL_ORDER || '').trim().toLowerCase() === 'true';
}
