import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Store,
  Users,
  Ticket,
  IndianRupee,
  ShieldCheck,
  GitFork,
  ChevronRight,
  CheckCircle,
  RotateCw,
  Clock,
  ArrowUpRight,
  Calendar,
  Building2,
  Award,
  BarChart3,
  Info,
  AlertTriangle,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { Alert } from '../../components/ui/Alert';
import { Select } from '../../components/ui/Select';
import { ReportOverviewData, hierarchyService } from '../../services/hierarchyService';
import { useAdminDiamondScope } from '../../context/DiamondScopeContext';
import { useSystemSettings } from '../../context/SystemSettingsContext';
import { formatISTDate, formatISTTimeOnly } from '../../utils/timezone';
import { exportToExcel, buildExportFilename } from '../../utils/excelExport';
import { AdminExcelExportButton } from '../../components/admin/AdminExcelExportButton';
import { levelLabel } from '../../utils/levelLabels';

export function AdminOverview() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { selectedDiamond, selectedDiamondId, isAllDiamonds, selectedDiamondUser } = useAdminDiamondScope();
  const { applyRevenueAdjustment, pauseOperations, revenueTooltip } = useSystemSettings();

  const [data, setData] = useState<ReportOverviewData | null>(null);
  const [dashboardStats, setDashboardStats] = useState<any>(null);
  const [remainingCoupons, setRemainingCoupons] = useState<number>(0);
  const [drawDate, setDrawDate] = useState<string>('');
  const [drawDateLoading, setDrawDateLoading] = useState(false);
  const [drawDateMessage, setDrawDateMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [range, setRange] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [exportingSummary, setExportingSummary] = useState(false);
  const activeRequestRef = useRef(0);

  const handleExportSummaryExcel = async () => {
    if (!data) return;
    setExportingSummary(true);
    try {
      const scopeName = !isAllDiamonds && selectedDiamondUser ? selectedDiamondUser.name : 'All';
      const filename = buildExportFilename('Executive_Dashboard_Summary', scopeName);

      const kpiRows = [
        ['Total Retail Shops', Number(data.shops.total || 0), 'Registered Shops', scopeName],
        ['Active Retail Shops', Number(data.shops.active || 0), 'Active Status', scopeName],
        ['Total Customers', Number(data.customers.total || 0), 'Unique Customer Accounts', scopeName],
        ['Coupons Assigned', Number((data.coupons as any).issued || data.coupons.assigned || 0), 'Customer Assigned', scopeName],
        ['Total Invoices', Number(data.invoices.total_invoices || 0), 'Recorded Invoices', scopeName],
        ['Total Volume (₹)', parseFloat(String(data.invoices.total_revenue || 0)), 'Aggregate GMV', scopeName],
        [`${levelLabel('ZSM')} Officers`, Number(data.hierarchy.zsm || 0), 'Tier 1 Executive', scopeName],
        [`${levelLabel('RSM')} Officers`, Number(data.hierarchy.rsm || 0), 'Tier 2 Regional', scopeName],
        [`${levelLabel('ASM')} Officers`, Number(data.hierarchy.asm || 0), 'Tier 3 Area', scopeName],
        [`${levelLabel('BSM')} Officers`, Number(data.hierarchy.bsm || 0), 'Tier 4 Branch', scopeName],
      ];

      await exportToExcel({
        filename,
        sheetName: 'Executive KPI Summary',
        title: 'B.J. DHANLAKSHMI MAHAEVENTS — EXECUTIVE DASHBOARD SUMMARY',
        subtitle: `Scope: ${scopeName} | Period: ${range || 'All Time'} | Generated at: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`,
        columns: [
          { header: 'Metric Name', width: 28 },
          { header: 'Value', width: 18, align: 'right' },
          { header: 'Category / Description', width: 26 },
          { header: 'Operational Scope', width: 20 }
        ],
        rows: kpiRows
      });
    } catch (err: any) {
      alert(err.message || 'Failed to export executive summary to Excel');
    } finally {
      setExportingSummary(false);
    }
  };

  const loadData = useCallback(async (selectedRange = range) => {
    const requestId = ++activeRequestRef.current;
    setLoading(true);
    setError(null);

    const token =
      sessionStorage.getItem('admin_token') ||
      localStorage.getItem('token') ||
      localStorage.getItem('adminToken') ||
      '';
    const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    try {
      // 1. Fetch Authoritative H4.3 Overview Metrics
      const overviewPromise = hierarchyService.getOverviewReport({
        range: selectedRange || undefined,
        zsm_id: selectedDiamondId || undefined,
      });

      // 2. Fetch Dashboard Operational Stats (recent retailers, sales)
      const statsUrl = '/api/admin/dashboard-stats' + (selectedDiamondId ? `?zsm_id=${selectedDiamondId}` : '');
      const statsPromise = fetch(statsUrl, {
        headers: {
          ...authHeaders,
          ...(selectedDiamondId ? { 'X-Diamond-Scope': String(selectedDiamondId) } : {}),
        },
      }).then(res => res.json());

      // 3. Fetch Coupon Pool Status
      const couponUrl = '/api/admin/coupon-status' + (selectedDiamondId ? `?zsm_id=${selectedDiamondId}` : '');
      const couponPromise = fetch(couponUrl, {
        headers: {
          ...authHeaders,
          ...(selectedDiamondId ? { 'X-Diamond-Scope': String(selectedDiamondId) } : {}),
        },
      }).then(res => res.json());

      // 4. Fetch Draw Settings
      const drawPromise = fetch('/api/draw-settings').then(res => res.json());

      const [overviewRes, statsRes, couponRes, drawRes] = await Promise.all([
        overviewPromise,
        statsPromise.catch(() => null),
        couponPromise.catch(() => null),
        drawPromise.catch(() => null),
      ]);

      // Guard against race conditions and stale responses
      if (requestId !== activeRequestRef.current) {
        return;
      }

      if (overviewRes.success && (overviewRes.data?.overview || overviewRes.data)) {
        setData(overviewRes.data.overview || overviewRes.data);
      } else {
        setError(overviewRes.message || 'Failed to retrieve executive overview metrics.');
      }

      if (statsRes && typeof statsRes === 'object' && !statsRes.error) {
        setDashboardStats(statsRes);
      } else if (statsRes?.error) {
        setDashboardStats(null);
      }

      if (couponRes && typeof couponRes?.remainingCoupons === 'number') {
        setRemainingCoupons(couponRes.remainingCoupons);
      }

      if (drawRes?.draw_date) {
        setDrawDate(drawRes.draw_date);
      }

      const now = new Date();
      setLastUpdated(formatISTTimeOnly(now));
    } catch (err: any) {
      if (requestId === activeRequestRef.current) {
        setError(err.message || 'Failed to connect to backend server.');
      }
    } finally {
      if (requestId === activeRequestRef.current) {
        setLoading(false);
      }
    }
  }, [range, selectedDiamondId]);

  useEffect(() => {
    loadData(range);
  }, [range, selectedDiamond, loadData]);

  const handleUpdateDrawDate = async () => {
    if (!drawDate) return;
    setDrawDateLoading(true);
    setDrawDateMessage(null);
    try {
      const token =
        sessionStorage.getItem('admin_token') ||
        localStorage.getItem('admin_token') ||
        localStorage.getItem('token') ||
        localStorage.getItem('adminToken') ||
        '';
      const res = await fetch('/api/admin/draw-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ draw_date: drawDate }),
      });
      const resData = await res.json();
      if (res.ok) {
        setDrawDateMessage({ type: 'success', text: resData.message || 'Draw date updated successfully.' });
      } else {
        setDrawDateMessage({ type: 'error', text: resData.message || 'Failed to update draw date.' });
      }
    } catch (err: any) {
      setDrawDateMessage({ type: 'error', text: err.message || 'Error updating draw date.' });
    } finally {
      setDrawDateLoading(false);
      setTimeout(() => setDrawDateMessage(null), 5000);
    }
  };

  // Safe formatting helpers
  const formatCurrency = (val: string | number | undefined | null) => {
    const num = Number(val || 0);
    return isNaN(num) ? '₹0.00' : `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatNumber = (val: number | undefined | null) => {
    const num = Number(val || 0);
    return isNaN(num) ? '0' : num.toLocaleString('en-IN');
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* ── COMPACT DASHBOARD TOOLBAR ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-0.5">
        <div className="flex items-center gap-2">
          <h2 className="text-base sm:text-lg font-bold text-[#0B1F3A] tracking-tight">
            Dashboard Overview
          </h2>
          <span className="hidden sm:inline-block w-1.5 h-1.5 rounded-full bg-gray-300" />
          {!isAllDiamonds && selectedDiamondUser ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#1557B0]/10 text-[#1557B0] border border-[#1557B0]/20">
              <span>💎 Scope:</span>
              <strong>{selectedDiamondUser.name} (#{selectedDiamondUser.id})</strong>
            </span>
          ) : (
            <span className="hidden sm:inline-block text-xs font-medium text-gray-500">
              Executive Summary (All Diamonds)
            </span>
          )}
        </div>

        <div className="flex items-center flex-wrap gap-2.5">
          {/* Date Range Selector */}
          <div className="w-32 sm:w-36">
            <Select
              value={range}
              onChange={(e) => setRange(e.target.value)}
              className="text-xs bg-white border-gray-200 h-9 py-1 shadow-2xs font-medium"
            >
              <option value="">All Time</option>
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="last_7_days">Last 7 Days</option>
              <option value="last_30_days">Last 30 Days</option>
              <option value="this_month">This Month</option>
              <option value="previous_month">Previous Month</option>
            </Select>
          </div>

          {/* Refresh Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadData(range)}
            disabled={loading}
            className="flex items-center gap-1.5 text-xs font-semibold h-9 px-3 bg-white border-gray-200 hover:bg-gray-50 text-gray-700 shadow-2xs"
          >
            <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#1557B0]' : 'text-gray-500'}`} />
            <span>Refresh</span>
          </Button>

          <AdminExcelExportButton
            onClick={handleExportSummaryExcel}
            loading={exportingSummary}
            disabled={loading || !data}
            size="sm"
            label="Export Excel"
          />

          {/* Honest Timestamp */}
          {lastUpdated && (
            <span className="inline-flex items-center text-[10px] sm:text-[11px] font-medium text-gray-400 pl-0.5">
              Updated <strong className="ml-1 text-gray-600 font-mono font-medium">{lastUpdated}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Operations Lockdown Banner */}
      {pauseOperations && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-100 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-rose-800">
                System Operations Paused (Lockdown Active)
              </p>
              <p className="text-xs text-rose-700 mt-0.5">
                New retailer registrations, coupon generation, and customer coupon assignments are paused. Historical records and reports remain accessible.
              </p>
            </div>
          </div>
          <Link
            to="/admin/settings?tab=system"
            className="text-xs font-bold text-rose-700 hover:text-rose-900 underline shrink-0"
          >
            Manage System Settings →
          </Link>
        </div>
      )}

      {error && (
        <Alert type="error" title="Data Synchronization Error" isDismissible onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* ── 1. TOP 4 PRIMARY KPI CARDS ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-5 space-y-3 bg-white border border-gray-100 shadow-xs">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-3 w-32" />
            </Card>
          ))
        ) : (
          <>
            {/* KPI 1: Total Shops */}
            <Card
              isHoverable
              onClick={() => navigate('/admin/retailers')}
              className="p-5 bg-white border border-gray-100 shadow-xs hover:border-[#1557B0]/30 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#1557B0] flex items-center justify-center shrink-0">
                    <Store className="w-5 h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-[#1557B0] transition-colors" />
                </div>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Total Shops
                </p>
                <h3 className="text-2xl font-extrabold text-[#0B1F3A] mt-1 tracking-tight">
                  {formatNumber(data?.shops.total)}
                </h3>
              </div>
              <div className="mt-3 pt-3 border-t border-gray-50 flex items-center justify-between text-xs text-gray-500">
                <span>Registered Retailers</span>
                <span className="font-semibold text-[#1557B0]">View List →</span>
              </div>
            </Card>

            {/* KPI 2: Active Shops */}
            <Card
              isHoverable
              onClick={() => navigate('/admin/retailers')}
              className="p-5 bg-white border border-gray-100 shadow-xs hover:border-emerald-200 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#218838] flex items-center justify-center shrink-0">
                    <CheckCircle className="w-5 h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-300" />
                </div>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Active Shops
                </p>
                <h3 className="text-2xl font-extrabold text-[#0B1F3A] mt-1 tracking-tight">
                  {formatNumber(data?.shops.active)}
                </h3>
              </div>
              <div className="mt-3 pt-3 border-t border-gray-50 flex items-center justify-between text-xs text-gray-500">
                <span>Approved Status</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#218838]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Verified
                </span>
              </div>
            </Card>

            {/* KPI 3: Total Customers */}
            <Card
              isHoverable
              onClick={() => navigate('/admin/customers')}
              className="p-5 bg-white border border-gray-100 shadow-xs hover:border-indigo-200 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-300" />
                </div>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Total Customers
                </p>
                <h3 className="text-2xl font-extrabold text-[#0B1F3A] mt-1 tracking-tight">
                  {formatNumber(data?.customers.total)}
                </h3>
              </div>
              <div className="mt-3 pt-3 border-t border-gray-50 flex items-center justify-between text-xs text-gray-500">
                <span>Enrolled Shoppers</span>
                <span className="font-semibold text-indigo-600">Explore →</span>
              </div>
            </Card>

            {/* KPI 4: Total Coupons */}
            <Card
              isHoverable
              onClick={() => navigate('/admin/coupons')}
              className="p-5 bg-white border border-gray-100 shadow-xs hover:border-amber-200 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-[#C79A3B] flex items-center justify-center shrink-0">
                    <Ticket className="w-5 h-5" />
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-300" />
                </div>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Total Coupons
                </p>
                <h3 className="text-2xl font-extrabold text-[#0B1F3A] mt-1 tracking-tight">
                  {formatNumber(data?.coupons.total)}
                </h3>
              </div>
              <div className="mt-3 pt-3 border-t border-gray-50 flex items-center justify-between text-xs text-gray-500">
                <span>{formatNumber(data?.coupons.assigned)} Assigned</span>
                <span className="font-semibold text-[#C79A3B]">{formatNumber(data?.coupons.available)} Avail</span>
              </div>
            </Card>
          </>
        )}
      </div>

      {/* ── 2. MIDDLE 2-COLUMN SECTION: NETWORK OVERVIEW & OPERATIONAL ACTIVITY ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Compact Network Overview */}
        <Card className="p-6 bg-white border border-gray-100 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-[#0B1F3A] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#1557B0]" />
                  <span>Network Overview</span>
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Field leadership hierarchy structure at a glance
                </p>
              </div>
              <Link
                to="/admin/hierarchy/tree"
                className="text-xs font-semibold text-[#1557B0] hover:underline flex items-center gap-1 shrink-0"
              >
                <span>View Hierarchy</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="space-y-3 py-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-xl" />
                ))}
              </div>
            ) : (
              <div className="space-y-2.5">
                {/* Diamond Tier */}
                <Link
                  to="/admin/hierarchy/zsms"
                  className="flex items-center justify-between p-3 rounded-xl bg-blue-50/50 hover:bg-blue-50 border border-blue-100/60 transition-colors group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#1557B0] text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0 select-none">
                      D
                    </div>
                    <div>
                      <p className="text-sm font-bold text-gray-900 leading-snug">
                        Diamond Managers
                      </p>
                      <p className="text-[11px] text-gray-500">Diamond Sales Leadership</p>
                    </div>
                  </div>
                  <div className="flex items-center">
                    <span className="text-base font-extrabold text-[#1557B0]">
                      {formatNumber(data?.hierarchy.zsm)}
                    </span>
                  </div>
                </Link>

                {/* Platinum Tier */}
                <Link
                  to="/admin/hierarchy/rsms"
                  className="flex items-center justify-between p-3 rounded-xl bg-purple-50/50 hover:bg-purple-50 border border-purple-100/60 transition-colors group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0 select-none">
                      P
                    </div>
                    <div>
                      <p className="text-sm font-bold text-gray-900 leading-snug">
                        Platinum Managers
                      </p>
                      <p className="text-[11px] text-gray-500">Platinum Operations</p>
                    </div>
                  </div>
                  <div className="flex items-center">
                    <span className="text-base font-extrabold text-purple-700">
                      {formatNumber(data?.hierarchy.rsm)}
                    </span>
                  </div>
                </Link>

                {/* Gold Tier */}
                <Link
                  to="/admin/hierarchy/asms"
                  className="flex items-center justify-between p-3 rounded-xl bg-emerald-50/50 hover:bg-emerald-50 border border-emerald-100/60 transition-colors group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0 select-none">
                      G
                    </div>
                    <div>
                      <p className="text-sm font-bold text-gray-900 leading-snug">
                        Gold Managers
                      </p>
                      <p className="text-[11px] text-gray-500">Gold Level Officers</p>
                    </div>
                  </div>
                  <div className="flex items-center">
                    <span className="text-base font-extrabold text-emerald-700">
                      {formatNumber(data?.hierarchy.asm)}
                    </span>
                  </div>
                </Link>

                {/* Silver Tier */}
                <Link
                  to="/admin/hierarchy/bsms"
                  className="flex items-center justify-between p-3 rounded-xl bg-amber-50/50 hover:bg-amber-50 border border-amber-100/60 transition-colors group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-amber-600 text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0 select-none">
                      S
                    </div>
                    <div>
                      <p className="text-sm font-bold text-gray-900 leading-snug">
                        Silver Managers
                      </p>
                      <p className="text-[11px] text-gray-500">Silver Direct Shop Assignees</p>
                    </div>
                  </div>
                  <div className="flex items-center">
                    <span className="text-base font-extrabold text-amber-700">
                      {formatNumber(data?.hierarchy.bsm)}
                    </span>
                  </div>
                </Link>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3.5 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
            <span>
              Total Corporate Officers:{' '}
              <strong className="text-gray-800 font-bold">
                {formatNumber(
                  (data?.hierarchy.zsm ?? 0) +
                  (data?.hierarchy.rsm ?? 0) +
                  (data?.hierarchy.asm ?? 0) +
                  (data?.hierarchy.bsm ?? 0)
                )}
              </strong>
            </span>
            <Link to="/admin/hierarchy/zsms" className="text-xs font-semibold text-[#1557B0] hover:underline">
              Manage Officers →
            </Link>
          </div>
        </Card>

        {/* Right: Operational Activity */}
        <Card className="p-6 bg-white border border-gray-100 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-[#0B1F3A] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-indigo-600" />
                  <span>Operational Activity</span>
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Recent retail merchant registrations & statuses
                </p>
              </div>
              <Link
                to="/admin/retailers"
                className="text-xs font-semibold text-[#1557B0] hover:underline flex items-center gap-1 shrink-0"
              >
                <span>View All</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="space-y-2.5 py-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-xl" />
                ))}
              </div>
            ) : dashboardStats?.recentRetailers && dashboardStats.recentRetailers.length > 0 ? (
              <div className="space-y-2">
                {dashboardStats.recentRetailers.slice(0, 5).map((retailer: any, idx: number) => {
                  const isActive = retailer.status === 'Active';
                  const dateStr = retailer.created_at
                    ? formatISTDate(retailer.created_at)
                    : 'Recent';

                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-3.5 py-2.5 bg-gray-50 hover:bg-gray-100/80 rounded-xl border border-gray-100 transition-colors"
                    >
                      <div className="min-w-0 flex-1 pr-3">
                        <p className="font-semibold text-gray-900 text-xs sm:text-sm truncate">
                          {retailer.shop_name || 'Retail Shop'}
                        </p>
                        <p className="text-[11px] text-gray-400 mt-0.5 truncate">
                          {retailer.city || 'Maharashtra'} · {dateStr}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {retailer.status || 'Active'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-12 text-gray-400 text-sm">
                <Store className="w-8 h-8 mx-auto mb-2 text-gray-300 stroke-1" />
                <p>No recent merchant activities recorded.</p>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3.5 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
            <span>
              Total Shops in Database:{' '}
              <strong className="text-gray-800 font-bold">{formatNumber(data?.shops.total)}</strong>
            </span>
            <Link to="/admin/retailers" className="text-xs font-semibold text-[#1557B0] hover:underline">
              Shop Management →
            </Link>
          </div>
        </Card>
      </div>

      {/* ── 3. BOTTOM 2-COLUMN SECTION: RETAIL DISTRIBUTION & FINANCIAL METRICS ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Retail & Customer Distribution */}
        <Card className="p-6 bg-white border border-gray-100 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-[#0B1F3A] flex items-center gap-2">
                  <Store className="w-4 h-4 text-[#1557B0]" />
                  <span>Retail & Customer Distribution</span>
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Shop, customer and coupon statistics
                </p>
              </div>
              <Link
                to="/admin/retailers"
                className="text-xs font-semibold text-[#1557B0] hover:underline flex items-center gap-1 shrink-0"
              >
                <span>View All</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="grid grid-cols-2 gap-3 py-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-20 w-full rounded-xl" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-2 gap-3">
                {/* Total Shops */}
                <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-100/80">
                  <div className="flex items-center gap-2 text-[#1557B0] mb-1">
                    <Store className="w-3.5 h-3.5" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Total Shops</span>
                  </div>
                  <h4 className="text-xl font-black text-gray-900">
                    {formatNumber(data?.shops.total)}
                  </h4>
                  <p className="text-[11px] text-gray-500 mt-0.5">Registered Retailers</p>
                </div>

                {/* Active Shops */}
                <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-100/80">
                  <div className="flex items-center gap-2 text-[#218838] mb-1">
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Active Shops</span>
                  </div>
                  <h4 className="text-xl font-black text-gray-900">
                    {formatNumber(data?.shops.active)}
                  </h4>
                  <p className="text-[11px] text-gray-500 mt-0.5">Approved Status</p>
                </div>

                {/* Inactive / Pending */}
                <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-100/80">
                  <div className="flex items-center gap-2 text-[#D97706] mb-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Inactive / Pending</span>
                  </div>
                  <h4 className="text-xl font-black text-gray-900">
                    {formatNumber((data?.shops.inactive ?? 0) + (data?.shops.pending ?? 0))}
                  </h4>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    {formatNumber(data?.shops.pending)} Pending
                  </p>
                </div>

                {/* Total Customers */}
                <div className="p-3.5 rounded-xl bg-rose-50/60 border border-rose-100/80">
                  <div className="flex items-center gap-2 text-rose-600 mb-1">
                    <Ticket className="w-3.5 h-3.5" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Total Customers</span>
                  </div>
                  <h4 className="text-xl font-black text-gray-900">
                    {formatNumber(data?.customers.total)}
                  </h4>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    {formatNumber(data?.coupons.total)} Coupons Issued
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3.5 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
            <span>
              Assigned Coupons: <strong className="text-gray-800 font-bold">{formatNumber(data?.coupons.assigned)}</strong>
            </span>
            <Link to="/admin/hierarchy/shop-assignment" className="text-xs font-semibold text-[#1557B0] hover:underline">
              Assign Shops →
            </Link>
          </div>
        </Card>

        {/* Right: Invoice Financial Metrics */}
        <Card className="p-6 bg-white border border-gray-100 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-[#0B1F3A] flex items-center gap-2">
                  <IndianRupee className="w-4 h-4 text-[#1557B0]" />
                  <span>Invoice Financial Metrics</span>
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Revenue and transaction summary from H4.3 reporting engine
                </p>
              </div>
              <Link
                to="/admin/hierarchy/reports"
                className="text-xs font-semibold text-[#1557B0] hover:underline flex items-center gap-1 shrink-0"
              >
                <span>View Reports</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-24 w-full rounded-xl" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Total Revenue */}
                <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-100/80">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 truncate">
                      Total Revenue
                    </span>
                    {applyRevenueAdjustment && (
                      <span title={revenueTooltip} className="cursor-help text-blue-600 shrink-0">
                        <Info className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <h4 className="text-lg sm:text-base xl:text-lg font-black text-[#1557B0] truncate">
                    {formatCurrency(data?.invoices?.total_revenue)}
                  </h4>
                  <p className="text-[11px] text-gray-500 mt-1 truncate">
                    {formatNumber(data?.invoices?.total_invoices)} Invoices
                  </p>
                </div>

                {/* Paid Revenue */}
                <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-100/80">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 truncate">
                      Paid Revenue
                    </span>
                    {applyRevenueAdjustment && (
                      <span title={revenueTooltip} className="cursor-help text-emerald-600 shrink-0">
                        <Info className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <h4 className="text-lg sm:text-base xl:text-lg font-black text-[#218838] truncate">
                    {formatCurrency(data?.invoices?.paid_revenue)}
                  </h4>
                  <p className="text-[11px] text-gray-500 mt-1 truncate">
                    Collected Funds
                  </p>
                </div>

                {/* Outstanding Balance */}
                <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-100/80">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 truncate">
                      Outstanding Balance
                    </span>
                    {applyRevenueAdjustment && (
                      <span title={revenueTooltip} className="cursor-help text-amber-600 shrink-0">
                        <Info className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <h4 className="text-lg sm:text-base xl:text-lg font-black text-amber-600 truncate">
                    {formatCurrency(data?.invoices?.balance_revenue)}
                  </h4>
                  <p className="text-[11px] text-gray-500 mt-1 truncate">
                    Receivable Balance
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3.5 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
            <span>Authoritative Source: MySQL Invoices Ledger</span>
            <Link to="/admin/invoices" className="text-xs font-semibold text-[#1557B0] hover:underline">
              All Invoices →
            </Link>
          </div>
        </Card>
      </div>

      {/* ── 4. BOTTOM EXECUTIVE BANNER & QUICK ACTIONS ── */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-[#0B1F3A] to-[#162B4D] text-white flex flex-col md:flex-row items-center justify-between gap-4 shadow-md">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#C79A3B]/20 border border-[#C79A3B]/40 flex items-center justify-center text-[#C79A3B] shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-wide">
              Your corporate network is active and growing!
            </h3>
            <p className="text-xs text-gray-300 mt-0.5">
              Keep managing your hierarchy structure, monitor retailer onboarding, and track performance in real-time.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="primary"
            onClick={() => navigate('/admin/hierarchy/reports')}
            className="bg-[#C79A3B] hover:bg-[#C79A3B]/90 text-white font-bold text-xs px-4 py-2.5 rounded-xl border-none shadow-sm flex items-center gap-1.5"
          >
            <span>View Detailed Reports</span>
            <ArrowUpRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* ── 5. QUICK ACTIONS & OPERATIONAL DRAW SETTINGS ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Draw Date Setting (Preserved Operational Capability) */}
        <Card className="p-5 bg-white border border-gray-100 shadow-xs lg:col-span-1 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Calendar className="w-4 h-4 text-[#1557B0]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                {t('adminDashboard.drawSettings', 'Lucky Draw Date')}
              </h3>
            </div>
            <div className="space-y-2">
              <input
                type="date"
                value={drawDate}
                onChange={(e) => setDrawDate(e.target.value)}
                onClick={(e) => (e.target as HTMLInputElement).showPicker?.()}
                className="w-full border border-gray-200 bg-[#F7F8FA] rounded-xl px-3 py-2 text-xs sm:text-sm outline-none focus:border-[#1557B0] focus:ring-1 focus:ring-[#1557B0]/20 font-medium"
              />
              <Button
                variant="primary"
                onClick={handleUpdateDrawDate}
                disabled={drawDateLoading}
                className="w-full text-xs font-semibold py-2 bg-[#1557B0] hover:bg-[#1557B0]/90 text-white border-none"
              >
                {drawDateLoading ? 'Saving...' : t('adminDashboard.updateDrawDate', 'Update Draw Date')}
              </Button>
            </div>
            {drawDateMessage && (
              <p
                className={`text-xs mt-2 font-medium ${
                  drawDateMessage.type === 'success' ? 'text-emerald-600' : 'text-red-600'
                }`}
              >
                {drawDateMessage.text}
              </p>
            )}
          </div>
          <p className="text-[11px] text-gray-400 mt-3 pt-2 border-t border-gray-50">
            Displays on public landing & live screens
          </p>
        </Card>

        {/* Quick Operational Navigation Shortcuts */}
        <Card className="p-5 bg-white border border-gray-100 shadow-xs lg:col-span-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 mb-3 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#1557B0]" />
            <span>Executive Quick Navigation</span>
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <Link
              to="/admin/hierarchy/zsms"
              className="p-3 rounded-xl bg-gray-50 hover:bg-gray-100/80 border border-gray-100 flex flex-col items-center text-center transition-colors group"
            >
              <Users className="w-4 h-4 text-[#1557B0] mb-1.5 group-hover:scale-110 transition-transform" />
              <span className="text-xs font-bold text-gray-800">Manage Diamonds</span>
              <span className="text-[10px] text-gray-400">Field Root</span>
            </Link>

            <Link
              to="/admin/hierarchy/tree"
              className="p-3 rounded-xl bg-gray-50 hover:bg-gray-100/80 border border-gray-100 flex flex-col items-center text-center transition-colors group"
            >
              <GitFork className="w-4 h-4 text-purple-600 mb-1.5 group-hover:scale-110 transition-transform" />
              <span className="text-xs font-bold text-gray-800">Hierarchy Tree</span>
              <span className="text-[10px] text-gray-400">Organizational</span>
            </Link>

            <Link
              to="/admin/hierarchy/shop-assignment"
              className="p-3 rounded-xl bg-gray-50 hover:bg-gray-100/80 border border-gray-100 flex flex-col items-center text-center transition-colors group"
            >
              <Store className="w-4 h-4 text-emerald-600 mb-1.5 group-hover:scale-110 transition-transform" />
              <span className="text-xs font-bold text-gray-800">Assign Shops</span>
              <span className="text-[10px] text-gray-400">Territory Map</span>
            </Link>

            <Link
              to="/admin/draws"
              className="p-3 rounded-xl bg-gray-50 hover:bg-gray-100/80 border border-gray-100 flex flex-col items-center text-center transition-colors group"
            >
              <Award className="w-4 h-4 text-amber-600 mb-1.5 group-hover:scale-110 transition-transform" />
              <span className="text-xs font-bold text-gray-800">Lucky Draws</span>
              <span className="text-[10px] text-gray-400">Events Stage</span>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}

export default AdminOverview;
