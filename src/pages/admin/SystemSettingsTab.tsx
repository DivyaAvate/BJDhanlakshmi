import React, { useState } from 'react';
import { useSystemSettings } from '../../context/SystemSettingsContext';
import {
  Info,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ChevronDown,
  ShieldCheck,
  Loader2
} from 'lucide-react';
import { formatISTDateTime } from '../../utils/timezone';

export const SystemSettingsTab: React.FC = () => {
  const {
    settings,
    applyRevenueAdjustment,
    pauseOperations,
    loading,
    updateSettings,
    refreshSettings
  } = useSystemSettings();

  const [savingRevenue, setSavingRevenue] = useState(false);
  const [savingLockdown, setSavingLockdown] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{ isOpen: boolean; targetValue: boolean }>({
    isOpen: false,
    targetValue: false
  });

  const handleToggleRevenue = async () => {
    if (savingRevenue) return;
    setSavingRevenue(true);
    setMessage(null);
    try {
      const nextVal = !applyRevenueAdjustment;
      const res = await updateSettings({ apply_revenue_adjustment: nextVal });
      if (res.success) {
        setMessage({
          type: 'success',
          text: `Revenue display adjustment ${nextVal ? 'enabled (90% displayed)' : 'disabled (original amounts restored)'}.`
        });
      } else {
        setMessage({
          type: 'error',
          text: res.error || 'Failed to update revenue display adjustment.'
        });
      }
    } catch (err: any) {
      setMessage({
        type: 'error',
        text: err.message || 'Error saving revenue setting.'
      });
    } finally {
      setSavingRevenue(false);
    }
  };

  const initiateToggleLockdown = () => {
    if (savingLockdown) return;
    const nextVal = !pauseOperations;
    setConfirmModal({ isOpen: true, targetValue: nextVal });
  };

  const confirmToggleLockdown = async () => {
    const nextVal = confirmModal.targetValue;
    setConfirmModal({ isOpen: false, targetValue: false });
    setSavingLockdown(true);
    setMessage(null);
    try {
      const res = await updateSettings({ pause_operations: nextVal });
      if (res.success) {
        setMessage({
          type: 'success',
          text: nextVal
            ? 'Registration & coupon lockdown activated. Operations are paused.'
            : 'Standard operations restored. Registrations and coupons are active.'
        });
      } else {
        setMessage({
          type: 'error',
          text: res.error || 'Failed to update lockdown setting.'
        });
      }
    } catch (err: any) {
      setMessage({
        type: 'error',
        text: err.message || 'Error saving lockdown setting.'
      });
    } finally {
      setSavingLockdown(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl pb-8">
      {/* ── 1. PAGE HEADING ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-200">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg sm:text-xl font-bold text-[#0B1F3A] tracking-tight">
              System Settings
            </h1>
            {/* Subtle status indicator */}
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                pauseOperations
                  ? 'bg-amber-50 text-amber-700 border-amber-200/80'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  pauseOperations ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
                }`}
              />
              {pauseOperations ? 'Lockdown Active' : 'All Systems Operational'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Manage revenue display and operational controls
          </p>
        </div>

        {/* Top-Right Header Actions: Last saved & Sync button */}
        <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
          {settings.updated_at && (
            <span className="text-[11px] text-gray-400 font-medium hidden md:inline-block">
              Last saved: <span className="text-gray-600 font-mono">{formatISTDateTime(settings.updated_at)}</span>
            </span>
          )}
          <button
            type="button"
            onClick={refreshSettings}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-colors shadow-2xs disabled:opacity-50 cursor-pointer"
            title="Sync current settings from server"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#1557B0]' : 'text-gray-400'}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* ── 2. FEEDBACK ALERT ── */}
      {message && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between transition-all animate-in fade-in duration-150 ${
            message.type === 'success'
              ? 'bg-emerald-50/90 border-emerald-200 text-emerald-800'
              : 'bg-rose-50/90 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {message.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="text-gray-400 hover:text-gray-600 p-1 text-xs cursor-pointer"
            aria-label="Dismiss alert"
          >
            ✕
          </button>
        </div>
      )}

      {/* ── 3. COMPACT SETTINGS LIST ── */}
      <div className="bg-white rounded-xl border border-gray-200/80 shadow-xs divide-y divide-gray-100 overflow-hidden">
        
        {/* Setting 1 — Revenue Display Adjustment */}
        <div className="p-5 sm:p-6 hover:bg-slate-50/30 transition-colors">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-semibold text-gray-900 tracking-tight">
                  Revenue Display Adjustment
                </h3>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                    applyRevenueAdjustment
                      ? 'bg-blue-50 text-[#1557B0] border border-blue-200/70'
                      : 'bg-gray-100 text-gray-500 border border-gray-200/70'
                  }`}
                >
                  {applyRevenueAdjustment ? 'Enabled' : 'Disabled'}
                </span>
                <span
                  className="inline-flex items-center text-gray-400 hover:text-[#1557B0] transition-colors cursor-help p-0.5"
                  title="When enabled, qualifying revenue totals across admin dashboard, reports, and summary cards display 90% of original calculated figures. Underlying ledger records, payment transactions, and invoices remain strictly unaltered."
                  aria-label="10% display adjustment details"
                >
                  <Info className="w-3.5 h-3.5" />
                </span>
              </div>

              <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
                Display eligible revenue metrics at 90% of their original calculated values.
              </p>

              {applyRevenueAdjustment && (
                <p className="text-[11px] text-blue-700/90 font-medium pt-1 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#1557B0]" />
                  Administrative 10% display adjustment is active. Ledger and actual payment records are unaltered.
                </p>
              )}
            </div>

            {/* Accessible Right-Aligned Toggle */}
            <div className="shrink-0 pt-0.5">
              <button
                type="button"
                role="switch"
                aria-checked={applyRevenueAdjustment}
                aria-label="Toggle Revenue Display Adjustment"
                disabled={savingRevenue}
                onClick={handleToggleRevenue}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]/25 focus:ring-offset-1 ${
                  applyRevenueAdjustment ? 'bg-[#0B1F3A]' : 'bg-gray-200 hover:bg-gray-300'
                } ${savingRevenue ? 'opacity-60 cursor-not-allowed' : ''}`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                    applyRevenueAdjustment ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Setting 2 — Registration & Coupon Lockdown */}
        <div className="p-5 sm:p-6 hover:bg-slate-50/30 transition-colors">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-semibold text-gray-900 tracking-tight">
                  Registration & Coupon Lockdown
                </h3>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                    pauseOperations
                      ? 'bg-amber-50 text-amber-700 border border-amber-200/80'
                      : 'bg-gray-100 text-gray-600 border border-gray-200/70'
                  }`}
                >
                  {pauseOperations ? 'Active' : 'Inactive'}
                </span>
              </div>

              <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
                Temporarily block new retailer registrations, coupon issuance, and coupon assignments.
              </p>

              {/* Concise Warning when enabled */}
              {pauseOperations && (
                <div className="pt-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200/80 text-amber-900 text-xs font-medium">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>New registrations and coupon operations are paused.</span>
                  </div>
                </div>
              )}

              {/* Expandable "View affected operations" Disclosure */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setIsDetailsOpen(!isDetailsOpen)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 hover:text-gray-700 transition-colors cursor-pointer"
                >
                  <span>{isDetailsOpen ? 'Hide' : 'View'} affected operations</span>
                  <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${isDetailsOpen ? 'rotate-180' : ''}`} />
                </button>

                {isDetailsOpen && (
                  <div className="mt-2.5 p-3.5 rounded-lg bg-gray-50 border border-gray-200/70 text-[11px] text-gray-600 space-y-2.5 animate-in fade-in duration-150">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <span className="font-semibold text-rose-700 block mb-1">Paused while lockdown is Active:</span>
                        <ul className="list-disc list-inside space-y-0.5 text-gray-500">
                          <li>New retailer self-registrations</li>
                          <li>Admin & Silver manual registrations</li>
                          <li>New coupon batch generation</li>
                          <li>Customer coupon assignments</li>
                        </ul>
                      </div>
                      <div>
                        <span className="font-semibold text-emerald-700 block mb-1">Always available:</span>
                        <ul className="list-disc list-inside space-y-0.5 text-gray-500">
                          <li>Viewing registered shops & coupons</li>
                          <li>Admin dashboards & financial reports</li>
                          <li>Invoices & system receipts viewing</li>
                          <li>Lucky draw configurations & execution</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Accessible Right-Aligned Toggle */}
            <div className="shrink-0 pt-0.5">
              <button
                type="button"
                role="switch"
                aria-checked={pauseOperations}
                aria-label="Toggle Registration and Coupon Lockdown"
                disabled={savingLockdown}
                onClick={initiateToggleLockdown}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]/25 focus:ring-offset-1 ${
                  pauseOperations ? 'bg-amber-600' : 'bg-gray-200 hover:bg-gray-300'
                } ${savingLockdown ? 'opacity-60 cursor-not-allowed' : ''}`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                    pauseOperations ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* ── 4. CONFIRMATION MODAL FOR LOCKDOWN ── */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div
            className="bg-white rounded-2xl border border-gray-200 shadow-xl max-w-md w-full p-5 sm:p-6 space-y-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-modal-title"
          >
            <div className="flex items-start gap-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                confirmModal.targetValue
                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                  : 'bg-blue-50 text-[#1557B0] border border-blue-200'
              }`}>
                {confirmModal.targetValue ? (
                  <AlertCircle className="w-5 h-5 text-amber-600" />
                ) : (
                  <ShieldCheck className="w-5 h-5 text-[#1557B0]" />
                )}
              </div>
              <div className="space-y-1">
                <h3 id="confirm-modal-title" className="text-sm sm:text-base font-bold text-gray-900">
                  {confirmModal.targetValue ? 'Enable Operations Lockdown?' : 'Restore Standard Operations?'}
                </h3>
                <p className="text-xs text-gray-500 leading-relaxed">
                  {confirmModal.targetValue
                    ? 'This will immediately pause new retailer registrations, coupon generation, and customer assignments across all portals. Existing data and reports remain fully accessible.'
                    : 'This will restore standard registrations, payment checkouts, coupon generation, and customer assignments across all portals.'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-100">
              <button
                type="button"
                disabled={savingLockdown}
                onClick={() => setConfirmModal({ isOpen: false, targetValue: false })}
                className="px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingLockdown}
                onClick={confirmToggleLockdown}
                className={`px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  confirmModal.targetValue
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-[#0B1F3A] hover:bg-[#1557B0]'
                }`}
              >
                {savingLockdown && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{confirmModal.targetValue ? 'Enable Lockdown' : 'Restore Operations'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SystemSettingsTab;
