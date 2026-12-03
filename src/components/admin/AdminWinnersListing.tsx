import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Award,
  Search,
  Download,
  Filter,
  RefreshCw,
  Calendar,
  MapPin,
  FileText,
  CheckCircle2,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  AlertCircle,
  Tag,
  Store,
  Layers,
  ArrowUpDown
} from 'lucide-react';
import { formatISTDate, formatISTDateTime } from '../../utils/timezone';
import { exportToExcel, buildExportFilename } from '../../utils/excelExport';
import { AdminExcelExportButton } from './AdminExcelExportButton';

export interface WinnerRecord {
  id: number;
  batch_id: string | null;
  reveal_order: number | null;
  announced?: number;
  customer_name: string;
  customer_mobile: string;
  loan_number: string | null;
  shop_name: string;
  retailer_name?: string;
  retailer_mobile?: string;
  prize_id?: number;
  prize_name: string;
  prize_image?: string | null;
  tier?: number;
  coupon_id: string;
  coupon_serial?: string | null;
  won_at: string;
  draw_level?: 'BSM' | 'ASM' | 'RSM' | 'ZSM' | string;
  location_name?: string;
  zsm_name?: string;
  zsm_full_name?: string;
  candidates_hash?: string | null;
  winners_hash?: string | null;
  algorithm_version?: string | null;
}

export const AdminWinnersListing: React.FC = () => {
  const { t } = useTranslation();
  const [winners, setWinners] = useState<WinnerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDrawLevel, setSelectedDrawLevel] = useState<string>('ALL');
  const [selectedPrize, setSelectedPrize] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'name_asc' | 'order_asc'>('date_desc');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 25;

  const fetchWinners = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token =
        sessionStorage.getItem('admin_token') ||
        localStorage.getItem('admin_token') ||
        localStorage.getItem('token') ||
        localStorage.getItem('adminToken') ||
        '';
      const res = await fetch('/api/admin/winners', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new Error(`Failed to load winners (HTTP ${res.status})`);
      }
      const data = await res.json();
      setWinners(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error('Error fetching winners:', err);
      setError(err?.message || 'Failed to fetch lucky draw winners.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWinners();
  }, [fetchWinners]);

  // Unique prizes for filter dropdown
  const availablePrizes = useMemo(() => {
    const set = new Set<string>();
    winners.forEach(w => {
      if (w.prize_name) set.add(w.prize_name);
    });
    return Array.from(set).sort();
  }, [winners]);

  // Determine if a winner was revealed recently (within last 24 hours)
  const isRecentWinner = useCallback((wonAt: string) => {
    if (!wonAt) return false;
    const wonTime = new Date(wonAt).getTime();
    const now = Date.now();
    return now - wonTime < 24 * 60 * 60 * 1000;
  }, []);

  // Filtered & Sorted Records
  const filteredWinners = useMemo(() => {
    let result = [...winners];

    // Filter by search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(w => {
        const name = (w.customer_name || '').toLowerCase();
        const loan = (w.loan_number || '').toLowerCase();
        const loc = (w.location_name || '').toLowerCase();
        const prize = (w.prize_name || '').toLowerCase();
        const shop = (w.shop_name || '').toLowerCase();
        const coupon = (w.coupon_id || '').toLowerCase();
        const zsm = (w.zsm_name || '').toLowerCase();
        return (
          name.includes(q) ||
          loan.includes(q) ||
          loc.includes(q) ||
          prize.includes(q) ||
          shop.includes(q) ||
          coupon.includes(q) ||
          zsm.includes(q)
        );
      });
    }

    // Filter by Draw Level
    if (selectedDrawLevel !== 'ALL') {
      result = result.filter(w => (w.draw_level || 'BSM') === selectedDrawLevel);
    }

    // Filter by Prize Name
    if (selectedPrize !== 'ALL') {
      result = result.filter(w => w.prize_name === selectedPrize);
    }

    // Sorting
    result.sort((a, b) => {
      if (sortBy === 'date_desc') {
        return new Date(b.won_at).getTime() - new Date(a.won_at).getTime();
      }
      if (sortBy === 'date_asc') {
        return new Date(a.won_at).getTime() - new Date(b.won_at).getTime();
      }
      if (sortBy === 'name_asc') {
        return (a.customer_name || '').localeCompare(b.customer_name || '');
      }
      if (sortBy === 'order_asc') {
        return (a.reveal_order || 0) - (b.reveal_order || 0);
      }
      return 0;
    });

    return result;
  }, [winners, searchQuery, selectedDrawLevel, selectedPrize, sortBy]);

  // Pagination calculation
  const totalItems = filteredWinners.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const paginatedWinners = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredWinners.slice(start, start + itemsPerPage);
  }, [filteredWinners, currentPage, itemsPerPage]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedDrawLevel, selectedPrize, sortBy]);

  // Statistics
  const stats = useMemo(() => {
    const total = winners.length;
    const withLoan = winners.filter(w => Boolean(w.loan_number && String(w.loan_number).trim())).length;
    const tier1 = winners.filter(w => w.tier === 1).length;
    const recent = winners.filter(w => isRecentWinner(w.won_at)).length;
    return { total, withLoan, tier1, recent };
  }, [winners, isRecentWinner]);

  const [exportingExcel, setExportingExcel] = useState(false);

  // Excel Export
  const downloadExcel = async () => {
    if (filteredWinners.length === 0) {
      alert('No winner records available to export.');
      return;
    }
    setExportingExcel(true);
    try {
      const filename = buildExportFilename('BJ_Dhanlakshmi_Winners');

      const rows = filteredWinners.map((w, idx) => [
        idx + 1,
        w.customer_name || '—',
        w.customer_mobile || '—',
        w.loan_number || 'N/A',
        w.location_name || 'General',
        w.draw_level || 'BSM',
        w.prize_name || '—',
        w.tier === 1 ? 'Tier 1 (Grand)' : w.tier === 2 ? 'Tier 2 (Major)' : 'Tier 3 (Consolation)',
        w.coupon_id || '—',
        w.shop_name || '—',
        w.batch_id || '—',
        w.candidates_hash || '—',
        w.winners_hash || '—',
        w.won_at ? formatISTDateTime(w.won_at) : '—'
      ]);

      await exportToExcel({
        filename,
        sheetName: 'Winners',
        title: 'B.J. DHANLAKSHMI MAHAEVENTS — OFFICIAL LUCKY DRAW WINNERS',
        subtitle: 'Total Winners: ' + filteredWinners.length + ' | Audited Prize Winners Record',
        columns: [
          { header: '#', width: 8, align: 'center' },
          { header: 'Winner Name', width: 24 },
          { header: 'Mobile Number', width: 16, align: 'center' },
          { header: 'Loan Number', width: 18, align: 'center' },
          { header: 'Location / Scope', width: 22 },
          { header: 'Draw Level', width: 14, align: 'center' },
          { header: 'Prize Won', width: 24 },
          { header: 'Prize Tier', width: 18, align: 'center' },
          { header: 'Winning Coupon', width: 16, align: 'center' },
          { header: 'Retailer / Shop', width: 26 },
          { header: 'Batch ID', width: 28, align: 'center' },
          { header: 'Candidates Hash (SHA-256)', width: 42 },
          { header: 'Winners Hash (SHA-256)', width: 42 },
          { header: 'Draw Timestamp (IST)', width: 24, align: 'center' }
        ],
        rows
      });
    } catch (err: any) {
      alert(err.message || 'Failed to export winners to Excel');
    } finally {
      setExportingExcel(false);
    }
  };

  const getDrawLevelBadge = (level?: string) => {
    const l = (level || 'BSM').toUpperCase();
    switch (l) {
      case 'ZSM':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#C79A3B]/15 text-[#916715] border border-[#C79A3B]/30">
            <Sparkles className="w-3 h-3 text-[#C79A3B]" />
            ZSM Diamond
          </span>
        );
      case 'RSM':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
            <Award className="w-3 h-3 text-purple-600" />
            RSM Platinum
          </span>
        );
      case 'ASM':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
            <Award className="w-3 h-3 text-amber-600" />
            ASM Gold
          </span>
        );
      case 'BSM':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#1557B0]/10 text-[#1557B0] border border-[#1557B0]/25">
            <MapPin className="w-3 h-3 text-[#1557B0]" />
            BSM Location
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* ─────────────────────────────────────────────────────────────────────────
          OFFICIAL EVENT HEADER BANNER
      ───────────────────────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0B1F3A] via-[#102a4e] to-[#0B1F3A] text-white p-6 sm:p-8 shadow-xl border border-[#C79A3B]/30">
        {/* Subtle background ornamentation */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-radial from-[#C79A3B]/10 to-transparent pointer-events-none -mr-20 -mt-20 blur-2xl" />
        <div className="absolute bottom-0 left-0 w-60 h-60 bg-radial from-[#1557B0]/20 to-transparent pointer-events-none -ml-20 -mb-20 blur-xl" />

        <div className="relative z-10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C79A3B]/20 border border-[#C79A3B]/40 text-[#fef08a] text-xs font-bold tracking-wider uppercase">
              <ShieldCheck className="w-3.5 h-3.5 text-[#C79A3B]" />
              Official Verification Registry
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white flex items-center gap-3">
              <span>Lucky Draw Winners</span>
              <span className="text-[#C79A3B] text-xl sm:text-2xl font-normal hidden sm:inline">|</span>
              <span className="text-sm sm:text-base font-semibold text-slate-300 hidden sm:inline">
                B.J. Dhanlakshmi Mahaevents
              </span>
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
              Official announcement of verified prize winners across BSM Location, ASM Gold, RSM Platinum, and ZSM Diamond draw levels. Winner eligibility and selection is uniquely authenticated by customer loan numbers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-stretch lg:self-auto">
            <AdminExcelExportButton
            onClick={downloadExcel}
            loading={exportingExcel}
            disabled={filteredWinners.length === 0}
            size="sm"
          />
          </div>
        </div>

        {/* Top Metric Stat Chips */}
        <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mt-6 pt-6 border-t border-white/10">
          <div className="bg-white/5 rounded-xl p-3 border border-white/10">
            <div className="text-xs text-slate-300 font-medium">Total Winners</div>
            <div className="text-xl sm:text-2xl font-extrabold text-white mt-1">
              {stats.total.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="bg-white/5 rounded-xl p-3 border border-white/10">
            <div className="text-xs text-[#fef08a] font-medium flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#C79A3B]" />
              Verified Loan Nos.
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-white mt-1">
              {stats.withLoan.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="bg-white/5 rounded-xl p-3 border border-white/10">
            <div className="text-xs text-amber-300 font-medium">Grand & Major (T1)</div>
            <div className="text-xl sm:text-2xl font-extrabold text-white mt-1">
              {stats.tier1.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="bg-white/5 rounded-xl p-3 border border-white/10">
            <div className="text-xs text-emerald-300 font-medium flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Recent Reveals
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-white mt-1">
              {stats.recent.toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────────────
          FILTER, SEARCH & CONTROLS TOOLBAR
      ───────────────────────────────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-xs border border-[#DDE2E8] space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4">
          {/* Search Input */}
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by Loan No, Winner Name, Location, Prize..."
              className="w-full pl-10 pr-4 py-2.5 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl text-sm text-[#0B1F3A] placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 bg-slate-200 rounded-full w-5 h-5 flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          {/* Draw Level Filter */}
          <div className="md:col-span-3">
            <div className="relative">
              <select
                value={selectedDrawLevel}
                onChange={e => setSelectedDrawLevel(e.target.value)}
                aria-label="Filter by draw level"
                className="w-full px-3.5 py-2.5 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl text-sm font-medium text-[#0B1F3A] focus:outline-hidden focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] cursor-pointer"
              >
                <option value="ALL">All Draw Levels</option>
                <option value="BSM">BSM — Location-Wise</option>
                <option value="ASM">ASM — Gold (Honda Activa)</option>
                <option value="RSM">RSM — Platinum (Alto Car)</option>
                <option value="ZSM">ZSM — Diamond (Grand Draw)</option>
              </select>
            </div>
          </div>

          {/* Prize Filter */}
          <div className="md:col-span-2">
            <select
              value={selectedPrize}
              onChange={e => setSelectedPrize(e.target.value)}
              aria-label="Filter by prize"
              className="w-full px-3.5 py-2.5 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl text-sm font-medium text-[#0B1F3A] focus:outline-hidden focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] cursor-pointer"
            >
              <option value="ALL">All Prizes</option>
              {availablePrizes.map(p => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          {/* Sort Control */}
          <div className="md:col-span-2">
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as any)}
              aria-label="Sort winners by"
              className="w-full px-3.5 py-2.5 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl text-sm font-medium text-[#0B1F3A] focus:outline-hidden focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] cursor-pointer"
            >
              <option value="date_desc">Newest Won First</option>
              <option value="date_asc">Oldest Won First</option>
              <option value="name_asc">Winner Name (A-Z)</option>
              <option value="order_asc">Reveal Order (1..N)</option>
            </select>
          </div>
        </div>

        {/* Active Filter Summary Bar */}
        <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
          <div>
            Showing <span className="font-bold text-[#0B1F3A]">{filteredWinners.length}</span> of{' '}
            <span className="font-bold text-[#0B1F3A]">{winners.length}</span> verified winners
            {(searchQuery || selectedDrawLevel !== 'ALL' || selectedPrize !== 'ALL') && (
              <span className="ml-2 text-[#1557B0] font-semibold">
                (filtered)
              </span>
            )}
          </div>
          {(searchQuery || selectedDrawLevel !== 'ALL' || selectedPrize !== 'ALL') && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedDrawLevel('ALL');
                setSelectedPrize('ALL');
              }}
              className="text-xs text-[#1557B0] hover:underline font-semibold cursor-pointer"
            >
              Reset all filters
            </button>
          )}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────────────
          STRUCTURED OFFICIAL WINNER LISTING
      ───────────────────────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="bg-white rounded-2xl p-12 border border-[#DDE2E8] shadow-xs text-center space-y-4">
          <div className="w-12 h-12 rounded-full border-4 border-[#1557B0]/20 border-t-[#1557B0] animate-spin mx-auto" />
          <h3 className="text-base font-bold text-[#0B1F3A]">Loading Verified Winners...</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Fetching authoritative lucky draw results and customer loan records from the database registry.
          </p>
        </div>
      ) : error ? (
        <div className="bg-red-50 rounded-2xl p-8 border border-red-200 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
          <h3 className="text-base font-bold text-red-900">Failed to Load Winner Records</h3>
          <p className="text-xs text-red-700 max-w-md mx-auto">{error}</p>
          <button
            onClick={fetchWinners}
            className="inline-flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry Now
          </button>
        </div>
      ) : filteredWinners.length === 0 ? (
        <div className="bg-[#F7F8FA] rounded-2xl p-12 border border-[#DDE2E8] text-center space-y-3">
          <div className="w-14 h-14 rounded-full bg-slate-200/60 flex items-center justify-center mx-auto text-slate-400">
            <Award className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-[#0B1F3A]">No Lucky Draw Winners Found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {searchQuery || selectedDrawLevel !== 'ALL' || selectedPrize !== 'ALL'
              ? 'No winners match your active filter criteria. Try adjusting your search query or draw level.'
              : 'No lucky draw batches have been executed yet. Completed batches will appear here automatically.'}
          </p>
          {(searchQuery || selectedDrawLevel !== 'ALL' || selectedPrize !== 'ALL') && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedDrawLevel('ALL');
                setSelectedPrize('ALL');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1557B0] hover:bg-[#12448a] text-white rounded-xl text-xs font-semibold cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-xs border border-[#DDE2E8] overflow-hidden">
          {/* Desktop & Tablet Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0B1F3A] text-white text-xs uppercase tracking-wider font-bold">
                  <th className="py-4 px-4 w-14 text-center border-b border-[#0B1F3A]">#</th>
                  <th className="py-4 px-5 border-b border-[#0B1F3A]">Winner Name</th>
                  <th className="py-4 px-5 border-b border-[#0B1F3A] bg-[#0e2749]">
                    <div className="flex items-center gap-1.5 text-[#fef08a]">
                      <Tag className="w-3.5 h-3.5 text-[#C79A3B]" />
                      <span>Loan Number</span>
                    </div>
                  </th>
                  <th className="py-4 px-5 border-b border-[#0B1F3A]">Location / Scope</th>
                  <th className="py-4 px-5 border-b border-[#0B1F3A]">Prize Won</th>
                  <th className="py-4 px-4 border-b border-[#0B1F3A]">Draw Level</th>
                  <th className="py-4 px-5 text-right border-b border-[#0B1F3A]">Winning Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {paginatedWinners.map((winner, idx) => {
                  const serialNumber = (currentPage - 1) * itemsPerPage + idx + 1;
                  const isRecent = isRecentWinner(winner.won_at);
                  const hasLoan = Boolean(winner.loan_number && String(winner.loan_number).trim());

                  return (
                    <tr
                      key={winner.id || `${winner.coupon_id}_${idx}`}
                      className="hover:bg-[#F7F8FA] transition-colors group"
                    >
                      {/* 1. Serial Number */}
                      <td className="py-4 px-4 text-center font-mono text-xs text-slate-500 font-bold">
                        <span className="w-7 h-7 rounded-lg bg-slate-100 group-hover:bg-[#1557B0]/10 group-hover:text-[#1557B0] flex items-center justify-center mx-auto transition-colors">
                          {serialNumber}
                        </span>
                      </td>

                      {/* 2. Winner Name & Masked Mobile */}
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#1557B0] to-[#0B1F3A] text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-xs">
                            {(winner.customer_name || 'C').charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-bold text-[#0B1F3A] text-sm group-hover:text-[#1557B0] transition-colors flex items-center gap-2">
                              <span>{winner.customer_name || 'Customer'}</span>
                              {isRecent && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                  Recent
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 font-mono mt-0.5">
                              {winner.customer_mobile ? `+91 XXXXX X${String(winner.customer_mobile).slice(-4)}` : 'Mobile Not Authorized'}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 3. Loan Number (Prominent Highlight) */}
                      <td className="py-4 px-5 bg-[#F7F8FA]/60 group-hover:bg-[#F7F8FA]">
                        {hasLoan ? (
                          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#1557B0]/30 shadow-xs">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">LN:</span>
                            <span className="font-mono text-xs sm:text-sm font-extrabold text-[#1557B0] tracking-wide select-all">
                              {String(winner.loan_number).trim()}
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-slate-100 text-slate-400 text-xs font-mono italic border border-slate-200">
                            Not Available
                          </span>
                        )}
                      </td>

                      {/* 4. Location / Scope & Retailer */}
                      <td className="py-4 px-5">
                        <div className="space-y-0.5">
                          <div className="font-semibold text-[#0B1F3A] text-xs sm:text-sm flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{winner.location_name || 'General Location'}</span>
                          </div>
                          {winner.shop_name && (
                            <div className="text-xs text-slate-500 flex items-center gap-1 pl-5">
                              <Store className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate max-w-[180px]">{winner.shop_name}</span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 5. Prize Won */}
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0 text-amber-600">
                            <Award className="w-4 h-4 text-[#C79A3B]" />
                          </div>
                          <div>
                            <div className="font-bold text-[#0B1F3A] text-sm">
                              {winner.prize_name || 'Gift Prize'}
                            </div>
                            <div className="text-[11px] font-medium text-slate-500">
                              {winner.tier === 1 ? (
                                <span className="text-[#C79A3B] font-bold">★ Grand Prize (Tier 1)</span>
                              ) : winner.tier === 2 ? (
                                <span className="text-blue-600 font-semibold">Major Prize (Tier 2)</span>
                              ) : (
                                <span className="text-slate-500">Gift Item (Tier 3)</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 6. Draw Level */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        {getDrawLevelBadge(winner.draw_level)}
                      </td>

                      {/* 7. Winning Date */}
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <div className="font-medium text-xs text-[#0B1F3A] flex items-center justify-end gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>{formatISTDate(winner.won_at)}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {new Date(winner.won_at).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                            timeZone: 'Asia/Kolkata'
                          })}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          <div className="p-4 sm:p-5 border-t border-[#DDE2E8] bg-[#F7F8FA] flex flex-col sm:flex-row justify-between items-center gap-4">
            <div className="text-xs text-slate-500">
              Showing <span className="font-bold text-[#0B1F3A]">{(currentPage - 1) * itemsPerPage + 1}</span> to{' '}
              <span className="font-bold text-[#0B1F3A]">
                {Math.min(currentPage * itemsPerPage, totalItems)}
              </span>{' '}
              of <span className="font-bold text-[#0B1F3A]">{totalItems}</span> winners
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="px-3 py-1.5 bg-white border border-[#DDE2E8] rounded-lg text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1 shadow-2xs"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Previous
              </button>

              <div className="flex items-center gap-1 px-2 text-xs font-bold text-[#0B1F3A]">
                <span>Page {currentPage} of {totalPages}</span>
              </div>

              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="px-3 py-1.5 bg-white border border-[#DDE2E8] rounded-lg text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1 shadow-2xs"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminWinnersListing;
