import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  getHierarchyRoleLabel,
  getHierarchyManagerLabel,
  getHierarchyDashboardLabel
} from '../../config/hierarchyRoles';
import { formatISTDate } from '../../utils/timezone';
import {
  Users,
  Store,
  Ticket,
  FileText,
  ArrowRight,
  CheckCircle2,
  Clock,
  GitFork,
  Copy,
  Check,
  ExternalLink,
  ChevronRight,
  Award,
  Sparkles,
  RefreshCw,
  ShieldCheck,
  BarChart3,
  TrendingUp,
  MapPin,
  Phone,
  User,
  Search,
  ChevronDown,
  ChevronUp,
  Download
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';

import Button from '../../components/ui/Button';
import Skeleton from '../../components/ui/Skeleton';
import Alert from '../../components/ui/Alert';
import HierarchyDashboardLayout from '../../components/hierarchy/dashboard/HierarchyDashboardLayout';
import BsmShopRegistrationModal from '../../components/hierarchy/dashboard/BsmShopRegistrationModal';

import {
  HierarchyCurrentUser,
  getHierarchyMe,
  getHierarchyReportOverview,
  getHierarchyStats,
  getHierarchyPerformance,
  getBsmRegistrationLink,
  getHierarchyShopReports,
  exportHierarchyShopsExcel,
  ReportOverviewData,
  HierarchyStats,
  PerformanceItem
} from '../../services/hierarchyPortalService';
import { getOperatorLoginRoute } from '../../utils/authSession';

// ════════════════════════════════════════════════════════════════════════════════
// DYNAMIC METALLIC 3D SHIELD BADGE (DIAMOND, PLATINUM, GOLD, SILVER)
// ════════════════════════════════════════════════════════════════════════════════
function HierarchyBadgeLockup({ role = 'BSM', className = "w-16 h-20" }: { role?: string; className?: string }) {
  const upper = (role || 'BSM').toUpperCase();
  const isDiamond = upper === 'ZSM' || upper === 'DIAMOND';
  const isPlatinum = upper === 'RSM' || upper === 'PLATINUM';
  const isGold = upper === 'ASM' || upper === 'GOLD';

  const tierConfig = isDiamond
    ? {
        label: 'DIAMOND',
        shieldGradId: 'diamondShieldGrad',
        innerGradId: 'diamondInnerGrad',
        ribbonGradId: 'diamondRibbonGrad',
        shieldColors: ['#FFFFFF', '#E0F2FE', '#BAE6FD', '#38BDF8', '#0284C7'],
        innerColors: ['#F0F9FF', '#E0F2FE', '#BAE6FD', '#7DD3FC'],
        ribbonColors: ['#0B1F3A', '#0369A1', '#0284C7', '#0369A1', '#075985'],
        outerStroke: '#BAE6FD',
        innerStroke: '#38BDF8',
        ribbonStroke: '#7DD3FC',
        gemDark: '#0369A1',
        gemLight: '#E0F2FE',
        gemMid: '#38BDF8',
      }
    : isPlatinum
    ? {
        label: 'PLATINUM',
        shieldGradId: 'platinumShieldGrad',
        innerGradId: 'platinumInnerGrad',
        ribbonGradId: 'platinumRibbonGrad',
        shieldColors: ['#FFFFFF', '#EDE9FE', '#DDD6FE', '#A78BFA', '#6366F1'],
        innerColors: ['#FAF5FF', '#EDE9FE', '#DDD6FE', '#C4B5FD'],
        ribbonColors: ['#1E1B4B', '#4338CA', '#6366F1', '#4338CA', '#1E1B4B'],
        outerStroke: '#DDD6FE',
        innerStroke: '#818CF8',
        ribbonStroke: '#C4B5FD',
        gemDark: '#4338CA',
        gemLight: '#EDE9FE',
        gemMid: '#818CF8',
      }
    : isGold
    ? {
        label: 'GOLD',
        shieldGradId: 'goldShieldGrad',
        innerGradId: 'goldInnerGrad',
        ribbonGradId: 'goldRibbonGrad',
        shieldColors: ['#FFFFFF', '#FEF3C7', '#FDE68A', '#F59E0B', '#B45309'],
        innerColors: ['#FFFBEB', '#FEF3C7', '#FDE68A', '#F59E0B'],
        ribbonColors: ['#451A03', '#92400E', '#D97706', '#92400E', '#451A03'],
        outerStroke: '#FDE68A',
        innerStroke: '#F59E0B',
        ribbonStroke: '#FCD34D',
        gemDark: '#92400E',
        gemLight: '#FEF3C7',
        gemMid: '#F59E0B',
      }
    : {
        // Silver (BSM)
        label: 'SILVER',
        shieldGradId: 'silverShieldGrad',
        innerGradId: 'silverInnerGrad',
        ribbonGradId: 'silverRibbonGrad',
        shieldColors: ['#FFFFFF', '#E2E8F0', '#CBD5E1', '#94A3B8', '#64748B'],
        innerColors: ['#F8FAFC', '#E2E8F0', '#CBD5E1', '#94A3B8'],
        ribbonColors: ['#1E293B', '#475569', '#64748B', '#475569', '#1E293B'],
        outerStroke: '#FFFFFF',
        innerStroke: '#94A3B8',
        ribbonStroke: '#CBD5E1',
        gemDark: '#334155',
        gemLight: '#E2E8F0',
        gemMid: '#94A3B8',
      };

  return (
    <div className={`relative flex flex-col items-center justify-center shrink-0 ${className}`}>
      <svg
        viewBox="0 0 100 120"
        className="w-full h-full drop-shadow-md overflow-visible"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={tierConfig.shieldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={tierConfig.shieldColors[0]} />
            <stop offset="25%" stopColor={tierConfig.shieldColors[1]} />
            <stop offset="50%" stopColor={tierConfig.shieldColors[2]} />
            <stop offset="75%" stopColor={tierConfig.shieldColors[3]} />
            <stop offset="100%" stopColor={tierConfig.shieldColors[4]} />
          </linearGradient>
          <linearGradient id={tierConfig.innerGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={tierConfig.innerColors[0]} />
            <stop offset="40%" stopColor={tierConfig.innerColors[1]} />
            <stop offset="70%" stopColor={tierConfig.innerColors[2]} />
            <stop offset="100%" stopColor={tierConfig.innerColors[3]} />
          </linearGradient>
          <linearGradient id={tierConfig.ribbonGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={tierConfig.ribbonColors[0]} />
            <stop offset="20%" stopColor={tierConfig.ribbonColors[1]} />
            <stop offset="50%" stopColor={tierConfig.ribbonColors[2]} />
            <stop offset="80%" stopColor={tierConfig.ribbonColors[3]} />
            <stop offset="100%" stopColor={tierConfig.ribbonColors[4]} />
          </linearGradient>
          <filter id={`badgeShadow-${tierConfig.label}`} x="-10%" y="-10%" width="120%" height="130%">
            <feDropShadow dx="0" dy="3" stdDeviation="3" floodOpacity="0.25" floodColor="#0F172A" />
          </filter>
        </defs>

        {/* Outer Shield Outline */}
        <path
          d="M50 5 L88 20 C88 65 50 95 50 95 C50 95 12 65 12 20 Z"
          fill={`url(#${tierConfig.shieldGradId})`}
          stroke={tierConfig.outerStroke}
          strokeWidth="2.5"
          filter={`url(#badgeShadow-${tierConfig.label})`}
        />

        {/* Inner Shield Inset */}
        <path
          d="M50 12 L80 25 C80 60 50 86 50 86 C50 86 20 60 20 25 Z"
          fill={`url(#${tierConfig.innerGradId})`}
          stroke={tierConfig.innerStroke}
          strokeWidth="1"
        />

        {/* Shield Facet Highlights */}
        <path
          d="M50 14 L78 26 C78 57 50 82 50 82 Z"
          fill="#FFFFFF"
          fillOpacity="0.3"
        />

        {/* Center Faceted Diamond Icon */}
        <g transform="translate(32, 28) scale(0.9)">
          <path
            d="M20 0 L40 14 L20 38 L0 14 Z"
            fill={tierConfig.gemDark}
            fillOpacity="0.8"
          />
          <path
            d="M20 0 L40 14 L20 18 Z"
            fill={tierConfig.gemLight}
          />
          <path
            d="M20 0 L0 14 L20 18 Z"
            fill="#FFFFFF"
          />
          <path
            d="M0 14 L20 38 L20 18 Z"
            fill={tierConfig.gemMid}
          />
          <path
            d="M40 14 L20 38 L20 18 Z"
            fill={tierConfig.gemDark}
          />
        </g>

        {/* Ribbon Banner */}
        <g transform="translate(0, 78)">
          <path
            d="M8 8 L22 0 L22 18 L8 26 Z"
            fill="#0F172A"
          />
          <path
            d="M92 8 L78 0 L78 18 L92 26 Z"
            fill="#0F172A"
          />
          <rect
            x="14"
            y="2"
            width="72"
            height="18"
            rx="3"
            fill={`url(#${tierConfig.ribbonGradId})`}
            stroke={tierConfig.ribbonStroke}
            strokeWidth="0.8"
          />
          <text
            x="50"
            y="15"
            fill="#FFFFFF"
            fontSize="8.5"
            fontWeight="bold"
            letterSpacing="1.6"
            textAnchor="middle"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            {tierConfig.label}
          </text>
        </g>
      </svg>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════════
// LOTUS WATERMARK SVG EMBLEM
// ════════════════════════════════════════════════════════════════════════════════
function LotusWatermark({ className = "w-28 h-28 opacity-15" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 100 80"
      className={className}
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M50 10 C46 30 40 50 50 70 C60 50 54 30 50 10 Z" />
      <path d="M50 70 C35 55 20 40 22 22 C32 30 45 50 50 70 Z" />
      <path d="M50 70 C65 55 80 40 78 22 C68 30 55 50 50 70 Z" />
      <path d="M50 70 C25 65 10 50 5 36 C18 42 35 58 50 70 Z" />
      <path d="M50 70 C75 65 90 50 95 36 C82 42 65 58 50 70 Z" />
      <ellipse cx="50" cy="72" rx="20" ry="3" />
    </svg>
  );
}

// ════════════════════════════════════════════════════════════════════════════════
// MAIN REDESIGNED DASHBOARD COMPONENT
// ════════════════════════════════════════════════════════════════════════════════
export default function HierarchyDashboardPage() {
  const navigate = useNavigate();

  const [user, setUser] = useState<HierarchyCurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingPerformance, setLoadingPerformance] = useState(true);
  const [error, setError] = useState('');

  const [overview, setOverview] = useState<ReportOverviewData | null>(null);
  const [stats, setStats] = useState<HierarchyStats | null>(null);
  const [performance, setPerformance] = useState<PerformanceItem[]>([]);
  const [performanceRole, setPerformanceRole] = useState('');

  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);

  // ── BSM Registration Link State ─────────────────────────────────────────────
  const [bsmLink, setBsmLink] = useState<string>('');
  const [loadingLink, setLoadingLink] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // ── Territory Display & Search State ──────────────────────────────────────────
  const [showAllLocations, setShowAllLocations] = useState(false);
  const [locationSearch, setLocationSearch] = useState('');

  // ── Shops Export State ───────────────────────────────────────────────────────
  const [exportingShops, setExportingShops] = useState(false);
  const [dashboardExportError, setDashboardExportError] = useState('');

  const handleExportDashboardShops = async () => {
    if (exportingShops) return;
    setExportingShops(true);
    setDashboardExportError('');
    try {
      await exportHierarchyShopsExcel();
    } catch (err: any) {
      setDashboardExportError(err.message || 'Failed to export shops to Excel');
    } finally {
      setExportingShops(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    setLoading(true);
    setLoadingOverview(true);
    setLoadingPerformance(true);
    setError('');

    try {
      const userRes = await getHierarchyMe();
      if (!userRes.success || !userRes.data?.user) {
        navigate(getOperatorLoginRoute());
        return;
      }
      const currentUser = userRes.data.user;
      setUser(currentUser);
      setLoading(false); // Dashboard frame and header unblock immediately

      // 1. Fetch Overview (Populates 6 summary cards & downline counts)
      const overviewPromise = getHierarchyReportOverview()
        .then((overviewRes) => {
          if (overviewRes?.success && overviewRes.data) {
            setOverview(overviewRes.data);
            setStats({
              rsm: overviewRes.data.hierarchy?.rsm || 0,
              asm: overviewRes.data.hierarchy?.asm || 0,
              bsm: overviewRes.data.hierarchy?.bsm || 0,
              shops: overviewRes.data.shops?.total || 0,
              customers: overviewRes.data.customers?.total || 0,
            } as any);
          }
        })
        .catch((err) => {
          console.error('Error fetching overview:', err);
        })
        .finally(() => {
          setLoadingOverview(false);
        });

      // 2. Fetch Performance chart & shops summary concurrently
      const defaultPerfRole = currentUser.role === 'ZSM' ? 'RSM' : (currentUser.role === 'RSM' ? 'ASM' : (currentUser.role === 'ASM' ? 'BSM' : undefined));
      if (defaultPerfRole) {
        getHierarchyPerformance({ role: defaultPerfRole })
          .then((perfRes) => {
            if (perfRes?.success && perfRes.data) {
              setPerformance(perfRes.data.items || []);
              setPerformanceRole(perfRes.data.caller_role || '');
            }
          })
          .catch(console.error)
          .finally(() => {
            setLoadingPerformance(false);
          });
      } else if (currentUser.role === 'BSM') {
        getHierarchyShopReports({ limit: 8, sortBy: 'id', sortOrder: 'DESC' })
          .then((shopRes) => {
            if (shopRes?.success && Array.isArray(shopRes.data?.shops)) {
              const shopItems: PerformanceItem[] = shopRes.data.shops.map((s: any) => ({
                id: s.id,
                name: s.shop_name,
                role: 'SHOP',
                phone: s.contact_no || s.phone || null,
                status: s.status || 'Active',
                shops_count: 1,
                active_shops_count: s.status === 'Active' ? 1 : 0,
                coupons_count: s.total_coupons || s.customer_assigned_coupons || 0,
                customers_count: s.customer_count || 0,
                invoices_count: 0,
              }));
              setPerformance(shopItems);
              setPerformanceRole('SHOP');
            }
          })
          .catch(console.error)
          .finally(() => {
            setLoadingPerformance(false);
          });
      } else {
        setLoadingPerformance(false);
      }

      // 3. BSM Registration link if BSM role
      if (currentUser.role === 'BSM') {
        setLoadingLink(true);
        getBsmRegistrationLink()
          .then((res) => {
            if (res.success && res.data) {
              const origin = window.location.origin;
              setBsmLink(`${origin}${res.data.registrationUrl}`);
            }
          })
          .catch(console.error)
          .finally(() => setLoadingLink(false));
      }

      await overviewPromise;
    } catch (err: any) {
      setError(err.message || 'Error loading hierarchy dashboard');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = () => {
    if (!bsmLink) return;
    navigator.clipboard.writeText(bsmLink).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    });
  };

  const isBsm = user?.role === 'BSM';
  const isAsm = user?.role === 'ASM';
  const isRsm = user?.role === 'RSM';
  const isZsm = user?.role === 'ZSM';

  const userRole = (user?.role || '').toUpperCase();
  const isDiamond = userRole === 'ZSM' || userRole === 'DIAMOND';
  const isPlatinum = userRole === 'RSM' || userRole === 'PLATINUM';
  const isGold = userRole === 'ASM' || userRole === 'GOLD';

  return (
    <HierarchyDashboardLayout user={user}>
      <div className="space-y-5 sm:space-y-6 pb-6">
        {/* ── ERROR BANNER IF ANY ── */}
        {error && (
          <Alert type="error" title="Error Loading Dashboard">
            {error}
          </Alert>
        )}

        {/* ══════════════════════════════════════════════════════════════════════════
            1. TOP HEADER / WELCOME HERO (Compact & Professional Profile Summary)
        ══════════════════════════════════════════════════════════════════════════ */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-white via-[#F8FAFC] to-[#EEF2F6] border border-slate-200/90 shadow-xs p-5 sm:p-6">
          {/* Subtle Lotus Background Watermark */}
          <div className="absolute -right-6 -bottom-6 text-[#1557B0]/5 pointer-events-none select-none">
            <LotusWatermark className="w-52 h-52" />
          </div>

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            {/* Left Side: Welcome Identity & Profile Summary */}
            <div className="space-y-3 max-w-2xl">
              {/* Row 1: Badges (Welcome Back, Manager Level, Status) */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#1557B0] uppercase bg-[#1557B0]/10 px-2.5 py-0.5 rounded-md">
                  <Sparkles className="w-3 h-3 text-[#C79A3B]" />
                  WELCOME BACK
                </span>

                {/* Level Badge with distinct styling */}
                <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${
                  isDiamond 
                    ? 'bg-cyan-50 text-cyan-800 border-cyan-200/90' 
                    : isPlatinum 
                    ? 'bg-purple-50 text-purple-800 border-purple-200/90' 
                    : isGold 
                    ? 'bg-amber-50 text-amber-800 border-amber-200/90' 
                    : 'bg-slate-100 text-slate-800 border-slate-300'
                }`}>
                  <Award className="w-3 h-3 text-[#C79A3B]" />
                  {getHierarchyManagerLabel(user?.role)}
                </span>

                {/* Account Status Indicator */}
                <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                  (user?.status || 'Active') === 'Active'
                    ? 'text-emerald-700 bg-emerald-50 border-emerald-200/80'
                    : (user?.status === 'Suspended')
                    ? 'text-red-700 bg-red-50 border-red-200/80'
                    : 'text-slate-600 bg-slate-100 border-slate-200'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${
                    (user?.status || 'Active') === 'Active' ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                  }`} />
                  {user?.status || 'Active'} Account
                </span>
              </div>

              {/* Row 2: Manager Full Name & Portal Title */}
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A] tracking-tight">
                  {user?.full_name?.trim() || user?.name || 'Manager'}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5 font-medium">
                  {getHierarchyDashboardLabel(user?.role)} &bull; Track territory performance, manage retail shops and monitor coupon activity.
                </p>
              </div>

              {/* Row 3: Professional Compact Secondary Details (ID, Mobile, Territory, Quick Links) */}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-700">
                {/* Manager ID / Login ID */}
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/90 border border-slate-200/90 text-slate-800 font-mono font-bold shadow-2xs">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">ID</span>
                  <span>#{user?.id ?? '—'}</span>
                </span>

                {/* Registered Mobile Number */}
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/90 border border-slate-200/90 text-slate-800 font-medium shadow-2xs">
                  <Phone className="w-3.5 h-3.5 text-[#1557B0]" />
                  <span>{user?.phone || user?.mobile ? `+91 ${user?.phone || user?.mobile}` : '—'}</span>
                </span>

                {/* Assigned Territory Summary Chip */}
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/90 border border-slate-200/90 text-slate-800 font-medium shadow-2xs">
                  <MapPin className="w-3.5 h-3.5 text-[#C79A3B]" />
                  <span>
                    {user?.locations && user.locations.length > 0
                      ? isBsm
                        ? `${user.locations[0].location_name}${user.locations.length > 1 ? ` (+${user.locations.length - 1})` : ''}`
                        : `${user.locations.length} Authorized ${user.locations.length === 1 ? 'Location' : 'Locations'}`
                      : 'No Assigned Territory'}
                  </span>
                </span>

                {/* Refresh and View Profile Action Buttons */}
                <div className="flex items-center gap-2 ml-auto sm:ml-0">
                  <button
                    onClick={loadDashboardData}
                    disabled={loading || loadingOverview || loadingPerformance}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/90 border border-slate-200/90 text-[#1557B0] hover:text-[#0B1F3A] hover:bg-slate-50 font-semibold cursor-pointer shadow-2xs transition-colors shrink-0 disabled:opacity-60"
                    title="Refresh Dashboard Data"
                  >
                    <RefreshCw className={`w-3 h-3 shrink-0 ${loading || loadingOverview || loadingPerformance ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>

                  <Link
                    to="/hierarchy/profile"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/90 border border-slate-200/90 text-slate-600 hover:text-[#1557B0] hover:bg-slate-50 font-semibold shadow-2xs transition-colors shrink-0"
                    title="View & Edit Full Account Profile"
                  >
                    <User className="w-3 h-3 text-slate-400" />
                    <span>My Profile</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* Right Side: Dynamic Tier Metallic Badge & Motivational Brand Lockup */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 sm:gap-5 self-start lg:self-auto shrink-0">
              {/* Dynamic Tier Shield Badge */}
              <HierarchyBadgeLockup role={user?.role} className="w-16 h-20 sm:w-20 sm:h-22" />

              {/* Motivational Card Lockup */}
              <div className="bg-white/90 backdrop-blur-xs border border-slate-200/90 rounded-xl p-3.5 shadow-xs max-w-xs relative overflow-hidden">
                <div className="absolute right-0 bottom-0 text-[#1557B0]/10 pointer-events-none">
                  <LotusWatermark className="w-20 h-20" />
                </div>
                <div className="relative z-10 text-[12px] sm:text-[12.5px] font-medium text-slate-700 italic space-y-0.5">
                  <div>&ldquo;More Customers</div>
                  <div className="pl-2 text-[#1557B0] font-semibold">&bull; More Opportunities</div>
                  <div className="pl-4 text-[#0B1F3A] font-bold">&bull; Bigger Success&rdquo;</div>
                </div>
                <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[10px] font-semibold text-slate-400">
                  <span className="text-[#C79A3B]">BJ Dhanlakshmi Events</span>
                  <span>Corporate Territory</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════════════════
            MANAGERIAL DOWNLINE TIERS (For Diamond / Platinum / Gold Officers)
        ══════════════════════════════════════════════════════════════════════════ */}
        {!isBsm && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4">
            {isZsm && (
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                    Platinum Managers
                  </span>
                  <div className="text-2xl font-extrabold text-[#0B1F3A] mt-0.5">
                    {loadingOverview ? <Skeleton className="h-7 w-12" /> : (stats?.rsm ?? overview?.hierarchy?.rsm ?? 0)}
                  </div>
                  <span className="text-xs text-slate-500">Direct regional downline</span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                  <GitFork className="w-5 h-5" />
                </div>
              </div>
            )}
            {(isZsm || isRsm) && (
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                    Gold Managers
                  </span>
                  <div className="text-2xl font-extrabold text-[#0B1F3A] mt-0.5">
                    {loadingOverview ? <Skeleton className="h-7 w-12" /> : (stats?.asm ?? overview?.hierarchy?.asm ?? 0)}
                  </div>
                  <span className="text-xs text-slate-500">Territory area supervisors</span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
              </div>
            )}
            {(isZsm || isRsm || isAsm) && (
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                    Silver Managers
                  </span>
                  <div className="text-2xl font-extrabold text-[#0B1F3A] mt-0.5">
                    {loadingOverview ? <Skeleton className="h-7 w-12" /> : (stats?.bsm ?? overview?.hierarchy?.bsm ?? 0)}
                  </div>
                  <span className="text-xs text-slate-500">Operational branch managers</span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#1557B0] flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════════
            ASSIGNED TERRITORY LOCATIONS (Available for Silver, Gold, Platinum, Diamond)
        ══════════════════════════════════════════════════════════════════════════ */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1557B0] flex items-center justify-center">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#0B1F3A]">
                  {isBsm
                    ? 'Assigned Territory Locations'
                    : isAsm
                    ? 'Assigned Area Locations (Gold Territory)'
                    : isRsm
                    ? 'Assigned Regional Locations (Platinum Territory)'
                    : 'Assigned Zone Locations (Diamond Hierarchy)'}
                </h3>
                <p className="text-xs text-slate-500">
                  {isBsm
                    ? 'Your authorized operational branches for merchant registration and coupon tracking'
                    : isAsm
                    ? 'Authorized area locations managed across your downline Silver Branch Managers'
                    : isRsm
                    ? 'Authorized regional locations managed across your downline Area Supervisors & Silver Managers'
                    : 'Authoritative operational locations under your zonal corporate territory'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-[#1557B0] border border-blue-200/70">
                {user?.locations?.length || 0} Authorized {user?.locations?.length === 1 ? 'Location' : 'Locations'}
              </span>
              {user?.locations && user.locations.length > 12 && (
                <button
                  onClick={() => setShowAllLocations(!showAllLocations)}
                  className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                >
                  <span>{showAllLocations ? 'Show Less' : `Show All (${user.locations.length})`}</span>
                  {showAllLocations ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
          </div>

          {user?.locations && user.locations.length > 12 && showAllLocations && (
            <div className="pt-3">
              <div className="relative max-w-xs">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={locationSearch}
                  onChange={(e) => setLocationSearch(e.target.value)}
                  placeholder="Filter territory locations..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#1557B0]"
                />
              </div>
            </div>
          )}

          <div className="pt-3.5">
            {(!user?.locations || user.locations.length === 0) ? (
              <div className="py-4 text-center text-xs text-slate-500 italic bg-slate-50 rounded-xl border border-dashed border-slate-200">
                {isBsm
                  ? 'No territory locations currently assigned. Please contact your Gold Manager.'
                  : 'No operational locations registered under this hierarchy downline.'}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {(showAllLocations
                  ? user.locations.filter((loc: any) =>
                      locationSearch
                        ? loc.location_name.toLowerCase().includes(locationSearch.toLowerCase()) ||
                          (loc.base_name && loc.base_name.toLowerCase().includes(locationSearch.toLowerCase()))
                        : true
                    )
                  : user.locations.slice(0, 12)
                ).map((loc: any) => (
                  <button
                    type="button"
                    key={loc.id}
                    onClick={() => navigate(`/hierarchy/shops?territory=${loc.id}`)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-slate-800 hover:text-[#1557B0] border border-slate-200/90 text-xs font-semibold shadow-2xs transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 active:scale-95"
                    title={`Filter shops in ${loc.location_name}`}
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#1557B0] group-hover:scale-110 transition-transform" />
                    <span>{loc.location_name}</span>
                    {loc.base_name && loc.base_name !== loc.location_name && (
                      <span className="text-[10px] text-slate-400 group-hover:text-blue-500/70 font-normal">
                        ({loc.base_name})
                      </span>
                    )}
                    <ChevronRight className="w-3 h-3 text-slate-300 group-hover:text-[#1557B0] group-hover:translate-x-0.5 transition-all" />
                  </button>
                ))}
                {!showAllLocations && user.locations.length > 12 && (
                  <button
                    onClick={() => setShowAllLocations(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50/80 hover:bg-blue-100 border border-blue-200 text-[#1557B0] text-xs font-bold transition-colors cursor-pointer"
                  >
                    <span>+{user.locations.length - 12} More Locations</span>
                    <ChevronDown className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════════════════
            2. KPI SUMMARY CARDS (6 Metrics Grid - Balanced & Responsive)
        ══════════════════════════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5 sm:gap-4">
          {/* Card 1: My Shops / Territory Shops */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => navigate('/hierarchy/shops')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate('/hierarchy/shops');
              }
            }}
            className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-blue-300 hover:-translate-y-0.5 transition-all relative overflow-hidden flex flex-col justify-between cursor-pointer group focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 h-full"
          >
            <div className="absolute -right-3 -top-3 text-blue-600/5 pointer-events-none">
              <Store className="w-20 h-20" />
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#1557B0] group-hover:translate-x-0.5 transition-all absolute top-4 right-4" />
            <div>
              {/* 1. Icon Container */}
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1557B0] flex items-center justify-center mb-2.5 shrink-0 group-hover:scale-105 transition-transform">
                <Store className="w-4 h-4" />
              </div>
              {/* 2. Card Title (Consistent reserved height) */}
              <div className="h-9 flex items-start">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 leading-snug line-clamp-2">
                  {isBsm ? 'My Shops' : 'Territory Shops'}
                </span>
              </div>
              {/* 3. Main Numerical Value */}
              <div className="text-2xl font-extrabold text-[#0B1F3A] tracking-tight mt-1 leading-none truncate">
                {loadingOverview ? (
                  <Skeleton className="h-7 w-12" />
                ) : (
                  <span>{Number(overview?.shops?.total ?? stats?.shops ?? 0).toLocaleString('en-IN')}</span>
                )}
              </div>
            </div>
            {/* 4 & 5. Divider & Supporting Description */}
            <div className="mt-3 pt-2 border-t border-slate-100 min-h-[36px] flex items-start">
              <p className="text-[11px] text-slate-500 leading-snug line-clamp-2" title={overview?.shops ? `${overview.shops.active} Active • ${overview.shops.pending} Pending` : 'Assigned merchants'}>
                {overview?.shops
                  ? `${Number(overview.shops.active).toLocaleString('en-IN')} Active • ${Number(overview.shops.pending).toLocaleString('en-IN')} Pending`
                  : 'Assigned merchants'}
              </p>
            </div>
          </div>

          {/* Card 2: Total Customers */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => navigate('/hierarchy/customers')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate('/hierarchy/customers');
              }
            }}
            className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-purple-300 hover:-translate-y-0.5 transition-all relative overflow-hidden flex flex-col justify-between cursor-pointer group focus:outline-none focus:ring-2 focus:ring-purple-500/20 h-full"
          >
            <div className="absolute -right-3 -top-3 text-purple-600/5 pointer-events-none">
              <Users className="w-20 h-20" />
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-purple-600 group-hover:translate-x-0.5 transition-all absolute top-4 right-4" />
            <div>
              {/* 1. Icon Container */}
              <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center mb-2.5 shrink-0 group-hover:scale-105 transition-transform">
                <Users className="w-4 h-4" />
              </div>
              {/* 2. Card Title (Consistent reserved height) */}
              <div className="h-9 flex items-start">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 leading-snug line-clamp-2">
                  Total Customers
                </span>
              </div>
              {/* 3. Main Numerical Value */}
              <div className="text-2xl font-extrabold text-[#0B1F3A] tracking-tight mt-1 leading-none truncate">
                {loadingOverview ? (
                  <Skeleton className="h-7 w-14" />
                ) : (
                  <span>{Number(overview?.customers?.total ?? stats?.customers ?? 0).toLocaleString('en-IN')}</span>
                )}
              </div>
            </div>
            {/* 4 & 5. Divider & Supporting Description */}
            <div className="mt-3 pt-2 border-t border-slate-100 min-h-[36px] flex items-start">
              <p className="text-[11px] text-slate-500 leading-snug line-clamp-2" title="Linked via coupons">
                Linked via coupons
              </p>
            </div>
          </div>

          {/* Card 3: Total Coupons */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => navigate('/hierarchy/coupons/all')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate('/hierarchy/coupons/all');
              }
            }}
            className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-emerald-300 hover:-translate-y-0.5 transition-all relative overflow-hidden flex flex-col justify-between cursor-pointer group focus:outline-none focus:ring-2 focus:ring-emerald-500/20 h-full"
          >
            <div className="absolute -right-3 -top-3 text-emerald-600/5 pointer-events-none">
              <Ticket className="w-20 h-20" />
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all absolute top-4 right-4" />
            <div>
              {/* 1. Icon Container */}
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-2.5 shrink-0 group-hover:scale-105 transition-transform">
                <Ticket className="w-4 h-4" />
              </div>
              {/* 2. Card Title (Consistent reserved height) */}
              <div className="h-9 flex items-start">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 leading-snug line-clamp-2">
                  Total Coupons
                </span>
              </div>
              {/* 3. Main Numerical Value */}
              <div className="text-2xl font-extrabold text-[#0B1F3A] tracking-tight mt-1 leading-none truncate">
                {loadingOverview ? (
                  <Skeleton className="h-7 w-14" />
                ) : (
                  <span>{Number(overview?.coupons?.total ?? 0).toLocaleString('en-IN')}</span>
                )}
              </div>
            </div>
            {/* 4 & 5. Divider & Supporting Description */}
            <div className="mt-3 pt-2 border-t border-slate-100 min-h-[36px] flex items-start">
              <p className="text-[11px] text-slate-500 leading-snug line-clamp-2" title={overview?.coupons ? `${Number(overview.coupons.winners).toLocaleString('en-IN')} Winners • ${Number(overview.coupons.available).toLocaleString('en-IN')} Stock` : 'Active tickets'}>
                {overview?.coupons
                  ? `${Number(overview.coupons.winners).toLocaleString('en-IN')} Winners • ${Number(overview.coupons.available).toLocaleString('en-IN')} Stock`
                  : 'Active tickets'}
              </p>
            </div>
          </div>

          {/* Card 4: Assigned to Customer */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => navigate('/hierarchy/coupons/all?status=Assigned')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate('/hierarchy/coupons/all?status=Assigned');
              }
            }}
            className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-emerald-300 hover:-translate-y-0.5 transition-all relative overflow-hidden flex flex-col justify-between cursor-pointer group focus:outline-none focus:ring-2 focus:ring-emerald-500/20 h-full"
          >
            <div className="absolute -right-3 -top-3 text-emerald-600/5 pointer-events-none">
              <CheckCircle2 className="w-20 h-20" />
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all absolute top-4 right-4" />
            <div>
              {/* 1. Icon Container */}
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-2.5 shrink-0 group-hover:scale-105 transition-transform">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              {/* 2. Card Title (Consistent reserved height) */}
              <div className="h-9 flex items-start">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 leading-snug line-clamp-2">
                  Assigned to Customer
                </span>
              </div>
              {/* 3. Main Numerical Value */}
              <div className="text-2xl font-extrabold text-[#0B1F3A] tracking-tight mt-1 leading-none truncate">
                {loadingOverview ? (
                  <Skeleton className="h-7 w-14" />
                ) : (
                  <span>{Number(overview?.coupons?.assigned ?? 0).toLocaleString('en-IN')}</span>
                )}
              </div>
            </div>
            {/* 4 & 5. Divider & Supporting Description */}
            <div className="mt-3 pt-2 border-t border-slate-100 min-h-[36px] flex items-start">
              <p className="text-[11px] text-slate-500 leading-snug line-clamp-2" title="Issued to customers">
                Issued to customers
              </p>
            </div>
          </div>

          {/* Card 5: Available Stock */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => navigate('/hierarchy/coupons/inventory?status=Generated')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate('/hierarchy/coupons/inventory?status=Generated');
              }
            }}
            className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-amber-300 hover:-translate-y-0.5 transition-all relative overflow-hidden flex flex-col justify-between cursor-pointer group focus:outline-none focus:ring-2 focus:ring-amber-500/20 h-full"
          >
            <div className="absolute -right-3 -top-3 text-amber-600/5 pointer-events-none">
              <Ticket className="w-20 h-20" />
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-amber-600 group-hover:translate-x-0.5 transition-all absolute top-4 right-4" />
            <div>
              {/* 1. Icon Container */}
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-2.5 shrink-0 group-hover:scale-105 transition-transform">
                <Ticket className="w-4 h-4" />
              </div>
              {/* 2. Card Title (Consistent reserved height) */}
              <div className="h-9 flex items-start">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 leading-snug line-clamp-2">
                  Available Stock
                </span>
              </div>
              {/* 3. Main Numerical Value */}
              <div className="text-2xl font-extrabold text-[#0B1F3A] tracking-tight mt-1 leading-none truncate">
                {loadingOverview ? (
                  <Skeleton className="h-7 w-14" />
                ) : (
                  <span>{Number(overview?.coupons?.available ?? 0).toLocaleString('en-IN')}</span>
                )}
              </div>
            </div>
            {/* 4 & 5. Divider & Supporting Description */}
            <div className="mt-3 pt-2 border-t border-slate-100 min-h-[36px] flex items-start">
              <p className="text-[11px] text-slate-500 leading-snug line-clamp-2" title="Ready in shop inventory">
                Ready in shop inventory
              </p>
            </div>
          </div>

          {/* Card 6: Downline Team (or Authorized Locations for Silver) */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => navigate(isBsm ? '/hierarchy/shops' : '/hierarchy/team')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate(isBsm ? '/hierarchy/shops' : '/hierarchy/team');
              }
            }}
            className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-blue-300 hover:-translate-y-0.5 transition-all relative overflow-hidden flex flex-col justify-between cursor-pointer group focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 h-full"
          >
            <div className="absolute -right-3 -top-3 text-blue-600/5 pointer-events-none">
              {isBsm ? <MapPin className="w-20 h-20" /> : <GitFork className="w-20 h-20" />}
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#1557B0] group-hover:translate-x-0.5 transition-all absolute top-4 right-4" />
            <div>
              {/* 1. Icon Container */}
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1557B0] flex items-center justify-center mb-2.5 shrink-0 group-hover:scale-105 transition-transform">
                {isBsm ? <MapPin className="w-4 h-4" /> : <GitFork className="w-4 h-4" />}
              </div>
              {/* 2. Card Title (Consistent reserved height) */}
              <div className="h-9 flex items-start">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 leading-snug line-clamp-2">
                  {isBsm ? 'Territory Areas' : 'Downline Team'}
                </span>
              </div>
              {/* 3. Main Numerical Value */}
              <div className="text-2xl font-extrabold text-[#0B1F3A] tracking-tight mt-1 leading-none truncate">
                {loadingOverview ? (
                  <Skeleton className="h-7 w-12" />
                ) : (
                  <span>
                    {Number(
                      isBsm
                        ? user?.locations?.length ?? 0
                        : overview?.hierarchy?.descendant_users ?? 0
                    ).toLocaleString('en-IN')}
                  </span>
                )}
              </div>
            </div>
            {/* 4 & 5. Divider & Supporting Description */}
            <div className="mt-3 pt-2 border-t border-slate-100 min-h-[36px] flex items-start">
              <p className="text-[11px] text-slate-500 leading-snug line-clamp-2" title={isBsm ? 'Assigned locations' : 'Supervised managers'}>
                {isBsm ? 'Assigned locations' : 'Supervised managers'}
              </p>
            </div>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════════════════
            3 & 4. MIDDLE OPERATIONAL GRID (Territory Coupon Activity & Quick Actions)
            Clean Two-Column Layout: Left (Chart ~67%) | Right (Quick Actions ~33%)
        ══════════════════════════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* ── COL 1: Territory Coupon Activity Chart (8 cols on LG/XL = ~67% width) ── */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col justify-between">
            <div>
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1557B0] flex items-center justify-center shrink-0">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#0B1F3A] tracking-tight">
                      {isBsm ? 'Shop Coupon Activity' : 'Territory Coupon Activity'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isBsm
                        ? 'Coupon distribution across assigned retail shops'
                        : `Aggregated coupon distribution for ${getHierarchyRoleLabel(performanceRole) || 'team'}`}
                    </p>
                  </div>
                </div>

                {performance.length > 0 && (
                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                      {performance.length} {isBsm ? (performance.length === 1 ? 'Shop' : 'Shops') : (performance.length === 1 ? 'Officer' : 'Officers')}
                    </span>
                  </div>
                )}
              </div>

              {/* Chart Visual Content */}
              <div className="pt-3">
                {loadingPerformance ? (
                  <Skeleton className="h-64 sm:h-72 w-full rounded-xl" />
                ) : performance.length === 0 ? (
                  <div className="h-64 sm:h-72 flex flex-col items-center justify-center text-center p-5 bg-slate-50/60 rounded-xl border border-dashed border-slate-200">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#1557B0] flex items-center justify-center mb-2.5">
                      <BarChart3 className="w-5 h-5" />
                    </div>
                    <h4 className="text-xs sm:text-sm font-bold text-[#0B1F3A]">No Territory Activity Recorded</h4>
                    <p className="text-[11px] sm:text-xs text-slate-500 mt-1 max-w-sm">
                      {isBsm
                        ? 'Your assigned retail shops will appear here as they issue coupons to customers.'
                        : 'Subordinate records will be graphed here as downline teams register coupon activity.'}
                    </p>
                    {isBsm && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsRegisterModalOpen(true)}
                        className="mt-2.5 text-xs py-1"
                      >
                        Register First Shop
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="h-64 sm:h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={performance.slice(0, 8).map((p) => ({
                          name: p.name.length > 14 ? `${p.name.slice(0, 12)}...` : p.name,
                          fullName: p.name,
                          coupons: p.coupons_count || 0,
                          customers: p.customers_count || 0,
                        }))}
                        margin={{ top: 12, right: 16, left: -10, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 11, fill: '#64748B' }}
                          axisLine={{ stroke: '#E2E8F0' }}
                          tickLine={false}
                          interval={0}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#64748B' }}
                          axisLine={false}
                          tickLine={false}
                          allowDecimals={false}
                          tickFormatter={(val) => Number(val).toLocaleString('en-IN')}
                        />
                        <Tooltip
                          formatter={(value: any) => [Number(value).toLocaleString('en-IN'), 'Coupons Issued']}
                          labelFormatter={(label, payload) =>
                            payload?.[0]?.payload?.fullName || label
                          }
                          contentStyle={{
                            backgroundColor: '#0B1F3A',
                            border: 'none',
                            borderRadius: '10px',
                            color: '#fff',
                            fontSize: '12px',
                            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                          }}
                        />
                        <Bar
                          dataKey="coupons"
                          name="Coupons Issued"
                          fill="#1557B0"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={44}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>

            {/* Performance Summary Legend & Footer */}
            <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5 text-slate-600 font-medium text-[11px]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1557B0]" />
                  Coupons Issued
                </span>
                <span className="text-[11px] text-slate-400">
                  Top {Math.min(performance.length, 8)} performers
                </span>
              </div>
              <Link
                to={isBsm ? '/hierarchy/shops' : '/hierarchy/reports'}
                className="text-[#1557B0] hover:text-[#0B1F3A] font-semibold flex items-center gap-1 hover:underline text-[11px]"
              >
                <span>View Full Details</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* ── COL 2: Quick Actions (4 cols on LG/XL = ~33% width) ── */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2.5 pb-3.5 border-b border-slate-100">
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#0B1F3A] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-[#C79A3B]" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-[#0B1F3A] tracking-tight">
                    Quick Actions
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Direct territory operational shortcuts
                  </p>
                </div>
              </div>

              {/* Actions List */}
              <div className="pt-3.5 space-y-2.5">
                {/* 1. Primary Action: Issue Coupons */}
                <button
                  type="button"
                  onClick={() => navigate('/hierarchy/coupons/distribution')}
                  className="w-full bg-[#1557B0] hover:bg-[#114690] text-white font-bold p-2.5 sm:p-3 rounded-xl flex items-center justify-between shadow-2xs hover:shadow-xs transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-[#1557B0]/30"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <Ticket className="w-4 h-4 text-white" />
                    </div>
                    <div className="text-left min-w-0">
                      <div className="text-xs font-bold tracking-tight">Issue Coupons</div>
                      <div className="text-[10px] text-blue-100/80 truncate">Distribute inventory downline</div>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-white/80 group-hover:translate-x-0.5 transition-transform shrink-0" />
                </button>

                {/* 2. Action: Register Shop (BSM modal trigger only) */}
                {isBsm && (
                  <button
                    type="button"
                    onClick={() => setIsRegisterModalOpen(true)}
                    className="w-full bg-white hover:bg-slate-50 hover:border-blue-300 border border-slate-200/80 text-slate-800 font-semibold p-2.5 rounded-xl flex items-center justify-between shadow-2xs hover:shadow-xs transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#1557B0] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        <Store className="w-4 h-4" />
                      </div>
                      <div className="text-left min-w-0">
                        <div className="text-xs font-bold text-[#0B1F3A] group-hover:text-[#1557B0] transition-colors">Register Shop</div>
                        <div className="text-[10px] text-slate-400 truncate">Onboard merchant to account</div>
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#1557B0] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                )}

                {/* 3. Action: View Customers */}
                <button
                  type="button"
                  onClick={() => navigate('/hierarchy/customers')}
                  className="w-full bg-white hover:bg-slate-50 hover:border-purple-300 border border-slate-200/80 text-slate-800 font-semibold p-2.5 rounded-xl flex items-center justify-between shadow-2xs hover:shadow-xs transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="text-left min-w-0">
                      <div className="text-xs font-bold text-[#0B1F3A] group-hover:text-purple-700 transition-colors">View Customers</div>
                      <div className="text-[10px] text-slate-400 truncate">Customer records & coupon history</div>
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-purple-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>

                {/* 4. Action: My Shops / Territory Shops */}
                <button
                  type="button"
                  onClick={() => navigate('/hierarchy/shops')}
                  className="w-full bg-white hover:bg-slate-50 hover:border-amber-300 border border-slate-200/80 text-slate-800 font-semibold p-2.5 rounded-xl flex items-center justify-between shadow-2xs hover:shadow-xs transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <Store className="w-4 h-4" />
                    </div>
                    <div className="text-left min-w-0">
                      <div className="text-xs font-bold text-[#0B1F3A] group-hover:text-amber-700 transition-colors">
                        {isBsm ? 'My Shops' : 'Territory Shops'}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">Retailer network & stock balance</div>
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>

                {/* 5. Action: View Reports (Non-BSM only) */}
                {!isBsm && (
                  <button
                    type="button"
                    onClick={() => navigate('/hierarchy/reports')}
                    className="w-full bg-white hover:bg-slate-50 hover:border-blue-300 border border-slate-200/80 text-slate-800 font-semibold p-2.5 rounded-xl flex items-center justify-between shadow-2xs hover:shadow-xs transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="text-left min-w-0">
                        <div className="text-xs font-bold text-[#0B1F3A] group-hover:text-[#1557B0] transition-colors">View Reports</div>
                        <div className="text-[10px] text-slate-400 truncate">Analytics, export & performance</div>
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#1557B0] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Authorized Shortcuts</span>
              </span>
              <span className="font-semibold text-[#1557B0]">4 Actions</span>
            </div>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════════════════
            6. SHOP REGISTRATION (Silver Dedicated Onboarding)
        ══════════════════════════════════════════════════════════════════════════ */}
        {isBsm && (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 pb-3.5 border-b border-slate-100">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1557B0] flex items-center justify-center shrink-0">
                  <Store className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-[#0B1F3A]">Shop Registration</h3>
                  <p className="text-xs text-slate-500">
                    Share your registration link with shop owners to register their shop under your account.
                  </p>
                </div>
              </div>

              <div className="pt-3.5 space-y-2.5">
                <label className="text-xs font-semibold text-slate-700 block">
                  Your Shop Registration Link
                </label>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={loadingLink ? 'Generating secure registration link...' : bsmLink}
                    placeholder="Loading registration link..."
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-mono text-slate-800 select-all focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20"
                  />

                    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                    <Button
                      variant="outline"
                      onClick={handleCopyLink}
                      disabled={!bsmLink || loadingLink}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 text-xs font-semibold shadow-xs whitespace-nowrap shrink-0"
                    >
                      {copiedLink ? (
                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Copy className="w-4 h-4 text-slate-600 shrink-0" />
                      )}
                      <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                    </Button>

                    <Button
                      variant="primary"
                      onClick={() => setIsRegisterModalOpen(true)}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 text-xs font-semibold shadow-xs bg-[#1557B0] hover:bg-[#0F4591] active:bg-[#0D3B7C] whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="w-4 h-4 shrink-0" />
                      <span>Register Shop</span>
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>
                  Shops register directly under your Silver account (<strong>{user?.name}</strong>)
                </span>
              </span>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════════
            8. MY SHOPS PERFORMANCE TABLE (Compact Overview)
        ══════════════════════════════════════════════════════════════════════════ */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#1557B0] flex items-center justify-center shrink-0">
                <Store className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#0B1F3A] tracking-tight">
                  {isBsm ? 'My Assigned Shops' : 'Territory Shops Summary'}
                </h3>
                <p className="text-xs text-slate-500">Directly assigned retail merchants and performance</p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <button
                type="button"
                onClick={handleExportDashboardShops}
                disabled={exportingShops || loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-emerald-600/40 text-emerald-800 bg-emerald-50/50 hover:bg-emerald-100/60 rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50 shrink-0"
                title="Download territory shops as Excel spreadsheet"
              >
                <Download className={`w-3.5 h-3.5 text-emerald-700 ${exportingShops ? 'animate-bounce' : ''}`} />
                <span>{exportingShops ? 'Exporting...' : 'Export Excel'}</span>
              </button>
              <Link
                to="/hierarchy/shops"
                className="text-xs font-semibold text-[#1557B0] hover:underline flex items-center gap-1 shrink-0"
              >
                <span>View All Shops</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {dashboardExportError && (
            <div className="mt-3 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center justify-between">
              <span>{dashboardExportError}</span>
              <button onClick={() => setDashboardExportError('')} className="text-red-500 hover:text-red-800 font-bold ml-2 cursor-pointer">✕</button>
            </div>
          )}

          <div className="pt-3">
            {loadingPerformance ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-lg" />
                ))}
              </div>
            ) : performance.length === 0 ? (
              <div className="py-6 text-center flex flex-col items-center justify-center">
                <Store className="w-8 h-8 text-slate-300 mb-1.5" />
                <p className="text-xs sm:text-sm font-semibold text-slate-700">No shops assigned yet</p>
                <p className="text-[11px] text-slate-400 mt-0.5 max-w-sm">
                  Register retail shops using your dedicated registration link to begin tracking performance.
                </p>
                {isBsm && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsRegisterModalOpen(true)}
                    className="mt-2.5 text-xs py-1"
                  >
                    Register Shop Now
                  </Button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-400 uppercase text-[10px] font-bold tracking-wider">
                      <th className="pb-2 font-semibold">Shop Name</th>
                      <th className="pb-2 font-semibold">Status</th>
                      <th className="pb-2 font-semibold text-center">Customers</th>
                      <th className="pb-2 font-semibold text-right">Coupons</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {performance.slice(0, 5).map((shop) => (
                      <tr
                        key={shop.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => navigate(`/hierarchy/shops?search=${encodeURIComponent(shop.name)}`)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            navigate(`/hierarchy/shops?search=${encodeURIComponent(shop.name)}`);
                          }
                        }}
                        className="hover:bg-blue-50/50 cursor-pointer transition-colors group focus:outline-none focus:bg-blue-50"
                        title={`View ${shop.name} in Territory Retail Shops`}
                      >
                        <td className="py-2.5 pr-3 font-semibold text-[#0B1F3A] group-hover:text-[#1557B0] transition-colors">
                          <div className="truncate max-w-[200px] sm:max-w-xs flex items-center gap-1.5">
                            <span>{shop.name}</span>
                            <ChevronRight className="w-3 h-3 text-slate-300 group-hover:text-[#1557B0] group-hover:translate-x-0.5 transition-all opacity-0 group-hover:opacity-100 shrink-0" />
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full">
                            {shop.status || 'Active'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-600 font-medium">
                          {shop.customers_count || 0}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-bold text-[#1557B0]">
                          {shop.coupons_count || 0}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════════════════
            9 & 10. CUSTOMERS & REPORTS SUMMARY (2-Column Grid)
        ══════════════════════════════════════════════════════════════════════════ */}
        <div className={`grid grid-cols-1 ${!isBsm ? 'md:grid-cols-2' : ''} gap-5`}>
          {/* Customers Summary Card */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => navigate('/hierarchy/customers')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate('/hierarchy/customers');
              }
            }}
            className="bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md hover:border-purple-300 transition-all p-5 flex flex-col justify-between cursor-pointer group focus:outline-none focus:ring-2 focus:ring-purple-500/20"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#0B1F3A] group-hover:text-purple-700 transition-colors">Territory Customers</h3>
                    <p className="text-xs text-slate-500">Participants linked through coupon issuance</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-purple-600 group-hover:translate-x-0.5 transition-all" />
              </div>

              <div className="bg-slate-50 rounded-xl p-3.5 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Total Registered Customers
                  </div>
                  <div className="text-xl font-extrabold text-[#0B1F3A]">
                    {overview?.customers?.total ?? stats?.customers ?? 0}
                  </div>
                </div>
                <span className="text-[10px] font-semibold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-full">
                  Territory Scoped
                </span>
              </div>
            </div>

            <div className="pt-3.5 mt-3 border-t border-slate-100">
              <Button
                variant="outline"
                fullWidth
                onClick={(e) => {
                  e.stopPropagation();
                  navigate('/hierarchy/customers');
                }}
                className="text-xs py-1.5 flex items-center justify-center gap-1.5 group-hover:border-purple-300 group-hover:text-purple-700"
              >
                <span>View All Customers</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {/* Reports & Analytics Summary Card (Non-BSM Only) */}
          {!isBsm && (
            <div
              role="button"
              tabIndex={0}
              onClick={() => navigate('/hierarchy/reports')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigate('/hierarchy/reports');
                }
              }}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md hover:border-blue-300 transition-all p-5 flex flex-col justify-between cursor-pointer group focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1557B0] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-[#0B1F3A] group-hover:text-[#1557B0] transition-colors">Reports & Analytics</h3>
                      <p className="text-xs text-slate-500">Review territory shops, customers, coupons and operational reports</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#1557B0] group-hover:translate-x-0.5 transition-all" />
                </div>

                <div className="bg-slate-50 rounded-xl p-3.5 flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                      Coupons In Circulation
                    </div>
                    <div className="text-xl font-extrabold text-[#0B1F3A]">
                      {overview?.coupons?.assigned || overview?.coupons?.total || 0}
                    </div>
                  </div>
                  <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                    {overview?.coupons?.available || 0} In Stock
                  </span>
                </div>
              </div>

              <div className="pt-3.5 mt-3 border-t border-slate-100">
                <Button
                  variant="outline"
                  fullWidth
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate('/hierarchy/reports');
                  }}
                  className="text-xs py-1.5 flex items-center justify-center gap-1.5 group-hover:border-blue-300 group-hover:text-[#1557B0]"
                >
                  <span>View Detailed Reports</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* ══════════════════════════════════════════════════════════════════════════
            11. EXECUTIVE BOTTOM FOOTER: "YOUR PERFORMANCE AT A GLANCE"
        ══════════════════════════════════════════════════════════════════════════ */}
        <div className="relative overflow-hidden bg-gradient-to-r from-blue-50/60 via-white to-blue-50/40 border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs">
          {/* Subtle Lotus Background Watermark */}
          <div className="absolute right-2 -bottom-2 text-[#1557B0]/10 pointer-events-none">
            <LotusWatermark className="w-24 h-24" />
          </div>

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            {/* Title Lockup */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="w-9 h-9 rounded-xl bg-[#1557B0]/10 text-[#1557B0] flex items-center justify-center shrink-0">
                <Award className="w-4 h-4 text-[#C79A3B]" />
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-[#0B1F3A]">Your Performance at a Glance</h4>
                <p className="text-[11px] text-slate-500">Live operational territory totals</p>
              </div>
            </div>

            {/* Metric Chips Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-5 flex-1 max-w-2xl">
              {/* Available Stock */}
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-[#1557B0] flex items-center justify-center shrink-0">
                  <Sparkles className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Available Stock
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-[#0B1F3A] truncate">
                    {overview?.coupons?.available || 0}
                  </div>
                </div>
              </div>

              {/* Total Coupons */}
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <Ticket className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Coupons
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-[#0B1F3A]">
                    {overview?.coupons?.assigned || overview?.coupons?.total || 0}
                  </div>
                </div>
              </div>

              {/* Active Shops */}
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
                  <Store className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Shops
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-[#0B1F3A]">
                    {overview?.shops?.active || 0}
                  </div>
                </div>
              </div>

              {/* Total Customers */}
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                  <Users className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Customers
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-[#0B1F3A]">
                    {overview?.customers?.total || 0}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Brand Badge */}
            <div className="hidden xl:flex flex-col items-end shrink-0 pl-4 border-l border-slate-200/80">
              <span className="text-xs sm:text-sm font-serif italic font-bold text-[#1557B0]">
                Growing Together
              </span>
              <span className="text-[10px] font-semibold text-[#C79A3B] uppercase tracking-wider">
                BJ Dhanlakshmi Events
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── BSM SHOP REGISTRATION MODAL ── */}
      {isBsm && (
        <BsmShopRegistrationModal
          isOpen={isRegisterModalOpen}
          onClose={() => setIsRegisterModalOpen(false)}
          onSuccess={loadDashboardData}
        />
      )}
    </HierarchyDashboardLayout>
  );
}
