import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  Search,
  Download,
  Store,
  CreditCard,
  Package,
  Calendar,
  Phone,
  MapPin,
  ExternalLink,
  CheckCircle2,
  Clock,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  FileSpreadsheet
} from 'lucide-react';
import {
  fetchBsmRetailerDetails,
  downloadBsmRetailerReportCsv,
  formatIndianCurrencyCompact,
  RetailerDetailRow,
  BsmReportFilterParams
} from '../../services/adminReportService';
import { levelLabel } from '../../utils/levelLabels';

interface BsmRetailerDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  bsmId: number | null;
  bsmCode: string;
  bsmName: string;
  assignedTerritory: string;
  bsmPhone?: string;
  filterParams: BsmReportFilterParams;
}

export const BsmRetailerDetailDrawer: React.FC<BsmRetailerDetailDrawerProps> = ({
  isOpen,
  onClose,
  bsmId,
  bsmCode,
  bsmName,
  assignedTerritory,
  bsmPhone,
  filterParams,
}) => {
  const [retailers, setRetailers] = useState<RetailerDetailRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [limit] = useState<number>(15);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [financials, setFinancials] = useState<{
    totalPackageValue: string;
    totalCollectedAmount: string;
    is_revenue_adjusted?: boolean;
    reduction_percentage?: number;
  }>({ totalPackageValue: '0.00', totalCollectedAmount: '0.00' });
  const [exporting, setExporting] = useState<boolean>(false);

  // Debounce search
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  const loadDetails = useCallback(async () => {
    if (!isOpen || !bsmId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchBsmRetailerDetails({
        preset: filterParams.preset,
        startDate: filterParams.startDate,
        endDate: filterParams.endDate,
        zsm_id: filterParams.zsm_id,
        bsm_id: bsmId,
        search: debouncedSearch || undefined,
        page,
        limit,
      });

      setRetailers(res.retailers || []);
      setTotalCount(res.pagination?.total || 0);
      setTotalPages(res.pagination?.totalPages || 1);
      if (res.financials) {
        setFinancials({
          totalPackageValue: res.financials.totalPackageValue,
          totalCollectedAmount: res.financials.totalCollectedAmount,
          is_revenue_adjusted: res.financials.is_revenue_adjusted,
          reduction_percentage: res.financials.reduction_percentage,
        });
      }
    } catch (err: any) {
      console.error('Failed to load BSM retailer details:', err);
      setError(err.message || 'Unable to load retailer details.');
    } finally {
      setLoading(false);
    }
  }, [isOpen, bsmId, filterParams, debouncedSearch, page, limit]);

  useEffect(() => {
    if (isOpen) {
      loadDetails();
    } else {
      setSearchTerm('');
      setDebouncedSearch('');
      setPage(1);
    }
  }, [isOpen, loadDetails]);

  // Handle Export Details for this BSM
  const handleExport = async () => {
    if (!bsmId) return;
    setExporting(true);
    try {
      await downloadBsmRetailerReportCsv(
        {
          preset: filterParams.preset,
          startDate: filterParams.startDate,
          endDate: filterParams.endDate,
          zsm_id: filterParams.zsm_id,
          bsm_id: bsmId,
          search: debouncedSearch || undefined,
        },
        'details'
      );
    } catch (err: any) {
      alert(`Export failed: ${err.message || 'Unknown error'}`);
    } finally {
      setExporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end overflow-hidden font-sans">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity duration-300"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Container */}
      <div className="relative w-full max-w-5xl bg-white h-full shadow-2xl flex flex-col z-10 transition-transform duration-300 ease-in-out border-l border-gray-200">
        
        {/* Top Header */}
        <div className="bg-[#0B1F3A] text-white px-6 py-5 border-b border-[#162B4D] flex items-center justify-between shrink-0 shadow-md">
          <div className="min-w-0 pr-4">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-[#1557B0] text-white tracking-wide uppercase">
                {bsmCode}
              </span>
              <span className="text-xs text-amber-300 font-semibold flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {filterParams.preset === 'all'
                  ? 'All Time'
                  : filterParams.preset === 'today'
                  ? 'Today'
                  : filterParams.preset === 'yesterday'
                  ? 'Yesterday'
                  : filterParams.preset === 'last_7_days'
                  ? 'Last 7 Days'
                  : filterParams.preset === 'last_30_days'
                  ? 'Last 30 Days'
                  : filterParams.startDate
                  ? `${filterParams.startDate} to ${filterParams.endDate}`
                  : 'Date Filtered'}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white truncate">
              {bsmName} — Retailer Details
            </h2>
            <div className="flex items-center gap-4 text-xs text-slate-300 mt-1 flex-wrap">
              {assignedTerritory && (
                <span className="flex items-center gap-1 text-slate-300 truncate max-w-md">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{assignedTerritory}</span>
                </span>
              )}
              {bsmPhone && (
                <span className="flex items-center gap-1 text-slate-300 shrink-0">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{bsmPhone}</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleExport}
              disabled={exporting || loading || retailers.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors shadow-xs"
              title={`Export Retailers for this ${levelLabel('BSM')}`}
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{exporting ? 'Exporting...' : 'Export Details'}</span>
            </button>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Close drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mini KPI Cards for this BSM */}
        <div className="bg-slate-50/80 px-5 py-3 border-b border-gray-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5 shrink-0">
          <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-2xs flex items-start justify-between gap-2.5">
            <div className="flex-1 min-w-0">
              <span className="block text-[11px] font-medium text-gray-500 uppercase tracking-wider truncate">
                Matching Retailers
              </span>
              <p className="text-base sm:text-lg font-bold text-gray-900 leading-tight mt-0.5 truncate">
                {totalCount}
              </p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <Store className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-2xs flex items-start justify-between gap-2.5">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1">
                <span className="block text-[11px] font-medium text-gray-500 uppercase tracking-wider truncate">
                  Total Package Value
                </span>
              </div>
              <p
                className="text-base sm:text-lg font-bold text-gray-900 leading-tight mt-0.5 truncate"
                title={`₹${Number(financials.totalPackageValue).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
              >
                {formatIndianCurrencyCompact(financials.totalPackageValue)}
              </p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <Package className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-2xs flex items-start justify-between gap-2.5">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1">
                <span className="block text-[11px] font-medium text-gray-500 uppercase tracking-wider truncate">
                  Amount Collected
                </span>
              </div>
              <p
                className="text-base sm:text-lg font-bold text-emerald-700 leading-tight mt-0.5 truncate"
                title={`₹${Number(financials.totalCollectedAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
              >
                {formatIndianCurrencyCompact(financials.totalCollectedAmount)}
              </p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="px-6 py-3 border-b border-gray-100 flex items-center justify-between gap-3 shrink-0 bg-white">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search retailer shop, owner, mobile, UTR..."
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-colors bg-gray-50/50"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadDetails}
              disabled={loading}
              className="p-2 rounded-xl text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition-colors"
              title="Refresh Retailer List"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#1557B0]' : ''}`} />
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/40">
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="bg-white p-4 rounded-xl border border-gray-100 shadow-2xs animate-pulse flex items-center justify-between">
                  <div className="space-y-2 w-1/3">
                    <div className="h-4 bg-gray-200 rounded-md w-3/4"></div>
                    <div className="h-3 bg-gray-100 rounded-md w-1/2"></div>
                  </div>
                  <div className="space-y-2 w-1/4">
                    <div className="h-3 bg-gray-200 rounded-md w-2/3"></div>
                    <div className="h-3 bg-gray-100 rounded-md w-1/2"></div>
                  </div>
                  <div className="h-6 bg-gray-200 rounded-full w-16"></div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="bg-rose-50 border border-rose-200 p-6 rounded-2xl text-center text-rose-700">
              <AlertCircle className="w-8 h-8 text-rose-500 mx-auto mb-2" />
              <p className="font-bold text-sm">Failed to load retailers</p>
              <p className="text-xs text-rose-600 mt-1">{error}</p>
              <button
                onClick={loadDetails}
                className="mt-3 px-4 py-1.5 rounded-lg text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 transition-colors"
              >
                Retry
              </button>
            </div>
          ) : retailers.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-2xl p-12 text-center shadow-xs">
              <Store className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <h4 className="text-base font-bold text-gray-800">No Retailers Found</h4>
              <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
                No retailers were registered for this {levelLabel('BSM')} within the selected date range and search criteria.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-gray-200 rounded-2xl shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8F9FA] border-b border-gray-200 text-gray-600 font-semibold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="py-3 px-4">Retailer</th>
                      <th className="py-3 px-3">Location</th>
                      <th className="py-3 px-3">Package</th>
                      <th className="py-3 px-3 text-right">Package Price</th>
                      <th className="py-3 px-3 text-right">Amount Paid</th>
                      <th className="py-3 px-3 text-center">Payment Status</th>
                      <th className="py-3 px-3">Payment Ref (UTR)</th>
                      <th className="py-3 px-4">Registration Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {retailers.map((r) => {
                      const isPaid = r.payment_status?.toLowerCase() === 'paid';
                      const isPending = r.payment_status?.toLowerCase() === 'pending';

                      return (
                        <tr key={r.id} className="hover:bg-blue-50/30 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-gray-900">{r.shop_name}</div>
                            <div className="text-[11px] text-gray-500 flex items-center gap-1.5 mt-0.5">
                              <span>{r.owner_name}</span>
                              <span>•</span>
                              <span className="font-mono">{r.contact_no}</span>
                            </div>
                            <div className="text-[10px] text-gray-400 font-mono mt-0.5">
                              {r.retailer_code}
                            </div>
                          </td>

                          <td className="py-3.5 px-3">
                            <span className="text-gray-700 font-medium">{r.location_name || '—'}</span>
                          </td>

                          <td className="py-3.5 px-3">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md font-semibold text-[11px] bg-slate-100 text-slate-700 border border-slate-200">
                              {r.package_name}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 text-right font-medium text-gray-800">
                            ₹{Number(r.package_price).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>

                          <td className="py-3.5 px-3 text-right font-bold text-emerald-700">
                            ₹{Number(r.actual_amount_paid).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>

                          <td className="py-3.5 px-3 text-center">
                            {isPaid ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                Paid
                              </span>
                            ) : isPending ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                <Clock className="w-3 h-3 text-amber-600" />
                                Pending
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                <AlertCircle className="w-3 h-3 text-rose-600" />
                                {r.payment_status}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-3">
                            <div className="font-mono text-[11px] text-gray-700 max-w-[130px] truncate" title={r.payment_reference}>
                              {r.payment_reference || '—'}
                            </div>
                            <div className="text-[10px] text-gray-400 uppercase tracking-wider">
                              {r.payment_method}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-gray-600 whitespace-nowrap">
                            {r.registration_date_display}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer with Pagination */}
        <div className="px-6 py-3.5 bg-white border-t border-gray-200 flex items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-gray-500 font-medium">
            Showing <strong className="text-gray-800">{retailers.length}</strong> of{' '}
            <strong className="text-gray-800">{totalCount}</strong> retailers
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Previous Page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-semibold text-gray-700">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
              className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Next Page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
