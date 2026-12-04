export type LevelCode = 'BSM' | 'ASM' | 'RSM' | 'ZSM';
export type LabelStyle = 'title' | 'upper' | 'lower';

export const LEVEL_LABELS: Record<LevelCode, string> = {
  BSM: 'Silver',
  ASM: 'Gold',
  RSM: 'Platinum',
  ZSM: 'Diamond',
};

const LEVEL_SET = new Set<string>(['BSM', 'ASM', 'RSM', 'ZSM']);

function applyStyle(value: string, style: LabelStyle = 'title'): string {
  if (style === 'upper') return value.toUpperCase();
  if (style === 'lower') return value.toLowerCase();
  return value;
}

/**
 * Normalize an internal hierarchy/draw level code (`BSM` | `ASM` | `RSM` | `ZSM`,
 * or plural/lowercased variants) to its user-facing tier label
 * (`Silver` | `Gold` | `Platinum` | `Diamond`).
 */
export function levelLabel(level?: string | null, style: LabelStyle = 'title'): string {
  const raw = (level || 'BSM').trim();
  const upper = raw.toUpperCase();
  if (upper in LEVEL_LABELS) {
    return applyStyle(LEVEL_LABELS[upper as LevelCode], style);
  }
  if (upper.endsWith('S') && upper.slice(0, -1) in LEVEL_LABELS) {
    const base = LEVEL_LABELS[upper.slice(0, -1) as LevelCode];
    return applyStyle(`${base}s`, style);
  }
  return raw;
}

export function levelManagerLabel(level?: string | null, style: LabelStyle = 'title'): string {
  const base = levelLabel(level, 'title');
  return applyStyle(`${base} Manager`, style);
}

export function levelPluralLabel(level?: string | null, unit?: string, style: LabelStyle = 'title'): string {
  const base = levelLabel(level, 'title');
  if (unit) {
    return applyStyle(`${base} ${unit}`, style);
  }
  return applyStyle(`${base}s`, style);
}

export function isKnownLevelCode(level?: string | null): level is LevelCode {
  return Boolean(level && LEVEL_SET.has(level.trim().toUpperCase()));
}

/**
 * Replace any user-visible `BSM`/`ASM`/`RSM`/`ZSM` code words inside a string
 * (preserving uppercase when the token was uppercase and followed by uppercase words
 * or standing alone in all-caps headings) with Silver/Gold/Platinum/Diamond.
 */
export function replaceLevelCodesInText(text: string): string {
  return text.replace(/\b(BSM|ASM|RSM|ZSM)(s?)\b/gi, (_m, code: string, plural: string) => {
    const mapped = LEVEL_LABELS[code.toUpperCase() as LevelCode] || code;
    const isAllUpper = code === code.toUpperCase() && !plural;
    const isAllLower = code === code.toLowerCase();
    const suffix = plural ? (isAllLower ? 's' : plural) : '';
    if (isAllLower) return `${mapped.toLowerCase()}${suffix}`;
    if (isAllUpper && text === text.toUpperCase()) return `${mapped.toUpperCase()}${suffix}`;
    return `${mapped}${suffix}`;
  });
}
