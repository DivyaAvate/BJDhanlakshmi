import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  BarChart3,
  Users,
  Network,
  UserPlus,
  TrendingUp,
  HandCoins,
  User,
} from 'lucide-react';
import { DashboardLayout } from '../dashboard/DashboardLayout';
import { NavItem, UserProfile } from '../dashboard/types';

interface ResellerLayoutProps {
  children: React.ReactNode;
  retailer?: any;
  onLogout: () => void;
  topbarActions?: React.ReactNode;
}

export const ResellerLayout: React.FC<ResellerLayoutProps> = ({
  children,
  retailer,
  onLogout,
  topbarActions,
}) => {
  const { t } = useTranslation();

  const navItems: NavItem[] = [
    {
      name: t('resellerPortal.navDashboard', 'Overview'),
      path: '/reseller-dashboard',
      icon: BarChart3,
      exact: true,
    },
    {
      name: t('resellerPortal.navMyRetailers', 'My Retailers'),
      path: '/reseller-dashboard/my-retailers',
      icon: Users,
    },
    {
      name: t('resellerPortal.navMyTeam', 'My Team'),
      path: '/reseller-dashboard/my-team',
      icon: Network,
    },
    {
      name: t('resellerPortal.navAddSubReseller', 'Add Sub-Reseller'),
      path: '/reseller-dashboard/add-subreseller',
      icon: UserPlus,
    },
    {
      name: t('resellerPortal.navMyEarnings', 'My Earnings'),
      path: '/reseller-dashboard/my-earnings',
      icon: TrendingUp,
    },
    {
      name: t('resellerPortal.navWithdrawal', 'Withdrawal'),
      path: '/reseller-dashboard/withdrawal',
      icon: HandCoins,
    },
    {
      name: t('resellerPortal.navProfile', 'Profile'),
      path: '/reseller-dashboard/profile',
      icon: User,
    },
  ];

  const user: UserProfile | undefined = retailer
    ? {
        name: retailer.owner_name || retailer.shop_name || 'Reseller Partner',
        subtitle: retailer.shop_name,
        role: 'Reseller',
        idDisplay: retailer.retailer_ref_id || (retailer.id ? `REF-${retailer.id}` : undefined),
        initials: (retailer.owner_name || retailer.shop_name || 'RP')
          .substring(0, 2)
          .toUpperCase(),
      }
    : undefined;

  return (
    <DashboardLayout
      portalVariant="reseller"
      portalTitle="Dhanlakshmi"
      portalSubtitle={t('resellerPortal.portalTitle', 'Partner Portal')}
      navItems={navItems}
      user={user}
      onLogout={onLogout}
      topbarActions={topbarActions}
    >
      {children}
    </DashboardLayout>
  );
};
