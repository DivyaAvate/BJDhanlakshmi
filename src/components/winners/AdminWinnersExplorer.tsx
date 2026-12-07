/**
 * Admin Winners page, "All winners" tab: KPI cards (total + one per level), one filter bar (search,
 * Diamond, level, location, shop, prize, date range, clear) with the Excel export on the right, the
 * winners table (AdminWinnersTable: drawer, Columns menu, cards under 1024 px) and the pager
 * (25 / 50 / 100 rows). Data, filters, search and export are the same server API as before
 * (/api/admin/winners, filtered / searched / paged on the server).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Crown, Download, Gem, Medal, RefreshCw, Search, Trophy, X } from 'lucide-react';
import { levelLabel } from '../../utils/levelLabels';
import AdminWinnersTable, { AdminWinnerRow, WinnersPager, PAGE_SIZES } from './AdminWinnersTable';
import { PrizeMultiSelect } from './WinnersExplorer';
import { RetailerSearchEmpty, useRetailerListSearch } from '../retailer/RetailerListSearch';

interface Options {
  prizes: { id: number; name: string }[];
  locations: { id: number; name: string }[];
  shops: { id: number; name: string }[];
  draw_levels: string[];
  zsms: { id: number; name: string }[];
}
interface FilterState {
  prizeIds: number[];
  drawLevel: string;
  locationId: string;
  shopId: string;
  zsmId: string;
  dateFrom: string;
  dateTo: string;
}
const EMPTY_FILTERS: FilterState = { prizeIds: [], drawLevel: '', locationId: '', shopId: '', zsmId: '', dateFrom: '', dateTo: '' };
const LEVELS = ['BSM', 'ASM', 'RSM', 'ZSM'] as const;
const PAGE_SIZE_KEY = 'dl_admin_winners_page_size';
const API = '/api/admin/winners';

function buildParams(filters: FilterState, search: string, extra: Record<string, string | number>) {
  const p = new URLSearchParams();
  Object.entries(extra).forEach(([k, v]) => p.set(k, String(v)));
  if (filters.prizeIds.length) p.set('prize_ids', filters.prizeIds.join(','));
  if (filters.drawLevel) p.set('draw_level', filters.drawLevel);
  if (filters.locationId) p.set('location_id', filters.locationId);
  if (filters.shopId) p.set('shop_id', filters.shopId);
  if (filters.zsmId) p.set('zsm_id', filters.zsmId);
  if (filters.dateFrom) p.set('date_from', filters.dateFrom);
  if (filters.dateTo) p.set('date_to', filters.dateTo);
  if (search) p.set('search', search);
  return p;
}

const KPI_STYLE: Record<string, { icon: React.ElementType; tint: string }> = {
  ALL: { icon: Trophy, tint: 'bg-amber-50 text-[#C79A3B]' },
  BSM: { icon: Medal, tint: 'bg-blue-50 text-blue-600' },
  ASM: { icon: Medal, tint: 'bg-emerald-50 text-emerald-600' },
  RSM: { icon: Gem, tint: 'bg-purple-50 text-purple-600' },
  ZSM: { icon: Crown, tint: 'bg-amber-50 text-amber-700' },
};

function KpiCard(props: { id: string; label: string; value: number | null; active?: boolean; onClick?: () => void }) {
  const s = KPI_STYLE[props.id];
  const Icon = s.icon;
  return (
    <button
      type="button"
      onClick={props.onClick}
      aria-pressed={props.active}
      data-testid={`winners-kpi-${props.id.toLowerCase()}`}
      className={`text-left bg-white rounded-xl border p-3 sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_16px_rgba(15,23,42,0.04)] transition-colors cursor-pointer min-w-0 ${props.active ? 'border-[#1557B0] ring-1 ring-[#1557B0]/20' : 'border-slate-200/80 hover:border-slate-300'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 truncate">{props.label}</span>
        <span className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg inline-flex items-center justify-center shrink-0 ${s.tint}`}><Icon className="w-4 h-4" /></span>
      </div>
      <div className="mt-1.5 sm:mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums" data-testid={props.id === 'ALL' ? 'winners-total' : undefined}>
        {props.value === null ? '…' : props.value.toLocaleString('en-IN')}
      </div>
    </button>
  );
}

export default function AdminWinnersExplorer(props: { getToken: () => string; onUnauthorized?: () => void }) {
  const { t } = useTranslation();
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(() => {
    const v = Number(typeof localStorage !== 'undefined' ? localStorage.getItem(PAGE_SIZE_KEY) : 0);
    return (PAGE_SIZES as readonly number[]).includes(v) ? v : 25;
  });
  const search = useRetailerListSearch(() => setPage(1));
  const [options, setOptions] = useState<Options | null>(null);
  const [rows, setRows] = useState<AdminWinnerRow[]>([]);
  const [totalWinners, setTotalWinners] = useState<number | null>(null);
  const [levelCounts, setLevelCounts] = useState<Record<string, number> | null>(null);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const reqId = useRef(0);

  const authFetch = useCallback(
    async (url: string) => {
      const token = props.getToken();
      const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (res.status === 401) props.onUnauthorized?.();
      return res;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [props.getToken]
  );

  useEffect(() => {
    authFetch(`${API}/options`)
      .then((r) => r.json())
      .then((d) => { if (d?.success) setOptions(d); })
      .catch(() => {});
  }, [authFetch]);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`${API}?${buildParams(filters, search.activeSearch, { page, limit: pageSize })}`);
      const data = await res.json().catch(() => null);
      if (id !== reqId.current) return;
      if (!res.ok || !data?.success) throw new Error(data?.message || `HTTP ${res.status}`);
      setRows(data.winners || []);
      setTotalWinners(Number(data.summary?.total_winners || 0));
      setLevelCounts(data.summary?.level_counts || null);
      setTotal(Number(data.pagination?.total || 0));
      setTotalPages(Math.max(1, Number(data.pagination?.total_pages || 1)));
    } catch (err: any) {
      if (id !== reqId.current) return;
      setError(err?.message || t('winnersExplorer.loadError'));
      setRows([]);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [authFetch, filters, page, pageSize, search.activeSearch, t]);

  useEffect(() => { load(); }, [load]);

  const setFilter = (patch: Partial<FilterState>) => { setFilters((f) => ({ ...f, ...patch })); setPage(1); };
  const activeFilterCount = useMemo(
    () => [filters.prizeIds.length > 0, filters.drawLevel, filters.locationId, filters.shopId, filters.zsmId, filters.dateFrom, filters.dateTo].filter(Boolean).length,
    [filters]
  );
  const clearAll = () => { setFilters(EMPTY_FILTERS); search.clear(); setPage(1); };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const res = await authFetch(`${API}/export?${buildParams(filters, search.activeSearch, {})}`);
      if (!res.ok) {
        const d = await res.json().catch(() => null);
        throw new Error(d?.message || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const name = (res.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'winners.xlsx';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err?.message || t('winnersExplorer.exportError'));
    } finally {
      setExporting(false);
    }
  };

  const ctl = 'h-9 w-full px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0]';
  const isEmpty = !loading && rows.length === 0;
  const rangeLabel = total > 0 ? t('winnersExplorer.winnersCount', { count: total }) : '';

  return (
    <div className="space-y-4">
      {/* KPI cards: total + one per level (click = filter by that level) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3" data-testid="winners-kpis">
        <KpiCard id="ALL" label={t('winnersExplorer.totalWinners')} value={totalWinners} active={!filters.drawLevel} onClick={() => setFilter({ drawLevel: '' })} />
        {LEVELS.map((l) => (
          <KpiCard
            key={l}
            id={l}
            label={t('winnersExplorer.levelWinners', { level: levelLabel(l) })}
            value={levelCounts ? Number(levelCounts[l] || 0) : null}
            active={filters.drawLevel === l}
            onClick={() => setFilter({ drawLevel: filters.drawLevel === l ? '' : l })}
          />
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        {/* One filter bar: search + clear + export, then the filters in one even row */}
        <div className="p-3 sm:p-4 border-b border-slate-100 space-y-2.5" data-testid="winners-filter-bar">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <label className="relative flex-1 min-w-0">
              <span className="sr-only">{t('winnersExplorer.searchPlaceholder')}</span>
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search.input}
                onChange={(e) => search.setInput(e.target.value)}
                placeholder={t('winnersExplorer.searchPlaceholder')}
                className={`${ctl} pl-9 pr-8`}
                data-testid="winners-search"
              />
              {search.input && (
                <button type="button" onClick={search.clear} aria-label={t('retailerSearch.clear')} className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 inline-flex items-center justify-center rounded text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </label>
            <div className="flex items-center gap-2 shrink-0 justify-between sm:justify-end">
              <button
                type="button"
                onClick={clearAll}
                disabled={activeFilterCount === 0 && !search.input}
                data-testid="winners-clear-filters"
                className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer disabled:cursor-default"
              >
                <X className="w-4 h-4" /> {t('winnersExplorer.clearFilters')}
                {activeFilterCount > 0 && <span className="px-1.5 rounded-full bg-[#1557B0] text-white text-[10px] tabular-nums">{activeFilterCount}</span>}
              </button>
              <button
                type="button"
                onClick={handleExport}
                disabled={exporting || !totalWinners}
                data-testid="winners-export"
                className="h-9 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-[#1557B0] text-white text-sm font-semibold hover:bg-[#0f4591] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {exporting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                {exporting ? t('winnersExplorer.exporting') : t('winnersExplorer.exportExcel')}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2">
            <select aria-label={levelLabel('ZSM')} className={ctl} value={filters.zsmId} onChange={(e) => setFilter({ zsmId: e.target.value })}>
              <option value="">{levelLabel('ZSM')}: {t('winnersExplorer.allDiamonds')}</option>
              {(options?.zsms || []).map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
            </select>
            <select aria-label={t('winnersExplorer.drawLevel')} className={ctl} value={filters.drawLevel} onChange={(e) => setFilter({ drawLevel: e.target.value })}>
              <option value="">{t('winnersExplorer.allLevels')}</option>
              {(options?.draw_levels || [...LEVELS]).map((l) => <option key={l} value={l}>{levelLabel(l)}</option>)}
            </select>
            <select aria-label={t('winnersExplorer.location')} className={ctl} value={filters.locationId} onChange={(e) => setFilter({ locationId: e.target.value })}>
              <option value="">{t('winnersExplorer.allLocations')}</option>
              {(options?.locations || []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
            <select aria-label={t('winnersExplorer.shop')} className={ctl} value={filters.shopId} onChange={(e) => setFilter({ shopId: e.target.value })}>
              <option value="">{t('winnersExplorer.allShops')}</option>
              {(options?.shops || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <PrizeMultiSelect compact prizes={options?.prizes || []} selected={filters.prizeIds} onChange={(ids) => setFilter({ prizeIds: ids })} />
            <input type="date" aria-label={t('winnersExplorer.dateFrom')} title={t('winnersExplorer.dateFrom')} className={`${ctl} min-w-0 px-2`} value={filters.dateFrom} max={filters.dateTo || undefined} onChange={(e) => setFilter({ dateFrom: e.target.value })} />
            <input type="date" aria-label={t('winnersExplorer.dateTo')} title={t('winnersExplorer.dateTo')} className={`${ctl} min-w-0 px-2`} value={filters.dateTo} min={filters.dateFrom || undefined} onChange={(e) => setFilter({ dateTo: e.target.value })} />
          </div>
        </div>
        {search.tooShort && <p className="px-4 pt-2 text-xs text-slate-500">{t('retailerSearch.minChars')}</p>}

        {error && !loading && (
          <div className="m-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm flex items-center justify-between gap-3">
            <span>{error}</span>
            <button type="button" onClick={load} className="text-xs font-bold underline cursor-pointer">{t('winnersExplorer.retry')}</button>
          </div>
        )}

        {loading && rows.length === 0 ? (
          <div className="py-14 flex items-center justify-center gap-2 text-slate-500 text-sm">
            <RefreshCw className="w-5 h-5 animate-spin text-[#1557B0]" /> {t('retailerSearch.loading')}
          </div>
        ) : isEmpty && search.activeSearch ? (
          <RetailerSearchEmpty query={search.activeSearch} onClear={search.clear} />
        ) : isEmpty ? (
          <div className="py-14 px-6 text-center text-slate-500">
            <Trophy className="w-8 h-8 mx-auto text-slate-300 mb-3" />
            <p className="font-semibold">{activeFilterCount ? t('winnersExplorer.noMatch') : t('winnersExplorer.noWinners')}</p>
          </div>
        ) : (
          <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
            <AdminWinnersTable rows={rows} getToken={props.getToken} toolbarLeft={rangeLabel} />
          </div>
        )}

        <WinnersPager
          page={page}
          totalPages={totalPages}
          total={total}
          pageSize={pageSize}
          onPage={setPage}
          onPageSize={(n) => {
            setPageSize(n);
            setPage(1);
            try { localStorage.setItem(PAGE_SIZE_KEY, String(n)); } catch { /* ignore */ }
          }}
        />
      </div>
    </div>
  );
}
