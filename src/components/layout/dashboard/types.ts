import React from 'react';

export interface NavItem {
  name: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
  badgeVariant?: 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'accent';
  exact?: boolean;
}

export interface UserProfile {
  name: string;
  subtitle?: string;
  role?: string;
  idDisplay?: string;
  avatarUrl?: string;
  initials?: string;
}

export type DashboardPortalVariant = 'retailer' | 'reseller' | 'admin';

export interface DashboardLayoutProps {
  portalVariant: DashboardPortalVariant;
  portalTitle: string;
  portalSubtitle?: string;
  navItems: NavItem[];
  user?: UserProfile;
  children: React.ReactNode;
  onLogout: () => void;
  unreadNotificationsCount?: number;
  onNotificationsClick?: () => void;
  topbarActions?: React.ReactNode;
  showLanguageSelector?: boolean;
}
