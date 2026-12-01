import React, { useState } from 'react';
import { DashboardSidebar } from './DashboardSidebar';
import { DashboardTopbar } from './DashboardTopbar';
import { DashboardContent } from './DashboardContent';
import { DashboardLayoutProps } from './types';

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  portalVariant,
  portalTitle,
  portalSubtitle,
  navItems,
  user,
  children,
  onLogout,
  unreadNotificationsCount = 0,
  onNotificationsClick,
  topbarActions,
  showLanguageSelector = true,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-neutral-100 flex font-sans text-neutral-900">
      {/* Sidebar */}
      <DashboardSidebar
        portalVariant={portalVariant}
        portalTitle={portalTitle}
        portalSubtitle={portalSubtitle}
        navItems={navItems}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={onLogout}
        user={user}
      />

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <DashboardTopbar
          onMenuToggle={() => setSidebarOpen(true)}
          user={user}
          unreadNotificationsCount={unreadNotificationsCount}
          onNotificationsClick={onNotificationsClick}
          actions={topbarActions}
          showLanguageSelector={showLanguageSelector}
        />

        {/* Dynamic Page Content */}
        <DashboardContent>{children}</DashboardContent>
      </div>
    </div>
  );
};
