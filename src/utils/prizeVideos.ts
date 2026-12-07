/**
 * Prize videos for the winners display (operator screen, live screen, every synced device).
 *
 * THE ONE PLACE TO CONFIGURE THEM: add / change an entry below. A prize matches an entry by its id
 * first (`prizeIds`: the prizes table ids, shared by both Diamonds), then, as a backup, when its name
 * contains one of `names` (case-insensitive, e.g. "Mahindra THAR 4x4"). Files live in
 * public/assets/videos/ (served at /assets/videos/...).
 */
export interface PrizeVideoEntry {
  label: string;
  src: string;
  names: string[];
  prizeIds?: number[];
  /** Label of the single-winner reveal (default "WINNER — <LABEL>"). */
  revealLabel?: string;
}

export const PRIZE_VIDEOS: PrizeVideoEntry[] = [
  { label: 'Thar', src: '/assets/videos/thar.mp4', names: ['thar'], prizeIds: [42], revealLabel: 'GRAND PRIZE WINNER' },
  { label: 'Alto', src: '/assets/videos/alto.mp4', names: ['alto'], prizeIds: [44] },
  { label: 'Honda Activa', src: '/assets/videos/activa.mp4', names: ['activa'], prizeIds: [70] },
];

/** Video URL for a prize (by prize id, then by name), or null when the prize has no video. */
export function prizeVideoFor(prizeName?: unknown, prizeId?: unknown): string | null {
  const id = Number(prizeId);
  if (Number.isFinite(id) && id > 0) {
    for (const v of PRIZE_VIDEOS) if (v.prizeIds?.includes(id)) return v.src;
  }
  const name = String(prizeName ?? '').toLowerCase();
  if (name.trim()) {
    for (const v of PRIZE_VIDEOS) {
      if (v.names.some((n) => name.includes(n.toLowerCase()))) return v.src;
    }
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

/** The config entry whose video a prize uses, or null. */
export function prizeVideoEntryFor(prizeName?: unknown, prizeId?: unknown): PrizeVideoEntry | null {
  const src = prizeVideoFor(prizeName, prizeId);
  return src ? PRIZE_VIDEOS.find((v) => v.src === src) || null : null;
}

/** "GRAND PRIZE WINNER" (Thar), "WINNER — HONDA ACTIVA", "WINNER — ALTO". */
export function prizeRevealLabel(prizeName?: unknown, prizeId?: unknown): string {
  const e = prizeVideoEntryFor(prizeName, prizeId);
  if (e?.revealLabel) return e.revealLabel;
  const name = e?.label || String(prizeName || '').trim();
  return name ? `WINNER — ${name.toUpperCase()}` : 'WINNER';
}

/** "Diamond — Sandip Karale: Thar (grand prize)" -> "Diamond — Sandip Karale" (the part before ':'). */
export function revealScopeText(scopeName?: unknown): string {
  return String(scopeName || '').split(':')[0].trim();
}

/** The winner's own hierarchy for the reveal header: "Platinum: … · Gold: … · Silver: …" (server adds reveal_*_name). */
export function revealHierarchyText(w?: {
  reveal_platinum_name?: unknown; reveal_gold_name?: unknown; reveal_silver_name?: unknown;
} | null): string {
  if (!w) return '';
  return ([['Platinum', w.reveal_platinum_name], ['Gold', w.reveal_gold_name], ['Silver', w.reveal_silver_name]] as const)
    .map(([label, name]) => [label, String(name ?? '').trim()])
    .filter(([, name]) => name)
    .map(([label, name]) => `${label}: ${name}`)
    .join(' · ');
}
