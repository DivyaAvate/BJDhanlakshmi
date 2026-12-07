/**
 * Admin Winners page — "Location-wise" tab.
 *  - Filters: searchable location picker (keyboard friendly), Diamond, level; "Hide mobile numbers" for exports.
 *  - All locations: one row per location with winners (Diamond, Silver members, total, prizes, last
 *    declared) + PDF / Excel per location and for all locations.
 *  - One location: header card (hierarchy names, per-prize counts) + its winners (search, paging) +
 *    PDF / Excel and "Back to all locations".
 * Data and exports come from the admin-only endpoints /api/admin/winners/locations[/export] and the
 * winners list (/api/admin/winners?location_id=…), so the counts match the "All winners" tab.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ChevronDown, FileSpreadsheet, FileText, MapPin, RefreshCw, Trophy, X } from 'lucide-react';
import { levelLabel } from '../../utils/levelLabels';
import { RetailerPager, RetailerSearchBar, RetailerSearchEmpty, useRetailerListSearch } from '../retailer/RetailerListSearch';
import { LEVEL_BADGE, splitDateTime } from './AdminWinnersTable';
import type { WinnerRow } from './WinnersExplorer';

interface LocationRow {
  location_id: number;
  location_name: string;
  diamond_name: string;
  silver_names: string[];
  gold_names: string[];
  platinum_names: string[];
  total: number;
  prize_counts: { prize_name: string; count: number }[];
  last_declared_ist: string;
}
interface Options {
  locations: { id: number; name: string }[];
  zsms: { id: number; name: string }[];
  draw_levels: string[];
}
type Fmt = 'pdf' | 'xlsx';

const PAGE_SIZE = 25;
const badgeCls = (level: string) => LEVEL_BADGE[String(level || '').toUpperCase()] || 'bg-gray-100 text-gray-700 border-gray-200';
const prizesText = (l: LocationRow) => l.prize_counts.map((p) => `${p.prize_name} ${p.count}`).join(' · ');

export default function WinnersByLocation(props: { getToken: () => string }) {
  const { t } = useTranslation();
  const [options, setOptions] = useState<Options | null>(null);
  const [locationId, setLocationId] = useState<number | null>(null);
  const [zsmId, setZsmId] = useState('');
  const [drawLevel, setDrawLevel] = useState('');
  const [maskMobiles, setMaskMobiles] = useState(false);
  const [rows, setRows] = useState<LocationRow[]>([]);
  const [totalWinners, setTotalWinners] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const reqId = useRef(0);

  const authFetch = useCallback(async (url: string) => {
    const token = props.getToken();
    return fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.getToken]);

  const filterParams = useCallback((extra: Record<string, string | number | undefined> = {}) => {
    const p = new URLSearchParams();
    if (zsmId) p.set('zsm_id', zsmId);
    if (drawLevel) p.set('draw_level', drawLevel);
    Object.entries(extra).forEach(([k, v]) => { if (v !== undefined && v !== '') p.set(k, String(v)); });
    return p;
  }, [zsmId, drawLevel]);

  useEffect(() => {
    authFetch('/api/admin/winners/options').then((r) => r.json()).then((d) => { if (d?.success) setOptions(d); }).catch(() => {});
  }, [authFetch]);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/admin/winners/locations?${filterParams()}`);
      const d = await res.json().catch(() => null);
      if (id !== reqId.current) return;
      if (!res.ok || !d?.success) throw new Error(d?.message || `HTTP ${res.status}`);
      setRows(d.locations || []);
      setTotalWinners(Number(d.total_winners || 0));
    } catch (e: any) {
      if (id !== reqId.current) return;
      setError(e?.message || t('winnersExplorer.loadError'));
      setRows([]);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [authFetch, filterParams, t]);
  useEffect(() => { load(); }, [load]);

  const doExport = async (fmt: Fmt, loc: number | null, search = '') => {
    const key = `${fmt}:${loc ?? 'all'}`;
    if (exporting) return;
    setExporting(key);
    setError(null);
    try {
      const p = filterParams({ format: fmt, location_id: loc ?? undefined, search: search || undefined, mask_mobiles: maskMobiles ? 1 : undefined });
      const res = await authFetch(`/api/admin/winners/locations/export?${p}`);
      if (!res.ok) {
        const d = await res.json().catch(() => null);
        throw new Error(d?.message || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const name = (res.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/)?.[1] || `winners.${fmt}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e: any) {
      setError(e?.message || t('winnersExplorer.exportError'));
    } finally {
      setExporting(null);
    }
  };

  const selected = locationId === null ? null : rows.find((r) => r.location_id === locationId) || null;
  const selectCls = 'w-full px-3 py-2 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1557B0]/30 focus:border-[#1557B0]';

  return (
    <div className="space-y-4" data-testid="winners-by-location">
      {/* Filters */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs p-4 sm:p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-3 items-end">
          <LocationPicker
            locations={options?.locations || []}
            value={locationId}
            onChange={setLocationId}
          />
          <label className="block text-xs font-semibold text-gray-600">
            {levelLabel('ZSM')}
            <select className={`${selectCls} mt-1`} value={zsmId} onChange={(e) => setZsmId(e.target.value)} data-testid="loc-filter-diamond">
              <option value="">{t('winnersExplorer.allDiamonds')}</option>
              {(options?.zsms || []).map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
            </select>
          </label>
          <label className="block text-xs font-semibold text-gray-600">
            {t('winnersExplorer.drawLevel')}
            <select className={`${selectCls} mt-1`} value={drawLevel} onChange={(e) => setDrawLevel(e.target.value)} data-testid="loc-filter-level">
              <option value="">{t('winnersExplorer.allLevels')}</option>
              {['BSM', 'ASM', 'RSM', 'ZSM'].map((l) => <option key={l} value={l}>{levelLabel(l)}</option>)}
            </select>
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-gray-700 py-2 cursor-pointer select-none whitespace-nowrap">
            <input type="checkbox" className="w-4 h-4 accent-[#1557B0]" checked={maskMobiles} onChange={(e) => setMaskMobiles(e.target.checked)} data-testid="loc-mask-mobiles" />
            {t('winnersExplorer.hideMobiles')}
          </label>
        </div>
      </div>

      {error && !loading && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-center justify-between gap-3" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer" aria-label="close"><X className="w-4 h-4" /></button>
        </div>
      )}

      {locationId === null ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5 border-b border-gray-100">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-50 text-[#C79A3B] flex items-center justify-center shrink-0"><MapPin className="w-6 h-6" /></div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{t('winnersExplorer.allLocations')}</p>
                <p className="text-lg font-extrabold text-[#0B1F3A]" data-testid="loc-overview-totals">
                  {loading && !rows.length ? '…' : `${t('winnersExplorer.locationsCount', { count: rows.length })} · ${t('winnersExplorer.winnersCount', { count: totalWinners })}`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">{t('winnersExplorer.exportAll')}</span>
              <ExportButton fmt="pdf" big busy={exporting === 'pdf:all'} disabled={!!exporting || !rows.length} onClick={() => doExport('pdf', null)} testId="loc-export-all-pdf" />
              <ExportButton fmt="xlsx" big busy={exporting === 'xlsx:all'} disabled={!!exporting || !rows.length} onClick={() => doExport('xlsx', null)} testId="loc-export-all-xlsx" />
            </div>
          </div>
          {loading && !rows.length ? (
            <div className="py-14 flex items-center justify-center gap-2 text-gray-500 text-sm"><RefreshCw className="w-5 h-5 animate-spin text-[#1557B0]" /> {t('retailerSearch.loading')}</div>
          ) : !rows.length ? (
            <div className="py-14 px-6 text-center text-gray-500"><Trophy className="w-8 h-8 mx-auto text-gray-300 mb-3" /><p className="font-semibold">{t('winnersExplorer.noMatch')}</p></div>
          ) : (
            <LocationsTable rows={rows} onOpen={setLocationId} exporting={exporting} onExport={(fmt, id) => doExport(fmt, id)} />
          )}
        </div>
      ) : (
        <LocationView
          location={selected}
          loadingOverview={loading}
          locationId={locationId}
          filterParams={filterParams}
          authFetch={authFetch}
          exporting={exporting}
          onExport={(fmt, search) => doExport(fmt, locationId, search)}
          onBack={() => setLocationId(null)}
        />
      )}
    </div>
  );
}

function ExportButton(props: { fmt: Fmt; busy: boolean; disabled: boolean; onClick: () => void; big?: boolean; testId?: string; label?: string }) {
  const { t } = useTranslation();
  const Icon = props.busy ? RefreshCw : props.fmt === 'pdf' ? FileText : FileSpreadsheet;
  const tone = props.fmt === 'pdf' ? 'text-red-700 border-red-200 bg-red-50 hover:bg-red-100' : 'text-emerald-700 border-emerald-200 bg-emerald-50 hover:bg-emerald-100';
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); props.onClick(); }}
      disabled={props.disabled}
      aria-busy={props.busy}
      data-testid={props.testId}
      title={props.fmt === 'pdf' ? 'PDF' : 'Excel'}
      className={`inline-flex items-center justify-center gap-1.5 border rounded-lg font-bold whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${tone} ${props.big ? 'px-3 py-2 text-xs' : 'px-2 py-1 text-[11px]'}`}
    >
      <Icon className={`${props.big ? 'w-4 h-4' : 'w-3.5 h-3.5'} ${props.busy ? 'animate-spin' : ''}`} />
      {props.busy ? t('winnersExplorer.preparingExport') : props.label || (props.fmt === 'pdf' ? 'PDF' : 'Excel')}
    </button>
  );
}

/** Type-to-search location selector: ↑/↓ to move, Enter to pick, Esc to close. */
function LocationPicker(props: { locations: { id: number; name: string }[]; value: number | null; onChange: (id: number | null) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = [{ id: null as number | null, name: t('winnersExplorer.allLocations') }, ...props.locations];
    return q ? all.filter((l) => l.id !== null && l.name.toLowerCase().includes(q)) : all;
  }, [props.locations, query, t]);
  const current = props.value === null ? t('winnersExplorer.allLocations') : props.locations.find((l) => l.id === props.value)?.name || '';
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  useEffect(() => { setActive(0); }, [query]);
  useEffect(() => { listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' }); }, [active]);
  const pick = (id: number | null) => { props.onChange(id); setOpen(false); setQuery(''); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(items.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter') { if (open && items[active]) { e.preventDefault(); pick(items[active].id); } }
    else if (e.key === 'Escape') { setOpen(false); setQuery(''); }
  };
  return (
    <div className="block text-xs font-semibold text-gray-600 relative" ref={boxRef}>
      <label htmlFor="loc-picker-input">{t('winnersExplorer.location')}</label>
      <div className="mt-1 relative">
        <MapPin className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id="loc-picker-input"
          role="combobox"
          aria-expanded={open}
          aria-controls="loc-picker-list"
          aria-autocomplete="list"
          aria-activedescendant={open && items[active] ? `loc-opt-${items[active].id ?? 'all'}` : undefined}
          data-testid="loc-picker"
          className="w-full pl-9 pr-9 py-2 text-sm font-normal text-gray-800 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1557B0]/30 focus:border-[#1557B0]"
          placeholder={open ? t('winnersExplorer.searchLocation') : current}
          value={open ? query : current}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onKeyDown={onKey}
          autoComplete="off"
        />
        <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>
      {open && (
        <ul id="loc-picker-list" role="listbox" ref={listRef} className="absolute z-40 mt-1 w-full max-h-72 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-lg p-1">
          {items.length === 0 && <li className="px-3 py-2 text-sm font-normal text-gray-400">—</li>}
          {items.map((l, i) => (
            <li
              key={l.id ?? 'all'}
              id={`loc-opt-${l.id ?? 'all'}`}
              role="option"
              data-index={i}
              aria-selected={props.value === l.id}
              onMouseDown={(e) => { e.preventDefault(); pick(l.id); }}
              onMouseEnter={() => setActive(i)}
              className={`px-3 py-2 rounded-lg text-sm font-normal cursor-pointer truncate ${i === active ? 'bg-blue-50 text-[#1557B0]' : 'text-gray-800'} ${props.value === l.id ? 'font-semibold' : ''}`}
              title={l.name}
            >
              {l.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Names(props: { names: string[]; max?: number }) {
  const max = props.max ?? 2;
  if (!props.names.length) return <span className="text-gray-400">—</span>;
  const shown = props.names.slice(0, max);
  return (
    <div className="min-w-0" title={props.names.join('\n')}>
      {shown.map((n) => <span key={n} className="block truncate">{n}</span>)}
      {props.names.length > max && <span className="block text-xs text-gray-500">+{props.names.length - max}</span>}
    </div>
  );
}

function LocationsTable(props: { rows: LocationRow[]; onOpen: (id: number) => void; exporting: string | null; onExport: (fmt: Fmt, id: number) => void }) {
  const { t } = useTranslation();
  const th = 'sticky top-0 z-20 bg-slate-100 px-3 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-600 border-b border-slate-200 whitespace-nowrap';
  const td = 'px-3 py-3 align-top border-b border-slate-100';
  const buttons = (l: LocationRow, stack = false) => (
    <div className={`flex gap-1.5 ${stack ? 'flex-col items-stretch 2xl:flex-row 2xl:items-center' : 'items-center'}`}>
      <ExportButton fmt="pdf" busy={props.exporting === `pdf:${l.location_id}`} disabled={!!props.exporting} onClick={() => props.onExport('pdf', l.location_id)} testId={`loc-export-pdf-${l.location_id}`} />
      <ExportButton fmt="xlsx" busy={props.exporting === `xlsx:${l.location_id}`} disabled={!!props.exporting} onClick={() => props.onExport('xlsx', l.location_id)} testId={`loc-export-xlsx-${l.location_id}`} />
    </div>
  );
  return (
    <>
      {/* ≥768 px: table (scrolls sideways inside the card when needed) */}
      <div className="hidden md:block overflow-auto max-h-[72vh]" data-testid="loc-table-scroll">
        <table className="w-full border-separate border-spacing-0 text-sm text-gray-800">
          <thead>
            <tr>
              <th className={`${th} left-0 z-30`}>{t('winnersExplorer.location')}</th>
              <th className={th}>{levelLabel('ZSM')}</th>
              <th className={th}>{t('winnersExplorer.membersOf', { level: levelLabel('BSM') })}</th>
              <th className={`${th} text-right`}>{t('winnersExplorer.totalWinners')}</th>
              <th className={th}>{t('winnersExplorer.colPrizes')}</th>
              <th className={`${th} text-right`}>{t('winnersExplorer.colLastDeclared')}</th>
              <th className={th}>{t('winnersExplorer.colExport')}</th>
            </tr>
          </thead>
          <tbody>
            {props.rows.map((l, i) => {
              const bg = `${i % 2 ? 'bg-slate-50' : 'bg-white'} group-hover:bg-blue-50`;
              const [date, time] = splitDateTime(l.last_declared_ist);
              return (
                <tr
                  key={l.location_id}
                  className="group cursor-pointer"
                  tabIndex={0}
                  role="link"
                  aria-label={l.location_name}
                  onClick={() => props.onOpen(l.location_id)}
                  onKeyDown={(e) => { if (e.key === 'Enter') props.onOpen(l.location_id); }}
                  data-testid="loc-row"
                >
                  <td className={`${td} ${bg} sticky left-0 z-10 font-semibold text-[#1557B0] whitespace-nowrap`}>{l.location_name}</td>
                  <td className={`${td} ${bg}`}><span className="block truncate max-w-[11rem] 2xl:max-w-[13rem]" title={l.diamond_name}>{l.diamond_name || '—'}</span></td>
                  <td className={`${td} ${bg}`}><div className="max-w-[12rem] 2xl:max-w-[15rem]"><Names names={l.silver_names} /></div></td>
                  <td className={`${td} ${bg} text-right font-bold tabular-nums`}>{l.total}</td>
                  <td className={`${td} ${bg}`}>
                    <div className="text-xs leading-5 text-gray-700 line-clamp-2 max-w-[24rem] min-w-[9rem]" title={prizesText(l)}>{prizesText(l)}</div>
                  </td>
                  <td className={`${td} ${bg} text-right whitespace-nowrap`}>
                    <div>{date}</div>
                    {time && <div className="text-xs text-gray-500">{time}</div>}
                  </td>
                  <td className={`${td} ${bg} whitespace-nowrap`}>{buttons(l, true)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {/* <768 px: cards */}
      <ul className="md:hidden divide-y divide-gray-100" data-testid="loc-cards">
        {props.rows.map((l) => (
          <li key={l.location_id} className="p-4 text-sm">
            <button type="button" onClick={() => props.onOpen(l.location_id)} className="w-full text-left cursor-pointer">
              <div className="flex items-start justify-between gap-3">
                <span className="font-bold text-[#1557B0] break-words">{l.location_name}</span>
                <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#1557B0] text-white font-bold text-xs tabular-nums">{l.total}</span>
              </div>
              <dl className="mt-2 grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
                <dt className="text-gray-500">{levelLabel('ZSM')}</dt><dd className="truncate">{l.diamond_name || '—'}</dd>
                <dt className="text-gray-500">{levelLabel('BSM')}</dt><dd className="truncate">{l.silver_names.join(', ') || '—'}</dd>
                <dt className="text-gray-500">{t('winnersExplorer.colPrizes')}</dt><dd className="text-gray-700">{prizesText(l)}</dd>
                <dt className="text-gray-500">{t('winnersExplorer.colLastDeclared')}</dt><dd>{l.last_declared_ist}</dd>
              </dl>
            </button>
            <div className="mt-3">{buttons(l)}</div>
          </li>
        ))}
      </ul>
    </>
  );
}

function LocationView(props: {
  location: LocationRow | null;
  loadingOverview: boolean;
  locationId: number;
  filterParams: (extra?: Record<string, string | number | undefined>) => URLSearchParams;
  authFetch: (url: string) => Promise<Response>;
  exporting: string | null;
  onExport: (fmt: Fmt, search: string) => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const search = useRetailerListSearch(() => setPage(1));
  const [rows, setRows] = useState<WinnerRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const reqId = useRef(0);
  const qs = props.filterParams({ location_id: props.locationId, search: search.activeSearch || undefined, page, limit: PAGE_SIZE }).toString();
  useEffect(() => { setPage(1); }, [props.locationId]);
  useEffect(() => {
    const id = ++reqId.current;
    setLoading(true);
    props.authFetch(`/api/admin/winners?${qs}`)
      .then((r) => r.json())
      .then((d) => {
        if (id !== reqId.current) return;
        setRows(d?.winners || []);
        setTotal(Number(d?.pagination?.total || 0));
        setTotalPages(Math.max(1, Number(d?.pagination?.total_pages || 1)));
      })
      .catch(() => { if (id === reqId.current) setRows([]); })
      .finally(() => { if (id === reqId.current) setLoading(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qs]);

  const l = props.location;
  const th = 'sticky top-0 z-20 bg-slate-100 px-3 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-600 border-b border-slate-200 whitespace-nowrap';
  const td = 'px-3 py-2.5 align-top border-b border-slate-100';
  const busy = (fmt: Fmt) => props.exporting === `${fmt}:${props.locationId}`;
  const kv = (k: string, v: string[] | string) => (
    <div className="min-w-0">
      <dt className="text-xs text-gray-500">{k}</dt>
      <dd className="text-sm font-semibold text-gray-900">{Array.isArray(v) ? <Names names={v} max={3} /> : <span className="block truncate" title={v}>{v || '—'}</span>}</dd>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Header card */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs p-4 sm:p-5" data-testid="loc-header">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="min-w-0">
            <button type="button" onClick={props.onBack} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1557B0] hover:underline cursor-pointer" data-testid="loc-back">
              <ArrowLeft className="w-4 h-4" /> {t('winnersExplorer.backToAll')}
            </button>
            <h2 className="mt-2 text-2xl font-extrabold text-[#0B1F3A] flex items-center gap-2 break-words">
              <MapPin className="w-6 h-6 text-[#C79A3B] shrink-0" /> {l?.location_name || '…'}
            </h2>
            <p className="text-sm text-gray-600 mt-0.5" data-testid="loc-header-total">
              {props.loadingOverview && !l ? '…' : t('winnersExplorer.winnersCount', { count: l?.total || 0 })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <ExportButton fmt="pdf" big label={t('winnersExplorer.exportPdf')} busy={busy('pdf')} disabled={!!props.exporting || !l} onClick={() => props.onExport('pdf', search.activeSearch)} testId="loc-export-pdf" />
            <ExportButton fmt="xlsx" big label={t('winnersExplorer.exportExcel')} busy={busy('xlsx')} disabled={!!props.exporting || !l} onClick={() => props.onExport('xlsx', search.activeSearch)} testId="loc-export-xlsx" />
          </div>
        </div>
        {l && (
          <>
            <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 border-t border-gray-100 pt-4">
              {kv(levelLabel('ZSM'), l.diamond_name)}
              {kv(levelLabel('RSM'), l.platinum_names)}
              {kv(levelLabel('ASM'), l.gold_names)}
              {kv(levelLabel('BSM'), l.silver_names)}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              {l.prize_counts.map((p) => (
                <span key={p.prize_name} className="inline-flex items-center gap-2 pl-3 pr-1.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-sm">
                  <span className="font-semibold text-gray-800 truncate max-w-[12rem]" title={p.prize_name}>{p.prize_name}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#1557B0] text-white font-bold text-xs tabular-nums min-w-[1.75rem] text-center">{p.count}</span>
                </span>
              ))}
            </div>
          </>
        )}
        {!l && !props.loadingOverview && <p className="mt-3 text-sm text-gray-500">{t('winnersExplorer.noMatch')}</p>}
      </div>

      {/* Winners of this location */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-gray-100 bg-gray-50/70">
          <RetailerSearchBar input={search.input} onInput={search.setInput} onClear={search.clear} activeSearch={search.activeSearch} tooShort={search.tooShort} total={total} loading={loading} />
        </div>
        {loading && rows.length === 0 ? (
          <div className="py-14 flex items-center justify-center gap-2 text-gray-500 text-sm"><RefreshCw className="w-5 h-5 animate-spin text-[#1557B0]" /> {t('retailerSearch.loading')}</div>
        ) : rows.length === 0 && search.activeSearch ? (
          <RetailerSearchEmpty query={search.activeSearch} onClear={search.clear} />
        ) : rows.length === 0 ? (
          <div className="py-14 px-6 text-center text-gray-500"><Trophy className="w-8 h-8 mx-auto text-gray-300 mb-3" /><p className="font-semibold">{t('winnersExplorer.noMatch')}</p></div>
        ) : (
          <>
            <div className="hidden md:block overflow-auto max-h-[72vh]" data-testid="loc-winners-scroll">
              <table className="w-full border-separate border-spacing-0 text-sm text-gray-800">
                <thead>
                  <tr>
                    <th className={`${th} text-right`}>#</th>
                    <th className={th}>{t('winnersExplorer.colName')}</th>
                    <th className={th}>{t('winnersExplorer.colMobile')}</th>
                    <th className={th}>{t('winnersExplorer.colLoan')}</th>
                    <th className={th}>{t('winnersExplorer.colCoupon')}</th>
                    <th className={th}>{t('winnersExplorer.colPrize')}</th>
                    <th className={th}>{t('winnersExplorer.colLevel')}</th>
                    <th className={th}>{t('winnersExplorer.colShop')}</th>
                    <th className={`${th} text-right`}>{t('winnersExplorer.colDate')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((w, i) => {
                    const bg = `${i % 2 ? 'bg-slate-50' : 'bg-white'} group-hover:bg-blue-50`;
                    const [date, time] = splitDateTime(w.declared_at_ist);
                    return (
                      <tr key={w.id} className="group" data-testid="loc-winner-row">
                        <td className={`${td} ${bg} text-right text-gray-500 tabular-nums`}>{(page - 1) * PAGE_SIZE + i + 1}</td>
                        <td className={`${td} ${bg} font-semibold text-gray-900`}><div className="line-clamp-2 max-w-[15rem] min-w-[9rem]" title={w.customer_name}>{w.customer_name}</div></td>
                        <td className={`${td} ${bg} font-mono text-xs text-gray-700 whitespace-nowrap`}>{w.customer_mobile}</td>
                        <td className={`${td} ${bg} font-mono font-semibold text-[#1557B0] whitespace-nowrap`} data-testid="loc-winner-loan">{w.loan_number || '—'}</td>
                        <td className={`${td} ${bg} font-mono text-xs text-gray-600 whitespace-nowrap`}>{w.coupon_code || '—'}</td>
                        <td className={`${td} ${bg} font-semibold`}><span className="block truncate max-w-[11rem]" title={w.prize_name}>{w.prize_name}</span></td>
                        <td className={`${td} ${bg} whitespace-nowrap`}><span className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${badgeCls(w.draw_level)}`}>{levelLabel(w.draw_level)}</span></td>
                        <td className={`${td} ${bg}`}><span className="block truncate max-w-[13rem] min-w-[6rem]" title={w.shop_name}>{w.shop_name || '—'}</span></td>
                        <td className={`${td} ${bg} text-right whitespace-nowrap`}><div>{date}</div>{time && <div className="text-xs text-gray-500">{time}</div>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <ul className="md:hidden divide-y divide-gray-100">
              {rows.map((w, i) => (
                <li key={w.id} className="p-4 text-sm" data-testid="loc-winner-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold text-gray-900 break-words"><span className="text-gray-400 font-normal mr-1">{(page - 1) * PAGE_SIZE + i + 1}.</span>{w.customer_name}</div>
                      <div className="text-xs text-gray-500 font-mono mt-0.5">{w.customer_mobile}</div>
                    </div>
                    <span className={`shrink-0 px-2 py-0.5 rounded-full border text-[11px] font-bold ${badgeCls(w.draw_level)}`}>{levelLabel(w.draw_level)}</span>
                  </div>
                  <div className="mt-1.5 font-semibold text-[#1557B0] break-words">{w.prize_name}</div>
                  <dl className="mt-2 grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
                    <dt className="text-gray-500">{t('winnersExplorer.colLoan')}</dt><dd className="font-mono font-semibold whitespace-nowrap">{w.loan_number || '—'}</dd>
                    <dt className="text-gray-500">{t('winnersExplorer.colCoupon')}</dt><dd className="font-mono whitespace-nowrap">{w.coupon_code || '—'}</dd>
                    <dt className="text-gray-500">{t('winnersExplorer.colShop')}</dt><dd className="truncate">{w.shop_name || '—'}</dd>
                    <dt className="text-gray-500">{t('winnersExplorer.colDate')}</dt><dd>{w.declared_at_ist}</dd>
                  </dl>
                </li>
              ))}
            </ul>
          </>
        )}
        <RetailerPager page={page} totalPages={totalPages} onPage={setPage} />
      </div>
    </div>
  );
}

