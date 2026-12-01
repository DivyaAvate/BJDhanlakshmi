import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Store,
  Search,
  MapPin,
  PlusCircle,
  Eye,
  Pencil,
  Key,
  Download,
  Ticket,
  Users,
  CheckCircle2,
  Phone,
  RotateCcw,
  Sparkles,
  Layers,
  FileSpreadsheet,
  Calendar,
  Filter,
  AlertCircle
} from 'lucide-react';

import { PageHeader } from '../../components/layout/PageHeader';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge, { StatusBadge } from '../../components/ui/Badge';
import Input from '../../components/ui/Input';
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '../../components/ui/Table';
import Pagination from '../../components/ui/Pagination';
import Skeleton from '../../components/ui/Skeleton';
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/ui/EmptyState';

import HierarchyDashboardLayout from '../../components/hierarchy/dashboard/HierarchyDashboardLayout';
import BsmShopRegistrationModal from '../../components/hierarchy/dashboard/BsmShopRegistrationModal';
import ManualPaymentReviewModal from '../../components/payment/ManualPaymentReviewModal';
import EditRetailerModal from '../../components/retailer/EditRetailerModal';
import ResetPinModal, { ResetPinTarget } from '../../components/hierarchy/dashboard/ResetPinModal';
import { formatISTDate, getTodayIST } from '../../utils/timezone';

import {
  HierarchyCurrentUser,
  getHierarchyMe,
  getHierarchyShops,
  exportHierarchyShopsExcel,
  getActiveLocations,
  RetailShopItem,
  TerritoryShopsSummary,
  LocationItem,
  Pagination as IPagination
} from '../../services/hierarchyPortalService';
import { getOperatorLoginRoute } from '../../utils/authSession';

export type RegDateFilterType = 'all' | 'today' | 'tomorrow' | 'yesterday' | 'custom' | 'custom_range';
export type AssignedDateFilterType = 'all' | 'today' | 'yesterday' | 'custom' | 'custom_range';

export default function HierarchyShopsPage({
  initialUser,
  initialDateFilter = 'all',
  initialCustomDate = '',
  initialFromDate = '',
  initialToDate = '',
  initialAssignedDateFilter = 'all',
  initialAssignedCustomDate = '',
  initialAssignedFromDate = '',
  initialAssignedToDate = '',
  initialLoading,
  initialShops
}: {
  initialUser?: HierarchyCurrentUser;
  initialDateFilter?: RegDateFilterType;
  initialCustomDate?: string;
  initialFromDate?: string;
  initialToDate?: string;
  initialAssignedDateFilter?: AssignedDateFilterType;
  initialAssignedCustomDate?: string;
  initialAssignedFromDate?: string;
  initialAssignedToDate?: string;
  initialLoading?: boolean;
  initialShops?: RetailShopItem[];
} = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const urlLocation = searchParams.get('territory') || searchParams.get('location_id') || searchParams.get('location') || '';
  const urlSearch = searchParams.get('search') || '';
  const urlStatus = searchParams.get('status') || '';
  const urlPayment = searchParams.get('payment_status') || '';

  const stateFilters = (location.state as any)?.filters;
  const initialSearchVal = stateFilters?.searchTerm !== undefined ? stateFilters.searchTerm : urlSearch;
  const initialStatusVal = stateFilters?.statusFilter !== undefined ? stateFilters.statusFilter : urlStatus;
  const initialPaymentVal = stateFilters?.paymentStatusFilter !== undefined ? stateFilters.paymentStatusFilter : urlPayment;
  const initialLocVal = stateFilters?.locationFilter !== undefined ? stateFilters.locationFilter : urlLocation;

  const initialRegFilterVal = stateFilters?.regDateFilter !== undefined ? stateFilters.regDateFilter : (searchParams.get('date_filter') as RegDateFilterType) || initialDateFilter;
  const initialRegCustomDateVal = stateFilters?.regCustomDate !== undefined ? stateFilters.regCustomDate : searchParams.get('date') || initialCustomDate;
  const initialRegFromDateVal = stateFilters?.regFromDate !== undefined ? stateFilters.regFromDate : searchParams.get('start_date') || initialFromDate;
  const initialRegToDateVal = stateFilters?.regToDate !== undefined ? stateFilters.regToDate : searchParams.get('end_date') || initialToDate;

  const initialAssignedFilterVal = stateFilters?.assignedDateFilter !== undefined ? stateFilters.assignedDateFilter : (searchParams.get('assigned_date_filter') as AssignedDateFilterType) || initialAssignedDateFilter;
  const initialAssignedCustomDateVal = stateFilters?.assignedCustomDate !== undefined ? stateFilters.assignedCustomDate : searchParams.get('assigned_date') || initialAssignedCustomDate;
  const initialAssignedFromDateVal = stateFilters?.assignedFromDate !== undefined ? stateFilters.assignedFromDate : searchParams.get('assigned_start_date') || initialAssignedFromDate;
  const initialAssignedToDateVal = stateFilters?.assignedToDate !== undefined ? stateFilters.assignedToDate : searchParams.get('assigned_end_date') || initialAssignedToDate;
  const initialPageVal = stateFilters?.page || 1;

  const [user, setUser] = useState<HierarchyCurrentUser | null>(initialUser || null);
  const [loading, setLoading] = useState(initialLoading !== undefined ? initialLoading : true);
  const [error, setError] = useState('');

  const [shops, setShops] = useState<RetailShopItem[]>(initialShops || []);
  const [pagination, setPagination] = useState<IPagination>({ total: 0, page: initialPageVal, limit: 10, totalPages: 0 });
  const [summary, setSummary] = useState<TerritoryShopsSummary | null>(null);

  const [searchTerm, setSearchTerm] = useState(initialSearchVal);
  const [statusFilter, setStatusFilter] = useState(initialStatusVal);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState(initialPaymentVal);
  const [locationFilter, setLocationFilter] = useState(initialLocVal);
  const [locations, setLocations] = useState<LocationItem[]>([]);

  // 1. Independent Registration Date Filter (retailers.created_at)
  const [regDateFilter, setRegDateFilter] = useState<RegDateFilterType>(initialRegFilterVal);
  const [regCustomDate, setRegCustomDate] = useState<string>(initialRegCustomDateVal);
  const [regFromDate, setRegFromDate] = useState<string>(initialRegFromDateVal);
  const [regToDate, setRegToDate] = useState<string>(initialRegToDateVal);

  const [appliedRegDateFilter, setAppliedRegDateFilter] = useState<RegDateFilterType>(initialRegFilterVal);
  const [appliedRegCustomDate, setAppliedRegCustomDate] = useState<string>(initialRegCustomDateVal);
  const [appliedRegFromDate, setAppliedRegFromDate] = useState<string>(initialRegFromDateVal);
  const [appliedRegToDate, setAppliedRegToDate] = useState<string>(initialRegToDateVal);

  // 2. Independent Customer Assignment Date Filter (customer_coupons.assigned_at)
  const [assignedDateFilter, setAssignedDateFilter] = useState<AssignedDateFilterType>(initialAssignedFilterVal);
  const [assignedCustomDate, setAssignedCustomDate] = useState<string>(initialAssignedCustomDateVal);
  const [assignedFromDate, setAssignedFromDate] = useState<string>(initialAssignedFromDateVal);
  const [assignedToDate, setAssignedToDate] = useState<string>(initialAssignedToDateVal);

  const [appliedAssignedDateFilter, setAppliedAssignedDateFilter] = useState<AssignedDateFilterType>(initialAssignedFilterVal);
  const [appliedAssignedCustomDate, setAppliedAssignedCustomDate] = useState<string>(initialAssignedCustomDateVal);
  const [appliedAssignedFromDate, setAppliedAssignedFromDate] = useState<string>(initialAssignedFromDateVal);
  const [appliedAssignedToDate, setAppliedAssignedToDate] = useState<string>(initialAssignedToDateVal);

  const [dateFilterError, setDateFilterError] = useState<string | null>(null);

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [reviewModalRetailer, setReviewModalRetailer] = useState<RetailShopItem | null>(null);
  const [editingShop, setEditingShop] = useState<RetailShopItem | null>(null);
  const [resetPinTarget, setResetPinTarget] = useState<ResetPinTarget | null>(null);
  const [successMessage, setSuccessMessage] = useState('');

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
      const currentUser = res.data.user;
      setUser(currentUser);

      // Load locations scoped to this user
      if (currentUser.locations && currentUser.locations.length > 0) {
        setLocations(currentUser.locations);
      } else {
        try {
          const locRes = await getActiveLocations({ zsm_id: currentUser.id });
          if (locRes.success && locRes.data?.locations) {
            setLocations(locRes.data.locations);
          }
        } catch {
          // Non-blocking location fetch
        }
      }

      loadShops(
        initialPageVal,
        initialSearchVal,
        initialStatusVal,
        initialPaymentVal,
        initialLocVal,
        initialRegFilterVal,
        initialRegCustomDateVal,
        initialRegFromDateVal,
        initialRegToDateVal,
        initialAssignedFilterVal,
        initialAssignedCustomDateVal,
        initialAssignedFromDateVal,
        initialAssignedToDateVal,
        currentUser
      );
    } catch {
      setError('Failed to authenticate');
    }
  };

  // Sync when URL search params change (e.g. back navigation or clicking another territory chip)
  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(location.search);
    const newLoc = params.get('territory') || params.get('location_id') || params.get('location') || '';
    const newSearch = params.get('search') || '';
    const newStatus = params.get('status') || '';
    const newPayment = params.get('payment_status') || '';
    if (
      newLoc !== locationFilter ||
      newSearch !== searchTerm ||
      newStatus !== statusFilter ||
      newPayment !== paymentStatusFilter
    ) {
      setLocationFilter(newLoc);
      setSearchTerm(newSearch);
      setStatusFilter(newStatus);
      setPaymentStatusFilter(newPayment);
      loadShops(
        1,
        newSearch,
        newStatus,
        newPayment,
        newLoc,
        appliedRegDateFilter,
        appliedRegCustomDate,
        appliedRegFromDate,
        appliedRegToDate,
        appliedAssignedDateFilter,
        appliedAssignedCustomDate,
        appliedAssignedFromDate,
        appliedAssignedToDate,
        user
      );
    }
  }, [location.search]);

  const loadShops = async (
    page = 1,
    search = searchTerm,
    status = statusFilter,
    paymentStatus = paymentStatusFilter,
    locationId = locationFilter,
    rFilter: RegDateFilterType = appliedRegDateFilter,
    rcDate = appliedRegCustomDate,
    rfDate = appliedRegFromDate,
    rtDate = appliedRegToDate,
    aFilter: AssignedDateFilterType = appliedAssignedDateFilter,
    acDate = appliedAssignedCustomDate,
    afDate = appliedAssignedFromDate,
    atDate = appliedAssignedToDate,
    overrideUser?: HierarchyCurrentUser | null
  ) => {
    setLoading(true);
    setError('');
    const currentUser = overrideUser !== undefined ? overrideUser : user;

    try {
      const res = await getHierarchyShops({
        page,
        limit: 10,
        search,
        status: status || undefined,
        payment_status: paymentStatus || undefined,
        location_id: locationId || undefined,
        date_filter: rFilter !== 'all' ? rFilter : undefined,
        date: rFilter === 'custom' && rcDate ? rcDate : undefined,
        start_date: rFilter === 'custom_range' && rfDate ? rfDate : undefined,
        end_date: rFilter === 'custom_range' && rtDate ? rtDate : undefined,
        assigned_date_filter: aFilter !== 'all' ? aFilter : undefined,
        assigned_date: aFilter === 'custom' && acDate ? acDate : undefined,
        assigned_start_date: aFilter === 'custom_range' && afDate ? afDate : undefined,
        assigned_end_date: aFilter === 'custom_range' && atDate ? atDate : undefined,
      });
      if (res.success && res.data) {
        setShops(res.data.shops || []);
        setPagination(res.data.pagination);
        if (res.data.summary) {
          setSummary(res.data.summary);
        }
      } else {
        setError(res.message || 'Error loading territory shops');
      }
    } catch (err: any) {
      setError(err.message || 'Network communication error');
    } finally {
      setLoading(false);
    }
  };

  const getDateFilterLabel = (filter: string, date?: string, fDate?: string, tDate?: string) => {
    switch (filter) {
      case 'today':
        return 'Today';
      case 'tomorrow':
        return 'Tomorrow';
      case 'yesterday':
        return 'Yesterday';
      case 'custom':
        return date ? formatISTDate(date) : 'Custom Date';
      case 'custom_range':
        if (fDate && tDate) {
          return fDate === tDate
            ? formatISTDate(fDate)
            : `${formatISTDate(fDate)} to ${formatISTDate(tDate)}`;
        }
        return 'Custom Date Range';
      default:
        return 'All Dates';
    }
  };

  const isInitialMount = useRef(true);
  const skipNextDebounce = useRef(false);

  const applyFilters = (overrides?: {
    search?: string;
    status?: string;
    paymentStatus?: string;
    locationId?: string;
    rFilter?: RegDateFilterType;
    rcDate?: string;
    rfDate?: string;
    rtDate?: string;
    aFilter?: AssignedDateFilterType;
    acDate?: string;
    afDate?: string;
    atDate?: string;
  }) => {
    const finalSearch = overrides?.search !== undefined ? overrides.search : searchTerm;
    const finalStatus = overrides?.status !== undefined ? overrides.status : statusFilter;
    const finalPaymentStatus = overrides?.paymentStatus !== undefined ? overrides.paymentStatus : paymentStatusFilter;
    const finalLocation = overrides?.locationId !== undefined ? overrides.locationId : locationFilter;

    const finalRFilter = overrides?.rFilter !== undefined ? overrides.rFilter : regDateFilter;
    const finalRCDate = overrides?.rcDate !== undefined ? overrides.rcDate : regCustomDate;
    const finalRFDate = overrides?.rfDate !== undefined ? overrides.rfDate : regFromDate;
    const finalRTDate = overrides?.rtDate !== undefined ? overrides.rtDate : regToDate;

    const finalAFilter = overrides?.aFilter !== undefined ? overrides.aFilter : assignedDateFilter;
    const finalACDate = overrides?.acDate !== undefined ? overrides.acDate : assignedCustomDate;
    const finalAFDate = overrides?.afDate !== undefined ? overrides.afDate : assignedFromDate;
    const finalATDate = overrides?.atDate !== undefined ? overrides.atDate : assignedToDate;

    setAppliedRegDateFilter(finalRFilter);
    setAppliedRegCustomDate(finalRCDate);
    setAppliedRegFromDate(finalRFDate);
    setAppliedRegToDate(finalRTDate);

    setAppliedAssignedDateFilter(finalAFilter);
    setAppliedAssignedCustomDate(finalACDate);
    setAppliedAssignedFromDate(finalAFDate);
    setAppliedAssignedToDate(finalATDate);

    const params = new URLSearchParams();
    if (finalSearch) params.set('search', finalSearch);
    if (finalStatus) params.set('status', finalStatus);
    if (finalPaymentStatus) params.set('payment_status', finalPaymentStatus);
    if (finalLocation) params.set('territory', finalLocation);
    if (finalRFilter && finalRFilter !== 'all') params.set('date_filter', finalRFilter);
    if (finalRCDate) params.set('date', finalRCDate);
    if (finalRFDate) params.set('start_date', finalRFDate);
    if (finalRTDate) params.set('end_date', finalRTDate);
    if (finalAFilter && finalAFilter !== 'all') params.set('assigned_date_filter', finalAFilter);
    if (finalACDate) params.set('assigned_date', finalACDate);
    if (finalAFDate) params.set('assigned_start_date', finalAFDate);
    if (finalATDate) params.set('assigned_end_date', finalATDate);
    const searchString = params.toString() ? `?${params.toString()}` : '';
    navigate(searchString ? `/hierarchy/shops${searchString}` : '/hierarchy/shops', {
      replace: true,
      state: {
        ...(location.state as any),
        filters: {
          searchTerm: finalSearch,
          statusFilter: finalStatus,
          paymentStatusFilter: finalPaymentStatus,
          locationFilter: finalLocation,
          regDateFilter: finalRFilter,
          regCustomDate: finalRCDate,
          regFromDate: finalRFDate,
          regToDate: finalRTDate,
          assignedDateFilter: finalAFilter,
          assignedCustomDate: finalACDate,
          assignedFromDate: finalAFDate,
          assignedToDate: finalATDate,
        }
      }
    });

    loadShops(
      1,
      finalSearch,
      finalStatus,
      finalPaymentStatus,
      finalLocation,
      finalRFilter,
      finalRCDate,
      finalRFDate,
      finalRTDate,
      finalAFilter,
      finalACDate,
      finalAFDate,
      finalATDate
    );
  };

  // 400ms Debounce for text search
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
      applyFilters({ search: searchTerm.trim() });
    }, 400);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    applyFilters({ search: searchTerm.trim() });
  };

  const handleClearFilters = () => {
    skipNextDebounce.current = true;
    setSearchTerm('');
    setStatusFilter('');
    setPaymentStatusFilter('');
    setLocationFilter('');

    setRegDateFilter('all');
    setRegCustomDate('');
    setRegFromDate('');
    setRegToDate('');
    setAppliedRegDateFilter('all');
    setAppliedRegCustomDate('');
    setAppliedRegFromDate('');
    setAppliedRegToDate('');

    setAssignedDateFilter('all');
    setAssignedCustomDate('');
    setAssignedFromDate('');
    setAssignedToDate('');
    setAppliedAssignedDateFilter('all');
    setAppliedAssignedCustomDate('');
    setAppliedAssignedFromDate('');
    setAppliedAssignedToDate('');

    setDateFilterError(null);
    navigate('/hierarchy/shops', { replace: true, state: {} });
    loadShops(1, '', '', '', '', 'all', '', '', '', 'all', '', '', '');
  };

  const handleClearRegDateFilter = () => {
    setRegDateFilter('all');
    setRegCustomDate('');
    setRegFromDate('');
    setRegToDate('');
    setAppliedRegDateFilter('all');
    setAppliedRegCustomDate('');
    setAppliedRegFromDate('');
    setAppliedRegToDate('');
    setDateFilterError(null);
    loadShops(
      1,
      searchTerm,
      statusFilter,
      paymentStatusFilter,
      locationFilter,
      'all',
      '',
      '',
      '',
      appliedAssignedDateFilter,
      appliedAssignedCustomDate,
      appliedAssignedFromDate,
      appliedAssignedToDate
    );
  };

  const handleClearAssignedDateFilter = () => {
    setAssignedDateFilter('all');
    setAssignedCustomDate('');
    setAssignedFromDate('');
    setAssignedToDate('');
    setAppliedAssignedDateFilter('all');
    setAppliedAssignedCustomDate('');
    setAppliedAssignedFromDate('');
    setAppliedAssignedToDate('');
    setDateFilterError(null);
    loadShops(
      1,
      searchTerm,
      statusFilter,
      paymentStatusFilter,
      locationFilter,
      appliedRegDateFilter,
      appliedRegCustomDate,
      appliedRegFromDate,
      appliedRegToDate,
      'all',
      '',
      '',
      ''
    );
  };

  const handleExportExcel = async () => {
    setExporting(true);
    setExportError('');
    try {
      await exportHierarchyShopsExcel({
        search: searchTerm || undefined,
        status: statusFilter || undefined,
        payment_status: paymentStatusFilter || undefined,
        location_id: locationFilter || undefined,
        date_filter: appliedRegDateFilter !== 'all' ? appliedRegDateFilter : undefined,
        date: appliedRegDateFilter === 'custom' && appliedRegCustomDate ? appliedRegCustomDate : undefined,
        start_date: appliedRegDateFilter === 'custom_range' && appliedRegFromDate ? appliedRegFromDate : undefined,
        end_date: appliedRegDateFilter === 'custom_range' && appliedRegToDate ? appliedRegToDate : undefined,
        assigned_date_filter: appliedAssignedDateFilter !== 'all' ? appliedAssignedDateFilter : undefined,
        assigned_date: appliedAssignedDateFilter === 'custom' && appliedAssignedCustomDate ? appliedAssignedCustomDate : undefined,
        assigned_start_date: appliedAssignedDateFilter === 'custom_range' && appliedAssignedFromDate ? appliedAssignedFromDate : undefined,
        assigned_end_date: appliedAssignedDateFilter === 'custom_range' && appliedAssignedToDate ? appliedAssignedToDate : undefined,
      });
    } catch (err: any) {
      setExportError(err.message || 'Failed to export territory shops to Excel');
    } finally {
      setExporting(false);
    }
  };

  const isBsm = user?.role === 'BSM';
  const isZsm = user?.role === 'ZSM';
  const hasActiveFilters = Boolean(
    searchTerm ||
    statusFilter ||
    paymentStatusFilter ||
    locationFilter ||
    regDateFilter !== 'all' ||
    appliedRegDateFilter !== 'all' ||
    assignedDateFilter !== 'all' ||
    appliedAssignedDateFilter !== 'all'
  );

  return (
    <HierarchyDashboardLayout user={user}>
      <div className="space-y-4 pb-2">
        {/* ── Page Header ── */}
        <PageHeader
          className="pb-4 mb-0 border-b border-slate-200/80"
          title={isBsm ? 'My Assigned Shops' : 'Territory Retail Shops'}
          subtitle={
            isBsm
              ? 'Merchant shops assigned to your operational Silver account'
              : isZsm
                ? 'All retail merchant shops operating within your downline territory with live coupon assignments and customer metrics'
                : 'All retail merchant shops operating within your downline territory'
          }
          actions={
            <div className="flex items-center gap-2.5 flex-wrap">
              {/* Export Excel Button */}
              <Button
                variant="outline"
                onClick={handleExportExcel}
                disabled={exporting || loading}
                className="flex items-center gap-1.5 text-xs font-semibold border-emerald-600/40 text-emerald-800 bg-emerald-50/50 hover:bg-emerald-100/60 shadow-xs cursor-pointer transition-colors"
                title="Download full territory report as a Microsoft Excel spreadsheet"
              >
                <Download className={`w-4 h-4 text-emerald-700 ${exporting ? 'animate-bounce' : ''}`} />
                <span>{exporting ? 'Exporting...' : 'Export Excel'}</span>
              </Button>

              {isBsm && (
                <Button
                  variant="primary"
                  onClick={() => setIsRegisterModalOpen(true)}
                  className="flex items-center gap-2 text-xs font-semibold shadow-xs"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Register Shop</span>
                </Button>
              )}

              <Button
                variant="outline"
                onClick={() =>
                  loadShops(
                    pagination.page,
                    searchTerm,
                    statusFilter,
                    paymentStatusFilter,
                    locationFilter,
                    appliedRegDateFilter,
                    appliedRegCustomDate,
                    appliedRegFromDate,
                    appliedRegToDate,
                    appliedAssignedDateFilter,
                    appliedAssignedCustomDate,
                    appliedAssignedFromDate,
                    appliedAssignedToDate
                  )
                }
                disabled={loading}
                className="text-xs"
              >
                Refresh
              </Button>
            </div>
          }
        />

        {/* ── Alerts ── */}
        {error && (
          <Alert type="error" title="Error Loading Shops">
            {error}
          </Alert>
        )}

        {exportError && (
          <Alert type="error" title="Excel Export Failed">
            {exportError}
          </Alert>
        )}

        {successMessage && (
          <Alert type="success" title="Success">
            {successMessage}
          </Alert>
        )}

        {/* ── Table Card ── */}
        <Card className="w-full max-w-full overflow-hidden box-border border border-slate-200/80 shadow-xs">
          <CardHeader className="w-full max-w-full box-border p-3 sm:p-3.5 pb-2.5 border-b border-slate-100">
            <form
              onSubmit={handleSearchSubmit}
              className="w-full max-w-full min-w-0 box-border grid grid-cols-2 sm:grid-cols-2 lg:flex lg:flex-row lg:items-center lg:flex-wrap gap-2.5"
            >
              {/* 1. Search Input */}
              <div className="col-span-2 w-full lg:flex-1 lg:min-w-[170px] flex flex-col gap-1 min-w-0 box-border">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider leading-none h-3.5 flex items-center">
                  Search Shops
                </label>
                <div className="relative w-full">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    placeholder="Search name, owner, phone, city..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 h-9 text-xs w-full min-w-0 box-border border-slate-200/90 rounded-lg shadow-2xs"
                  />
                </div>
              </div>

              {/* 2. Territory / Location Filter */}
              {locations.length > 0 && (
                <div className="col-span-1 w-full lg:w-auto flex flex-col gap-1 min-w-0 box-border shrink-0">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider leading-none h-3.5 flex items-center">
                    Territory
                  </label>
                  <select
                    value={locationFilter}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLocationFilter(val);
                      applyFilters({ locationId: val });
                    }}
                    className="h-9 px-2.5 text-xs border border-slate-200/90 rounded-lg bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-colors w-full lg:w-[130px] min-w-0 truncate box-border shadow-2xs cursor-pointer"
                    title="Filter by Territory / Location"
                  >
                    <option value="">All Territories</option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.location_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* 3. Shop Status Filter */}
              <div className="col-span-1 w-full lg:w-auto flex flex-col gap-1 min-w-0 box-border shrink-0">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider leading-none h-3.5 flex items-center">
                  Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStatusFilter(val);
                    applyFilters({ status: val });
                  }}
                  className="h-9 px-2.5 text-xs border border-slate-200/90 rounded-lg bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-colors w-full lg:w-[110px] min-w-0 truncate box-border shadow-2xs cursor-pointer"
                  title="Filter by Shop Status"
                >
                  <option value="">All Statuses</option>
                  <option value="Active">Active</option>
                  <option value="Pending">Pending</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>

              {/* 4. Payment Status Filter */}
              <div className="col-span-1 w-full lg:w-auto flex flex-col gap-1 min-w-0 box-border shrink-0">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider leading-none h-3.5 flex items-center">
                  Payment
                </label>
                <select
                  value={paymentStatusFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPaymentStatusFilter(val);
                    applyFilters({ paymentStatus: val });
                  }}
                  className="h-9 px-2.5 text-xs border border-slate-200/90 rounded-lg bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-colors w-full lg:w-[110px] min-w-0 truncate box-border shadow-2xs cursor-pointer"
                  title="Filter by Payment Status"
                >
                  <option value="">All Payments</option>
                  <option value="Pending">Pending</option>
                  <option value="Paid">Paid</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>

              {/* 5. Date Filter for Retailer Registration */}
              <div className="col-span-2 sm:col-span-1 w-full lg:w-auto flex flex-col gap-1 min-w-0 box-border shrink-0">
                <label htmlFor="retailer-registration-date-filter" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider leading-none h-3.5 flex items-center">
                  Registration Date
                </label>
                <select
                  id="retailer-registration-date-filter"
                  data-testid="retailer-registration-date-filter"
                  value={regDateFilter}
                  onChange={(e) => {
                    const val = e.target.value as RegDateFilterType;
                    setRegDateFilter(val);
                    setDateFilterError(null);
                    if (val === 'custom') {
                      const initDate = regCustomDate || getTodayIST();
                      setRegCustomDate(initDate);
                      setRegFromDate('');
                      setRegToDate('');
                      applyFilters({ rFilter: val, rcDate: initDate, rfDate: '', rtDate: '' });
                    } else if (val === 'custom_range') {
                      const initFrom = regFromDate || getTodayIST();
                      const initTo = regToDate || getTodayIST();
                      setRegFromDate(initFrom);
                      setRegToDate(initTo);
                      setRegCustomDate('');
                      applyFilters({ rFilter: val, rcDate: '', rfDate: initFrom, rtDate: initTo });
                    } else {
                      setRegCustomDate('');
                      setRegFromDate('');
                      setRegToDate('');
                      applyFilters({ rFilter: val, rcDate: '', rfDate: '', rtDate: '' });
                    }
                  }}
                  className="h-9 px-2.5 text-xs border border-slate-200/90 rounded-lg bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-colors w-full lg:w-[145px] min-w-0 truncate box-border shadow-2xs cursor-pointer"
                  title="Filter retailers by registration date"
                >
                  <option value="all">All Dates</option>
                  <option value="today">Today</option>
                  <option value="tomorrow">Tomorrow</option>
                  <option value="yesterday">Yesterday</option>
                  <option value="custom">Custom Date</option>
                  <option value="custom_range">Custom Date Range</option>
                </select>
              </div>

              {/* 5b. Registration Custom Date Input */}
              {regDateFilter === 'custom' && (
                <div className="col-span-2 w-full lg:w-auto flex flex-col gap-1 min-w-0 box-border shrink-0">
                  <label htmlFor="zsm-custom-date-input" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider leading-none h-3.5 flex items-center">
                    Reg Date
                  </label>
                  <input
                    id="zsm-custom-date-input"
                    data-testid="retailer-reg-custom-date-input"
                    type="date"
                    value={regCustomDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRegCustomDate(val);
                      if (val) {
                        setDateFilterError(null);
                        applyFilters({ rcDate: val });
                      }
                    }}
                    className="h-9 px-2.5 text-xs border border-slate-200/90 rounded-lg bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-colors w-full lg:w-[130px] min-w-0 box-border shadow-2xs cursor-pointer"
                    title="Select custom registration date"
                  />
                </div>
              )}

              {/* 5c. Registration Custom Date Range Inputs */}
              {regDateFilter === 'custom_range' && (
                <div className="col-span-2 w-full lg:w-auto flex flex-col gap-1 min-w-0 box-border shrink-0">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider leading-none h-3.5 flex items-center">
                    Reg Date Range
                  </span>
                  <div className="flex items-center gap-1.5 min-w-0 box-border">
                    <input
                      id="zsm-from-date-input"
                      data-testid="retailer-reg-from-date-input"
                      type="date"
                      value={regFromDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRegFromDate(val);
                        if (val && regToDate) {
                          if (val > regToDate) {
                            setDateFilterError('Registration From Date cannot be later than To Date.');
                          } else {
                            setDateFilterError(null);
                            applyFilters({ rfDate: val, rtDate: regToDate });
                          }
                        }
                      }}
                      className="h-9 px-2 text-xs border border-slate-200/90 rounded-lg bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-colors flex-1 lg:w-[125px] min-w-0 box-border shadow-2xs cursor-pointer"
                      title="From Date"
                      placeholder="From Date"
                    />
                    <span className="text-xs text-slate-500 font-medium shrink-0">to</span>
                    <input
                      id="zsm-to-date-input"
                      data-testid="retailer-reg-to-date-input"
                      type="date"
                      value={regToDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRegToDate(val);
                        if (regFromDate && val) {
                          if (regFromDate > val) {
                            setDateFilterError('Registration From Date cannot be later than To Date.');
                          } else {
                            setDateFilterError(null);
                            applyFilters({ rfDate: regFromDate, rtDate: val });
                          }
                        }
                      }}
                      className="h-9 px-2 text-xs border border-slate-200/90 rounded-lg bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-colors flex-1 lg:w-[125px] min-w-0 box-border shadow-2xs cursor-pointer"
                      title="To Date"
                      placeholder="To Date"
                    />
                  </div>
                </div>
              )}

              {/* 6. Date Filter for Customer Coupon Assignments */}
              <div className="col-span-2 sm:col-span-1 w-full lg:w-auto flex flex-col gap-1 min-w-0 box-border shrink-0">
                <label htmlFor="zsm-assigned-coupons-date-filter" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider leading-none h-3.5 flex items-center">
                  Assigned to Customer Date
                </label>
                <select
                  id="zsm-assigned-coupons-date-filter"
                  data-testid="customer-assigned-date-filter"
                  value={assignedDateFilter}
                  onChange={(e) => {
                    const val = e.target.value as AssignedDateFilterType;
                    setAssignedDateFilter(val);
                    setDateFilterError(null);
                    if (val === 'custom') {
                      const initDate = assignedCustomDate || getTodayIST();
                      setAssignedCustomDate(initDate);
                      setAssignedFromDate('');
                      setAssignedToDate('');
                      applyFilters({ aFilter: val, acDate: initDate, afDate: '', atDate: '' });
                    } else if (val === 'custom_range') {
                      const initFrom = assignedFromDate || getTodayIST();
                      const initTo = assignedToDate || getTodayIST();
                      setAssignedFromDate(initFrom);
                      setAssignedToDate(initTo);
                      setAssignedCustomDate('');
                      applyFilters({ aFilter: val, acDate: '', afDate: initFrom, atDate: initTo });
                    } else {
                      setAssignedCustomDate('');
                      setAssignedFromDate('');
                      setAssignedToDate('');
                      applyFilters({ aFilter: val, acDate: '', afDate: '', atDate: '' });
                    }
                  }}
                  className="h-9 px-2.5 text-xs border border-slate-200/90 rounded-lg bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-colors w-full lg:w-[160px] min-w-0 truncate box-border shadow-2xs cursor-pointer"
                  title="Filter customer coupon assignments by date"
                >
                  <option value="all">All Dates</option>
                  <option value="today">Today</option>
                  <option value="yesterday">Yesterday</option>
                  <option value="custom">Custom Date</option>
                  <option value="custom_range">Custom Date Range</option>
                </select>
              </div>

              {/* 6b. Customer Assignment Custom Date Input */}
              {assignedDateFilter === 'custom' && (
                <div className="col-span-2 w-full lg:w-auto flex flex-col gap-1 min-w-0 box-border shrink-0">
                  <label htmlFor="assigned-custom-date-input" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider leading-none h-3.5 flex items-center">
                    Assigned Date
                  </label>
                  <input
                    id="assigned-custom-date-input"
                    data-testid="customer-assigned-custom-date-input"
                    type="date"
                    value={assignedCustomDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAssignedCustomDate(val);
                      if (val) {
                        setDateFilterError(null);
                        applyFilters({ acDate: val });
                      }
                    }}
                    className="h-9 px-2.5 text-xs border border-slate-200/90 rounded-lg bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-colors w-full lg:w-[130px] min-w-0 box-border shadow-2xs cursor-pointer"
                    title="Select custom assignment date"
                  />
                </div>
              )}

              {/* 6c. Customer Assignment Custom Date Range Inputs */}
              {assignedDateFilter === 'custom_range' && (
                <div className="col-span-2 w-full lg:w-auto flex flex-col gap-1 min-w-0 box-border shrink-0">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider leading-none h-3.5 flex items-center">
                    Assigned Date Range
                  </span>
                  <div className="flex items-center gap-1.5 min-w-0 box-border">
                    <input
                      id="assigned-from-date-input"
                      data-testid="customer-assigned-from-date-input"
                      type="date"
                      value={assignedFromDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAssignedFromDate(val);
                        if (val && assignedToDate) {
                          if (val > assignedToDate) {
                            setDateFilterError('Assignment From Date cannot be later than To Date.');
                          } else {
                            setDateFilterError(null);
                            applyFilters({ afDate: val, atDate: assignedToDate });
                          }
                        }
                      }}
                      className="h-9 px-2 text-xs border border-slate-200/90 rounded-lg bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-colors flex-1 lg:w-[125px] min-w-0 box-border shadow-2xs cursor-pointer"
                      title="Assignment From Date"
                      placeholder="From Date"
                    />
                    <span className="text-xs text-slate-500 font-medium shrink-0">to</span>
                    <input
                      id="assigned-to-date-input"
                      data-testid="customer-assigned-to-date-input"
                      type="date"
                      value={assignedToDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAssignedToDate(val);
                        if (assignedFromDate && val) {
                          if (assignedFromDate > val) {
                            setDateFilterError('Assignment From Date cannot be later than To Date.');
                          } else {
                            setDateFilterError(null);
                            applyFilters({ afDate: assignedFromDate, atDate: val });
                          }
                        }
                      }}
                      className="h-9 px-2 text-xs border border-slate-200/90 rounded-lg bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-colors flex-1 lg:w-[125px] min-w-0 box-border shadow-2xs cursor-pointer"
                      title="Assignment To Date"
                      placeholder="To Date"
                    />
                  </div>
                </div>
              )}

              {/* 7. Action Button (Reset - only rendered when active filters exist) */}
              {hasActiveFilters && (
                <div className="col-span-2 w-full lg:w-auto flex flex-col gap-1 min-w-0 box-border shrink-0">
                  <span className="text-[10px] font-bold text-transparent select-none uppercase tracking-wider leading-none h-3.5 hidden lg:flex items-center">
                    &nbsp;
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleClearFilters}
                    className="text-xs h-9 px-3 text-slate-600 hover:text-slate-900 border-slate-200/90 hover:bg-slate-50 shadow-2xs flex items-center justify-center gap-1 cursor-pointer w-auto shrink-0 rounded-lg transition-colors"
                    title="Clear all active filters"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </Button>
                </div>
              )}

              {/* Date Filter Error Message */}
              {dateFilterError && (
                <div
                  id="zsm-date-filter-error"
                  className="col-span-2 w-full text-xs text-red-600 bg-red-50 border border-red-200 px-3 py-1.5 rounded-md flex items-center gap-1.5 box-border"
                >
                  <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                  <span>{dateFilterError}</span>
                </div>
              )}
            </form>
          </CardHeader>

          <CardContent className="p-0">
            {/* Active Registration Date Filter Notice Banner */}
            {appliedRegDateFilter !== 'all' && (
              <div className="w-full max-w-full box-border px-4 py-2 bg-emerald-50/70 border-b border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs text-emerald-900">
                <div className="flex items-center gap-2 min-w-0">
                  <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="truncate">
                    Registered on: <strong>{getDateFilterLabel(appliedRegDateFilter, appliedRegCustomDate, appliedRegFromDate, appliedRegToDate)}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  id="zsm-clear-date-filter-btn"
                  data-testid="clear-reg-date-filter-btn"
                  onClick={handleClearRegDateFilter}
                  className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 underline cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  Clear Registration Date Filter
                </button>
              </div>
            )}

            {/* Active Customer Assignment Date Filter Notice Banner */}
            {appliedAssignedDateFilter !== 'all' && (
              <div className="w-full max-w-full box-border px-4 py-2 bg-blue-50/70 border-b border-blue-100 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs text-blue-900">
                <div className="flex items-center gap-2 min-w-0">
                  <Ticket className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  <span className="truncate">
                    Coupons assigned to customers: <strong>{getDateFilterLabel(appliedAssignedDateFilter, appliedAssignedCustomDate, appliedAssignedFromDate, appliedAssignedToDate)}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  id="assigned-clear-date-filter-btn"
                  data-testid="clear-assigned-date-filter-btn"
                  onClick={handleClearAssignedDateFilter}
                  className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 underline cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  Clear Assignment Date Filter
                </button>
              </div>
            )}

            {loading ? (
              <div className="p-6 space-y-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : shops.length === 0 ? (
              <EmptyState
                icon={<Store className="w-7 h-7 text-[#8E98A8]" />}
                title="No Shops Found"
                description={
                  isBsm
                    ? 'You currently have no shops assigned to your Silver account. Click "Register Shop" to onboard a new merchant.'
                    : 'No retail shops were found matching the selected territory and criteria.'
                }
                actionLabel={isBsm ? 'Register First Shop' : undefined}
                onAction={isBsm ? () => setIsRegisterModalOpen(true) : undefined}
                className="py-12"
              />
            ) : (
              <div className="overflow-x-auto">
                <Table className="rounded-none border-0 shadow-none">
                  <TableHeader>
                    <TableRow className="bg-slate-50/70 border-b border-slate-200">
                      <TableHead className="text-xs font-bold text-slate-700 px-3.5 py-2.5">Shop / Retailer Name</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 px-3.5 py-2.5">Territory / Location</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 px-3.5 py-2.5">Contact Number</TableHead>
                      {isZsm && (
                        <>
                          <TableHead className="text-xs font-bold text-slate-700 text-right px-3.5 py-2.5">Total Coupons</TableHead>
                          <TableHead className="text-xs font-bold text-slate-700 text-center px-3.5 py-2.5">Customers</TableHead>
                          <TableHead className="text-xs font-bold text-slate-700 text-right px-3.5 py-2.5">
                            Assigned to Customer
                          </TableHead>
                          <TableHead className="text-xs font-bold text-slate-700 text-right px-3.5 py-2.5">Retailer Stock</TableHead>
                        </>
                      )}
                      <TableHead className="text-xs font-bold text-slate-700 text-center px-3.5 py-2.5">Status</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 px-3.5 py-2.5">Payment</TableHead>
                      {!isBsm && <TableHead className="text-xs font-bold text-slate-700 px-3.5 py-2.5">Assigned Silver</TableHead>}
                      <TableHead className="text-xs font-bold text-slate-700 px-3.5 py-2.5">Registered</TableHead>
                      {isBsm && <TableHead className="text-xs font-bold text-slate-700 text-right px-3.5 py-2.5">Actions</TableHead>}
                      <TableHead className="text-xs font-bold text-slate-700 text-center px-3.5 py-2.5">CUSTOMERS / ACTIONS</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shops.map((shop) => (
                      <TableRow key={shop.id} className="hover:bg-slate-50/80 transition-colors">
                        {/* 1. Shop / Retailer Name */}
                        <TableCell className="px-3.5 py-2.5">
                          <div className="font-bold text-neutral-900 text-xs flex items-center gap-1.5">
                            <Store className="w-3.5 h-3.5 text-[#1557B0] shrink-0" />
                            <span>{shop.shop_name}</span>
                          </div>
                          {shop.owner_name && (
                            <span className="text-[10px] text-slate-500 block ml-5 font-normal">
                              Owner: {shop.owner_name}
                            </span>
                          )}
                          {shop.category && (
                            <span className="text-[9px] text-slate-400 block ml-5">
                              {shop.category}
                            </span>
                          )}
                        </TableCell>

                        {/* 2. Territory / Location */}
                        <TableCell className="text-xs text-neutral-600 px-3.5 py-2.5">
                          <div className="flex items-center gap-1 font-medium text-slate-800">
                            <MapPin className="w-3 h-3 text-neutral-400 shrink-0" />
                            <span>{shop.location_name || shop.city || shop.district || '—'}</span>
                          </div>
                          {(shop.city || shop.district) && (
                            <span className="text-[10px] text-slate-400 block ml-4">
                              {[shop.city, shop.district].filter(Boolean).join(', ')}
                            </span>
                          )}
                        </TableCell>

                        {/* 3. Contact Number */}
                        <TableCell className="text-xs font-mono text-neutral-700 px-3.5 py-2.5">
                          <span className="flex items-center gap-1">
                            <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{shop.contact_no || '—'}</span>
                          </span>
                        </TableCell>

                        {/* 4-7. Metrics (ZSM Only) */}
                        {isZsm && (
                          <>
                            {/* Total Coupons */}
                            <TableCell className="text-xs font-bold text-right text-slate-900 font-mono px-3.5 py-2.5">
                              {(shop.total_coupons || 0).toLocaleString()}
                            </TableCell>

                            {/* Customer Count (Unique) */}
                            <TableCell className="text-center px-3.5 py-2.5">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200 font-mono">
                                <Users className="w-3 h-3" />
                                <span>{(shop.customer_count || 0).toLocaleString()}</span>
                              </span>
                            </TableCell>

                            {/* Assigned to Customer */}
                            <TableCell className="text-xs font-bold text-right text-emerald-700 font-mono px-3.5 py-2.5">
                              {(shop.customer_assigned_coupons || 0).toLocaleString()}
                            </TableCell>

                            {/* Remaining Retailer Stock */}
                            <TableCell className="text-xs font-semibold text-right text-amber-700 font-mono px-3.5 py-2.5">
                              {(shop.remaining_retailer_stock || 0).toLocaleString()}
                            </TableCell>
                          </>
                        )}

                        {/* Status */}
                        <TableCell className="text-center px-3.5 py-2.5">
                          <StatusBadge status={shop.status} />
                        </TableCell>

                        {/* Payment */}
                        <TableCell className="px-3.5 py-2.5">
                          <div className="space-y-1">
                            <Badge
                              variant={
                                shop.payment_status === 'Paid'
                                  ? 'success'
                                  : shop.payment_status === 'Rejected'
                                    ? 'danger'
                                    : 'warning'
                              }
                              size="sm"
                            >
                              {shop.payment_status || 'Pending'}
                            </Badge>
                            {shop.payment_method && (
                              <span
                                className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-bold uppercase tracking-wider ${shop.payment_method === 'MANUAL'
                                  ? 'bg-amber-100/70 text-amber-900 border border-amber-300/60'
                                  : 'bg-blue-50 text-[#1557B0] border border-blue-200/60'
                                  }`}
                              >
                                {shop.payment_method === 'MANUAL' ? 'Manual' : 'Online'}
                              </span>
                            )}
                            {shop.transaction_id && (
                              <p
                                className="text-[10px] font-mono text-gray-400 truncate max-w-[120px]"
                                title={shop.transaction_id}
                              >
                                UTR: {shop.transaction_id}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        {/* Assigned Silver (Non-BSM) */}
                        {!isBsm && (
                          <TableCell className="text-xs text-neutral-700 px-3.5 py-2.5">
                            {shop.bsm_name ? (
                              <div>
                                <span className="font-semibold block text-slate-800">{shop.bsm_name}</span>
                                <span className="text-[10px] text-neutral-500 font-mono">
                                  {shop.bsm_phone}
                                </span>
                              </div>
                            ) : (
                              <span className="text-neutral-400 italic">Unassigned</span>
                            )}
                          </TableCell>
                        )}

                        {/* Registered Date */}
                        <TableCell className="text-xs text-neutral-500 whitespace-nowrap px-3.5 py-2.5">
                          {formatISTDate(shop.created_at)}
                        </TableCell>

                        {/* Actions (BSM Only) */}
                        {isBsm && (
                          <TableCell className="text-right px-3.5 py-2.5">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  setResetPinTarget({
                                    id: shop.id,
                                    name: shop.shop_name,
                                    subtitle: shop.owner_name ? `Owner: ${shop.owner_name}` : undefined,
                                    type: 'shop',
                                  })
                                }
                                className="text-xs font-semibold text-amber-700 border-amber-200 hover:bg-amber-50 flex items-center gap-1 cursor-pointer"
                                title="Reset Retailer PIN"
                              >
                                <Key className="w-3.5 h-3.5 text-amber-600" />
                                <span>Reset PIN</span>
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setEditingShop(shop)}
                                className="text-xs font-semibold text-[#1557B0] border-blue-200 hover:bg-blue-50 flex items-center gap-1 cursor-pointer"
                                title="Edit Retailer Profile"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </Button>
                              {shop.payment_method === 'MANUAL' && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setReviewModalRetailer(shop)}
                                  className="text-xs font-bold text-[#885f13] border-[#C79A3B]/40 hover:bg-[#C79A3B]/10 flex items-center gap-1 cursor-pointer"
                                  title="View manual payment proof and transaction details"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View Payment</span>
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        )}

                        {/* Absolute Last Column: Customers / Actions */}
                        <TableCell className="text-center px-3.5 py-2.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              navigate(`/hierarchy/shops/${shop.id}/customers`, {
                                state: {
                                  returnSearch: location.search,
                                  filters: {
                                    searchTerm,
                                    statusFilter,
                                    paymentStatusFilter,
                                    locationFilter,
                                    regDateFilter: appliedRegDateFilter,
                                    regCustomDate: appliedRegCustomDate,
                                    regFromDate: appliedRegFromDate,
                                    regToDate: appliedRegToDate,
                                    assignedDateFilter: appliedAssignedDateFilter,
                                    assignedCustomDate: appliedAssignedCustomDate,
                                    assignedFromDate: appliedAssignedFromDate,
                                    assignedToDate: appliedAssignedToDate,
                                    page: pagination.page,
                                  },
                                  shop,
                                },
                              });
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 hover:text-purple-800 border-purple-200 shadow-2xs hover:shadow-xs transition-all cursor-pointer rounded-lg px-2.5 py-1 whitespace-nowrap"
                            title={`View customers for ${shop.shop_name}`}
                          >
                            <Users className="w-3.5 h-3.5 text-purple-600" />
                            <span>View Customers</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {/* ── Pagination ── */}
            {pagination.totalPages > 1 && (
              <div className="px-4 py-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
                <div>
                  Showing {(pagination.page - 1) * pagination.limit + 1} to{' '}
                  {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} territory shops
                </div>
                <Pagination
                  currentPage={pagination.page}
                  totalPages={pagination.totalPages}
                  onPageChange={(p) =>
                    loadShops(
                      p,
                      searchTerm,
                      statusFilter,
                      paymentStatusFilter,
                      locationFilter,
                      appliedRegDateFilter,
                      appliedRegCustomDate,
                      appliedRegFromDate,
                      appliedRegToDate,
                      appliedAssignedDateFilter,
                      appliedAssignedCustomDate,
                      appliedAssignedFromDate,
                      appliedAssignedToDate
                    )
                  }
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── BSM Registration Modal ── */}
      {isBsm && (
        <BsmShopRegistrationModal
          isOpen={isRegisterModalOpen}
          onClose={() => setIsRegisterModalOpen(false)}
          onSuccess={() => loadShops(1)}
        />
      )}

      {/* ── Manual Payment Review Modal (BSM View-Only) ── */}
      {reviewModalRetailer && (
        <ManualPaymentReviewModal
          isOpen={Boolean(reviewModalRetailer)}
          onClose={() => setReviewModalRetailer(null)}
          retailer={reviewModalRetailer as any}
          reviewerRole="BSM"
          onSuccess={() => {
            loadShops(pagination.page);
            setReviewModalRetailer(null);
          }}
        />
      )}

      {/* ── Edit Retailer Profile Modal (BSM) ── */}
      {editingShop && (
        <EditRetailerModal
          isOpen={Boolean(editingShop)}
          onClose={() => setEditingShop(null)}
          onSuccess={() => {
            loadShops(pagination.page);
            setEditingShop(null);
          }}
          shop={editingShop}
          mode="bsm"
        />
      )}

      {/* ── Reset PIN Modal (BSM) ── */}
      <ResetPinModal
        isOpen={resetPinTarget !== null}
        onClose={() => setResetPinTarget(null)}
        target={resetPinTarget}
        onSuccess={(msg) => {
          setSuccessMessage(msg);
          setTimeout(() => setSuccessMessage(''), 6000);
        }}
      />
    </HierarchyDashboardLayout>
  );
}
