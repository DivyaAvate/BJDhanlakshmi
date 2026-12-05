/**
 * Retailer portal list search (Issued Coupons + Winners).
 *
 * One free-text box matches customer name, mobile (partial digits), loan number and coupon code.
 * The text only ever goes into parameterised LIKE patterns with %, _ and the escape character
 * escaped, so it is matched literally. Too-short input (under 2 characters; under 3 when it is a
 * number) is ignored: the normal list is returned.
 */

export const RETAILER_SEARCH_MIN_CHARS = 2;
export const RETAILER_SEARCH_MIN_DIGITS = 3;
export const RETAILER_SEARCH_MAX_CHARS = 100;

/** LIKE escape character used with `ESCAPE '!'` (no backslash quoting issues). */
const LIKE_ESCAPE = '!';

export function escapeLike(value: string): string {
  return value.replace(/[!%_]/g, (m) => LIKE_ESCAPE + m);
}

export interface RetailerSearchTerm {
  /** Trimmed search text. */
  text: string;
  /** True when the text is a number (digits, spaces, + or -). */
  numeric: boolean;
  /** Digits only, for matching mobile numbers. */
  digits: string;
}

/** Returns null when there is nothing (or not enough) to search for. */
export function normalizeRetailerSearch(raw: unknown): RetailerSearchTerm | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim().slice(0, RETAILER_SEARCH_MAX_CHARS);
  if (!text) return null;
  const numeric = /^[\d\s+\-]+$/.test(text);
  const digits = text.replace(/\D/g, '');
  if (numeric ? digits.length < RETAILER_SEARCH_MIN_DIGITS : text.length < RETAILER_SEARCH_MIN_CHARS) return null;
  return { text, numeric, digits };
}

/**
 * `AND (...)` clause for the search, or empty when there is no search.
 * `columns.mobile` are matched with the digits when the input is a number, other columns with the text.
 */
export function buildRetailerSearchClause(
  term: RetailerSearchTerm | null,
  columns: { text: string[]; mobile: string[] }
): { sql: string; params: string[] } {
  if (!term) return { sql: '', params: [] };
  const textPattern = `%${escapeLike(term.text)}%`;
  const mobilePattern = `%${escapeLike(term.numeric ? term.digits : term.text)}%`;
  const parts: string[] = [];
  const params: string[] = [];
  for (const col of columns.text) {
    parts.push(`${col} LIKE ? ESCAPE '${LIKE_ESCAPE}'`);
    params.push(textPattern);
  }
  for (const col of columns.mobile) {
    parts.push(`${col} LIKE ? ESCAPE '${LIKE_ESCAPE}'`);
    params.push(mobilePattern);
  }
  return { sql: ` AND (${parts.join(' OR ')})`, params };
}
