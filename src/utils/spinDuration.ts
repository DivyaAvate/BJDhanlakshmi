/**
 * Spin-wheel duration per draw level. Single source of truth for the operator screen
 * (HierarchicalDrawWorkflow) and the LiveScreen so both wheels land at the same moment.
 */
export const SPIN_DURATION_MS_BY_LEVEL = {
  BSM: 10000,
  ASM: 20000,
  RSM: 30000,
  ZSM: 45000,
} as const;

export type SpinDrawLevel = keyof typeof SPIN_DURATION_MS_BY_LEVEL;

/** Used when the level is unknown (legacy / non-level screens): the SpinWheel default. */
export const DEFAULT_SPIN_DURATION_MS = 25000;

export function getSpinDurationMs(level: unknown): number {
  const key = String(level || '').trim().toUpperCase() as SpinDrawLevel;
  return SPIN_DURATION_MS_BY_LEVEL[key] ?? DEFAULT_SPIN_DURATION_MS;
}
