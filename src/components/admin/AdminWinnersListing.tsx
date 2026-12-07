/**
 * Admin Winners page (/admin/winners): all declared winners, filtered / searched / paged on the
 * server (Diamond, draw level, location, shop, prize, date range + search). Full mobile numbers,
 * loan number on every row; the summary and the Excel export follow the filters.
 */
import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck } from 'lucide-react';
import WinnersExplorer from '../winners/WinnersExplorer';

const getAdminToken = (): string =>
  sessionStorage.getItem('admin_token') ||
  localStorage.getItem('admin_token') ||
  localStorage.getItem('token') ||
  localStorage.getItem('adminToken') ||
  '';

export const AdminWinnersListing: React.FC = () => {
  const { t } = useTranslation();
  const getToken = useCallback(() => getAdminToken(), []);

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
      <WinnersExplorer apiBase="/api/admin/winners" getToken={getToken} showZsmFilter adminTable />
    </div>
  );
};

export default AdminWinnersListing;
