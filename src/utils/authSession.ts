/**
 * Centralized Authentication Session & API Interceptor Manager
 * Handles:
 * 1. Token storage clearance across all application roles (Admin, Hierarchy, Retailer, Reseller).
 * 2. Token expiration detection (both client-side JWT payload and backend HTTP 401 TOKEN_EXPIRED).
 * 3. Centralized window.fetch and axios response interceptors.
 * 4. Deduplication of simultaneous 401 responses to trigger automatic logout only once.
 * 5. Safe ignoring/cancellation of pending protected requests after logout.
 * 6. Role-based redirect to the correct login page without creating new routes.
 * 7. Display of session expiration messages without repeated alerts or loops.
 */

import axios from 'axios';

export const SESSION_EXPIRED_MESSAGE_KEY = 'auth_session_expired_message';
export const DEFAULT_SESSION_EXPIRED_MESSAGE = 'Your session has expired. Please log in again.';

export type UserRole = 'ADMIN' | 'HIERARCHY' | 'OPERATOR' | 'RETAILER' | 'RESELLER';

/**
 * Storage key constants for all supported user roles
 */
export const AUTH_STORAGE_KEYS = {
  // Admin keys
  ADMIN_SESSION_TOKEN: 'admin_token',
  ADMIN_SESSION_USER: 'admin',
  ADMIN_SESSION_ID: 'admin_id',
  ADMIN_LOCAL_TOKEN: 'token',
  ADMIN_LOCAL_TOKEN_ALT: 'adminToken',
  ADMIN_LOCAL_USER: 'admin',
  ADMIN_LOCAL_ID: 'admin_id',
  ADMIN_DIAMOND_SCOPE_SESSION: 'dhanlakshmi_admin_diamond_scope',
  ADMIN_DIAMOND_SCOPE_LOCAL: 'dhanlakshmi_admin_diamond_scope',
  ADMIN_LOW_COUPON_POPUP: 'lowCouponPopupSeen',

  // Hierarchy / Operator keys
  HIERARCHY_TOKEN: 'hierarchy_token',
  HIERARCHY_USER: 'hierarchy_user',
  OPERATOR_LOGIN_ROUTE: 'operator_login_route',

  // Retailer / Reseller keys
  RETAILER_TOKEN: 'retailerToken',
  RETAILER_USER: 'retailer',
};

/**
 * Login URL mapping based on existing application routing architecture
 */
export const LOGIN_ROUTES = {
  ADMIN: '/admin-login',
  OPERATOR: '/login?type=operator',
  HIERARCHY: '/login?type=operator',
  RETAILER: '/login',
  RESELLER: '/login',
};

/**
 * Public and authentication endpoints where 401 or non-200 is expected as part of normal
 * credential validation and should NOT trigger a session-expired logout.
 */
const PUBLIC_OR_LOGIN_URL_PATTERNS = [
  /\/api\/retailer\/login/i,
  /\/api\/admin\/login/i,
  /\/api\/hierarchy\/login/i,
  /\/api\/draw\/public/i,
  /\/api\/verify/i,
  /\/api\/public\//i,
  /\/dl\//i,
];

export function isPublicOrLoginUrl(url: string): boolean {
  if (!url) return false;
  return PUBLIC_OR_LOGIN_URL_PATTERNS.some((pattern) => pattern.test(url));
}

/**
 * Safely parse a JWT payload without external dependencies
 */
export function parseJwtPayload(token: string): any | null {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + (4 - (base64.length % 4)) % 4, '=');
    const jsonStr = decodeURIComponent(
      atob(padded)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

/**
 * Check whether a JWT is expired based on its client-side exp claim.
 * Returns true if expired, false if valid or not verifiable.
 */
export function isJwtExpired(token: string | null | undefined): boolean {
  if (!token) return true;
  const payload = parseJwtPayload(token);
  if (!payload || typeof payload.exp !== 'number') {
    return false; // Can't determine expiration client-side; let server validate
  }
  // Expiration check with 2 seconds margin of safety
  return payload.exp * 1000 <= Date.now() + 2000;
}

/**
 * Retrieve active token and user object for a given role
 */
export function getActiveSession(role?: UserRole): {
  token: string | null;
  user: any | null;
  role: UserRole;
  isExpired: boolean;
} {
  const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
  let effectiveRole: UserRole = role || 'RETAILER';

  if (!role) {
    if (currentPath.startsWith('/admin')) {
      effectiveRole = 'ADMIN';
    } else if (
      currentPath.startsWith('/hierarchy') ||
      currentPath.startsWith('/zsm') ||
      currentPath.startsWith('/rsm') ||
      currentPath.startsWith('/asm') ||
      currentPath.startsWith('/bsm')
    ) {
      effectiveRole = 'OPERATOR';
    } else if (currentPath.startsWith('/reseller-dashboard')) {
      effectiveRole = 'RESELLER';
    } else {
      // Check stored tokens if path is root or generic
      if (
        sessionStorage.getItem(AUTH_STORAGE_KEYS.ADMIN_SESSION_TOKEN) ||
        localStorage.getItem(AUTH_STORAGE_KEYS.ADMIN_LOCAL_TOKEN) ||
        sessionStorage.getItem(AUTH_STORAGE_KEYS.ADMIN_SESSION_ID)
      ) {
        effectiveRole = 'ADMIN';
      } else if (sessionStorage.getItem(AUTH_STORAGE_KEYS.HIERARCHY_TOKEN)) {
        effectiveRole = 'OPERATOR';
      }
    }
  }

  let token: string | null = null;
  let user: any = null;

  try {
    if (effectiveRole === 'ADMIN') {
      token =
        sessionStorage.getItem(AUTH_STORAGE_KEYS.ADMIN_SESSION_TOKEN) ||
        localStorage.getItem(AUTH_STORAGE_KEYS.ADMIN_LOCAL_TOKEN) ||
        localStorage.getItem(AUTH_STORAGE_KEYS.ADMIN_LOCAL_TOKEN_ALT) ||
        null;
      const rawUser =
        sessionStorage.getItem(AUTH_STORAGE_KEYS.ADMIN_SESSION_USER) ||
        localStorage.getItem(AUTH_STORAGE_KEYS.ADMIN_LOCAL_USER);
      user = rawUser ? JSON.parse(rawUser) : null;
    } else if (effectiveRole === 'HIERARCHY' || effectiveRole === 'OPERATOR') {
      token = sessionStorage.getItem(AUTH_STORAGE_KEYS.HIERARCHY_TOKEN);
      const rawUser = sessionStorage.getItem(AUTH_STORAGE_KEYS.HIERARCHY_USER);
      user = rawUser ? JSON.parse(rawUser) : null;
    } else {
      // RETAILER or RESELLER
      token = localStorage.getItem(AUTH_STORAGE_KEYS.RETAILER_TOKEN);
      const rawUser = localStorage.getItem(AUTH_STORAGE_KEYS.RETAILER_USER);
      user = rawUser ? JSON.parse(rawUser) : null;
      if (!token && user?.token) {
        token = user.token;
      }
    }
  } catch {
    // Ignore JSON parse errors
  }

  const isExpired = token ? isJwtExpired(token) : true;

  return { token, user, role: effectiveRole, isExpired };
}

/**
 * Clear session storage and local credentials for a specific role or all roles
 */
export function clearAuthStorage(role?: UserRole | 'ALL'): void {
  try {
    if (!role || role === 'ALL' || role === 'ADMIN') {
      sessionStorage.removeItem(AUTH_STORAGE_KEYS.ADMIN_SESSION_TOKEN);
      sessionStorage.removeItem(AUTH_STORAGE_KEYS.ADMIN_SESSION_USER);
      sessionStorage.removeItem(AUTH_STORAGE_KEYS.ADMIN_SESSION_ID);
      sessionStorage.removeItem(AUTH_STORAGE_KEYS.ADMIN_LOW_COUPON_POPUP);
      sessionStorage.removeItem(AUTH_STORAGE_KEYS.ADMIN_DIAMOND_SCOPE_SESSION);
      localStorage.removeItem(AUTH_STORAGE_KEYS.ADMIN_LOCAL_TOKEN);
      localStorage.removeItem(AUTH_STORAGE_KEYS.ADMIN_LOCAL_TOKEN_ALT);
      localStorage.removeItem(AUTH_STORAGE_KEYS.ADMIN_LOCAL_USER);
      localStorage.removeItem(AUTH_STORAGE_KEYS.ADMIN_LOCAL_ID);
      localStorage.removeItem(AUTH_STORAGE_KEYS.ADMIN_DIAMOND_SCOPE_LOCAL);
    }

    if (!role || role === 'ALL' || role === 'HIERARCHY' || role === 'OPERATOR') {
      sessionStorage.removeItem(AUTH_STORAGE_KEYS.HIERARCHY_TOKEN);
      sessionStorage.removeItem(AUTH_STORAGE_KEYS.HIERARCHY_USER);
    }

    if (!role || role === 'ALL' || role === 'RETAILER' || role === 'RESELLER') {
      localStorage.removeItem(AUTH_STORAGE_KEYS.RETAILER_TOKEN);
      localStorage.removeItem(AUTH_STORAGE_KEYS.RETAILER_USER);
    }
  } catch (err) {
    console.error('Failed to clear authentication storage:', err);
  }
}

/**
 * Store the session expired message to be shown on the login screen
 */
export function setSessionExpiredMessage(msg: string = DEFAULT_SESSION_EXPIRED_MESSAGE): void {
  try {
    sessionStorage.setItem(SESSION_EXPIRED_MESSAGE_KEY, msg);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Retrieve and clear the session expired message so it is shown only once
 */
export function consumeSessionExpiredMessage(): string | null {
  try {
    const msg = sessionStorage.getItem(SESSION_EXPIRED_MESSAGE_KEY);
    if (msg) {
      sessionStorage.removeItem(SESSION_EXPIRED_MESSAGE_KEY);
      return msg;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

/**
 * Returns the exact login route used by the operator to sign in,
 * ensuring manual logout, session expiration, and 401 redirects return to the exact same portal.
 */
export function getOperatorLoginRoute(): string {
  if (typeof sessionStorage !== 'undefined') {
    try {
      const saved = sessionStorage.getItem(AUTH_STORAGE_KEYS.OPERATOR_LOGIN_ROUTE);
      if (saved && (saved.startsWith('/login') || saved.startsWith('/operator-login') || saved.startsWith('/hierarchy/login'))) {
        return saved;
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return LOGIN_ROUTES.OPERATOR;
}

/**
 * Resolve target login URL for a given role or current route
 */
export function resolveLoginUrl(targetRole?: UserRole): string {
  if (targetRole === 'OPERATOR' || targetRole === 'HIERARCHY') {
    return getOperatorLoginRoute();
  }
  if (targetRole && LOGIN_ROUTES[targetRole]) {
    return LOGIN_ROUTES[targetRole];
  }
  const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
  if (currentPath.startsWith('/admin')) {
    return LOGIN_ROUTES.ADMIN;
  }
  if (
    currentPath.startsWith('/hierarchy') ||
    currentPath.startsWith('/zsm') ||
    currentPath.startsWith('/rsm') ||
    currentPath.startsWith('/asm') ||
    currentPath.startsWith('/bsm')
  ) {
    return getOperatorLoginRoute();
  }
  return LOGIN_ROUTES.RETAILER;
}

// Concurrency lock to prevent duplicate alerts, redirect loops, and repeated logout operations
let isLoggingOut = false;
let logoutResetTimer: any = null;

export function getIsLoggingOut(): boolean {
  return isLoggingOut;
}

/**
 * Centralized Automatic Logout Handler
 * - Debounces and handles concurrent failed requests so logout runs only ONCE.
 * - Clears credentials from actual storage locations.
 * - Stores brief session expired notice for the login page.
 * - Emits global event for active contexts and listeners.
 * - Redirects automatically to the appropriate login page using replace.
 */
export function handleAuthSessionExpired(options?: {
  role?: UserRole;
  message?: string;
  navigate?: (path: string, options?: { replace?: boolean }) => void;
}): void {
  if (isLoggingOut) {
    return; // Concurrency protection: already in progress
  }
  isLoggingOut = true;

  const role = options?.role || getActiveSession().role;
  const loginUrl = resolveLoginUrl(role);
  const message = options?.message || DEFAULT_SESSION_EXPIRED_MESSAGE;

  // 1. Set session expired message for login page
  setSessionExpiredMessage(message);

  // 2. Clear credentials from actual storage locations
  clearAuthStorage(role);

  // 3. Dispatch auth state reset event for global state / context
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent('auth:session-expired', {
          detail: { role, loginUrl, message }
        })
      );
    } catch {
      // Ignore event dispatch errors
    }
  }

  // 4. Redirect user to the correct login page automatically
  if (options?.navigate) {
    options.navigate(loginUrl, { replace: true });
  } else if (typeof window !== 'undefined' && window.location) {
    // Use replace to prevent back-button from restoring expired dashboard
    if (window.location.pathname !== loginUrl) {
      window.location.replace(loginUrl);
    }
  }

  // Release concurrency lock after a cooldown period
  if (logoutResetTimer) clearTimeout(logoutResetTimer);
  logoutResetTimer = setTimeout(() => {
    isLoggingOut = false;
  }, 3000);
}

/**
 * Setup Global Interceptors:
 * - window.fetch
 * - axios response interceptor
 * Automatically detects expired tokens, HTTP 401 with TOKEN_EXPIRED or invalid session,
 * and seamlessly handles sliding token renewal.
 */
let interceptorsInitialized = false;

export function setupAuthInterceptors(): void {
  if (interceptorsInitialized || typeof window === 'undefined') {
    return;
  }
  interceptorsInitialized = true;

  // 1. Intercept window.fetch
  const originalFetch = window.fetch;
  window.fetch = async function (...args: Parameters<typeof originalFetch>): Promise<Response> {
    // If logout is already in progress, safely short-circuit pending protected requests
    if (isLoggingOut) {
      const url = typeof args[0] === 'string' ? args[0] : (args[0] as Request)?.url || '';
      if (!isPublicOrLoginUrl(url)) {
        return new Response(
          JSON.stringify({
            success: false,
            code: 'SESSION_TERMINATED',
            message: 'Session has ended. Request aborted.'
          }),
          {
            status: 401,
            headers: { 'Content-Type': 'application/json' }
          }
        );
      }
    }

    const response = await originalFetch.apply(this, args);

    // Slide token refresh: if server issued fresh retailer token header, cache it
    try {
      const freshToken = response.headers.get('x-retailer-token');
      if (freshToken) {
        localStorage.setItem(AUTH_STORAGE_KEYS.RETAILER_TOKEN, freshToken);
        const storedRetailer = localStorage.getItem(AUTH_STORAGE_KEYS.RETAILER_USER);
        if (storedRetailer) {
          const parsed = JSON.parse(storedRetailer);
          parsed.token = freshToken;
          localStorage.setItem(AUTH_STORAGE_KEYS.RETAILER_USER, JSON.stringify(parsed));
        }
      }
    } catch {
      // Ignore header caching errors
    }

    const requestUrl = typeof args[0] === 'string' ? args[0] : (args[0] as Request)?.url || '';

    // Check for HTTP 401 Unauthorized on protected API endpoints
    // Note: Do NOT log out on HTTP 403 Forbidden, 500, or public/login endpoint requests
    if (response.status === 401 && !isPublicOrLoginUrl(requestUrl)) {
      try {
        // Clone response stream to inspect body without consuming the stream for the caller
        const cloned = response.clone();
        const contentType = cloned.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const json = await cloned.json();
          const code = (json?.code || '').toUpperCase();
          const errorMsg = `${json?.error || ''} ${json?.message || ''}`.toLowerCase();

          if (
            code === 'TOKEN_EXPIRED' ||
            code === 'INVALID_TOKEN' ||
            code === 'TOKEN_MISSING' ||
            code === 'USER_NOT_FOUND' ||
            code === 'INVALID_CREDENTIALS' ||
            errorMsg.includes('expired') ||
            errorMsg.includes('invalid token') ||
            errorMsg.includes('authentication required') ||
            errorMsg.includes('unauthorized')
          ) {
            handleAuthSessionExpired();
          }
        } else {
          // Non-JSON 401 on protected endpoint
          handleAuthSessionExpired();
        }
      } catch {
        handleAuthSessionExpired();
      }
    }

    return response;
  };

  // 2. Intercept axios response
  if (axios && axios.interceptors && axios.interceptors.response) {
    axios.interceptors.response.use(
      (response) => {
        // Check for sliding retailer token header
        if (response.headers && response.headers['x-retailer-token']) {
          const freshToken = response.headers['x-retailer-token'];
          localStorage.setItem(AUTH_STORAGE_KEYS.RETAILER_TOKEN, freshToken);
        }
        return response;
      },
      (error) => {
        const url = error.config?.url || '';
        if (error.response?.status === 401 && !isPublicOrLoginUrl(url)) {
          const data = error.response.data;
          const code = (data?.code || '').toUpperCase();
          const errorMsg = `${data?.error || ''} ${data?.message || ''}`.toLowerCase();

          if (
            code === 'TOKEN_EXPIRED' ||
            code === 'INVALID_TOKEN' ||
            code === 'TOKEN_MISSING' ||
            code === 'USER_NOT_FOUND' ||
            errorMsg.includes('expired') ||
            errorMsg.includes('invalid token') ||
            errorMsg.includes('authentication required') ||
            errorMsg.includes('unauthorized')
          ) {
            handleAuthSessionExpired();
          }
        }
        return Promise.reject(error);
      }
    );
  }
}

// Auto-initialize interceptor on module import if in browser
if (typeof window !== 'undefined') {
  setupAuthInterceptors();
}
