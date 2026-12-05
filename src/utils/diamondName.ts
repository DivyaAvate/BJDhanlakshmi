/**
 * Display name of a Diamond (ZSM) everywhere a Diamond draw is shown: its own name plus the
 * person's full name, e.g. "Diamond — Sandip Karale", "Diamond1 — Praveen Mishra"
 * (hierarchy_users.name / full_name). The numeric id is never part of the visible name.
 */

/** "sandip karale" -> "Sandip Karale" (first letter of each word; the rest is kept as stored). */
export function titleCaseName(value: unknown): string {
  return String(value ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function diamondDisplayName(name: unknown, fullName: unknown): string {
  const n = String(name ?? '').trim() || 'Diamond';
  const f = titleCaseName(fullName);
  return f && f.toLowerCase() !== n.toLowerCase() ? `${n} — ${f}` : n;
}
