/**
 * Title of the live screen's "Featured Grand Prize" panel: the prize itself. The scope (location) name is
 * shown once, in the header, never repeated here.
 */
export function livePrizeTitle(...candidates: Array<string | null | undefined>): string {
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return c.trim();
  }
  return 'Grand Lucky Draw';
}
