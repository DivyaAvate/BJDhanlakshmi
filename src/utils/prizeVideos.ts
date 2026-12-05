/**
 * Prize videos for the winners display (operator screen, live screen, every synced device).
 *
 * THE ONE PLACE TO CONFIGURE THEM: add / change an entry below. A prize matches an entry when its
 * name contains one of `names` as a whole word (case-insensitive), or, as a fallback, when its id is
 * one of `prizeIds`. Files live in public/assets/videos/ (served at /assets/videos/...).
 */
export interface PrizeVideoEntry {
  label: string;
  src: string;
  names: string[];
  prizeIds?: number[];
}

export const PRIZE_VIDEOS: PrizeVideoEntry[] = [
  { label: 'Thar', src: '/assets/videos/thar.mp4', names: ['thar'], prizeIds: [42] },
  { label: 'Alto', src: '/assets/videos/alto.mp4', names: ['alto'], prizeIds: [44] },
  { label: 'Honda Activa', src: '/assets/videos/activa.mp4', names: ['activa'], prizeIds: [70] },
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Video URL for a prize (by name, then id), or null when the prize has no video. */
export function prizeVideoFor(prizeName?: unknown, prizeId?: unknown): string | null {
  const name = String(prizeName ?? '').toLowerCase();
  if (name.trim()) {
    for (const v of PRIZE_VIDEOS) {
      if (v.names.some((n) => new RegExp(`(^|[^a-z0-9])${escapeRe(n.toLowerCase())}([^a-z0-9]|$)`).test(name))) return v.src;
    }
  }
  const id = Number(prizeId);
  if (Number.isFinite(id) && id > 0) {
    for (const v of PRIZE_VIDEOS) if (v.prizeIds?.includes(id)) return v.src;
  }
  return null;
}

/** The first winner (in display order) whose prize has a video, with its video URL. */
export function firstVideoWinner<T extends { prize_name?: unknown; prize_id?: unknown }>(
  winners: T[] | null | undefined
): { winner: T; src: string } | null {
  for (const w of winners || []) {
    const src = prizeVideoFor(w?.prize_name, w?.prize_id);
    if (src) return { winner: w, src };
  }
  return null;
}
