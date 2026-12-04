import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Trophy,
  Search,
  X,
  Download,
  Phone,
  Ticket,
  Calendar,
  MapPin,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  RefreshCw,
  Award,
} from 'lucide-react';
import { levelLabel } from '../../utils/levelLabels';

interface WinnerItem {
  id: number;
  customer_id: number;
  customer_name: string;
  customer_mobile: string;
  loan_number: string;
  coupon_id: string;
  coupon_code: string;
  prize_id: number;
  prize_name: string;
  prize_image: string | null;
  draw_level: 'BSM' | 'ASM' | 'RSM' | 'ZSM';
  location_name: string;
  batch_id: string;
  declared_at_ist: string;
}

interface PrizeSummaryItem {
  prize_id: number;
  prize_name: string;
  prize_image: string | null;
  count: number;
}

const LEVEL_BADGE: Record<string, string> = {
  BSM: 'bg-blue-50 text-blue-700 border-blue-200',
  ASM: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RSM: 'bg-purple-50 text-purple-700 border-purple-200',
  ZSM: 'bg-amber-50 text-amber-800 border-amber-200',
};

function getRetailerBearerToken(): string {
  const direct = localStorage.getItem('retailerToken');
  if (direct) return direct;
  try {
    const stored = JSON.parse(localStorage.getItem('retailer') || '{}');
    return stored?.token || '';
  } catch {
    return '';
  }
}

export default function RetailerWinnersView() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [winners, setWinners] = useState<WinnerItem[]>([]);
  const [prizeCounts, setPrizeCounts] = useState<PrizeSummaryItem[]>([]);
  const [totalShopWinners, setTotalShopWinners] = useState<number>(0);
  const [filteredTotal, setFilteredTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const limit = 25;

  const [searchInput, setSearchInput] = useState<string>('');
  const [activeSearch, setActiveSearch] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadWinners = useCallback(
    async (targetPage: number, query: string) => {
      const token = getRetailerBearerToken();
      if (!token) {
        setError(t('retailerWinners.authError', 'Your retailer session has expired. Please log in again.'));
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: String(limit),
        });
        if (query.trim()) params.set('search', query.trim());

        const res = await fetch(`/api/retailer/winners?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => null);

        if (res.status === 401) {
          setError(data?.message || t('retailerWinners.authError', 'Your retailer session has expired. Please log in again.'));
          setWinners([]);
          return;
        }
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || data?.message || `Failed to load winners (HTTP ${res.status})`);
        }

        setWinners(Array.isArray(data.winners) ? data.winners : []);
        setPrizeCounts(Array.isArray(data.summary?.prize_counts) ? data.summary.prize_counts : []);
        setTotalShopWinners(Number(data.summary?.total_winners || 0));
        setFilteredTotal(Number(data.pagination?.total || 0));
        setTotalPages(Math.max(1, Number(data.pagination?.total_pages || 1)));
      } catch (err: any) {
        setError(err?.message || 'Failed to load winners');
        setWinners([]);
      } finally {
        setLoading(false);
      }
    },
    [t]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setActiveSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    loadWinners(page, activeSearch);
  }, [page, activeSearch, loadWinners]);

  const handleExport = async () => {
    const token = getRetailerBearerToken();
    if (!token || exporting) return;
    setExporting(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (activeSearch) params.set('search', activeSearch);
      const qs = params.toString();
      const res = await fetch(`/api/retailer/winners/export${qs ? `?${qs}` : ''}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.error || errData?.message || `Export failed (HTTP ${res.status})`);
      }
      const blob = await res.blob();
      const disp = res.headers.get('Content-Disposition') || '';
      const nameMatch = disp.match(/filename="([^"]+)"/);
      const filename = nameMatch ? nameMatch[1] : 'retailer_winners.xlsx';

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err?.message || 'Failed to export winners');
    } finally {
      setExporting(false);
    }
  };

  const fromIdx = filteredTotal === 0 ? 0 : (page - 1) * limit + 1;
  const toIdx = Math.min(filteredTotal, page * limit);

  return (
    <div className="space-y-5 pb-12 max-w-6xl mx-auto">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#0B1F3A] to-[#1557B0] text-white rounded-2xl p-5 sm:p-6 shadow-sm border border-[#162B4D]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#C79A3B]/20 border border-[#C79A3B]/40 flex items-center justify-center shrink-0">
              <Trophy className="w-6 h-6 text-[#C79A3B]" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                {t('retailerWinners.title', 'Shop Winners')}
              </h2>
              <p className="text-xs sm:text-sm text-neutral-300 mt-0.5">
                {t('retailerWinners.subtitle', 'Declared lucky draw winners from coupons issued at your shop.')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExport}
            disabled={exporting || loading || totalShopWinners === 0}
            className="inline-flex items-center justify-center gap-2 bg-[#C79A3B] hover:bg-[#b58a30] disabled:opacity-50 text-[#0B1F3A] font-bold px-4 py-2.5 rounded-xl text-sm transition-colors shadow-xs cursor-pointer disabled:cursor-not-allowed w-full sm:w-auto shrink-0"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>
              {exporting
                ? t('retailerWinners.exporting', 'Exporting...')
                : t('retailerWinners.exportExcel', 'Export Excel')}
            </span>
          </button>
        </div>
      </div>

      {/* Summary Section: Total + Count per Prize */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-xs p-5 flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 block">
              {t('retailerWinners.totalWinners', 'Total Winners')}
            </span>
            <span className="text-3xl font-extrabold text-[#0B1F3A] mt-1 block">
              {totalShopWinners}
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-[#C79A3B] flex items-center justify-center">
            <Award className="w-6 h-6" />
          </div>
        </div>

        <div className="lg:col-span-3 bg-white rounded-2xl border border-gray-100 shadow-xs p-4 sm:p-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 block mb-3">
            {t('retailerWinners.prizeBreakdown', 'Prizes Won')}
          </span>
          {prizeCounts.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {prizeCounts.map((p) => (
                <div
                  key={p.prize_id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-200 text-xs sm:text-sm"
                >
                  {p.prize_image ? (
                    <img
                      src={p.prize_image}
                      alt={p.prize_name}
                      className="w-5 h-5 rounded object-cover shrink-0 bg-white"
                    />
                  ) : (
                    <Trophy className="w-4 h-4 text-[#C79A3B] shrink-0" />
                  )}
                  <span className="font-semibold text-gray-800">{p.prize_name}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#1557B0] text-white font-bold text-xs">
                    {p.count}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs sm:text-sm text-gray-400">
              {t('retailerWinners.emptyTitle', 'No winners from your shop yet')}
            </p>
          )}
        </div>
      </div>

      {/* Error Banner */}
      {error && !loading && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3.5 rounded-2xl text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span className="font-medium">{error}</span>
          </div>
          <div className="flex items-center gap-2">
            {error.toLowerCase().includes('session') || error.toLowerCase().includes('log in') ? (
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-bold hover:bg-red-700 cursor-pointer"
              >
                Login
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => loadWinners(page, activeSearch)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-800 rounded-lg text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t('retailerWinners.retry', 'Retry')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Search Bar & List Card */}
      <div className="bg-white rounded-2xl shadow-xs border border-gray-100 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-gray-100 bg-gray-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t('retailerWinners.searchPlaceholder', 'Search name, mobile, loan no, or coupon...')}
              className="w-full pl-10 pr-9 py-2.5 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1557B0]/30 focus:border-[#1557B0]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label={t('retailerWinners.clear', 'Clear')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {filteredTotal > 0 && (
            <span className="text-xs font-medium text-gray-500">
              {t('retailerWinners.showingResults', {
                from: fromIdx,
                to: toIdx,
                total: filteredTotal,
                defaultValue: `Showing ${fromIdx}–${toIdx} of ${filteredTotal} winners`,
              })}
            </span>
          )}
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-gray-500">
            <RefreshCw className="w-6 h-6 animate-spin text-[#1557B0]" />
            <span className="text-sm font-medium">Loading...</span>
          </div>
        ) : winners.length === 0 ? (
          /* Empty State */
          <div className="py-14 px-6 text-center max-w-md mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 text-[#C79A3B] flex items-center justify-center mx-auto mb-4">
              <Trophy className="w-7 h-7" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-[#0B1F3A]">
              {activeSearch
                ? t('retailerWinners.noSearchResults', 'No winners match your search query.')
                : t('retailerWinners.emptyTitle', 'No winners from your shop yet')}
            </h3>
            <p className="text-xs sm:text-sm text-gray-500 mt-1.5">
              {activeSearch
                ? t('retailerWinners.searchPlaceholder', 'Search name, mobile, loan no, or coupon...')
                : t(
                    'retailerWinners.emptySubtitle',
                    'Declared winners from completed lucky draws for your shop coupons will appear here.'
                  )}
            </p>
            {activeSearch && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="mt-4 px-4 py-2 bg-[#1557B0] text-white text-xs font-bold rounded-xl hover:bg-[#0f4591] cursor-pointer"
              >
                {t('retailerWinners.clear', 'Clear')}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile-Friendly Cards (< md) */}
            <div className="md:hidden divide-y divide-gray-100">
              {winners.map((w) => (
                <div key={w.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="font-bold text-gray-900 text-base truncate">{w.customer_name}</h4>
                      <div className="flex items-center gap-1.5 text-xs text-gray-500 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span className="truncate">{w.location_name || '-'}</span>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${
                        LEVEL_BADGE[w.draw_level] || 'bg-gray-100 text-gray-700 border-gray-200'
                      }`}
                    >
                      {levelLabel(w.draw_level)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-amber-50/70 border border-amber-100">
                    {w.prize_image ? (
                      <img
                        src={w.prize_image}
                        alt={w.prize_name}
                        className="w-9 h-9 rounded-lg object-cover bg-white border border-amber-200 shrink-0"
                      />
                    ) : (
                      <Trophy className="w-5 h-5 text-[#C79A3B] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-amber-800 block uppercase tracking-wide">
                        {t('retailerWinners.colPrize', 'Prize')}
                      </span>
                      <span className="text-sm font-extrabold text-[#0B1F3A] block truncate">
                        {w.prize_name}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-gray-50 rounded-xl p-2.5">
                      <span className="text-gray-400 block">{t('retailerWinners.colLoanNo', 'Loan No')}</span>
                      <span className="font-mono font-bold text-gray-800 block mt-0.5 truncate">
                        {w.loan_number || '-'}
                      </span>
                    </div>
                    <div className="bg-gray-50 rounded-xl p-2.5">
                      <span className="text-gray-400 block">{t('retailerWinners.colCoupon', 'Coupon')}</span>
                      <span className="font-mono font-bold text-[#1557B0] inline-flex items-center gap-1 mt-0.5">
                        <Ticket className="w-3.5 h-3.5 shrink-0" />
                        {w.coupon_code}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    {w.customer_mobile ? (
                      <a
                        href={`tel:${w.customer_mobile}`}
                        title={t('retailerWinners.callCustomer', 'Call Customer')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-mono font-bold text-xs border border-emerald-200"
                      >
                        <Phone className="w-3.5 h-3.5 shrink-0" />
                        <span>{w.customer_mobile}</span>
                      </a>
                    ) : (
                      <span className="text-xs text-gray-400">-</span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[11px] text-gray-500">
                      <Calendar className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      {w.declared_at_ist}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-xs uppercase tracking-wider text-gray-600">
                    <th className="py-3.5 px-4 font-bold">{t('retailerWinners.colName', 'Name')}</th>
                    <th className="py-3.5 px-4 font-bold">{t('retailerWinners.colMobile', 'Mobile')}</th>
                    <th className="py-3.5 px-4 font-bold">{t('retailerWinners.colLoanNo', 'Loan No')}</th>
                    <th className="py-3.5 px-4 font-bold">{t('retailerWinners.colCoupon', 'Coupon')}</th>
                    <th className="py-3.5 px-4 font-bold">{t('retailerWinners.colPrize', 'Prize')}</th>
                    <th className="py-3.5 px-4 font-bold">{t('retailerWinners.colLevel', 'Level')}</th>
                    <th className="py-3.5 px-4 font-bold">{t('retailerWinners.colDate', 'Date (IST)')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {winners.map((w) => (
                    <tr key={w.id} className="hover:bg-gray-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-gray-900">{w.customer_name}</div>
                        {w.location_name && (
                          <div className="text-xs text-gray-500">{w.location_name}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-gray-800 whitespace-nowrap">
                        {w.customer_mobile ? (
                          <a
                            href={`tel:${w.customer_mobile}`}
                            className="inline-flex items-center gap-1.5 text-[#1557B0] hover:underline"
                          >
                            <Phone className="w-3.5 h-3.5 shrink-0" />
                            <span>{w.customer_mobile}</span>
                          </a>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-gray-700 whitespace-nowrap">
                        {w.loan_number || '-'}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-[#1557B0] whitespace-nowrap">
                        {w.coupon_code}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          {w.prize_image ? (
                            <img
                              src={w.prize_image}
                              alt={w.prize_name}
                              className="w-7 h-7 rounded-md object-cover border border-gray-200 shrink-0"
                            />
                          ) : (
                            <Trophy className="w-4 h-4 text-[#C79A3B] shrink-0" />
                          )}
                          <span className="font-bold text-gray-900">{w.prize_name}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                            LEVEL_BADGE[w.draw_level] || 'bg-gray-100 text-gray-700 border-gray-200'
                          }`}
                        >
                          {levelLabel(w.draw_level)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-gray-600 whitespace-nowrap">
                        {w.declared_at_ist}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="px-4 py-3.5 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{t('retailerWinners.prev', 'Previous')}</span>
                </button>
                <span className="text-xs font-semibold text-gray-600">
                  {t('retailerWinners.pageOf', {
                    page,
                    totalPages,
                    defaultValue: `Page ${page} of ${totalPages}`,
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>{t('retailerWinners.next', 'Next')}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
