/**
 * Retailer portal list search (Issued Coupons + Winners): one box that searches on the server.
 *  - typing is debounced (300 ms); the page goes back to 1 when the search text changes;
 *  - under 2 characters (3 for a number) nothing is searched and the normal list shows;
 *  - full width on phones; the count line keeps its height so the layout does not jump.
 */
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, X } from 'lucide-react';
import { normalizeRetailerSearch } from '../../server/retailerSearch';

export const RETAILER_SEARCH_DEBOUNCE_MS = 300;

export function useRetailerListSearch(onSearchChange: () => void) {
  const [input, setInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const activeRef = useRef('');

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = normalizeRetailerSearch(input)?.text || '';
      if (next !== activeRef.current) {
        activeRef.current = next;
        onSearchChange();
        setActiveSearch(next);
      }
    }, RETAILER_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input]);

  const tooShort = input.trim().length > 0 && !normalizeRetailerSearch(input);
  const clear = () => setInput('');
  return { input, setInput, activeSearch, tooShort, clear };
}

export function RetailerSearchBar(props: {
  input: string;
  onInput: (value: string) => void;
  onClear: () => void;
  activeSearch: string;
  tooShort: boolean;
  /** Matching records (shown while a search is active). */
  total: number;
  loading?: boolean;
  /** Extra text on the right when no search is active (e.g. "Showing 1–20 of 80"). */
  idleInfo?: React.ReactNode;
}) {
  const { t } = useTranslation();
  let info: React.ReactNode = props.idleInfo ?? null;
  if (props.tooShort) info = t('retailerSearch.minChars');
  else if (props.activeSearch && !props.loading) info = t('retailerSearch.resultCount', { count: props.total });

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 w-full">
      <div className="relative w-full sm:flex-1 sm:max-w-md">
        <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          inputMode="search"
          value={props.input}
          onChange={(e) => props.onInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') props.onClear(); }}
          placeholder={t('retailerSearch.placeholder')}
          aria-label={t('retailerSearch.placeholder')}
          maxLength={100}
          className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1557B0]/30 focus:border-[#1557B0] [&::-webkit-search-cancel-button]:hidden"
        />
        {props.input && (
          <button
            type="button"
            onClick={props.onClear}
            aria-label={t('retailerSearch.clear')}
            title={t('retailerSearch.clear')}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1.5 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      <span className="text-xs font-medium text-gray-500 min-h-[1rem] sm:text-right" aria-live="polite">
        {info}
      </span>
    </div>
  );
}

/** "No results for '<text>'" with a clear button. */
export function RetailerSearchEmpty(props: { query: string; onClear: () => void; icon?: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="py-12 px-6 text-center max-w-md mx-auto">
      {props.icon && <div className="mx-auto mb-4 w-fit">{props.icon}</div>}
      <h3 className="text-base sm:text-lg font-bold text-[#0B1F3A] break-words">
        {t('retailerSearch.noResults', { query: props.query })}
      </h3>
      <button
        type="button"
        onClick={props.onClear}
        className="mt-4 px-4 py-2 bg-[#1557B0] text-white text-xs font-bold rounded-xl hover:bg-[#0f4591] cursor-pointer"
      >
        {t('retailerSearch.clear')}
      </button>
    </div>
  );
}

export function RetailerPager(props: { page: number; totalPages: number; onPage: (page: number) => void }) {
  const { t } = useTranslation();
  if (props.totalPages <= 1) return null;
  const btn =
    'inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed';
  return (
    <div className="px-4 py-3.5 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between gap-3">
      <button type="button" className={btn} disabled={props.page <= 1} onClick={() => props.onPage(Math.max(1, props.page - 1))}>
        {t('retailerSearch.prev')}
      </button>
      <span className="text-xs font-semibold text-gray-600">
        {t('retailerSearch.pageOf', { page: props.page, totalPages: props.totalPages })}
      </span>
      <button
        type="button"
        className={btn}
        disabled={props.page >= props.totalPages}
        onClick={() => props.onPage(Math.min(props.totalPages, props.page + 1))}
      >
        {t('retailerSearch.next')}
      </button>
    </div>
  );
}

export function getRetailerBearerToken(): string {
  const direct = localStorage.getItem('retailerToken');
  if (direct) return direct;
  try {
    return JSON.parse(localStorage.getItem('retailer') || '{}')?.token || '';
  } catch {
    return '';
  }
}
