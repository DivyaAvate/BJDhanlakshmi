/**
 * Loan-number masking for the SPIN WHEEL only (operator screen and LiveScreen).
 * The winners grid / winner cards keep the full loan number and must NOT use this.
 *
 * Rule: the last 4 characters become "XXXX", e.g. BR189209959 -> BR18920XXXX.
 * Values of 4 characters or fewer are fully masked (same length, all X).
 * Already-masked values (ending in XXXX) are returned unchanged, so masking twice is safe.
 */
export function maskLoanNumber(value: unknown): string {
  if (value === null || value === undefined) return '';
  const raw = String(value).trim();
  if (!raw) return '';
  if (raw.length <= 4) return 'X'.repeat(raw.length);
  if (/XXXX$/.test(raw)) return raw;
  return `${raw.slice(0, -4)}XXXX`;
}

/**
 * Returns copies of wheel segments that are safe to send to any screen:
 * loanNumber is masked and the segment id no longer embeds the loan number.
 * Order is preserved, so winningIndex still points at the winner's segment.
 */
export function maskWheelSegments<T extends Record<string, any>>(segments: T[] | null | undefined): T[] | null | undefined {
  if (!Array.isArray(segments)) return segments;
  return segments.map((seg, idx) => {
    if (!seg || typeof seg !== 'object') return seg;
    const loan = seg.loanNumber;
    return {
      ...seg,
      id: `seg_${idx}`,
      loanNumber: loan === null || loan === undefined || String(loan).trim() === '' ? null : maskLoanNumber(loan),
    };
  });
}
