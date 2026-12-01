import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  TrendingUp,
  Store,
  Users,
  Ticket,
  CheckCircle2,
  Briefcase,
  Download,
  Search,
  RotateCcw,
  Calendar,
  AlertCircle,
  X
} from 'lucide-react';

import { PageHeader } from '../../components/layout/PageHeader';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, StatCard } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge, { StatusBadge } from '../../components/ui/Badge';
import { Table, TableHeader, TableBody, TableFooter, TableHead, TableRow, TableCell } from '../../components/ui/Table';
import Skeleton from '../../components/ui/Skeleton';
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/ui/EmptyState';

import HierarchyDashboardLayout from '../../components/hierarchy/dashboard/HierarchyDashboardLayout';
import { getHierarchyRoleLabel } from '../../config/hierarchyRoles';
import { formatISTDate } from '../../utils/timezone';

import {
  HierarchyCurrentUser,
  getHierarchyMe,
  getHierarchyReportOverview,
  getHierarchyPerformance,
  exportHierarchyPerformanceExcel,
  ReportOverviewData,
  PerformanceItem
} from '../../services/hierarchyPortalService';
import { getOperatorLoginRoute } from '../../utils/authSession';

type DateFilterType = 'all' | 'today' | 'yesterday' | 'custom' | 'custom_range';

export default function HierarchyScopedReportsPage() {
  const navigate = useNavigate();

  const [user, setUser] = useState<HierarchyCurrentUser | null>(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Overview Tab State
  const [overviewData, setOverviewData] = useState<ReportOverviewData | null>(null);
  const [performanceCache, setPerformanceCache] = useState<Record<string, PerformanceItem[]>>({});

  // Performance Filters
  const [perfSearch, setPerfSearch] = useState('');
  const [appliedPerfSearch, setAppliedPerfSearch] = useState('');
  const [perfStatus, setPerfStatus] = useState('');
  const [appliedPerfStatus, setAppliedPerfStatus] = useState('');

  const [perfDateFilter, setPerfDateFilter] = useState<DateFilterType>('all');
  const [perfCustomDate, setPerfCustomDate] = useState('');
  const [perfFromDate, setPerfFromDate] = useState('');
  const [perfToDate, setPerfToDate] = useState('');

  const [appliedPerfDateFilter, setAppliedPerfDateFilter] = useState<DateFilterType>('all');
  const [appliedPerfCustomDate, setAppliedPerfCustomDate] = useState('');
  const [appliedPerfFromDate, setAppliedPerfFromDate] = useState('');
  const [appliedPerfToDate, setAppliedPerfToDate] = useState('');

  const [perfDateError, setPerfDateError] = useState<string | null>(null);
  const [exportingRole, setExportingRole] = useState<string | null>(null);

  useEffect(() => {
    initUser();
  }, []);

  const initUser = async () => {
    try {
      const res = await getHierarchyMe();
      if (!res.success || !res.data?.user) {
        navigate(getOperatorLoginRoute());
        return;
      }
      if (res.data.user.role === 'BSM') {
        navigate('/hierarchy/dashboard', { replace: true });
        return;
      }
      setUser(res.data.user);
      loadTab('overview');
    } catch {
      setError('Failed to authenticate');
    }
  };

  const loadTab = async (
    tab: string,
    force = false,
    search = appliedPerfSearch,
    status = appliedPerfStatus,
    dFilter = appliedPerfDateFilter,
    cDate = appliedPerfCustomDate,
    fDate = appliedPerfFromDate,
    tDate = appliedPerfToDate
  ) => {
    setActiveTab(tab);
    setError('');

    try {
      if (tab === 'overview') {
        setLoading(true);
        const res = await getHierarchyReportOverview();
        if (res.success && res.data) setOverviewData(res.data);
      } else if (tab.startsWith('perf-')) {
        const targetRole = tab.replace(/^perf-/i, '').toUpperCase();
        if (force || !performanceCache[targetRole]) {
          setLoading(true);
          const res = await getHierarchyPerformance({
            role: targetRole,
            search: search.trim() ? search.trim() : undefined,
            status: status || undefined,
            date_filter: dFilter !== 'all' ? dFilter : undefined,
            date: dFilter === 'custom' && cDate ? cDate : undefined,
            start_date: dFilter === 'custom_range' && fDate ? fDate : undefined,
            end_date: dFilter === 'custom_range' && tDate ? tDate : undefined
          });
          if (res.success && res.data) {
            setPerformanceCache(prev => ({ ...prev, [targetRole]: res.data?.items || [] }));
          } else if (!res.success) {
            setError(res.message || `Failed to load ${getPerformanceRoleTitle(targetRole)} performance`);
          }
        }
      }
    } catch (err: any) {
      setError(err.message || 'Error fetching report data');
    } finally {
      setLoading(false);
    }
  };

  const isInitialMount = useRef(true);
  const skipNextDebounce = useRef(false);

  const applyPerformanceFilters = (overrides?: {
    search?: string;
    status?: string;
    dFilter?: DateFilterType;
    cDate?: string;
    fDate?: string;
    tDate?: string;
  }) => {
    const curSearch = overrides?.search !== undefined ? overrides.search : perfSearch;
    const curStatus = overrides?.status !== undefined ? overrides.status : perfStatus;
    const curDFilter = overrides?.dFilter !== undefined ? overrides.dFilter : perfDateFilter;
    const curCDate = overrides?.cDate !== undefined ? overrides.cDate : perfCustomDate;
    const curFDate = overrides?.fDate !== undefined ? overrides.fDate : perfFromDate;
    const curTDate = overrides?.tDate !== undefined ? overrides.tDate : perfToDate;

    if (curDFilter === 'custom' && !curCDate) {
      return; // incomplete custom date
    }
    if (curDFilter === 'custom_range') {
      if (!curFDate || !curTDate) {
        return; // incomplete range
      }
      if (curFDate > curTDate) {
        setPerfDateError('From Date cannot be later than To Date.');
        return;
      }
    }

    setPerfDateError(null);
    setError('');

    setAppliedPerfSearch(curSearch);
    setAppliedPerfStatus(curStatus);
    setAppliedPerfDateFilter(curDFilter);
    setAppliedPerfCustomDate(curCDate);
    setAppliedPerfFromDate(curFDate);
    setAppliedPerfToDate(curTDate);

    loadTab(
      activeTab,
      true,
      curSearch,
      curStatus,
      curDFilter,
      curCDate,
      curFDate,
      curTDate
    );
  };

  // 400ms debounced search for performance
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    if (skipNextDebounce.current) {
      skipNextDebounce.current = false;
      return;
    }
    const timer = setTimeout(() => {
      if (perfSearch.trim() !== appliedPerfSearch) {
        applyPerformanceFilters({ search: perfSearch.trim() });
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [perfSearch]);

  const handleApplyPerformanceFilter = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    applyPerformanceFilters();
  };

  const handleClearPerformanceFilters = () => {
    skipNextDebounce.current = true;
    setPerfSearch('');
    setAppliedPerfSearch('');
    setPerfStatus('');
    setAppliedPerfStatus('');
    setPerfDateFilter('all');
    setPerfCustomDate('');
    setPerfFromDate('');
    setPerfToDate('');
    setAppliedPerfDateFilter('all');
    setAppliedPerfCustomDate('');
    setAppliedPerfFromDate('');
    setAppliedPerfToDate('');
    setPerfDateError(null);

    loadTab(activeTab, true, '', '', 'all', '', '', '');
  };

  const handleExportPerformance = async (role: string) => {
    if (exportingRole) return;
    setPerfDateError(null);
    setError('');
    setSuccessMessage('');

    if (perfDateFilter === 'custom' && !perfCustomDate && appliedPerfDateFilter === 'custom') {
      setPerfDateError('Please select a custom date before exporting.');
      return;
    }
    if (perfDateFilter === 'custom_range' && (!perfFromDate || !perfToDate) && appliedPerfDateFilter === 'custom_range') {
      setPerfDateError('Please select both From Date and To Date before exporting.');
      return;
    }
    if (perfDateFilter === 'custom_range' && perfFromDate > perfToDate && appliedPerfDateFilter === 'custom_range') {
      setPerfDateError('From Date cannot be later than To Date.');
      return;
    }

    setExportingRole(role);
    try {
      await exportHierarchyPerformanceExcel({
        role,
        search: appliedPerfSearch.trim() ? appliedPerfSearch.trim() : undefined,
        status: appliedPerfStatus || undefined,
        date_filter: appliedPerfDateFilter !== 'all' ? appliedPerfDateFilter : undefined,
        date: appliedPerfDateFilter === 'custom' && appliedPerfCustomDate ? appliedPerfCustomDate : undefined,
        start_date: appliedPerfDateFilter === 'custom_range' && appliedPerfFromDate ? appliedPerfFromDate : undefined,
        end_date: appliedPerfDateFilter === 'custom_range' && appliedPerfToDate ? appliedPerfToDate : undefined
      });
      setSuccessMessage(`${getPerformanceRoleTitle(role)} Performance report exported to Excel successfully!`);
      setTimeout(() => setSuccessMessage(''), 5000);
    } catch (err: any) {
      setError(err.message || `Failed to export ${getPerformanceRoleTitle(role)} performance report`);
    } finally {
      setExportingRole(null);
    }
  };

  const getPerformanceRoleTitle = (role: string) => {
    switch (role) {
      case 'RSM': return 'Platinum';
      case 'ASM': return 'Gold';
      case 'BSM': return 'Silver';
      case 'ZSM': return 'Diamond';
      case 'ALL':
      case 'COMBINED': return 'Combined';
      default: return role;
    }
  };

  const getDateFilterLabel = (
    filter: DateFilterType,
    cDate?: string,
    fDate?: string,
    tDate?: string
  ) => {
    if (filter === 'today') return 'Today';
    if (filter === 'yesterday') return 'Yesterday';
    if (filter === 'custom' && cDate) return formatISTDate(cDate);
    if (filter === 'custom_range') {
      if (fDate && tDate) {
        return fDate === tDate
          ? formatISTDate(fDate)
          : `${formatISTDate(fDate)} to ${formatISTDate(tDate)}`;
      }
      return 'Custom Date Range';
    }
    return 'All Dates';
  };

  const isBsm = user?.role === 'BSM';

  // Build performance tabs dynamically from authenticated operator role
  const perfTabs: { id: string; label: string; role: string }[] = [];
  if ((user?.role as string) === 'ADMIN') {
    perfTabs.push(
      { id: 'perf-ALL', label: 'Combined Performance', role: 'ALL' },
      { id: 'perf-ZSM', label: 'Diamond Performance', role: 'ZSM' },
      { id: 'perf-RSM', label: 'Platinum Performance', role: 'RSM' },
      { id: 'perf-ASM', label: 'Gold Performance', role: 'ASM' },
      { id: 'perf-BSM', label: 'Silver Performance', role: 'BSM' }
    );
  } else if (user?.role === 'ZSM') {
    perfTabs.push(
      { id: 'perf-ALL', label: 'Combined Performance', role: 'ALL' },
      { id: 'perf-RSM', label: 'Platinum Performance', role: 'RSM' },
      { id: 'perf-ASM', label: 'Gold Performance', role: 'ASM' },
      { id: 'perf-BSM', label: 'Silver Performance', role: 'BSM' }
    );
  } else if (user?.role === 'RSM') {
    perfTabs.push(
      { id: 'perf-ALL', label: 'Combined Performance', role: 'ALL' },
      { id: 'perf-ASM', label: 'Gold Performance', role: 'ASM' },
      { id: 'perf-BSM', label: 'Silver Performance', role: 'BSM' }
    );
  } else if (user?.role === 'ASM') {
    perfTabs.push(
      { id: 'perf-BSM', label: 'Silver Performance', role: 'BSM' }
    );
  }

  // Simplified navigation tabs: Overview + Performance categories only
  const tabs = [
    { id: 'overview', label: 'Overview' },
    ...perfTabs.map(p => ({ id: p.id, label: p.label })),
  ];

  const hasActivePerfFilters = Boolean(
    perfSearch || perfStatus || perfDateFilter !== 'all' || appliedPerfDateFilter !== 'all'
  );

  return (
    <HierarchyDashboardLayout user={user}>
      <div className="space-y-6">
        <PageHeader
          title="Territory Reports & Analytics"
          subtitle="Detailed analytical metrics, operational downline activity, and territory performance"
          actions={
            <Button
              variant="outline"
              onClick={() => loadTab(activeTab, true)}
              disabled={loading}
              className="text-xs"
            >
              Refresh Active Tab
            </Button>
          }
        />

        {error && (
          <Alert type="error" title="Report Error">
            {error}
          </Alert>
        )}

        {successMessage && (
          <Alert type="success" title="Success">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
          </Alert>
        )}

        {/* ── Sub-navigation Pills ── */}
        <div className="overflow-x-auto pb-1">
          <div className="flex items-center gap-1.5 p-1 bg-neutral-200/60 rounded-xl min-w-fit w-fit">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => loadTab(t.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-white text-neutral-900 shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* ── 1. OVERVIEW TAB ── */}
        {activeTab === 'overview' && (
          <div className="space-y-4 pt-2">
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-28 w-full rounded-xl" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                <StatCard
                  title="Retail Shops"
                  value={overviewData?.shops?.total ?? 0}
                  icon={<Store className="w-5 h-5 text-[#1557B0]" />}
                  subValue={`${overviewData?.shops?.active ?? 0} active`}
                  className="h-full"
                />
                <StatCard
                  title="Total Customers"
                  value={overviewData?.customers?.total ?? 0}
                  icon={<Users className="w-5 h-5 text-[#1557B0]" />}
                  subValue="Engaged participants"
                  className="h-full"
                />
                <StatCard
                  title="Total Coupons"
                  value={overviewData?.coupons?.total ?? 0}
                  icon={<Ticket className="w-5 h-5 text-[#1557B0]" />}
                  subValue="Generated inventory"
                  className="h-full"
                />
                <StatCard
                  title="Assigned to Customer"
                  value={overviewData?.coupons?.assigned ?? 0}
                  icon={<CheckCircle2 className="w-5 h-5 text-[#0E7A4A]" />}
                  subValue="Issued to customers"
                  className="h-full"
                />
                <StatCard
                  title="Available Stock"
                  value={overviewData?.coupons?.available ?? 0}
                  icon={<Ticket className="w-5 h-5 text-[#C79A3B]" />}
                  subValue="In shop inventory"
                  className="h-full"
                />
                {!isBsm ? (
                  <StatCard
                    title="Downline Managers"
                    value={overviewData?.hierarchy?.descendant_users ?? 0}
                    icon={<Briefcase className="w-5 h-5 text-[#1557B0]" />}
                    subValue="Territory staff"
                    className="h-full"
                  />
                ) : (
                  <StatCard
                    title="Assigned Locations"
                    value={user?.locations?.length ?? 0}
                    icon={<Briefcase className="w-5 h-5 text-[#1557B0]" />}
                    subValue="Authorized areas"
                    className="h-full"
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* ── 2. DYNAMIC OPERATOR PERFORMANCE TABS WITH INDIVIDUAL EXCEL EXPORT ── */}
        {activeTab.startsWith('perf-') && (() => {
          const currentRole = activeTab.replace(/^perf-/i, '').toUpperCase();
          const items = performanceCache[currentRole] || [];
          const roleTitle = getPerformanceRoleTitle(currentRole);
          const isExportingThis = exportingRole === currentRole;

          return (
            <div className="space-y-4 pt-2">
              <Card>
                <CardHeader className="pb-3 border-b border-neutral-100">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <CardTitle className="text-base font-bold text-neutral-900">
                        {roleTitle} Performance
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Operational performance metrics for {roleTitle} officers in your territory
                      </CardDescription>
                    </div>

                    {/* Dedicated Section Export Excel Button */}
                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      <Button
                        variant="outline"
                        onClick={() => handleExportPerformance(currentRole)}
                        disabled={Boolean(exportingRole) || loading}
                        className="flex items-center gap-1.5 text-xs font-semibold border-emerald-600/40 text-emerald-800 bg-emerald-50/50 hover:bg-emerald-100/60 shadow-xs cursor-pointer transition-colors"
                        title={`Export ${roleTitle} Performance report to Microsoft Excel`}
                      >
                        <Download className={`w-4 h-4 text-emerald-700 ${isExportingThis ? 'animate-bounce' : ''}`} />
                        <span>{isExportingThis ? 'Exporting...' : 'Export Excel'}</span>
                      </Button>
                    </div>
                  </div>

                  {/* Filter Form Controls */}
                  <form
                    onSubmit={handleApplyPerformanceFilter}
                    className="mt-3.5 pt-3 border-t border-neutral-100 grid grid-cols-2 sm:grid-cols-2 lg:flex lg:flex-row lg:items-center lg:flex-wrap gap-2"
                  >
                    {/* Search */}
                    <div className="relative col-span-2 w-full lg:flex-1 lg:min-w-[200px] min-w-0 box-border">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={perfSearch}
                        onChange={(e) => setPerfSearch(e.target.value)}
                        placeholder={`Search ${roleTitle} by name, phone, or email...`}
                        className="w-full pl-8 pr-6 h-9 bg-white border border-slate-300 rounded-md text-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0]"
                      />
                      {perfSearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setPerfSearch('');
                            applyPerformanceFilters({ search: '' });
                          }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Status Dropdown */}
                    <select
                      value={perfStatus}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPerfStatus(val);
                        applyPerformanceFilters({ status: val });
                      }}
                      className="h-9 px-2.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] col-span-1 w-full lg:w-auto lg:max-w-[130px] shrink-0 cursor-pointer"
                    >
                      <option value="">All Statuses</option>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                      <option value="Suspended">Suspended</option>
                    </select>

                    {/* Date Filter Dropdown */}
                    <select
                      value={perfDateFilter}
                      onChange={(e) => {
                        const val = e.target.value as DateFilterType;
                        setPerfDateFilter(val);
                        if (val === 'custom') {
                          const initCustom = perfCustomDate || new Date().toLocaleDateString('en-CA');
                          setPerfCustomDate(initCustom);
                          setPerfFromDate('');
                          setPerfToDate('');
                          setPerfDateError(null);
                          applyPerformanceFilters({ dFilter: val, cDate: initCustom, fDate: '', tDate: '' });
                        } else if (val === 'custom_range') {
                          const initFrom = perfFromDate || new Date().toLocaleDateString('en-CA');
                          const initTo = perfToDate || new Date().toLocaleDateString('en-CA');
                          setPerfFromDate(initFrom);
                          setPerfToDate(initTo);
                          setPerfCustomDate('');
                          setPerfDateError(null);
                          if (initFrom <= initTo) {
                            applyPerformanceFilters({ dFilter: val, cDate: '', fDate: initFrom, tDate: initTo });
                          }
                        } else {
                          setPerfCustomDate('');
                          setPerfFromDate('');
                          setPerfToDate('');
                          setPerfDateError(null);
                          applyPerformanceFilters({ dFilter: val, cDate: '', fDate: '', tDate: '' });
                        }
                      }}
                      className="h-9 px-2.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] col-span-1 w-full lg:w-auto lg:max-w-[145px] shrink-0 cursor-pointer"
                    >
                      <option value="all">All Dates</option>
                      <option value="today">Today</option>
                      <option value="yesterday">Yesterday</option>
                      <option value="custom">Custom Date</option>
                      <option value="custom_range">Custom Date Range</option>
                    </select>

                    {/* Custom Date Input */}
                    {perfDateFilter === 'custom' && (
                      <input
                        type="date"
                        value={perfCustomDate}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPerfCustomDate(val);
                          setPerfDateError(null);
                          if (val) {
                            applyPerformanceFilters({ cDate: val });
                          }
                        }}
                        className="h-9 px-2.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] col-span-2 w-full lg:w-[130px] shrink-0 cursor-pointer"
                      />
                    )}

                    {/* Custom Date Range Inputs */}
                    {perfDateFilter === 'custom_range' && (
                      <div className="col-span-2 w-full lg:w-auto flex items-center gap-1.5 shrink-0">
                        <input
                          type="date"
                          value={perfFromDate}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPerfFromDate(val);
                            if (val && perfToDate) {
                              if (val > perfToDate) {
                                setPerfDateError('From Date cannot be later than To Date.');
                              } else {
                                setPerfDateError(null);
                                applyPerformanceFilters({ fDate: val });
                              }
                            } else {
                              setPerfDateError(null);
                            }
                          }}
                          className="h-9 px-2 text-xs border border-slate-300 rounded-md bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] flex-1 lg:w-[130px] shrink-0 cursor-pointer"
                          placeholder="From"
                        />
                        <span className="text-xs text-slate-500 font-medium">to</span>
                        <input
                          type="date"
                          value={perfToDate}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPerfToDate(val);
                            if (perfFromDate && val) {
                              if (perfFromDate > val) {
                                setPerfDateError('From Date cannot be later than To Date.');
                              } else {
                                setPerfDateError(null);
                                applyPerformanceFilters({ tDate: val });
                              }
                            } else {
                              setPerfDateError(null);
                            }
                          }}
                          className="h-9 px-2 text-xs border border-slate-300 rounded-md bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] flex-1 lg:w-[130px] shrink-0 cursor-pointer"
                          placeholder="To"
                        />
                      </div>
                    )}

                    {/* Reset button */}
                    {hasActivePerfFilters && (
                      <div className="col-span-1 w-auto flex items-center shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleClearPerformanceFilters}
                          className="text-xs h-9 px-2.5 text-slate-600 hover:text-slate-900 border-slate-300 shadow-xs flex items-center justify-center gap-1 cursor-pointer w-auto shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset</span>
                        </Button>
                      </div>
                    )}

                    {perfDateError && (
                      <div className="col-span-2 w-full text-xs text-red-600 bg-red-50 border border-red-200 px-3 py-1.5 rounded-md flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                        <span>{perfDateError}</span>
                      </div>
                    )}
                  </form>
                </CardHeader>

                <CardContent className="p-0">
                  {loading ? (
                    <div className="p-6 space-y-3">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className="h-10 w-full" />
                      ))}
                    </div>
                  ) : items.length === 0 ? (
                    <EmptyState
                      icon={<TrendingUp className="w-7 h-7 text-[#8E98A8]" />}
                      title={`No ${roleTitle} Officers Found`}
                      description={`No ${roleTitle} officers matching your active filters were found in your territory downline.`}
                      className="py-12"
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="text-xs">OFFICER NAME</TableHead>
                            <TableHead className="text-xs">ROLE</TableHead>
                            <TableHead className="text-xs">STATUS</TableHead>
                            <TableHead className="text-xs text-right">SHOPS ASSIGNED</TableHead>
                            <TableHead className="text-xs text-right">ACTIVE SHOPS</TableHead>
                            <TableHead className="text-xs text-right">CUSTOMERS</TableHead>
                            <TableHead className="text-xs text-right">COUPONS</TableHead>
                            <TableHead className="text-xs text-right">INVOICES</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {items.map((p) => (
                            <TableRow key={p.id}>
                              <TableCell className="font-bold text-neutral-900 text-xs">
                                <div>{p.name}</div>
                                {p.phone && <div className="text-[11px] font-normal text-neutral-500">{p.phone}</div>}
                              </TableCell>
                              <TableCell>
                                <Badge variant="primary" size="sm">
                                  {getPerformanceRoleTitle(p.role)}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <StatusBadge status={p.status} />
                              </TableCell>
                              <TableCell className="text-xs text-neutral-700 font-medium text-right">
                                {p.shops_count.toLocaleString('en-IN')}
                              </TableCell>
                              <TableCell className="text-xs text-neutral-700 font-medium text-right">
                                {p.active_shops_count.toLocaleString('en-IN')}
                              </TableCell>
                              <TableCell className="text-xs text-neutral-700 font-medium text-right">
                                {p.customers_count.toLocaleString('en-IN')}
                              </TableCell>
                              <TableCell className="text-xs text-neutral-700 font-medium text-right">
                                {p.coupons_count.toLocaleString('en-IN')}
                              </TableCell>
                              <TableCell className="text-xs text-neutral-700 font-medium text-right">
                                {p.invoices_count.toLocaleString('en-IN')}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                        <TableFooter>
                          <TableRow className="bg-slate-100 font-bold border-t-2 border-slate-300">
                            <TableCell className="text-xs font-bold text-slate-900">
                              TOTAL ({items.length} OFFICERS)
                            </TableCell>
                            <TableCell colSpan={2} />
                            <TableCell className="text-xs font-bold text-slate-900 text-right">
                              {items.reduce((acc, p) => acc + Number(p.shops_count || 0), 0).toLocaleString('en-IN')}
                            </TableCell>
                            <TableCell className="text-xs font-bold text-slate-900 text-right">
                              {items.reduce((acc, p) => acc + Number(p.active_shops_count || 0), 0).toLocaleString('en-IN')}
                            </TableCell>
                            <TableCell className="text-xs font-bold text-slate-900 text-right">
                              {items.reduce((acc, p) => acc + Number(p.customers_count || 0), 0).toLocaleString('en-IN')}
                            </TableCell>
                            <TableCell className="text-xs font-bold text-slate-900 text-right">
                              {items.reduce((acc, p) => acc + Number(p.coupons_count || 0), 0).toLocaleString('en-IN')}
                            </TableCell>
                            <TableCell className="text-xs font-bold text-slate-900 text-right">
                              {items.reduce((acc, p) => acc + Number(p.invoices_count || 0), 0).toLocaleString('en-IN')}
                            </TableCell>
                          </TableRow>
                        </TableFooter>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          );
        })()}
      </div>
    </HierarchyDashboardLayout>
  );
}
