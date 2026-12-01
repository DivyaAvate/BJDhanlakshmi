/**
 * Strict 10-digit Indian Mobile Number Input Sanitization & Validation
 * Single Source of Truth for the entire BJ Dhanlakshmi Events application.
 */

/**
 * Sanitizes a mobile number input:
 * - Strips all non-digit characters (spaces, letters, special characters).
 * - Intelligently handles leading "+91" prefix so "+91 9876543210" yields the true
 *   10-digit mobile "9876543210", preventing it from being mangled into "9198765432".
 * - Strictly limits the length to at most 10 numeric digits.
 */
export function sanitizeMobileInput(value: string): string {
  if (!value) return '';
  let clean = String(value).trim();

  // If input starts with "+91" (e.g. "+91 9876543210" or "+919876543210"), strip the "+91"
  if (clean.startsWith('+91')) {
    clean = clean.slice(3).trim();
  } else if (clean.startsWith('+')) {
    clean = clean.slice(1).trim();
  } else {
    // Also check if 12-digit string starting with 91 and followed by Indian mobile start digit [6-9]
    const digitsOnly = clean.replace(/\D/g, '');
    if (digitsOnly.length === 12 && digitsOnly.startsWith('91') && /^[6-9]/.test(digitsOnly.slice(2))) {
      clean = digitsOnly.slice(2);
    }
  }

  return clean.replace(/\D/g, '').slice(0, 10);
}

/**
 * Validates whether a mobile number is a valid 10-digit Indian mobile number.
 * Criteria:
 * - Must be exactly 10 digits
 * - Must start with 6, 7, 8, or 9
 */
export function isValidIndianMobile(value: string): boolean {
  if (!value) return false;
  return /^[6-9]\d{9}$/.test(String(value).trim());
}
