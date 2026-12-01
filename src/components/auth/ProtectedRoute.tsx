import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import {
  UserRole,
  getActiveSession,
  clearAuthStorage,
  setSessionExpiredMessage,
  resolveLoginUrl,
  DEFAULT_SESSION_EXPIRED_MESSAGE,
} from '../../utils/authSession';

interface ProtectedRouteProps {
  role: UserRole;
  children: React.ReactNode;
}

export default function ProtectedRoute({ role, children }: ProtectedRouteProps) {
  const location = useLocation();
  const [sessionValid, setSessionValid] = useState<boolean>(() => {
    const session = getActiveSession(role);
    if (!session.token && !session.user) {
      return false;
    }
    if (session.token && session.isExpired) {
      clearAuthStorage(role);
      setSessionExpiredMessage(DEFAULT_SESSION_EXPIRED_MESSAGE);
      return false;
    }
    return true;
  });

  useEffect(() => {
    // Re-verify session whenever route changes
    const session = getActiveSession(role);
    if (!session.token && !session.user) {
      setSessionValid(false);
      return;
    }

    if (session.token && session.isExpired) {
      clearAuthStorage(role);
      setSessionExpiredMessage(DEFAULT_SESSION_EXPIRED_MESSAGE);
      setSessionValid(false);
      return;
    }

    setSessionValid(true);

    // Listen to global session expiration events
    const handleSessionExpired = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (!customEvent.detail?.role || customEvent.detail.role === role) {
        setSessionValid(false);
      }
    };

    window.addEventListener('auth:session-expired', handleSessionExpired);
    return () => {
      window.removeEventListener('auth:session-expired', handleSessionExpired);
    };
  }, [role, location.pathname]);

  if (!sessionValid) {
    const loginUrl = resolveLoginUrl(role);
    return <Navigate to={loginUrl} replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}
