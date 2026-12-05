import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Store,
  Users,
  Ticket,
  FileText,
  User,
  LogOut,
  Menu,
  X,
  Layers,
  GitFork,
  ShieldCheck,
  ChevronRight,
  Trophy,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Badge, { StatusBadge } from '../../ui/Badge';
import Button from '../../ui/Button';
import { HierarchyCurrentUser, hierarchyLogout } from '../../../services/hierarchyPortalService';
import { getOperatorLoginRoute } from '../../../utils/authSession';
import {
  getHierarchyRoleLabel,
  getHierarchyManagerLabel,
  getHierarchyPortalLabel
} from '../../../config/hierarchyRoles';

interface HierarchyDashboardLayoutProps {
  user: HierarchyCurrentUser | null;
  children: React.ReactNode;
}

export default function HierarchyDashboardLayout({ user, children }: HierarchyDashboardLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    const route = getOperatorLoginRoute();
    hierarchyLogout();
    navigate(route);
  };

  const isBsm = user?.role === 'BSM';
  const { t } = useTranslation();

  // Role-appropriate navigation items
  const navItems = [
    {
      name: 'Dashboard',
      path: '/hierarchy/dashboard',
      icon: BarChart3,
      exact: true,
    },
    ...(!isBsm
      ? [
          {
            name: 'My Team',
            path: '/hierarchy/team',
            icon: GitFork,
          },
        ]
      : []),
    {
      name: isBsm ? 'My Shops' : 'Territory Shops',
      path: '/hierarchy/shops',
      icon: Store,
    },
    {
      name: 'Customers',
      path: '/hierarchy/customers',
      icon: Users,
    },
    {
      name: 'Coupons',
      path: '/hierarchy/coupons',
      icon: Ticket,
    },
    {
      name: t('winnersExplorer.navWinners'),
      path: '/hierarchy/winners',
      icon: Trophy,
    },
    ...(!isBsm
      ? [
          {
            name: 'Reports & Analytics',
            path: '/hierarchy/reports',
            icon: FileText,
          },
        ]
      : []),
    {
      name: 'My Profile',
      path: '/hierarchy/profile',
      icon: User,
    },
  ];

  const getRoleBadgeVariant = (role?: string) => {
    switch (role) {
      case 'ZSM':
        return 'danger';
      case 'RSM':
        return 'accent';
      case 'ASM':
        return 'primary';
      case 'BSM':
        return 'success';
      default:
        return 'default';
    }
  };

  return (
    <div className="h-screen bg-[#F7F8FA] flex font-sans text-neutral-900 overflow-hidden">
      {/* ── Mobile Sidebar Overlay ── */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── Sidebar (Static on Desktop, 100vh height, Never Scrolls with Dashboard) ── */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0B1F3A] text-white flex flex-col transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:inset-auto h-screen shrink-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-5 border-b border-[#162B4D] shrink-0">
          <Link to="/hierarchy/dashboard" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#1557B0]/25 border border-[#1557B0]/50 flex items-center justify-center text-[#C79A3B] shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight text-white block leading-none">
                BJ Dhanlakshmi
              </span>
              <span className="text-[10px] font-semibold text-[#C79A3B] tracking-wider uppercase mt-1 block leading-none">
                Events Portal
              </span>
            </div>
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-neutral-400 hover:text-white p-1 cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* User Scope Summary in Sidebar */}
        <div className="p-4 border-b border-[#162B4D] bg-[#071426]/50 shrink-0">
          <div className="flex items-center justify-between mb-1.5">
            <Badge variant={getRoleBadgeVariant(user?.role)} size="sm" className="font-bold text-[11px]">
              {getHierarchyRoleLabel(user?.role) || 'Hierarchy'}
            </Badge>
            <StatusBadge status={user?.status || 'Active'} />
          </div>
          <div className="font-semibold text-sm text-white truncate">
            {user?.full_name?.trim() || user?.name || 'Manager'}
          </div>
          <div className="text-xs text-neutral-400 truncate flex items-center justify-between mt-0.5">
            <span>{user?.phone ? `+91 ${user.phone}` : ''}</span>
            {user?.id && <span className="text-[10px] text-[#C79A3B] font-mono font-semibold">ID: #{user.id}</span>}
          </div>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = item.exact
              ? location.pathname === item.path
              : location.pathname.startsWith(item.path);

            const Icon = item.icon;

            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-[#1557B0] text-white shadow-xs font-bold'
                    : 'text-neutral-300 hover:bg-[#162B4D] hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-neutral-400'}`} />
                  <span>{item.name}</span>
                </div>
                {isActive && <ChevronRight className="w-3.5 h-3.5 text-white/70" />}
              </Link>
            );
          })}
        </nav>

        {/* Logout Footer */}
        <div className="p-4 border-t border-[#162B4D] bg-[#071426]/70 shrink-0">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-red-300 hover:bg-red-950/40 hover:text-red-200 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* ── Right Side: Independently Vertically Scrollable Content Area ── */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto">
        {/* Top Navbar - Normal Flow Element (NOT sticky, NOT fixed, scrolls away naturally with dashboard) */}
        <header className="h-16 bg-white border-b border-neutral-200 shrink-0 flex items-center justify-between px-4 sm:px-6 lg:px-8 shadow-xs">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden text-neutral-600 hover:text-neutral-900 p-1.5 rounded-lg border border-neutral-200 cursor-pointer"
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-neutral-500">
              <span>Corporate Territory</span>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-neutral-900 font-semibold">{getHierarchyPortalLabel(user?.role)}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <div className="text-xs font-bold text-neutral-900 leading-tight">
                {user?.full_name?.trim() || user?.name || 'Manager'}
              </div>
              <div className="text-[11px] text-neutral-500 flex items-center gap-1.5 justify-end">
                <span>{getHierarchyManagerLabel(user?.role)}</span>
                {user?.id && <span className="font-mono text-neutral-400 font-semibold">(#{user.id})</span>}
              </div>
            </div>
            <div className="w-8 h-8 rounded-full bg-[#1557B0]/15 text-[#1557B0] flex items-center justify-center font-bold text-xs border border-[#1557B0]/30">
              {(user?.full_name?.trim() || user?.name || 'M').charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {/* Dynamic Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
