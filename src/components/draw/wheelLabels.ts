/**
 * Wheel label layout (visual only: which segment wins and where the wheel stops do not depend on it).
 *
 * Wheel SVG units: viewBox 500 x 500, centre 250, slice radius 226. Every label runs along its slice's
 * centre line, reading from the hub outward (same direction on every slice), and ends just inside the
 * rim. The font size is the largest that keeps the text between the hub and the rim and inside the
 * slice width; the loan number is the main line, the customer name a smaller second line that is
 * shortened with "…" or left out when it does not fit.
 */

/** Most segments drawn on the wheel; with more, a readable subset that always includes the winner is shown. */
export const WHEEL_MAX_VISIBLE_SEGMENTS = 16;

/** Gap kept free inside the rim, in wheel units. */
export const WHEEL_RIM_GAP = 12;
/** Gap kept free outside the centre hub, in wheel units. */
export const WHEEL_HUB_GAP = 8;

// Conservative average advance per character, as a share of the font size (bold caps/digits incl.
// letter-spacing; mixed-case name). Overestimating keeps text off the hub and the rim.
const LOAN_CHAR_EM = 0.72;
const NAME_CHAR_EM = 0.6;
/** Visible text height (cap height + a little) as a share of the font size. */
const LINE_EM = 0.8;
const LINE_GAP_EM = 0.22;
const MAX_FONT = 34;
const MIN_FONT = 6;
/** The name is left out when it would render smaller than this many screen pixels. */
const MIN_NAME_PX = 10;

export interface WheelLabelFit {
  /** Loan-number font size, wheel units. */
  fontSize: number;
  /** Name font size, wheel units (0 when the name is hidden). */
  nameFontSize: number;
  /** Name text to draw (possibly shortened), '' when hidden. */
  name: string;
  /** Centre-line offsets (wheel units) of the two lines across the slice. */
  loanY: number;
  nameY: number;
}

export function fitWheelLabel(params: {
  label: string;
  name?: string | null;
  sliceDeg: number;
  /** Radius where labels may start (hub edge + gap), wheel units. */
  rInner: number;
  /** Radius where labels must end (rim - gap), wheel units. */
  rOuter: number;
  /** Screen pixels per wheel unit (wheel size / 500). */
  pxPerUnit: number;
}): WheelLabelFit {
  const label = String(params.label || '');
  const rawName = String(params.name || '').trim();
  const L = Math.max(0, params.rOuter - params.rInner);
  const half = (Math.min(params.sliceDeg, 120) / 2) * (Math.PI / 180);
  const tanHalf = Math.tan(half);
  const n = Math.max(1, label.length);
  /** Usable slice width at radius r (with a small margin from the slice edges). */
  const widthAt = (r: number) => 2 * r * tanHalf * 0.9;

  // 1. Largest loan-number font on its own
  let f0 = MIN_FONT;
  for (let f = MAX_FONT; f >= MIN_FONT; f -= 0.5) {
    const len = LOAN_CHAR_EM * n * f;
    if (len > L) continue;
    const rStart = params.rOuter - len;
    if (widthAt(rStart) < LINE_EM * f) continue;
    f0 = f;
    break;
  }

  // 2. Room for the name as a second line? (allow the loan line to shrink up to 20% for it)
  if (rawName) {
    for (let f = f0; f >= f0 * 0.8; f -= 0.5) {
      const fn = Math.round(f * 0.62 * 2) / 2;
      if (fn * params.pxPerUnit < MIN_NAME_PX) break;
      const lenLoan = LOAN_CHAR_EM * n * f;
      // the name is never longer than the loan line, so both start at the same radius
      const maxNameChars = Math.floor(lenLoan / (NAME_CHAR_EM * fn));
      if (maxNameChars < 4) continue;
      const rStart = params.rOuter - lenLoan;
      const blockH = LINE_EM * f + LINE_GAP_EM * f + LINE_EM * fn;
      if (widthAt(rStart) < blockH) continue;
      const name = rawName.length > maxNameChars ? rawName.slice(0, Math.max(1, maxNameChars - 1)).trimEnd() + '…' : rawName;
      return {
        fontSize: f,
        nameFontSize: fn,
        name,
        loanY: -blockH / 2 + (LINE_EM * f) / 2,
        nameY: blockH / 2 - (LINE_EM * fn) / 2,
      };
    }
  }
  return { fontSize: f0, nameFontSize: 0, name: '', loanY: 0, nameY: 0 };
}

/**
 * At most `max` segments, always including the winner, spread evenly over the full list.
 * Returns the visible segments and the winner's index among them.
 */
export function pickVisibleSegments<T>(all: T[], winningIndex: number, max = WHEEL_MAX_VISIBLE_SEGMENTS): { segments: T[]; winningIndex: number } {
  const n = all.length;
  const w = Math.max(0, Math.min(Number.isFinite(winningIndex) ? winningIndex : 0, n - 1));
  if (n <= max) return { segments: all, winningIndex: w };
  const picked = new Set<number>();
  for (let i = 0; i < max; i++) picked.add(Math.floor((i * n) / max));
  if (!picked.has(w)) {
    // replace the picked index nearest to the winner
    let nearest = -1;
    for (const p of picked) if (nearest < 0 || Math.abs(p - w) < Math.abs(nearest - w)) nearest = p;
    picked.delete(nearest);
    picked.add(w);
  }
  const order = [...picked].sort((a, b) => a - b);
  return { segments: order.map((i) => all[i]), winningIndex: order.indexOf(w) };
}
