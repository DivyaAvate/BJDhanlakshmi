/**
 * Central gate for EVERY customer/retailer message triggered because someone WON.
 *
 * WINNER_NOTIFICATIONS_ENABLED (default: false when missing)
 *   - false -> nothing is sent; the message is recorded in `winner_notifications_pending`
 *              with status BLOCKED so an admin action can send it later.
 *   - true  -> the supplied sender is called; the outcome is recorded as SENT or FAILED.
 *
 * This flag only governs winner messages. Coupon-issuance SMS/WhatsApp and any other
 * transactional message are NOT affected (they never pass through this module).
 * The process-wide NOTIFICATIONS_DISABLED kill-switch (outboundGuard.ts) still applies
 * on top of this: if it is on, the underlying senders refuse to send anyway.
 *
 * Rule for developers: never call sendCouponSms / sendAiSensyCouponWhatsApp / any
 * gateway directly from a draw, reveal, winner or certificate path — always go through
 * sendWinnerNotification().
 */

export type WinnerNotificationChannel = 'WHATSAPP' | 'SMS';
export type WinnerNotificationStatus = 'BLOCKED' | 'SENT' | 'FAILED';

export interface WinnerNotificationRequest {
  winnerId?: number | null;
  customerId?: number | null;
  channel: WinnerNotificationChannel;
  /** Template / message identifier, e.g. 'LEGACY_REVEAL_DONE_CUSTOMER'. */
  template: string;
  /** Everything needed to send this message later (recipient, text, variables). */
  payload: Record<string, any>;
  /**
   * The actual gateway call. Only invoked when WINNER_NOTIFICATIONS_ENABLED=true.
   * Must resolve truthy/`{ success: true }` on success; throw or return `{ success: false }` on failure.
   */
  send?: () => Promise<any>;
}

export interface WinnerNotificationResult {
  status: WinnerNotificationStatus;
  sent: boolean;
  pendingId: number | null;
  error?: string;
}

export function isWinnerNotificationsEnabled(): boolean {
  return String(process.env.WINNER_NOTIFICATIONS_ENABLED || '').trim().toLowerCase() === 'true';
}

async function record(
  db: any,
  req: WinnerNotificationRequest,
  status: WinnerNotificationStatus,
  errorMessage?: string
): Promise<number | null> {
  const payload = errorMessage ? { ...req.payload, _error: errorMessage } : req.payload;
  try {
    const [res]: any = await db.query(
      `INSERT INTO winner_notifications_pending
         (winner_id, customer_id, channel, template, payload, status, sent_at)
       VALUES (?, ?, ?, ?, ?, ?, ${status === 'SENT' ? 'NOW()' : 'NULL'})`,
      [
        req.winnerId ?? null,
        req.customerId ?? null,
        req.channel,
        req.template,
        JSON.stringify(payload ?? {}),
        status,
      ]
    );
    return Number(res?.insertId || 0) || null;
  } catch (err: any) {
    // Recording must never break a draw, and must never cause a send.
    console.error(
      `[WINNER-NOTIFY] Could not record ${status} notification (template=${req.template}, winner=${req.winnerId ?? 'n/a'}): ${err?.message || err}`
    );
    return null;
  }
}

/**
 * The ONLY entry point for winner messages. Never throws.
 */
export async function sendWinnerNotification(
  db: any,
  req: WinnerNotificationRequest
): Promise<WinnerNotificationResult> {
  if (!isWinnerNotificationsEnabled()) {
    const pendingId = await record(db, req, 'BLOCKED');
    console.log(
      `[WINNER-NOTIFY] BLOCKED (WINNER_NOTIFICATIONS_ENABLED!=true): template=${req.template} winner=${req.winnerId ?? 'n/a'} channel=${req.channel}`
    );
    return { status: 'BLOCKED', sent: false, pendingId };
  }

  if (!req.send) {
    const error = 'No approved winner-message sender is configured for this template';
    const pendingId = await record(db, req, 'FAILED', error);
    return { status: 'FAILED', sent: false, pendingId, error };
  }

  try {
    const out = await req.send();
    const ok = out === undefined ? true : Boolean(out && (out.success === undefined ? true : out.success));
    if (ok) {
      const pendingId = await record(db, req, 'SENT');
      return { status: 'SENT', sent: true, pendingId };
    }
    const error = String(out?.error || 'Sender reported failure');
    const pendingId = await record(db, req, 'FAILED', error);
    return { status: 'FAILED', sent: false, pendingId, error };
  } catch (err: any) {
    const error = String(err?.message || err);
    const pendingId = await record(db, req, 'FAILED', error);
    return { status: 'FAILED', sent: false, pendingId, error };
  }
}
