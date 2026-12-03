/**
 * Mobile masking for PUBLIC surfaces (DRAW_RULES.md §6): LiveScreen, winner announcement
 * screens, every Socket.IO payload and every unauthenticated endpoint.
 * Admin pages and admin exports keep the full number and must NOT use this.
 *
 * Rule: keep the first 2 and last 2 digits of the 10-digit number, e.g. 9812345621 -> 98XXXXXX21.
 * A leading +91 / 91 / 0 is stripped first. Anything with fewer than 5 digits is fully masked.
 */
export function maskMobile(value: unknown): string {
  if (value === null || value === undefined) return '';
  const raw = String(value);
  if (/[X*]{2,}/i.test(raw)) return raw; // already masked
  let digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length < 5) return 'X'.repeat(digits.length || 4);
  return `${digits.slice(0, 2)}${'X'.repeat(digits.length - 4)}${digits.slice(-2)}`;
}

/** Keys whose values are personal phone numbers. */
const PHONE_KEY = /(^|_)(mobile|phone|contact_no|contactno|whatsapp)$|mobile|phone/i;

/**
 * Returns a deep copy of `payload` with every phone-like field masked.
 * Safe for arrays, nested objects and primitives; leaves Dates/Buffers untouched.
 */
export function maskPhonesDeep<T>(payload: T, depth = 0): T {
  if (depth > 12 || payload === null || payload === undefined) return payload;
  if (Array.isArray(payload)) return payload.map((v) => maskPhonesDeep(v, depth + 1)) as unknown as T;
  if (typeof payload !== 'object') return payload;
  if (payload instanceof Date) return payload;
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer?.(payload as any)) return payload;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(payload as Record<string, any>)) {
    if (PHONE_KEY.test(k) && (typeof v === 'string' || typeof v === 'number')) out[k] = maskMobile(v);
    else out[k] = maskPhonesDeep(v, depth + 1);
  }
  return out as T;
}
