import React, { useState, useEffect, useCallback } from 'react';
import { Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Ticket, 
  Users,
  User,
  Settings, 
  LogOut, 
  Menu, 
  X, 
  TrendingUp, 
  FileText,
  Globe,
  Store,
  ShieldCheck,
  Clock,
  AlertCircle,
  PhoneCall,
  ArrowUpRight,
  ArrowRight,
  RefreshCw,
  PackageCheck,
  Layers,
  Sparkles,
  ShoppingBag,
  Trophy
} from 'lucide-react';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, LineChart, Line, Legend
} from 'recharts';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';
import CustomersView from './CustomersView';
import CouponGeneratorView from './retailer/CouponGeneratorView';
import { clearAuthStorage } from '../utils/authSession';
import InvoicesView from './retailer/InvoicesView';
import ProfileView from './retailer/ProfileView';
import SettingsView from './retailer/SettingsView';
import BuyCouponsView from './retailer/BuyCouponsView';
import RetailerWinnersView from './retailer/RetailerWinnersView';

interface RetailerProfile {
  id?: number;
  shop_name?: string;
  owner_name?: string;
  contact_no?: string;
  email?: string | null;
  status?: string;
  payment_status?: string;
  event_fees?: string | number;
  package_id?: number | null;
  category?: string;
  city?: string;
  location_id?: number | null;
  location_name?: string | null;
  bsm_id?: number | null;
  silver_name?: string | null;
  bsm_name?: string | null;
}

interface EventPackage {
  id: number;
  name: string;
  registration_base_fee: string | number;
  coupon_count: number;
  is_unlimited_coupons: number;
  single_coupon_price?: string | number;
}

function DashboardMain() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  const [dashboardStats, setDashboardStats] = useState<any>({
    totalCustomers: 0,
    totalSales: 0,
    totalCoupons: 0,
    usedCoupons: 0,
    salesData: [{ name: 'Today', sales: 0 }],
    couponData: [{ name: 'Week 1', issued: 0, redeemed: 0 }],
    customerGrowth: [{ name: 'Today', customers: 0 }]
  });

  const [profile, setProfile] = useState<RetailerProfile | null>(null);
  const [packages, setPackages] = useState<EventPackage[]>([]);
  const [invoicesCount, setInvoicesCount] = useState<number>(0);
  const [recentCustomers, setRecentCustomers] = useState<any[]>([]);
  const [couponActivity, setCouponActivity] = useState<any[]>([]);
  const [singleCouponRate, setSingleCouponRate] = useState<number | null>(null);
  const [singleCouponAvailable, setSingleCouponAvailable] = useState<boolean>(true);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setApiError(null);

    const storedRetailer = JSON.parse(localStorage.getItem('retailer') || '{}');
    if (!storedRetailer?.id) {
      setLoading(false);
      return;
    }

    const authHeaders: Record<string, string> = {};
    const retToken = localStorage.getItem('retailerToken') || storedRetailer.token;
    if (retToken) authHeaders['Authorization'] = `Bearer ${retToken}`;
    if (storedRetailer?.id) authHeaders['x-retailer-id'] = String(storedRetailer.id);
    if (storedRetailer?.contact_no) authHeaders['x-retailer-contact'] = String(storedRetailer.contact_no);
    if (storedRetailer?.pin) authHeaders['x-retailer-pin'] = String(storedRetailer.pin);

    try {
      const [statsRes, profileRes, pkgsRes, invoicesRes, pricingRes] = await Promise.allSettled([
        fetch(`/api/retailer/dashboard-stats?retailer_id=${storedRetailer.id}`),
        fetch(`/api/retailer/profile?id=${storedRetailer.id}`),
        fetch('/api/event-packages'),
        fetch(`/api/invoices?retailer_id=${storedRetailer.id}`),
        fetch(`/api/retailer/coupon-purchase-info?retailer_id=${storedRetailer.id}`, { headers: authHeaders })
      ]);

      // 1. Dashboard Stats
      if (statsRes.status === 'fulfilled' && statsRes.value.ok) {
        const statsData = await statsRes.value.json();
        setDashboardStats(statsData);
        setRecentCustomers(Array.isArray(statsData.recentCustomers) ? statsData.recentCustomers : []);
        setCouponActivity(Array.isArray(statsData.couponActivity) ? statsData.couponActivity : []);
      } else {
        console.warn('Dashboard stats request failed or returned non-200');
      }

      // 2. Profile
      if (profileRes.status === 'fulfilled' && profileRes.value.ok) {
        const profileData = await profileRes.value.json();
        if (profileData && !profileData.error) {
          if (profileData.status && profileData.status !== 'Active') {
            localStorage.removeItem('retailer');
            localStorage.removeItem('retailerToken');
            navigate('/login');
            return;
          }
          setProfile(profileData);
        } else {
          setProfile(storedRetailer);
        }
      } else {
        setProfile(storedRetailer);
      }

      // 3. Event Packages
      if (pkgsRes.status === 'fulfilled' && pkgsRes.value.ok) {
        const pkgsData = await pkgsRes.value.json();
        if (Array.isArray(pkgsData)) {
          setPackages(pkgsData);
        }
      }

      // 4. Invoices
      if (invoicesRes.status === 'fulfilled' && invoicesRes.value.ok) {
        const invData = await invoicesRes.value.json();
        if (invData && Array.isArray(invData.invoices)) {
          setInvoicesCount(invData.invoices.length);
        }
      }

      // 5. Authoritative Single Coupon Pricing
      if (pricingRes.status === 'fulfilled' && pricingRes.value.ok) {
        const pricingData = await pricingRes.value.json();
        if (pricingData && pricingData.success) {
          const rate = pricingData.price ?? pricingData.pricing?.price ?? pricingData.pricing?.singleCouponPrice;
          if (rate !== undefined && rate !== null) {
            setSingleCouponRate(Number(rate));
          }
          setSingleCouponAvailable(pricingData.available !== false && pricingData.pricing?.status !== 'Inactive');
        }
      }
    } catch (err: any) {
      console.error('Error loading dashboard data:', err);
      setApiError('Unable to load live dashboard statistics. Please verify your connection.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
    const interval = setInterval(loadDashboardData, 30000);
    return () => clearInterval(interval);
  }, [loadDashboardData]);

  // Determine current package details
  const currentPkg = packages.find(p => 
    p.id === profile?.package_id || 
    Number(p.registration_base_fee) === Number(profile?.event_fees)
  );

  const isUnlimitedCoupons = Boolean(currentPkg?.is_unlimited_coupons || Number(dashboardStats?.totalCoupons) >= 999999);
  const totalAllocatedCoupons = isUnlimitedCoupons ? 'Unlimited' : Number(dashboardStats?.totalCoupons || 0);
  const couponsIssued = Number(dashboardStats?.usedCoupons || 0);
  const remainingCoupons = isUnlimitedCoupons ? 'Unlimited' : Math.max(0, Number(dashboardStats?.totalCoupons || 0) - couponsIssued);

  const totalCustomers = Number(dashboardStats?.totalCustomers || 0);
  const totalSales = Number(dashboardStats?.totalSales || 0);

  return (
    <div className="space-y-6 pb-12">
      {/* ── Error Notification ── */}
      {apiError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-center justify-between text-sm text-red-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{apiError}</span>
          </div>
          <button
            onClick={loadDashboardData}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold hover:bg-red-700 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* ── Welcome Banner & Shop Status ── */}
      <div className="bg-gradient-to-r from-[#0B1F3A] to-[#1557B0] text-white rounded-2xl p-6 sm:p-8 shadow-sm border border-[#162B4D]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-white/10 text-[#C79A3B] border border-[#C79A3B]/30 flex items-center gap-1.5">
                <Store className="w-3 h-3" />
                <span>Official Merchant Portal</span>
              </span>
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                profile?.status === 'Active' 
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' 
                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
              }`}>
                {profile?.status || 'Active'}
              </span>
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                profile?.payment_status === 'Paid' 
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' 
                  : 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/30'
              }`}>
                Payment: {profile?.payment_status || 'Paid'}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {profile?.shop_name || 'Retailer Store'}
            </h1>
            <p className="text-xs sm:text-sm text-neutral-300 flex items-center gap-2 flex-wrap">
              <span>Proprietor: <strong className="text-white">{profile?.owner_name || 'Merchant Partner'}</strong></span>
              <span>•</span>
              <span>Contact: <strong className="text-white">{profile?.contact_no || 'N/A'}</strong></span>
            </p>
            <div className="text-xs sm:text-sm text-neutral-300 flex flex-col gap-0.5">
              <span>Silver: <strong className="text-white font-bold">{profile?.silver_name || profile?.bsm_name || '—'}</strong></span>
              <span>Territory Location: <strong className="text-amber-300 font-bold">{profile?.location_name || profile?.city || '—'}</strong></span>
            </div>
          </div>

          {/* Quick Action Button in Banner */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <Link
              to="/dashboard/buy-coupons"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm transition-colors border border-white/20 shadow-xs"
            >
              <ShoppingBag className="w-4 h-4 text-[#C79A3B]" />
              <span>Buy Single Coupons</span>
            </Link>
            <Link
              to="/dashboard/coupons"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#C79A3B] text-[#071426] font-bold text-sm hover:bg-[#B3862B] transition-colors shadow-md shadow-[#C79A3B]/20"
            >
              <Ticket className="w-4 h-4" />
              <span>Issue Lucky Coupon</span>
            </Link>
          </div>
        </div>
      </div>

      {/* ── Key Business Stat Cards (6 Grid) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {/* 1. Current Package */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 flex flex-col justify-between">
          <div className="flex items-center justify-between text-gray-500 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">Package</span>
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <PackageCheck className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-base font-extrabold text-gray-900 truncate" title={currentPkg?.name || 'Corporate Package'}>
              {currentPkg?.name || 'Standard Package'}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              {profile?.event_fees ? `₹${Number(profile.event_fees).toLocaleString('en-IN')}` : 'Active Enrollment'}
            </p>
          </div>
        </div>

        {/* 2. Coupon Allocation */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 flex flex-col justify-between">
          <div className="flex items-center justify-between text-gray-500 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">Allocation</span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-gray-900">
              {loading ? '...' : totalAllocatedCoupons.toString()}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              {isUnlimitedCoupons ? 'Unlimited Coupons' : 'Allocated quota'}
            </p>
          </div>
        </div>

        {/* 3. Coupons Issued */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 flex flex-col justify-between">
          <div className="flex items-center justify-between text-gray-500 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">Issued</span>
            <div className="p-2 bg-[#C79A3B]/10 text-[#C79A3B] rounded-xl">
              <Ticket className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-gray-900">
              {loading ? '...' : couponsIssued.toString()}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">To eligible buyers</p>
          </div>
        </div>

        {/* 4. Remaining Coupons */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 flex flex-col justify-between">
          <div className="flex items-center justify-between text-gray-500 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">Remaining</span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-emerald-700">
              {loading ? '...' : remainingCoupons.toString()}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">Available for issuance</p>
          </div>
        </div>

        {/* 5. Total Customers */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 flex flex-col justify-between">
          <div className="flex items-center justify-between text-gray-500 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">Customers</span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-gray-900">
              {loading ? '...' : totalCustomers.toString()}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">Verified shoppers</p>
          </div>
        </div>

        {/* 6. Total Sales */}
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 flex flex-col justify-between">
          <div className="flex items-center justify-between text-gray-500 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Sales</span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-extrabold text-gray-900 truncate">
              {loading ? '...' : `₹${totalSales.toLocaleString('en-IN')}`}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">Campaign turnover</p>
          </div>
        </div>
      </div>

      {/* ── Buy Coupons Dynamic Feature Card ── */}
      <div className="bg-gradient-to-r from-[#0B1F3A] to-[#1557B0] text-white p-5 sm:p-6 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs border border-[#162B4D]">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-[#C79A3B] text-[#071426] rounded-xl font-bold shadow-xs shrink-0">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-base tracking-tight">BUY COUPONS</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-white/10 text-[#C79A3B] border border-[#C79A3B]/30">
                Official Stock
              </span>
            </div>
            <p className="text-xs text-neutral-300 mt-1">
              {singleCouponAvailable === false ? (
                <span className="text-amber-300 font-semibold">Single coupon purchase temporarily unavailable</span>
              ) : (
                <>
                  Additional campaign coupons • Current rate:{' '}
                  <strong className="text-white font-bold">
                    ₹{singleCouponRate !== null ? singleCouponRate : 150} / coupon
                  </strong>
                </>
              )}
            </p>
          </div>
        </div>
        <Link
          to="/dashboard/buy-coupons"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#C79A3B] hover:bg-[#B3862B] text-[#071426] font-extrabold text-sm transition-all shadow-md shadow-[#C79A3B]/20"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Buy Coupons</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* ── Quick Actions Panel ── */}
      <div className="bg-white p-6 rounded-2xl shadow-xs border border-gray-100">
        <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-4 flex items-center gap-2">
          <span>Quick Store Actions</span>
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Link
            to="/dashboard/coupons"
            className="flex items-center gap-3 p-4 rounded-xl border border-gray-100 bg-gray-50/70 hover:bg-[#1557B0]/5 hover:border-[#1557B0]/30 transition-all group"
          >
            <div className="p-2.5 rounded-lg bg-[#C79A3B]/10 text-[#C79A3B] group-hover:bg-[#1557B0] group-hover:text-white transition-colors">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-gray-900 text-sm group-hover:text-[#1557B0]">Issue Coupons</div>
              <div className="text-xs text-gray-500">Assign lucky coupons</div>
            </div>
          </Link>

          <Link
            to="/dashboard/customers"
            className="flex items-center gap-3 p-4 rounded-xl border border-gray-100 bg-gray-50/70 hover:bg-[#1557B0]/5 hover:border-[#1557B0]/30 transition-all group"
          >
            <div className="p-2.5 rounded-lg bg-blue-100 text-blue-700 group-hover:bg-[#1557B0] group-hover:text-white transition-colors">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-gray-900 text-sm group-hover:text-[#1557B0]">Customer Records</div>
              <div className="text-xs text-gray-500">View customer roster</div>
            </div>
          </Link>

          <Link
            to="/dashboard/invoices"
            className="flex items-center gap-3 p-4 rounded-xl border border-gray-100 bg-gray-50/70 hover:bg-[#1557B0]/5 hover:border-[#1557B0]/30 transition-all group"
          >
            <div className="p-2.5 rounded-lg bg-emerald-100 text-emerald-700 group-hover:bg-[#1557B0] group-hover:text-white transition-colors">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-gray-900 text-sm group-hover:text-[#1557B0]">GST Invoices</div>
              <div className="text-xs text-gray-500">{invoicesCount} tax documents</div>
            </div>
          </Link>

          <Link
            to="/dashboard/profile"
            className="flex items-center gap-3 p-4 rounded-xl border border-gray-100 bg-gray-50/70 hover:bg-[#1557B0]/5 hover:border-[#1557B0]/30 transition-all group"
          >
            <div className="p-2.5 rounded-lg bg-purple-100 text-purple-700 group-hover:bg-[#1557B0] group-hover:text-white transition-colors">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-gray-900 text-sm group-hover:text-[#1557B0]">Store Profile</div>
              <div className="text-xs text-gray-500">Business credentials</div>
            </div>
          </Link>
        </div>
      </div>

      {/* ── Official Campaign Guidance Banner ── */}
      <div className="bg-[#0B1F3A]/5 border border-[#1557B0]/15 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-gray-700">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-[#1557B0] text-white shrink-0 mt-0.5 sm:mt-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-[#0B1F3A] text-sm">
              Dhanlakshmi Festive Retail Campaign Verification
            </div>
            <p className="text-gray-600 mt-0.5 leading-relaxed">
              Every coupon generated directly enrolls your customer in the scheduled festival mega draw. Ensure genuine mobile verification for prize claim validity.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4 shrink-0 text-xs font-semibold text-gray-600">
          <div className="flex items-center gap-1.5">
            <PhoneCall className="w-3.5 h-3.5 text-[#C79A3B]" />
            <span>Support: <strong className="text-gray-900">+91 89838 89883</strong></span>
          </div>
        </div>
      </div>

      {/* ── Analytics Visualizations ── */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Sales Analytics Chart */}
        <div className="bg-white p-6 rounded-2xl shadow-xs border border-gray-100">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#1557B0]" />
              <span>{t('retailerDashboardMain.salesAnalytics', 'Sales Analytics (₹)')}</span>
            </h3>
            <span className="text-xs text-gray-400">Live Turnover</span>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dashboardStats.salesData || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1557B0" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#1557B0" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#6B7280', fontSize: 12}} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#6B7280', fontSize: 12}} />
                <Tooltip 
                  formatter={(val: any) => [`₹${Number(val || 0).toLocaleString('en-IN')}`, 'Sales']}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} 
                />
                <Area type="monotone" dataKey="sales" stroke="#1557B0" strokeWidth={3} fillOpacity={1} fill="url(#colorSales)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Weekly Coupon Analytics */}
        <div className="bg-white p-6 rounded-2xl shadow-xs border border-gray-100">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <Ticket className="w-4 h-4 text-[#C79A3B]" />
              <span>{t('retailerDashboardMain.couponAnalytics', 'Coupon Analytics (Weekly)')}</span>
            </h3>
            <span className="text-xs text-gray-400">Weekly Issuance</span>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dashboardStats.couponData || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#6B7280', fontSize: 12}} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#6B7280', fontSize: 12}} />
                <Tooltip cursor={{fill: '#F3F4F6'}} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '15px' }} />
                <Bar dataKey="issued" name={t('retailerDashboardMain.issued', 'Issued')} fill="#C79A3B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="redeemed" name={t('retailerDashboardMain.redeemed', 'Redeemed')} fill="#0B1F3A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Customer Growth Line Chart */}
        <div className="bg-white p-6 rounded-2xl shadow-xs border border-gray-100 lg:col-span-2">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600" />
              <span>{t('retailerDashboardMain.customerGrowth', 'Customer Growth (This Week)')}</span>
            </h3>
            <span className="text-xs text-gray-400">Registrations</span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dashboardStats.customerGrowth || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#6B7280', fontSize: 12}} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#6B7280', fontSize: 12}} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                <Line type="monotone" dataKey="customers" stroke="#10B981" strokeWidth={3} dot={{r: 4, strokeWidth: 2}} activeDot={{r: 6}} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ── Recent Activity Tables ── */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Recent Customers */}
        <div className="bg-white p-6 rounded-2xl shadow-xs border border-gray-100 text-sm">
          <div className="flex justify-between items-center mb-6">
            <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-600" />
              <span>Recent Customers</span>
            </h3>
            <Link to="/dashboard/customers" className="text-xs font-bold text-[#1557B0] hover:underline flex items-center gap-1">
              <span>View All</span>
              <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>

          {recentCustomers.length === 0 ? (
            <div className="py-8 text-center text-gray-400 text-xs">
              <Users className="w-8 h-8 mx-auto mb-2 text-gray-300 stroke-1" />
              <p>No registered customers yet.</p>
              <p className="mt-1 text-gray-400">Issue coupons to automatically enroll customer records.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {recentCustomers.slice(0, 5).map((customer: any) => (
                <div key={customer.id} className="py-3 flex justify-between items-center">
                  <div>
                    <h5 className="font-semibold text-gray-900">{customer.name}</h5>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <span>{customer.mobile}</span>
                      <span>• Loan: <span className="font-mono font-medium text-gray-700">{customer.loan_number || '—'}</span></span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-xs font-semibold">
                    Verified
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Coupon Activity */}
        <div className="bg-white p-6 rounded-2xl shadow-xs border border-gray-100 text-sm">
          <div className="flex justify-between items-center mb-6">
            <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
              <Ticket className="w-4 h-4 text-[#C79A3B]" />
              <span>Recent Coupon Activity</span>
            </h3>
            <Link to="/dashboard/coupons" className="text-xs font-bold text-[#1557B0] hover:underline flex items-center gap-1">
              <span>View All</span>
              <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>

          {couponActivity.length === 0 ? (
            <div className="py-8 text-center text-gray-400 text-xs">
              <Ticket className="w-8 h-8 mx-auto mb-2 text-gray-300 stroke-1" />
              <p>No coupon activity recorded yet.</p>
              <p className="mt-1 text-gray-400">Issued coupons will appear here in real-time.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {couponActivity.slice(0, 5).map((coupon: any) => (
                <div key={coupon.id} className="py-3 flex justify-between items-center">
                  <div>
                    <h5 className="font-semibold font-mono text-gray-900 tracking-wide">{coupon.serial_no}</h5>
                    <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3 text-gray-400" />
                      <span>{coupon.time || 'Assigned'}</span>
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-xs font-semibold">
                    {coupon.status || 'Active'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [retailer, setRetailer] = useState<any>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();

  useEffect(() => {
    const data = localStorage.getItem('retailer');
    if (data) {
      try {
        setRetailer(JSON.parse(data));
      } catch {
        navigate('/login');
      }
    } else {
      navigate('/login');
    }
  }, [navigate]);

  const handleLogout = () => {
    clearAuthStorage('RETAILER');
    navigate('/login');
  };

  const navItems = [
    { name: t('dashboard.dashboard', 'Dashboard'), path: '/dashboard', icon: LayoutDashboard },
    { name: t('dashboard.issueCoupons', 'Issue Coupons'), path: '/dashboard/coupons', icon: Ticket },
    { name: t('dashboard.buyCoupons', 'Buy Coupons'), path: '/dashboard/buy-coupons', icon: ShoppingBag },
    { name: 'Customers', path: '/dashboard/customers', icon: Users },
    { name: t('dashboard.winners', 'Winners'), path: '/dashboard/winners', icon: Trophy },
    { name: t('dashboard.myInvoices', 'My Invoices'), path: '/dashboard/invoices', icon: FileText },
    { name: t('dashboard.myProfile', 'My Profile'), path: '/dashboard/profile', icon: User },
    { name: t('dashboard.settings', 'Settings'), path: '/dashboard/settings', icon: Settings },
  ];

  const currentLanguage = i18n.language || 'en';

  const changeLanguage = (e: React.ChangeEvent<HTMLSelectElement>) => {
    i18n.changeLanguage(e.target.value);
  };

  const hasRetailer = localStorage.getItem('retailer');
  if (!hasRetailer) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50 flex font-sans antialiased text-gray-900">
      {/* Sidebar Overlay (Mobile) */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-xs transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={`
        fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-white border-r border-gray-200 flex flex-col transition-transform duration-300
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        <div className="p-6 border-b border-gray-100 flex justify-between items-center">
          <div>
            <h2 className="text-xl font-extrabold text-[#0B1F3A] tracking-tight">Dhanlakshmi</h2>
            <p className="text-xs text-[#C79A3B] font-bold uppercase tracking-wider mt-0.5">Merchant Portal</p>
          </div>
          <button 
            className="lg:hidden text-gray-500 hover:text-gray-800 p-1" 
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 py-6 px-4 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Link 
                key={item.name} 
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-4 py-2.5 rounded-xl font-semibold text-sm transition-all ${
                  isActive 
                    ? 'bg-[#1557B0] text-white shadow-sm shadow-[#1557B0]/20' 
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </div>

        <div className="p-4 border-t border-gray-100 space-y-2">
          <div className="px-4 py-2 bg-gray-50 rounded-xl border border-gray-100 text-xs">
            <span className="text-gray-500 block">Logged in as:</span>
            <span className="font-bold text-gray-900 truncate block">{retailer?.shop_name || 'Retailer'}</span>
          </div>
          <button 
            onClick={handleLogout}
            className="flex items-center gap-3 px-4 py-2.5 rounded-xl font-semibold text-sm text-red-600 hover:bg-red-50 transition-colors w-full"
          >
            <LogOut className="w-4 h-4" />
            <span>{t('dashboard.logout', 'Logout')}</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="bg-white border-b border-gray-200 sticky top-0 z-30 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button 
              className="lg:hidden p-2 rounded-lg text-gray-600 hover:bg-gray-100"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-xl font-bold text-gray-900 hidden sm:block">
              {retailer?.shop_name || 'Store Dashboard'}
            </h1>
          </div>

          <div className="flex items-center gap-4">
            {/* Language Selector */}
            <div className="relative hidden md:flex items-center border border-gray-200 rounded-lg px-2.5 py-1 text-xs text-gray-700 bg-white">
              <Globe className="w-3.5 h-3.5 text-gray-500 mr-1.5" />
              <select
                title={t('dashboard.selectLang', 'Select Language')}
                value={currentLanguage}
                onChange={changeLanguage}
                className="bg-transparent text-xs font-semibold outline-none cursor-pointer"
              >
                <option value="en">English</option>
                <option value="hi">हिंदी</option>
                <option value="mr">मराठी</option>
              </select>
            </div>

            {/* Merchant Identity Badge */}
            <div className="flex gap-3 items-center border-l pl-4">
              <div className="w-9 h-9 rounded-full bg-[#1557B0] text-white flex items-center justify-center font-bold text-sm shadow-xs">
                {retailer?.shop_name ? retailer.shop_name.charAt(0).toUpperCase() : 'S'}
              </div>
              <div className="hidden md:block">
                <p className="text-xs font-bold text-gray-900 leading-tight">{retailer?.shop_name || 'Store'}</p>
                <p className="text-[11px] text-gray-500 font-mono">
                  {t('dashboard.retailerId', 'ID')}: #{retailer?.id ? `DML-${retailer.id}` : 'DML-000'}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          <Routes>
            <Route path="/" element={<DashboardMain />} />
            <Route path="/customers" element={<CustomersView />} />
            <Route path="/coupons" element={<CouponGeneratorView />} />
            <Route path="/buy-coupons" element={<BuyCouponsView />} />
            <Route path="/winners" element={<RetailerWinnersView />} />
            <Route path="/invoices" element={<InvoicesView />} />
            <Route path="/profile" element={<ProfileView />} />
            <Route path="/settings" element={<SettingsView />} />
            <Route path="*" element={<DashboardMain />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
