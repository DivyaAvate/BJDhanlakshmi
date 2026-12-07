/**
 * Admin Winners page (/admin/winners): all declared winners, filtered / searched / paged on the
 * server (Diamond, draw level, location, shop, prize, date range + search). Full mobile numbers,
 * loan number on every row; the summary and the Excel export follow the filters.
 */
import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { List, MapPin, ShieldCheck } from 'lucide-react';
import WinnersExplorer from '../winners/WinnersExplorer';
import WinnersByLocation from '../winners/WinnersByLocation';

const getAdminToken = (): string =>
  sessionStorage.getItem('admin_token') ||
  localStorage.getItem('admin_token') ||
  localStorage.getItem('token') ||
  localStorage.getItem('adminToken') ||
  '';

export const AdminWinnersListing: React.FC = () => {
  const { t } = useTranslation();
  const getToken = useCallback(() => getAdminToken(), []);
  const [tab, setTab] = useState<'all' | 'location'>('all');
  const tabs = [
    { id: 'all' as const, label: t('winnersExplorer.tabAll'), Icon: List },
    { id: 'location' as const, label: t('winnersExplorer.tabLocation'), Icon: MapPin },
  ];

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0B1F3A] via-[#102a4e] to-[#0B1F3A] text-white p-6 sm:p-8 shadow-xl border border-[#C79A3B]/30">
        <div className="absolute top-0 right-0 w-80 h-80 bg-radial from-[#C79A3B]/10 to-transparent pointer-events-none -mr-20 -mt-20 blur-2xl" />
        <div className="relative z-10 space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C79A3B]/20 border border-[#C79A3B]/40 text-[#fef08a] text-xs font-bold tracking-wider uppercase">
            <ShieldCheck className="w-3.5 h-3.5 text-[#C79A3B]" />
            {t('winnersExplorer.adminBadge')}
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight">{t('winnersExplorer.adminTitle')}</h1>
          <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">{t('winnersExplorer.subtitleAdmin')}</p>
        </div>
      </div>
      <div className="inline-flex p-1 rounded-xl bg-white border border-gray-200 shadow-xs" role="tablist" aria-label={t('winnersExplorer.adminTitle')}>
        {tabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            data-testid={`winners-tab-${id}`}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold cursor-pointer transition-colors ${tab === id ? 'bg-[#1557B0] text-white shadow-xs' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>
      {tab === 'all'
        ? <WinnersExplorer apiBase="/api/admin/winners" getToken={getToken} showZsmFilter adminTable />
        : <WinnersByLocation getToken={getToken} />}
    </div>
  );
};

export default AdminWinnersListing;
