import axios from 'axios';

/**
 * Hard kill-switch for every customer-facing outbound message (WhatsApp / SMS).
 *
 * Set NOTIFICATIONS_DISABLED=true in any local/test environment that runs against
 * a copy of production data. When enabled:
 *   1. every send function returns early (explicit check at each call site), and
 *   2. an axios interceptor rejects any request to a known messaging host, so a
 *      send path that forgets the explicit check still cannot reach a customer.
 */
export function isNotificationsDisabled(): boolean {
  return String(process.env.NOTIFICATIONS_DISABLED || '').trim().toLowerCase() === 'true';
}

const BLOCKED_HOST_PATTERNS: RegExp[] = [
  /(^|\.)msgclub\.net$/i,
  /(^|\.)aisensy\.com$/i,
  /(^|\.)fast2sms\.com$/i,
  /^195\.201\.12\.47$/, // legacy raw-IP WhatsApp gateway used by sendWhatsApp()
];

function extraBlockedHosts(): string[] {
  return String(process.env.NOTIFICATIONS_BLOCKED_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

export function isBlockedMessagingUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false;
  let host = '';
  try {
    host = new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (BLOCKED_HOST_PATTERNS.some((re) => re.test(host))) return true;
  if (process.env.MSGCLUB_ENDPOINT) {
    try { if (new URL(process.env.MSGCLUB_ENDPOINT).hostname.toLowerCase() === host) return true; } catch { /* ignore */ }
  }
  if (process.env.AISENSY_API_URL) {
    try { if (new URL(process.env.AISENSY_API_URL).hostname.toLowerCase() === host) return true; } catch { /* ignore */ }
  }
  return extraBlockedHosts().includes(host);
}

let installed = false;

export function installOutboundGuard(): void {
  if (installed) return;
  installed = true;
  axios.interceptors.request.use((config) => {
    if (!isNotificationsDisabled()) return config;
    const fullUrl = config.baseURL && config.url && !/^https?:/i.test(config.url)
      ? `${config.baseURL.replace(/\/+$/, '')}/${config.url.replace(/^\/+/, '')}`
      : config.url;
    if (isBlockedMessagingUrl(fullUrl)) {
      let host = 'unknown-host';
      try { host = new URL(String(fullUrl)).hostname; } catch { /* ignore */ }
      console.warn(`[OUTBOUND-GUARD] NOTIFICATIONS_DISABLED=true: blocked request to ${host}`);
      return Promise.reject(new Error(`NOTIFICATIONS_DISABLED: outbound messaging request to ${host} blocked`));
    }
    return config;
  });
  if (isNotificationsDisabled()) {
    console.warn('[OUTBOUND-GUARD] NOTIFICATIONS_DISABLED=true: all WhatsApp/SMS sends are blocked in this process.');
  }
}
