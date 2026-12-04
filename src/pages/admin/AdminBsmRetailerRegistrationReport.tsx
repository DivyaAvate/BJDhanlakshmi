import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FileSpreadsheet,
  Download,
  Calendar,
  Store,
  CreditCard,
  Package,
  UserCheck,
  UserX,
  Users,
  Search,
  RefreshCw,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  MapPin,
  Eye,
  AlertCircle,
  X
} from 'lucide-react';
import {
  fetchBsmRetailerRegistrationReport,
  downloadBsmRetailerReportCsv,
  formatIndianCurrencyCompact,
  BsmSummaryRow,
  BsmFilterOption,
  BsmReportSummaryKPIs,
  BsmReportFilterParams,
  BsmRegistrationStatusFilter
} from '../../services/adminReportService';
import { levelLabel, levelPluralLabel } from '../../utils/levelLabels';
import { BsmRetailerDetailDrawer } from '../../components/admin/BsmRetailerDetailDrawer';
import { useAdminDiamondScope } from '../../context/DiamondScopeContext';
import { getTodayIST, getYesterdayIST, addDaysYMD, formatISTDate } from '../../utils/timezone';
import { exportToExcel, buildExportFilename } from '../../utils/excelExport';
import { AdminExcelExportButton } from '../../components/admin/AdminExcelExportButton';

type DatePreset = 'today' | 'yesterday' | 'last_7_days' | 'last_30_days' | 'custom' | 'all';

export default function AdminBsmRetailerRegistrationReport() {
  const { selectedDiamond, isAllDiamonds } = useAdminDiamondScope();

  // Filter States
  const [datePreset, setDatePreset] = useState<DatePreset>('last_30_days');
  const [customStartDate, setCustomStartDate] = useState<string>(() => addDaysYMD(getTodayIST(), -29));
  const [customEndDate, setCustomEndDate] = useState<string>(() => getTodayIST());
  const [selectedBsmId, setSelectedBsmId] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<BsmRegistrationStatusFilter>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');

  // Sorting
  const [sortBy, setSortBy] = useState<'retailers' | 'package_value' | 'collected' | 'bsm_name' | 'date' | 'status'>('retailers');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');

  // Data States
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<BsmReportSummaryKPIs>({
    totalBsms: 0,
    bsmsWithRegistrations: 0,
    bsmsNoRegistrations: 0,
    totalRetailers: 0,
    totalPackageValue: '0.00',
    totalAmountCollected: '0.00',
  });
  const [bsms, setBsms] = useState<BsmSummaryRow[]>([]);
  const [bsmList, setBsmList] = useState<BsmFilterOption[]>([]);
  const [dateRangeLabel, setDateRangeLabel] = useState<string>('Last 30 Days');
  const [exportingSummary, setExportingSummary] = useState<boolean>(false);
  const [exportingDetails, setExportingDetails] = useState<boolean>(false);

  // Drawer Detail State
  const [selectedDrawerBsm, setSelectedDrawerBsm] = useState<BsmSummaryRow | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);

  // Debounce search input
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  // Current query parameters object
  const currentFilterParams = useMemo<BsmReportFilterParams>(() => {
    const params: BsmReportFilterParams = {
      preset: datePreset,
      bsm_id: selectedBsmId !== 'ALL' ? selectedBsmId : undefined,
      zsm_id: !isAllDiamonds && selectedDiamond ? selectedDiamond : undefined,
      status: statusFilter,
      search: debouncedSearch || undefined,
      sortBy,
      sortOrder,
    };
    if (datePreset === 'custom') {
      params.startDate = customStartDate;
      params.endDate = customEndDate;
    }
    return params;
  }, [datePreset, customStartDate, customEndDate, selectedBsmId, selectedDiamond, isAllDiamonds, statusFilter, debouncedSearch, sortBy, sortOrder]);

  // Fetch report data
  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBsmRetailerRegistrationReport(currentFilterParams);
      setSummary(data.summary);
      setBsms(data.bsms || []);
      if (data.bsmList && data.bsmList.length > 0) {
        setBsmList(data.bsmList);
      }
      setDateRangeLabel(data.dateRange?.label || 'Selected Range');
    } catch (err: any) {
      console.error('Failed to load BSM retailer registration report:', err);
      setError(err.message || 'Unable to load report data.');
    } finally {
      setLoading(false);
    }
  }, [currentFilterParams]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  // Handle Sort Toggle
  const handleSort = (field: 'retailers' | 'package_value' | 'collected' | 'bsm_name' | 'date' | 'status') => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'ASC' ? 'DESC' : 'ASC'));
    } else {
      setSortBy(field);
      setSortOrder('DESC');
    }
  };

  // Open Drawer for a specific BSM
  const handleOpenDrawer = (bsmRow: BsmSummaryRow) => {
    setSelectedDrawerBsm(bsmRow);
    setIsDrawerOpen(true);
  };

  // Close Drawer
  const handleCloseDrawer = () => {
    setIsDrawerOpen(false);
    setSelectedDrawerBsm(null);
  };

  
  const [exportingSummaryExcel, setExportingSummaryExcel] = useState(false);
  const [exportingDetailsExcel, setExportingDetailsExcel] = useState(false);

  const handleExportSummaryExcel = async () => {
    if (bsms.length === 0) {
      alert(`No ${levelLabel('BSM')} report records to export.`);
      return;
    }
    setExportingSummaryExcel(true);
    try {
      const scopeName = selectedBsmId !== 'ALL' ? `${levelLabel('BSM')}_${selectedBsmId}` : 'All';
      const filename = buildExportFilename(`${levelLabel('BSM')}_Retailer_Summary`, scopeName);

      const rows = bsms.map((b, idx) => [
        idx + 1,
        b.bsm_name || '—',
        b.bsm_phone || '—',
        (b as any).rsm_name || '—',
        (b as any).asm_name || '—',
        (b as any).zsm_name || '—',
        Number(b.total_retailers || 0),
        Number((b as any).active_retailers || 0),
        Number((b as any).pending_retailers || 0),
        parseFloat(String(b.total_package_value || 0)),
        parseFloat(String((b as any).verified_collections || 0)),
        parseFloat(String((b as any).pending_collections || 0))
      ]);

      const totalRow = [
        'TOTAL',
        bsms.length + ' ' + levelPluralLabel('BSM'),
        '',
        '',
        '',
        'Totals:',
        Number(summary.totalRetailers || 0),
        Number((summary as any).activeRetailers || 0),
        Number((summary as any).pendingRetailers || 0),
        parseFloat(String(summary.totalPackageValue || 0)),
        parseFloat(String((summary as any).verifiedCollections || 0)),
        parseFloat(String((summary as any).pendingCollections || 0))
      ];

      await exportToExcel({
        filename,
        sheetName: `${levelLabel('BSM')} Summary`,
        title: `B.J. DHANLAKSHMI MAHAEVENTS — ${levelLabel('BSM', 'upper')} RETAILER REGISTRATION SUMMARY`,
        subtitle: 'Preset: ' + datePreset + ' | Status: ' + statusFilter + ' | Range: ' + (datePreset === 'custom' ? customStartDate + ' to ' + customEndDate : datePreset),
        columns: [
          { header: '#', width: 8, align: 'center' },
          { header: `${levelLabel('BSM')} Name`, width: 22 },
          { header: `${levelLabel('BSM')} Phone`, width: 16, align: 'center' },
          { header: `${levelLabel('RSM')} Name`, width: 20 },
          { header: `${levelLabel('ASM')} Name`, width: 20 },
          { header: `${levelLabel('ZSM')} Zone`, width: 18 },
          { header: 'Total Shops', width: 14, align: 'right' },
          { header: 'Active Shops', width: 14, align: 'right' },
          { header: 'Pending Shops', width: 14, align: 'right' },
          { header: 'Total Value (₹)', width: 18, align: 'right', numFmt: '₹#,##0.00' },
          { header: 'Verified (₹)', width: 18, align: 'right', numFmt: '₹#,##0.00' },
          { header: 'Pending (₹)', width: 18, align: 'right', numFmt: '₹#,##0.00' }
        ],
        rows,
        totalRow
      });
    } catch (err: any) {
      alert(err.message || 'Failed to export summary Excel');
    } finally {
      setExportingSummaryExcel(false);
    }
  };

  const handleExportDetailsExcel = async () => {
    setExportingDetailsExcel(true);
    try {
      const qs = new URLSearchParams();
      if (datePreset) qs.append('preset', datePreset);
      if (datePreset === 'custom') {
        if (customStartDate) qs.append('startDate', customStartDate);
        if (customEndDate) qs.append('endDate', customEndDate);
      }
      if (selectedBsmId && selectedBsmId !== 'ALL') qs.append('bsm_id', selectedBsmId);
      if (searchTerm.trim()) qs.append('search', searchTerm.trim());
      qs.append('limit', '5000');

      const adminToken = sessionStorage.getItem('admin_token') || localStorage.getItem('token') || '';
      const headers: Record<string, string> = {};
      if (adminToken) headers['Authorization'] = 'Bearer ' + adminToken;

      const res = await fetch('/api/admin/reports/bsm-retailer-registrations/details?' + qs.toString(), { headers });
      const data = await res.json();
      const exportList = data.retailers || [];

      if (exportList.length === 0) {
        alert('No retailer details to export with current filters.');
        return;
      }

      const filename = buildExportFilename('Retailer_Registration_Details');

      const rows = exportList.map((r: any, idx: number) => [
        idx + 1,
        formatISTDate(r.registration_date || r.created_at),
        r.shop_name || '—',
        r.owner_name || '—',
        r.contact_no || '—',
        r.bsm_name || 'Unassigned',
        r.bsm_phone || '—',
        r.category || 'General',
        parseFloat(String(r.package_value || r.amount || 0)),
        r.status || 'Pending',
        r.payment_status || 'Pending'
      ]);

      const totalVal = exportList.reduce((acc: number, r: any) => acc + parseFloat(String(r.package_value || r.amount || 0)), 0);
      const totalRow = [
        'TOTAL',
        exportList.length + ' Retailers',
        '',
        '',
        '',
        '',
        '',
        'Total Package Value:',
        totalVal,
        '',
        ''
      ];

      await exportToExcel({
        filename,
        sheetName: 'Retailer Details',
        title: 'B.J. DHANLAKSHMI MAHAEVENTS — RETAILER REGISTRATION DETAILS',
        subtitle: 'Preset: ' + datePreset + ' | Status: ' + statusFilter,
        columns: [
          { header: '#', width: 8, align: 'center' },
          { header: 'Registration Date', width: 18, align: 'center' },
          { header: 'Shop Name', width: 26 },
          { header: 'Owner Name', width: 22 },
          { header: 'Mobile Number', width: 16, align: 'center' },
          { header: `Assigned ${levelLabel('BSM')}`, width: 22 },
          { header: `${levelLabel('BSM')} Phone`, width: 16, align: 'center' },
          { header: 'Category', width: 16, align: 'center' },
          { header: 'Package Value (₹)', width: 18, align: 'right', numFmt: '₹#,##0.00' },
          { header: 'Account Status', width: 16, align: 'center' },
          { header: 'Payment Status', width: 16, align: 'center' }
        ],
        rows,
        totalRow
      });
    } catch (err: any) {
      alert(err.message || 'Failed to export retailer details Excel');
    } finally {
      setExportingDetailsExcel(false);
    }
  };

  // Handle Export Summary CSV
  const handleExportSummary = async () => {
    setExportingSummary(true);
    try {
      await downloadBsmRetailerReportCsv(currentFilterParams, 'summary');
    } catch (err: any) {
      alert(`Export failed: ${err.message || 'Unknown error'}`);
    } finally {
      setExportingSummary(false);
    }
  };

  // Handle Export Retailer Details CSV
  const handleExportDetails = async () => {
    setExportingDetails(true);
    try {
      await downloadBsmRetailerReportCsv(currentFilterParams, 'details');
    } catch (err: any) {
      alert(`Export failed: ${err.message || 'Unknown error'}`);
    } finally {
      setExportingDetails(false);
    }
  };

  // Reset Filters
  const handleResetFilters = () => {
    setDatePreset('last_30_days');
    setCustomStartDate(addDaysYMD(getTodayIST(), -29));
    setCustomEndDate(getTodayIST());
    setSelectedBsmId('ALL');
    setStatusFilter('all');
    setSearchTerm('');
    setSortBy('retailers');
    setSortOrder('DESC');
  };

  const isFiltered = datePreset !== 'last_30_days' || selectedBsmId !== 'ALL' || statusFilter !== 'all' || searchTerm.trim() !== '';

  return (
    <div className="space-y-4 sm:space-y-5 max-w-7xl mx-auto pb-12 font-sans text-gray-900">
      
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-2xs">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <FileSpreadsheet className="w-5 h-5 text-[#1557B0] shrink-0" />
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-gray-900 truncate">
              Retailer Registration Report
            </h1>
          </div>
          <p className="text-xs text-gray-500">
            {levelLabel('BSM')}-wise retail registrations, package values, and verified collections across all hierarchy {levelPluralLabel('BSM')}.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
          <AdminExcelExportButton
            onClick={handleExportSummaryExcel}
            loading={exportingSummaryExcel}
            disabled={bsms.length === 0}
            label="Export Summary"
            size="sm"
          />
          <AdminExcelExportButton
            onClick={handleExportDetailsExcel}
            loading={exportingDetailsExcel}
            disabled={summary.totalRetailers === 0}
            label="Export All Retailers"
            size="sm"
          />
        </div>
      </div>

      {/* ── 5 Reconciled Summary KPI Cards ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        
        {/* Card 1: Total BSMs */}
        <div 
          onClick={() => setStatusFilter('all')}
          className={`bg-white p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer h-full flex flex-col justify-between ${
            statusFilter === 'all' 
              ? 'border-[#1557B0] ring-1 ring-[#1557B0] shadow-sm' 
              : 'border-gray-200 shadow-2xs hover:border-gray-300'
          }`}
          title={`Click to view all ${levelPluralLabel('BSM')}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <span className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider truncate">
                Total {levelPluralLabel('BSM')}
              </span>
              <div className="text-lg sm:text-2xl font-bold tracking-tight text-gray-900 mt-1 truncate">
                {summary.totalBsms.toLocaleString('en-IN')}
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5 truncate">
                In administrative scope
              </p>
            </div>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
            </div>
          </div>
        </div>

        {/* Card 2: BSMs With Registrations */}
        <div 
          onClick={() => setStatusFilter('registered')}
          className={`bg-white p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer h-full flex flex-col justify-between ${
            statusFilter === 'registered' 
              ? 'border-emerald-600 ring-1 ring-emerald-600 shadow-sm' 
              : 'border-gray-200 shadow-2xs hover:border-gray-300'
          }`}
          title={`Click to filter ${levelPluralLabel('BSM')} with registrations`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <span className="block text-[11px] font-semibold text-emerald-700 uppercase tracking-wider truncate">
                With Registrations
              </span>
              <div className="text-lg sm:text-2xl font-bold tracking-tight text-emerald-700 mt-1 truncate">
                {summary.bsmsWithRegistrations.toLocaleString('en-IN')}
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5 truncate">
                Active in period
              </p>
            </div>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
            </div>
          </div>
        </div>

        {/* Card 3: BSMs With No Registrations */}
        <div 
          onClick={() => setStatusFilter('zero')}
          className={`bg-white p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer h-full flex flex-col justify-between ${
            statusFilter === 'zero' 
              ? 'border-amber-600 ring-1 ring-amber-600 shadow-sm' 
              : 'border-gray-200 shadow-2xs hover:border-gray-300'
          }`}
          title={`Click to filter ${levelPluralLabel('BSM')} with zero registrations`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <span className="block text-[11px] font-semibold text-amber-700 uppercase tracking-wider truncate">
                No Registrations
              </span>
              <div className="text-lg sm:text-2xl font-bold tracking-tight text-amber-700 mt-1 truncate">
                {summary.bsmsNoRegistrations.toLocaleString('en-IN')}
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5 truncate">
                Zero in period
              </p>
            </div>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-amber-50 text-amber-700 border border-amber-100 flex items-center justify-center shrink-0">
              <UserX className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
            </div>
          </div>
        </div>

        {/* Card 4: Retailers Registered */}
        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-gray-200 shadow-2xs h-full flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <span className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider truncate">
                Retailers Registered
              </span>
              <div className="text-lg sm:text-2xl font-bold tracking-tight text-gray-900 mt-1 truncate">
                {summary.totalRetailers.toLocaleString('en-IN')}
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5 truncate">
                Completed in period
              </p>
            </div>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <Store className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
            </div>
          </div>
        </div>

        {/* Card 5: Total Amount Collected */}
        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-gray-200 shadow-2xs h-full flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider truncate">
                  Total Amount Collected
                </span>
              </div>
              <div
                className="text-lg sm:text-2xl font-bold tracking-tight text-emerald-700 mt-1 truncate"
                title={`₹${Number(summary.totalAmountCollected).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
              >
                {formatIndianCurrencyCompact(summary.totalAmountCollected)}
              </div>
              <p
                className="text-[11px] text-gray-400 mt-0.5 truncate"
                title={`₹${Number(summary.totalAmountCollected).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
              >
                ₹{Number(summary.totalAmountCollected).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </p>
            </div>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100/80 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
            </div>
          </div>
        </div>
      </div>

      {/* ── Filters Card ── */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs space-y-3">
        
        {/* Date Preset Buttons & Active Range Badge */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'last_7_days', label: 'Last 7 Days' },
              { id: 'last_30_days', label: 'Last 30 Days' },
              { id: 'custom', label: 'Custom Range' },
              { id: 'all', label: 'All Time' },
            ].map((p) => {
              const active = datePreset === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => setDatePreset(p.id as DatePreset)}
                  className={`
                    px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer
                    ${active
                      ? 'bg-[#1557B0] text-white shadow-2xs font-semibold'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200/80 hover:text-gray-900'}
                  `}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="text-xs text-gray-500 font-medium flex items-center gap-1.5 shrink-0">
            <span className="text-gray-400 text-[11px]">Active:</span>
            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#1557B0] text-[11px] font-semibold border border-blue-100">
              {dateRangeLabel}
            </span>
          </div>
        </div>

        {/* Custom Date Range Inputs (Shown when custom is selected) */}
        {datePreset === 'custom' && (
          <div className="p-3 bg-blue-50/40 rounded-lg border border-blue-100/80 flex items-center gap-2.5 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs text-gray-700">
              <span className="font-medium text-gray-500 text-[11px] uppercase">From:</span>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="h-8 px-2.5 rounded-md border border-gray-300 text-xs focus:outline-none focus:ring-1 focus:ring-[#1557B0] bg-white text-gray-800"
              />
            </div>
            <div className="flex items-center gap-1.5 text-xs text-gray-700">
              <span className="font-medium text-gray-500 text-[11px] uppercase">To:</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="h-8 px-2.5 rounded-md border border-gray-300 text-xs focus:outline-none focus:ring-1 focus:ring-[#1557B0] bg-white text-gray-800"
              />
            </div>
            <span className="text-[11px] text-gray-500">
              Evaluated strictly in Indian Standard Time (IST).
            </span>
          </div>
        )}

        {/* BSM Dropdown, Status Filter, Search Input, and Reset Filters */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5 pt-1">
          {/* BSM Filter */}
          <div className="w-full md:w-56 shrink-0">
            <select
              value={selectedBsmId}
              onChange={(e) => setSelectedBsmId(e.target.value)}
              className="w-full h-9 px-3 text-xs rounded-lg border border-gray-200 bg-white text-gray-800 focus:outline-none focus:ring-1 focus:ring-[#1557B0] focus:border-[#1557B0]"
            >
              <option value="ALL">All {levelPluralLabel('BSM')} ({bsmList.length > 0 ? bsmList.length : summary.totalBsms})</option>
              {bsmList.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.displayName}
                </option>
              ))}
            </select>
          </div>

          {/* Registration Status Filter */}
          <div className="w-full md:w-48 shrink-0">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as BsmRegistrationStatusFilter)}
              className="w-full h-9 px-3 text-xs rounded-lg border border-gray-200 bg-white text-gray-800 focus:outline-none focus:ring-1 focus:ring-[#1557B0] focus:border-[#1557B0]"
            >
              <option value="all">All Registrations ({summary.totalBsms})</option>
              <option value="registered">With Registrations ({summary.bsmsWithRegistrations})</option>
              <option value="zero">No Registrations ({summary.bsmsNoRegistrations})</option>
            </select>
          </div>

          {/* Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`Search ${levelLabel('BSM')} code/name/phone or retailer...`}
              className="w-full h-9 pl-9 pr-8 text-xs rounded-lg border border-gray-200 bg-white text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-[#1557B0] focus:border-[#1557B0]"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Reset Filters */}
          <button
            onClick={handleResetFilters}
            disabled={!isFiltered}
            className="h-9 px-3.5 rounded-lg text-xs font-medium border border-gray-200 text-gray-600 hover:bg-gray-50 hover:text-gray-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0 whitespace-nowrap bg-white cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      </div>

      {/* ── BSM-wise Summary Table ── */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
        
        {/* Table Top Header */}
        <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between gap-3 flex-wrap bg-[#FAFBFD]">
          <div>
            <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
              {levelLabel('BSM')} Registration & Revenue Breakdown
            </h3>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Click any row to open the detailed retailer view.
            </p>
          </div>
          <span className="text-xs text-gray-500">
            Showing <strong className="text-gray-900 font-semibold">{bsms.length}</strong> of {summary.totalBsms} {levelPluralLabel('BSM')} 
            <span className="text-gray-400 ml-1">
              ({summary.bsmsWithRegistrations} with registrations, {summary.bsmsNoRegistrations} zero)
            </span>
          </span>
        </div>

        {/* Content Table */}
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-12 bg-gray-100/80 rounded-lg animate-pulse"></div>
            ))}
          </div>
        ) : error ? (
          <div className="p-10 text-center text-rose-700 bg-rose-50/40">
            <AlertCircle className="w-8 h-8 text-rose-500 mx-auto mb-2" />
            <h4 className="font-bold text-xs uppercase tracking-wider">Failed to Load Report</h4>
            <p className="text-xs text-rose-600 mt-1">{error}</p>
            <button
              onClick={loadReport}
              className="mt-3 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 transition-colors"
            >
              Retry
            </button>
          </div>
        ) : bsms.length === 0 ? (
          <div className="p-12 text-center">
            <Store className="w-10 h-10 text-gray-300 mx-auto mb-2.5" />
            <h4 className="text-sm font-bold text-gray-800">No {levelPluralLabel('BSM')} Found</h4>
            <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
              {statusFilter === 'registered'
                ? `No ${levelPluralLabel('BSM')} with completed registrations found for the selected period (${dateRangeLabel}).`
                : statusFilter === 'zero'
                ? `All ${levelPluralLabel('BSM')} have completed registrations in the selected period (${dateRangeLabel}).`
                : `No ${levelLabel('BSM')} records match your selected filters and search query.`}
            </p>
            <button
              onClick={handleResetFilters}
              className="mt-3.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#1557B0] text-white hover:bg-[#11468F] transition-colors"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8F9FA] border-b border-gray-200 text-gray-600 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th
                    onClick={() => handleSort('bsm_name')}
                    className="py-3 px-4 cursor-pointer select-none hover:text-gray-900 transition-colors"
                  >
                    <div className="flex items-center gap-1">
                      <span>{levelLabel('BSM')} Name / Code</span>
                      {sortBy === 'bsm_name' ? (
                        sortOrder === 'ASC' ? <ArrowUp className="w-3.5 h-3.5 text-[#1557B0]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#1557B0]" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-30" />
                      )}
                    </div>
                  </th>

                  <th className="py-3 px-3">Assigned Area / Territory</th>

                  {/* Status Column */}
                  <th
                    onClick={() => handleSort('status')}
                    className="py-3 px-3 cursor-pointer select-none hover:text-gray-900 transition-colors text-center"
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span>Status</span>
                      {sortBy === 'status' ? (
                        sortOrder === 'ASC' ? <ArrowUp className="w-3.5 h-3.5 text-[#1557B0]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#1557B0]" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-30" />
                      )}
                    </div>
                  </th>

                  <th
                    onClick={() => handleSort('retailers')}
                    className="py-3 px-3 cursor-pointer select-none hover:text-gray-900 transition-colors text-right"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Retailers</span>
                      {sortBy === 'retailers' ? (
                        sortOrder === 'ASC' ? <ArrowUp className="w-3.5 h-3.5 text-[#1557B0]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#1557B0]" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-30" />
                      )}
                    </div>
                  </th>

                  <th
                    onClick={() => handleSort('package_value')}
                    className="py-3 px-3 cursor-pointer select-none hover:text-gray-900 transition-colors text-right"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Total Package Value</span>
                      {sortBy === 'package_value' ? (
                        sortOrder === 'ASC' ? <ArrowUp className="w-3.5 h-3.5 text-[#1557B0]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#1557B0]" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-30" />
                      )}
                    </div>
                  </th>

                  <th
                    onClick={() => handleSort('collected')}
                    className="py-3 px-3 cursor-pointer select-none hover:text-gray-900 transition-colors text-right"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Amount Collected</span>
                      {sortBy === 'collected' ? (
                        sortOrder === 'ASC' ? <ArrowUp className="w-3.5 h-3.5 text-[#1557B0]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#1557B0]" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-30" />
                      )}
                    </div>
                  </th>

                  <th
                    onClick={() => handleSort('date')}
                    className="py-3 px-3 cursor-pointer select-none hover:text-gray-900 transition-colors"
                  >
                    <div className="flex items-center gap-1">
                      <span>Registration Date Range</span>
                      {sortBy === 'date' ? (
                        sortOrder === 'ASC' ? <ArrowUp className="w-3.5 h-3.5 text-[#1557B0]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#1557B0]" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 opacity-30" />
                      )}
                    </div>
                  </th>

                  <th className="py-3 px-4 text-center">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {bsms.map((b) => (
                  <tr
                    key={b.bsm_id}
                    onClick={() => handleOpenDrawer(b)}
                    className="hover:bg-blue-50/30 cursor-pointer transition-colors group"
                  >
                    {/* BSM Name / Code */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                          {b.bsm_code}
                        </span>
                        <span className="font-semibold text-gray-900 group-hover:text-[#1557B0] transition-colors truncate">
                          {b.bsm_name}
                        </span>
                      </div>
                      {b.bsm_phone && (
                        <span className="text-[11px] text-gray-400 mt-0.5 block">
                          {b.bsm_phone}
                        </span>
                      )}
                    </td>

                    {/* Assigned Territory */}
                    <td className="py-3 px-3 text-gray-600 max-w-xs truncate" title={b.assigned_territory}>
                      <div className="flex items-center gap-1 truncate text-gray-600">
                        <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span className="truncate">{b.assigned_territory}</span>
                      </div>
                    </td>

                    {/* Registration Status Badge */}
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      {b.total_retailers > 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                          Registered
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-600 border border-gray-200">
                          No Registrations
                        </span>
                      )}
                    </td>

                    {/* Number of Retailers */}
                    <td className="py-3 px-3 text-right">
                      {b.total_retailers > 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-[#1557B0]">
                          {b.total_retailers}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500">
                          0
                        </span>
                      )}
                    </td>

                    {/* Total Package Value */}
                    <td className="py-3 px-3 text-right font-medium text-gray-800">
                      {b.total_retailers > 0 ? (
                        `₹${Number(b.total_package_value).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                      ) : (
                        <span className="text-gray-400">₹0.00</span>
                      )}
                    </td>

                    {/* Total Amount Collected */}
                    <td className="py-3 px-3 text-right font-bold text-emerald-700">
                      {Number(b.total_amount_collected) > 0 ? (
                        `₹${Number(b.total_amount_collected).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                      ) : (
                        <span className="text-gray-400 font-normal">₹0.00</span>
                      )}
                    </td>

                    {/* Registration Date Range */}
                    <td className="py-3 px-3 text-gray-500 whitespace-nowrap text-[11px]">
                      {b.date_range_display || '—'}
                    </td>

                    {/* Action */}
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenDrawer(b);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white text-[#1557B0] border border-gray-200 hover:border-[#1557B0] hover:bg-[#1557B0] hover:text-white transition-all shadow-2xs cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{b.total_retailers > 0 ? 'View Retailers' : 'View (0)'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>

              {/* Table Footer Totals */}
              <tfoot className="bg-[#FAFBFD] border-t-2 border-gray-200 font-bold text-xs">
                <tr>
                  <td className="py-3 px-4 text-gray-900">
                    TOTAL ({summary.totalBsms} {levelPluralLabel('BSM')})
                  </td>
                  <td className="py-3 px-3 text-gray-400">—</td>
                  <td className="py-3 px-3 text-center text-gray-400">—</td>
                  <td className="py-3 px-3 text-right text-[#1557B0] font-extrabold">
                    {summary.totalRetailers}
                  </td>
                  <td className="py-3 px-3 text-right text-gray-900 font-bold">
                    ₹{Number(summary.totalPackageValue).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-right text-emerald-700 font-extrabold">
                    ₹{Number(summary.totalAmountCollected).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-gray-400">—</td>
                  <td className="py-3 px-4 text-center text-gray-400">—</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* ── Retailer Details Drawer ── */}
      {selectedDrawerBsm && (
        <BsmRetailerDetailDrawer
          isOpen={isDrawerOpen}
          onClose={handleCloseDrawer}
          bsmId={selectedDrawerBsm.bsm_id}
          bsmCode={selectedDrawerBsm.bsm_code}
          bsmName={selectedDrawerBsm.bsm_name}
          assignedTerritory={selectedDrawerBsm.assigned_territory}
          bsmPhone={selectedDrawerBsm.bsm_phone}
          filterParams={currentFilterParams}
        />
      )}
    </div>
  );
}
