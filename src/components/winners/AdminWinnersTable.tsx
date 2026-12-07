/**
 * Admin Winners page (/admin/winners): the winners list as a data table (≥1024 px) or cards (<1024 px).
 *  - Hierarchy names (Silver / Gold / Platinum / Diamond) come from the API rows (the winner's snapshot,
 *    falling back to the current mapping marked "(current)"), the same source as the Excel export.
 *  - Sticky header; the table scrolls sideways inside its card with the Winner column pinned left.
 *  - "Columns" menu shows / hides columns; the choice is kept in localStorage.
 * Display only: data, filters, paging and export are WinnersExplorer's.
 */
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Columns3, Check } from 'lucide-react';
import { levelLabel } from '../../utils/levelLabels';
import type { WinnerRow } from './WinnersExplorer';

export type AdminWinnerRow = WinnerRow & { silver_name?: string; gold_name?: string; platinum_name?: string };

/** Existing level badge colours (RetailerWinnersView). */
export const LEVEL_BADGE: Record<string, string> = {
  BSM: 'bg-blue-50 text-blue-700 border-blue-200',
  ASM: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RSM: 'bg-purple-50 text-purple-700 border-purple-200',
  ZSM: 'bg-amber-50 text-amber-800 border-amber-200',
};
const badgeCls = (level: string) => LEVEL_BADGE[String(level || '').toUpperCase()] || 'bg-gray-100 text-gray-700 border-gray-200';

type ColKey = 'loan' | 'coupon' | 'prize' | 'place' | 'hierarchy' | 'declared';
const COLS: ColKey[] = ['loan', 'coupon', 'prize', 'place', 'hierarchy', 'declared'];
const STORAGE_KEY = 'dl_admin_winners_columns';

function loadHidden(): ColKey[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(v) ? v.filter((k): k is ColKey => COLS.includes(k)) : [];
  } catch {
    return [];
  }
}
function saveHidden(hidden: ColKey[]) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(hidden)); } catch { /* storage unavailable */ }
}

/** "06 Dec 2026, 03:45 pm" -> ["06 Dec 2026", "03:45 pm"] */
export function splitDateTime(s: string): [string, string] {
  const v = String(s || '').trim();
  const m = v.match(/^(.*?)[,\s]+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?)$/i);
  return m ? [m[1], m[2]] : [v || '—', ''];
}

const HIER: { key: 'silver_name' | 'gold_name' | 'platinum_name' | 'diamond_name'; level: string }[] = [
  { key: 'silver_name', level: 'BSM' },
  { key: 'gold_name', level: 'ASM' },
  { key: 'platinum_name', level: 'RSM' },
  { key: 'diamond_name', level: 'ZSM' },
];

function Truncated(props: { text?: string | null; className?: string }) {
  const t = props.text || '—';
  return <span className={`block truncate ${props.className || ''}`} title={props.text || undefined}>{t}</span>;
}

function Hierarchy(props: { w: AdminWinnerRow; compact?: boolean }) {
  return (
    <div className="space-y-0.5 text-xs leading-5" data-testid="winner-hierarchy">
      {HIER.map((h) => (
        <div key={h.key} className="flex items-baseline gap-1.5 min-w-0">
          <span className="text-gray-400 shrink-0 w-[4.25rem]">{levelLabel(h.level)}:</span>
          <Truncated text={props.w[h.key]} className="text-gray-800 min-w-0" />
        </div>
      ))}
    </div>
  );
}

function ColumnsMenu(props: { hidden: ColKey[]; labels: Record<ColKey, string>; onChange: (h: ColKey[]) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const toggle = (k: ColKey) =>
    props.onChange(props.hidden.includes(k) ? props.hidden.filter((x) => x !== k) : [...props.hidden, k]);
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        data-testid="winners-columns-button"
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
      >
        <Columns3 className="w-4 h-4" /> {t('winnersExplorer.columns')}
        {props.hidden.length > 0 && <span className="px-1.5 rounded-full bg-gray-200 text-gray-700 text-[10px]">{COLS.length - props.hidden.length}/{COLS.length}</span>}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-1 w-56 bg-white border border-gray-200 rounded-xl shadow-lg p-1">
          {COLS.map((k) => {
            const on = !props.hidden.includes(k);
            return (
              <button
                key={k}
                type="button"
                role="menuitemcheckbox"
                aria-checked={on}
                onClick={() => toggle(k)}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-gray-800 hover:bg-gray-50 cursor-pointer text-left"
              >
                <span className={`w-4 h-4 rounded border flex items-center justify-center ${on ? 'bg-[#1557B0] border-[#1557B0] text-white' : 'border-gray-300'}`}>
                  {on && <Check className="w-3 h-3" />}
                </span>
                {props.labels[k]}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AdminWinnersTable(props: { rows: AdminWinnerRow[] }) {
  const { t } = useTranslation();
  const [hidden, setHidden] = useState<ColKey[]>(loadHidden);
  const setHiddenAndSave = (h: ColKey[]) => { setHidden(h); saveHidden(h); };
  const show = (k: ColKey) => !hidden.includes(k);
  const labels: Record<ColKey, string> = {
    loan: t('winnersExplorer.colLoan'),
    coupon: t('winnersExplorer.colCoupon'),
    prize: t('winnersExplorer.colPrize'),
    place: t('winnersExplorer.colLocationShop'),
    hierarchy: t('winnersExplorer.colHierarchy'),
    declared: t('winnersExplorer.colDate'),
  };

  const th = 'sticky top-0 z-20 bg-slate-100 px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-600 border-b border-slate-200 whitespace-nowrap';
  const td = 'px-4 py-3 align-top border-b border-slate-100';

  return (
    <div data-testid="admin-winners-table">
      {/* ≥1024 px: data table */}
      <div className="hidden lg:block">
        <div className="flex items-center justify-end px-4 py-2 border-b border-gray-100">
          <ColumnsMenu hidden={hidden} labels={labels} onChange={setHiddenAndSave} />
        </div>
        <div className="overflow-auto max-h-[72vh]" data-testid="winners-table-scroll">
          <table className="w-full min-w-max border-separate border-spacing-0 text-sm text-gray-800">
            <thead>
              <tr>
                <th className={`${th} left-0 z-30 min-w-[13rem] shadow-[1px_0_0_#e2e8f0]`}>{t('winnersExplorer.colWinner')}</th>
                {show('loan') && <th className={th}>{labels.loan}</th>}
                {show('coupon') && <th className={th}>{labels.coupon}</th>}
                {show('prize') && <th className={th}>{labels.prize}</th>}
                {show('place') && <th className={th}>{labels.place}</th>}
                {show('hierarchy') && <th className={th}>{labels.hierarchy}</th>}
                {show('declared') && <th className={`${th} text-right`}>{labels.declared}</th>}
              </tr>
            </thead>
            <tbody>
              {props.rows.map((w, i) => {
                const bg = `${i % 2 ? 'bg-slate-50' : 'bg-white'} group-hover:bg-blue-50`;
                const [date, time] = splitDateTime(w.declared_at_ist);
                return (
                  <tr key={w.id} className="group" data-testid="winner-row">
                    <td className={`${td} ${bg} sticky left-0 z-10 min-w-[13rem] max-w-[16rem] shadow-[1px_0_0_#e2e8f0]`}>
                      <div className="font-semibold text-gray-900 leading-5 line-clamp-2 break-words" title={w.customer_name}>{w.customer_name}</div>
                      <div className="text-xs text-gray-500 font-mono mt-0.5 whitespace-nowrap">{w.customer_mobile}</div>
                    </td>
                    {show('loan') && (
                      <td className={`${td} ${bg} font-mono font-semibold text-[#1557B0] whitespace-nowrap`} data-testid="winner-loan">{w.loan_number || '—'}</td>
                    )}
                    {show('coupon') && <td className={`${td} ${bg} font-mono text-xs text-gray-600 whitespace-nowrap`}>{w.coupon_code || '—'}</td>}
                    {show('prize') && (
                      <td className={`${td} ${bg} min-w-[10rem] max-w-[15rem]`}>
                        <div className="font-semibold text-gray-900 leading-5 line-clamp-2" title={w.prize_name}>{w.prize_name}</div>
                        <span className={`inline-block mt-1 px-2 py-0.5 rounded-full border text-[11px] font-bold leading-4 ${badgeCls(w.draw_level)}`}>{levelLabel(w.draw_level)}</span>
                      </td>
                    )}
                    {show('place') && (
                      <td className={`${td} ${bg} min-w-[11rem] max-w-[15rem]`}>
                        <Truncated text={w.location_name} className="text-gray-800" />
                        <Truncated text={w.shop_name} className="text-xs text-gray-500 mt-0.5" />
                      </td>
                    )}
                    {show('hierarchy') && (
                      <td className={`${td} ${bg} min-w-[15rem] max-w-[19rem]`}>
                        <Hierarchy w={w} />
                      </td>
                    )}
                    {show('declared') && (
                      <td className={`${td} ${bg} text-right whitespace-nowrap`}>
                        <div className="text-gray-800">{date}</div>
                        {time && <div className="text-xs text-gray-500 mt-0.5">{time}</div>}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* <1024 px: one card per winner */}
      <ul className="lg:hidden divide-y divide-gray-100" data-testid="winner-cards">
        {props.rows.map((w) => {
          const [date, time] = splitDateTime(w.declared_at_ist);
          const row = (label: string, value: React.ReactNode) => (
            <>
              <dt className="text-gray-500">{label}</dt>
              <dd className="min-w-0 text-gray-800">{value}</dd>
            </>
          );
          return (
            <li key={w.id} className="p-4 text-sm" data-testid="winner-card">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-bold text-gray-900 leading-5 break-words">{w.customer_name}</div>
                  <div className="text-xs text-gray-500 font-mono mt-0.5">{w.customer_mobile}</div>
                </div>
                <span className={`shrink-0 px-2 py-0.5 rounded-full border text-[11px] font-bold ${badgeCls(w.draw_level)}`}>{levelLabel(w.draw_level)}</span>
              </div>
              <div className="mt-2 font-semibold text-[#1557B0] break-words">{w.prize_name}</div>
              <dl className="mt-2 grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
                {row(labels.loan, <span className="font-mono font-semibold whitespace-nowrap">{w.loan_number || '—'}</span>)}
                {row(labels.coupon, <span className="font-mono whitespace-nowrap">{w.coupon_code || '—'}</span>)}
                {row(t('winnersExplorer.colLocation'), <Truncated text={w.location_name} />)}
                {row(t('winnersExplorer.colShop'), <Truncated text={w.shop_name} />)}
                {HIER.map((h) => <React.Fragment key={h.key}>{row(levelLabel(h.level), <Truncated text={w[h.key]} />)}</React.Fragment>)}
                {row(labels.declared, <span className="whitespace-nowrap">{date}{time ? `, ${time}` : ''}</span>)}
              </dl>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
