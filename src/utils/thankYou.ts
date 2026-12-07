/**
 * When the closing Thank You screen (ThankYouScreen) replaces the normal draw screens.
 * Only once EVERY draw of the campaign is completed (server allLevelsCompleted), and never over a draw
 * that is still on screen (wheel, countdown, spin or winners). A revert makes allLevelsCompleted false
 * again, so the normal draw list comes back.
 */

/** Operator draw screen and synced devices: on the list screen only. */
export function operatorShowsThankYou(s: {
  allLevelsCompleted?: boolean | null;
  stage: string;
  hasActiveBatch: boolean;
  hasRemoteDraw: boolean;
}): boolean {
  return Boolean(s.allLevelsCompleted) && s.stage === 'SELECTING_LOCATION' && !s.hasActiveBatch && !s.hasRemoteDraw;
}

/** /live-screen: on the idle stage only (no batch, countdown, wheel or spin). */
export function liveShowsThankYou(s: {
  campaignComplete: boolean;
  batchId?: string | null;
  isSpinning: boolean;
  countdown: number | null;
  hasWheel: boolean;
}): boolean {
  return s.campaignComplete && !s.batchId && !s.isSpinning && s.countdown === null && !s.hasWheel;
}

/** Admin-only preview of the screen without finishing the draws: ?preview=thankyou */
export function isThankYouPreview(search: string): boolean {
  return new URLSearchParams(search).get('preview') === 'thankyou';
}
