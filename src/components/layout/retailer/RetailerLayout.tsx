import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  Ticket,
  ShoppingBag,
  Users,
  FileText,
  User,
  Settings,
  Trophy,
} from 'lucide-react';
import { DashboardLayout } from '../dashboard/DashboardLayout';
import { NavItem, UserProfile } from '../dashboard/types';

interface RetailerLayoutProps {
  children: React.ReactNode;
  retailer?: any;
  onLogout: () => void;
  unreadNotificationsCount?: number;
  onNotificationsClick?: () => void;
  topbarActions?: React.ReactNode;
}

export const RetailerLayout: React.FC<RetailerLayoutProps> = ({
  children,
  retailer,
  onLogout,
  unreadNotificationsCount = 0,
  onNotificationsClick,
  topbarActions,
}) => {
  const { t } = useTranslation();

  const navItems: NavItem[] = [
    {
      name: t('dashboard.dashboard', 'Dashboard'),
      path: '/dashboard',
      icon: LayoutDashboard,
      exact: true,
    },
    {
      name: t('dashboard.issueCoupons', 'Issue Coupons'),
      path: '/dashboard/coupons',
      icon: Ticket,
    },
    {
      name: t('dashboard.buyCoupons', 'Buy Coupons'),
      path: '/dashboard/buy-coupons',
      icon: ShoppingBag,
    },
    {
      name: t('dashboard.customers', 'Customers'),
      path: '/dashboard/customers',
      icon: Users,
    },
    {
      name: t('dashboard.winners', 'Winners'),
      path: '/dashboard/winners',
      icon: Trophy,
    },
    {
      name: t('dashboard.myInvoices', 'My Invoices'),
      path: '/dashboard/invoices',
      icon: FileText,
    },
    {
      name: t('dashboard.myProfile', 'My Profile'),
      path: '/dashboard/profile',
      icon: User,
    },
    {
      name: t('dashboard.settings', 'Settings'),
      path: '/dashboard/settings',
      icon: Settings,
    },
  ];

  const user: UserProfile | undefined = retailer
    ? {
        name: retailer.shop_name || retailer.owner_name || 'Retailer',
        subtitle: retailer.owner_name,
        role: 'Retailer',
        idDisplay: retailer.id ? `DML-${retailer.id}` : undefined,
        initials: (retailer.shop_name || retailer.owner_name || 'R')
          .charAt(0)
          .toUpperCase(),
      }
    : undefined;

  return (
    <DashboardLayout
      portalVariant="retailer"
      portalTitle="Dhanlakshmi"
      portalSubtitle={t('dashboard.retailer', 'Retailer Operations')}
      navItems={navItems}
      user={user}
      onLogout={onLogout}
      unreadNotificationsCount={unreadNotificationsCount}
      onNotificationsClick={onNotificationsClick}
      topbarActions={topbarActions}
    >
      {children}
    </DashboardLayout>
  );
};
