import { getSpinDurationMs } from './spinDuration';

export interface SpinTimingInput {
  spinStartedAt?: number | null;
  spinDurationMs?: number | null;
  drawLevel?: string | null;
  clockOffsetMs?: number;
  nowMs?: number;
}

export interface SpinTimingResult {
  spinStartedAt: number | null;
  spinDurationMs: number;
  estimatedServerNowMs: number;
  elapsedMs: number;
  remainingMs: number;
  hasLanded: boolean;
  /** Local wall-clock timestamp (`Date.now()` domain) corresponding to `spinStartedAt`. */
  spinStartedAtLocalMs: number | null;
}

/**
 * Computes `clockOffsetMs = serverTimeMs - localNowMs` (optionally adjusted by half RTT).
 * Estimated server time at any later instant is `Date.now() + clockOffsetMs`.
 */
export function estimateClockOffsetMs(
  serverTimeMs?: number | null,
  localNowMs: number = Date.now(),
  rttMs: number = 0
): number | null {
  if (typeof serverTimeMs !== 'number' || !Number.isFinite(serverTimeMs) || serverTimeMs <= 0) {
    return null;
  }
  const adjustedLocal = localNowMs - (rttMs > 0 ? rttMs / 2 : 0);
  return Math.round(serverTimeMs - adjustedLocal);
}

/**
 * Resolves how far a server-timed wheel spin has progressed on the current device.
 * Used for:
 *  - fresh start (`elapsedMs ~ 0`),
 *  - mid-spin catch-up (`0 < elapsedMs < spinDurationMs`, wheel animates remaining duration),
 *  - post-landing join (`elapsedMs >= spinDurationMs`, caller skips straight to winners).
 */
export function computeSpinTiming(input: SpinTimingInput): SpinTimingResult {
  const nominalDurationMs =
    typeof input.spinDurationMs === 'number' && Number.isFinite(input.spinDurationMs) && input.spinDurationMs > 0
      ? input.spinDurationMs
      : getSpinDurationMs(input.drawLevel);
  const offset = typeof input.clockOffsetMs === 'number' && Number.isFinite(input.clockOffsetMs) ? input.clockOffsetMs : 0;
  const nowMs = typeof input.nowMs === 'number' && Number.isFinite(input.nowMs) ? input.nowMs : Date.now();
  const estimatedServerNowMs = nowMs + offset;

  if (typeof input.spinStartedAt !== 'number' || !Number.isFinite(input.spinStartedAt) || input.spinStartedAt <= 0) {
    return {
      spinStartedAt: null,
      spinDurationMs: nominalDurationMs,
      estimatedServerNowMs,
      elapsedMs: 0,
      remainingMs: nominalDurationMs,
      hasLanded: false,
      spinStartedAtLocalMs: null,
    };
  }

  const elapsedMs = Math.max(0, estimatedServerNowMs - input.spinStartedAt);
  const remainingMs = Math.max(0, nominalDurationMs - elapsedMs);
  const hasLanded = elapsedMs >= nominalDurationMs;

  return {
    spinStartedAt: input.spinStartedAt,
    spinDurationMs: nominalDurationMs,
    estimatedServerNowMs,
    elapsedMs,
    remainingMs,
    hasLanded,
    spinStartedAtLocalMs: input.spinStartedAt - offset,
  };
}
