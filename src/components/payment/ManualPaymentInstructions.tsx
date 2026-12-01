import React, { useState, useEffect, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Building, Copy, Check, QrCode, AlertCircle, RefreshCw, ShieldCheck } from 'lucide-react';

export interface PlatformPaymentSettings {
  id?: number;
  registration_payment_method?: 'RAZORPAY' | 'MANUAL' | 'BOTH' | 'NONE';
  payment_mode?: 'RAZORPAY' | 'MANUAL' | 'BOTH' | 'NONE';
  beneficiary_name: string;
  bank_name: string;
  account_number: string;
  ifsc_code: string;
  branch_name?: string | null;
  branch?: string | null;
  account_type?: string | null;
  upi_id: string;
  qr_code_string?: string | null;
  qr_code_path?: string | null;
  qr_image_path?: string | null;
  payment_instructions?: string | null;
  manual_payment_instructions?: string | null;
  show_qr_code?: boolean;
  qr_display_enabled?: boolean;
  show_upi_id?: boolean;
  status?: string;
  manual_payment_available?: boolean;
  razorpay_available?: boolean;
  zsm_name?: string | null;
  manager_name?: string | null;
}

interface ManualPaymentInstructionsProps {
  /** Optional pre-fetched settings; if omitted, the component fetches from GET /api/payment-settings/active */
  settings?: PlatformPaymentSettings | null;
  /** Callback fired when settings are successfully loaded or when availability changes */
  onSettingsChange?: (settings: PlatformPaymentSettings | null, isAvailable: boolean) => void;
  /** Display mode: standard card (for public page) vs compact (for modals) */
  compact?: boolean;
  className?: string;
}

export const ManualPaymentInstructions: React.FC<ManualPaymentInstructionsProps> = ({
  settings: propSettings,
  onSettingsChange,
  compact = false,
  className = '',
}) => {
  const [settings, setSettings] = useState<PlatformPaymentSettings | null>(propSettings || null);
  const [loading, setLoading] = useState<boolean>(!propSettings);
  const [error, setError] = useState<string>('');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const fetchActiveSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/payment-settings/active');
      const data = await res.json();
      if (res.ok && data.success && data.settings && (data.settings.status === 'Active' || data.settings.payment_available !== false)) {
        setSettings(data.settings);
        setError('');
        if (onSettingsChange) {
          onSettingsChange(data.settings, true);
        }
      } else {
        const errMsg = data.error || data.message || 'Manual payment is temporarily unavailable. Please select online payment or contact administrator.';
        setError(errMsg);
        setSettings(null);
        if (onSettingsChange) {
          onSettingsChange(null, false);
        }
      }
    } catch (err: any) {
      console.error('Failed to fetch platform payment settings:', err);
      const errMsg = 'Manual payment is temporarily unavailable. Please select online payment or contact administrator.';
      setError(errMsg);
      setSettings(null);
      if (onSettingsChange) {
        onSettingsChange(null, false);
      }
    } finally {
      setLoading(false);
    }
  }, [onSettingsChange]);

  useEffect(() => {
    if (propSettings) {
      setSettings(propSettings);
      setLoading(false);
      setError('');
      if (onSettingsChange) {
        onSettingsChange(propSettings, true);
      }
    } else {
      fetchActiveSettings();
    }
  }, [propSettings, fetchActiveSettings, onSettingsChange]);

  const copyToClipboard = (field: string, text?: string | null) => {
    if (!text) return;
    navigator.clipboard.writeText(text.trim());
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // 1. Loading State
  if (loading) {
    return (
      <div className={`p-6 bg-[#F7F8FA] border border-neutral-200 rounded-xl text-center space-y-3 ${className}`}>
        <div className="w-8 h-8 border-2 border-[#1557B0] border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs font-medium text-neutral-600">Loading payment account and UPI details...</p>
      </div>
    );
  }

  // 2. Error State
  if (error || !settings) {
    return (
      <div className={`p-4 bg-rose-50/80 border border-rose-200 rounded-xl space-y-3 ${className}`}>
        <div className="flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
          <div className="flex-1 text-xs">
            <p className="font-bold text-rose-900">Payment Configuration Unavailable</p>
            <p className="text-rose-700 mt-0.5">
              {error || 'Manual payment is temporarily unavailable. Please select online payment or contact administrator.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchActiveSettings}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-rose-300 rounded-lg text-xs font-semibold text-rose-800 hover:bg-rose-50 transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Loading Details</span>
        </button>
      </div>
    );
  }

  // 3. Dynamic UPI string calculation from API-provided fields
  const qrValue =
    settings.qr_code_string ||
    (settings.upi_id
      ? `upi://pay?pa=${settings.upi_id}&pn=${encodeURIComponent(settings.beneficiary_name || 'Dhanlakshmi Mahaevents')}`
      : '');

  // 4. Determine independent visibility flags (default to true if undefined)
  const showQrCode =
    (settings as any)?.qr_display_enabled !== undefined
      ? Boolean((settings as any).qr_display_enabled)
      : settings.show_qr_code !== false;
  const showUpiId = settings.show_upi_id !== false && (settings as any)?.show_upi_id !== 0;
  const qrImagePath = settings.qr_code_path || settings.qr_image_path || null;
  const branchName = settings.branch_name || settings.branch || 'Main Branch';
  const instructions = settings.payment_instructions || settings.manual_payment_instructions || null;

  return (
    <div className={`bg-white border border-neutral-200/90 rounded-2xl shadow-xs overflow-hidden ${className}`}>
      {/* Header Badge */}
      <div className="bg-[#0B1F3A] text-white px-4 py-3 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#C79A3B]/20 text-[#C79A3B] flex items-center justify-center shrink-0">
            <Building className="w-4 h-4 text-[#C79A3B]" />
          </div>
          <div>
            <h4 className="text-xs font-bold tracking-wide uppercase">
              {settings.zsm_name ? `${settings.zsm_name} Payment Account` : 'Official Platform Payment Account'}
            </h4>
            <p className="text-[11px] text-neutral-300">
              {showUpiId
                ? 'Transfer the registration fee using Bank NEFT/IMPS or UPI'
                : 'Transfer the registration fee using Bank NEFT/IMPS'}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#C79A3B]/20 text-[#C79A3B] border border-[#C79A3B]/40 rounded-full text-[10px] font-semibold tracking-wide">
          <ShieldCheck className="w-3 h-3 text-[#C79A3B]" />
          Verified Account
        </span>
      </div>

      <div className={`p-4 sm:p-6 ${compact ? 'space-y-4' : 'space-y-5'}`}>
        {/* Configured QR Image or Dynamic UPI QR Code (Conditionally rendered based on show_qr_code setting) */}
        {showQrCode && (
          <div className="flex flex-col items-center justify-center text-center">
            {/* Proper white container with border, subtle shadow, and comfortable padding */}
            <div className="p-3.5 sm:p-4 bg-white border-2 border-neutral-200/90 rounded-2xl shadow-xs inline-flex items-center justify-center">
              {qrImagePath ? (
                <img
                  src={qrImagePath}
                  alt="Official Payment QR Code"
                  className={`${compact ? 'w-[180px] h-[180px] sm:w-[220px] sm:h-[220px]' : 'w-[220px] h-[220px] sm:w-[260px] sm:h-[260px] md:w-[290px] md:h-[290px]'} object-contain rounded-xl`}
                />
              ) : qrValue ? (
                <div className={`${compact ? 'w-[180px] h-[180px] sm:w-[220px] sm:h-[220px]' : 'w-[220px] h-[220px] sm:w-[260px] sm:h-[260px] md:w-[290px] md:h-[290px]'} flex items-center justify-center`}>
                  <QRCodeSVG
                    value={qrValue}
                    size={compact ? 220 : 290}
                    level="M"
                    includeMargin={false}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div className={`${compact ? 'w-[180px] h-[180px] sm:w-[220px] sm:h-[220px]' : 'w-[220px] h-[220px] sm:w-[260px] sm:h-[260px] md:w-[290px] md:h-[290px]'} flex items-center justify-center text-neutral-400 bg-neutral-50 rounded-xl`}>
                  <QrCode className="w-16 h-16 stroke-1" />
                </div>
              )}
            </div>

            {/* Scan to Pay via UPI and Supported Payment Labels */}
            <div className="mt-3 space-y-1">
              <p className="text-xs sm:text-sm font-bold text-[#0B1F3A] flex items-center gap-1.5 justify-center">
                <QrCode className="w-4 h-4 text-[#1557B0]" />
                <span>Scan to Pay via UPI</span>
              </p>
              <p className="text-[11px] sm:text-xs text-neutral-500 font-medium">
                GPay • PhonePe • Paytm • BHIM
              </p>
            </div>
          </div>
        )}

        {/* Bank Account Details (Positioned BELOW QR; expands cleanly to full width) */}
        <div className="w-full bg-[#F7F8FA] border border-neutral-200/80 rounded-xl p-3.5 sm:p-4 space-y-2.5">
          {/* Beneficiary Name */}
          <div className="flex items-center justify-between border-b border-neutral-200/80 pb-2 text-xs sm:text-sm gap-2">
            <span className="text-neutral-500 font-medium shrink-0">Beneficiary Name</span>
            <div className="flex items-center gap-1.5 font-bold text-[#0B1F3A] text-right">
              <span>{settings.beneficiary_name}</span>
              <button
                type="button"
                onClick={() => copyToClipboard('beneficiary', settings.beneficiary_name)}
                className="text-[#1557B0] hover:text-[#0B1F3A] p-0.5 rounded transition-colors shrink-0"
                title="Copy Beneficiary Name"
              >
                {copiedField === 'beneficiary' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Bank Name */}
          <div className="flex items-center justify-between border-b border-neutral-200/80 pb-2 text-xs sm:text-sm gap-2">
            <span className="text-neutral-500 font-medium shrink-0">Bank Name</span>
            <span className="font-semibold text-neutral-900 text-right">{settings.bank_name}</span>
          </div>

          {/* Account Number */}
          <div className="flex items-center justify-between border-b border-neutral-200/80 pb-2 text-xs sm:text-sm gap-2">
            <span className="text-neutral-500 font-medium shrink-0">Account Number</span>
            <div className="flex items-center gap-1.5 font-mono font-bold text-[#0B1F3A] text-right">
              <span className="tracking-wider break-all">{settings.account_number}</span>
              <button
                type="button"
                onClick={() => copyToClipboard('account', settings.account_number)}
                className="text-[#1557B0] hover:text-[#0B1F3A] p-0.5 rounded transition-colors shrink-0"
                title="Copy Account Number"
              >
                {copiedField === 'account' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* IFSC Code */}
          <div className="flex items-center justify-between border-b border-neutral-200/80 pb-2 text-xs sm:text-sm gap-2">
            <span className="text-neutral-500 font-medium shrink-0">IFSC Code</span>
            <div className="flex items-center gap-1.5 font-mono font-bold text-[#1557B0] text-right">
              <span className="tracking-wider">{settings.ifsc_code}</span>
              <button
                type="button"
                onClick={() => copyToClipboard('ifsc', settings.ifsc_code)}
                className="text-[#1557B0] hover:text-[#0B1F3A] p-0.5 rounded transition-colors shrink-0"
                title="Copy IFSC Code"
              >
                {copiedField === 'ifsc' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Branch Name */}
          <div className={`flex items-center justify-between text-xs sm:text-sm gap-2 ${showUpiId && settings.upi_id ? 'border-b border-neutral-200/80 pb-2' : 'pt-0.5'}`}>
            <span className="text-neutral-500 font-medium shrink-0">Branch</span>
            <span className="font-medium text-neutral-800 text-right">{branchName}</span>
          </div>

          {/* UPI ID (Conditionally rendered based on show_upi_id setting) */}
          {showUpiId && settings.upi_id && (
            <div className="flex items-center justify-between pt-0.5 text-xs sm:text-sm gap-2">
              <span className="text-neutral-500 font-medium shrink-0">UPI ID</span>
              <div className="flex items-center gap-1.5 font-mono font-bold text-[#C79A3B] text-right">
                <span className="break-all">{settings.upi_id}</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard('upi', settings.upi_id)}
                  className="text-[#1557B0] hover:text-[#0B1F3A] p-0.5 rounded transition-colors shrink-0"
                  title="Copy UPI ID"
                >
                  {copiedField === 'upi' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Configured Payment Instructions */}
        {instructions && (
          <div className="p-3.5 bg-blue-50/70 border border-blue-200/80 rounded-xl space-y-1.5 text-xs text-blue-950">
            <p className="font-bold flex items-center gap-1.5 text-[#1557B0]">
              <ShieldCheck className="w-4 h-4 text-[#1557B0]" />
              <span>Payment Instructions</span>
            </p>
            <p className="text-[12px] text-neutral-800 whitespace-pre-line leading-relaxed">
              {instructions}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

