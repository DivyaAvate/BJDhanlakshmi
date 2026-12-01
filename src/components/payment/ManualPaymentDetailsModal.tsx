import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Building,
  CreditCard,
  QrCode,
  Copy,
  Check,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  ArrowRight
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

export interface ManualPaymentDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Optional pre-fetched settings; if omitted or missing, fetched dynamically from /api/payment-settings/active */
  settings?: any;
}

export const ManualPaymentDetailsModal: React.FC<ManualPaymentDetailsModalProps> = ({
  isOpen,
  onClose,
  settings: propSettings,
}) => {
  const [settings, setSettings] = useState<any>(propSettings || null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const fetchActiveSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/payment-settings/active');
      const contentType = res.headers.get('content-type') || '';
      
      if (!contentType.includes('application/json')) {
        throw new Error('Non-JSON response received');
      }

      const data = await res.json();
      if (res.ok && data.success && data.settings) {
        setSettings(data.settings);
      } else if (res.ok && data.beneficiary_name) {
        setSettings(data);
      } else {
        throw new Error(data.error || 'Failed to retrieve active settings');
      }
    } catch (err: any) {
      console.error('Failed to load manual payment details:', err);
      setError('Unable to load payment details. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      if (propSettings && propSettings.beneficiary_name && propSettings.account_number) {
        setSettings(propSettings);
        setError(null);
      } else {
        fetchActiveSettings();
      }
    }
  }, [isOpen, propSettings, fetchActiveSettings]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const copyToClipboard = (field: string, text?: string | null) => {
    if (!text) return;
    try {
      navigator.clipboard.writeText(text.trim());
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch (e) {
      console.warn('Clipboard write failed:', e);
    }
  };

  const beneficiary = settings?.beneficiary_name || '';
  const bankName = settings?.bank_name || '';
  const branch = settings?.branch_name || settings?.branch || '';
  const accountNumber = settings?.account_number || '';
  const ifscCode = settings?.ifsc_code || '';
  const upiId = settings?.upi_id || '';
  const qrImagePath = settings?.qr_code_path || settings?.qr_image_path || settings?.qr_code_url || null;
  const instructions = settings?.payment_instructions || settings?.manual_payment_instructions || null;
  const qrCodeString =
    settings?.qr_code_string ||
    settings?.upi_uri ||
    (upiId ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(beneficiary || 'DHANLAKSHMI')}` : '');

  const showQrCode = settings?.qr_display_enabled !== undefined
    ? Boolean(settings.qr_display_enabled)
    : (settings?.show_qr_code !== false);
  const showUpiId = settings?.show_upi_id !== false && settings?.show_upi_id !== 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-payment-title"
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-[#0B1F3A]/75 backdrop-blur-xs overflow-y-auto animate-fade-in"
    >
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#DDE2E8] overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="bg-[#0B1F3A] text-white px-5 py-4 flex items-center justify-between border-b border-[#162B4D] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1557B0]/40 border border-[#1557B0]/80 flex items-center justify-center text-[#C79A3B] shrink-0 shadow-inner">
              <Building className="w-5 h-5" />
            </div>
            <div>
              <h3 id="manual-payment-title" className="text-base font-bold text-white tracking-tight leading-snug">
                Manual Payment Details
              </h3>
              <p className="text-[11px] text-neutral-300 line-clamp-1">
                Complete the payment using the details below, then return to registration.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 bg-[#F7F8FA]">
          {loading ? (
            <div className="py-16 text-center space-y-3 bg-white rounded-xl border border-gray-200">
              <div className="w-8 h-8 border-3 border-[#1557B0] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-semibold text-gray-600">
                Loading official platform payment details...
              </p>
            </div>
          ) : error ? (
            <div className="p-5 bg-rose-50 border border-rose-200 rounded-xl space-y-3 text-center">
              <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
              <p className="text-xs font-semibold text-rose-800">{error}</p>
              <button
                type="button"
                onClick={fetchActiveSettings}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          ) : (
            <>
              {/* Scan QR Card (Only rendered when show_qr_code is true) */}
              {showQrCode && (
                <div className="p-4 sm:p-5 bg-white rounded-xl border border-[#DDE2E8] shadow-xs text-center space-y-3">
                  <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#0B1F3A] uppercase tracking-wider">
                    <QrCode className="w-4 h-4 text-[#1557B0]" />
                    <span>Scan QR to Pay</span>
                  </div>
                  <p className="text-[11px] text-neutral-500 max-w-xs mx-auto">
                    Scan via any UPI App (Google Pay, PhonePe, Paytm, BHIM, or Mobile Banking)
                  </p>

                  <div className="inline-block p-3 bg-white rounded-2xl border-2 border-[#1557B0]/30 shadow-md">
                    {qrImagePath ? (
                      <img
                        src={qrImagePath}
                        alt="Official Platform Merchant QR"
                        className="w-48 h-48 sm:w-52 sm:h-52 object-contain mx-auto rounded-lg"
                      />
                    ) : qrCodeString ? (
                      <QRCodeSVG
                        value={qrCodeString}
                        size={200}
                        level="M"
                        includeMargin={false}
                        className="w-48 h-48 sm:w-52 sm:h-52 mx-auto"
                      />
                    ) : (
                      <div className="w-48 h-48 flex items-center justify-center bg-gray-50 rounded-lg text-gray-400">
                        <QrCode className="w-12 h-12 stroke-1" />
                      </div>
                    )}
                  </div>

                  {showUpiId && upiId && (
                    <div className="pt-2 flex items-center justify-center gap-2">
                      <span className="text-xs font-semibold text-neutral-600">UPI ID:</span>
                      <span className="text-xs font-mono font-bold text-[#0B1F3A] bg-neutral-100 px-2.5 py-1 rounded-md border border-neutral-200">
                        {upiId}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard('upi', upiId)}
                        title="Copy UPI ID"
                        className="p-1 text-[#1557B0] hover:text-[#0B1F3A] hover:bg-neutral-100 rounded cursor-pointer transition-colors"
                      >
                        {copiedField === 'upi' ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Bank Transfer Details Table */}
              <div className="bg-white rounded-xl border border-[#DDE2E8] shadow-xs overflow-hidden">
                <div className="px-4 py-3 bg-[#F0F4F8] border-b border-[#DDE2E8] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#1557B0]" />
                    <h4 className="text-xs font-bold text-[#0B1F3A] uppercase tracking-wider">
                      {showUpiId ? 'Bank / UPI Details' : 'Bank Account Details'}
                    </h4>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    Verified Account
                  </span>
                </div>

                <div className="divide-y divide-[#EEF1F4] text-xs">
                  {/* Beneficiary Name */}
                  {beneficiary && (
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-neutral-500 font-medium">Beneficiary Name</span>
                      <div className="flex items-center gap-2 text-right">
                        <span className="font-bold text-[#0B1F3A]">{beneficiary}</span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard('bene', beneficiary)}
                          className="text-neutral-400 hover:text-[#1557B0] p-1 rounded cursor-pointer transition-colors"
                          title="Copy Beneficiary Name"
                        >
                          {copiedField === 'bene' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Bank Name */}
                  {bankName && (
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-neutral-500 font-medium">Bank Name</span>
                      <span className="font-bold text-[#0B1F3A] text-right">{bankName}</span>
                    </div>
                  )}

                  {/* Branch (Only if present) */}
                  {branch && (
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-neutral-500 font-medium">Branch</span>
                      <span className="font-semibold text-neutral-800 text-right">{branch}</span>
                    </div>
                  )}

                  {/* Account Number */}
                  {accountNumber && (
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3 bg-neutral-50/50">
                      <span className="text-neutral-500 font-medium">Account Number</span>
                      <div className="flex items-center gap-2 text-right">
                        <span className="font-mono font-bold text-sm text-[#1557B0] tracking-wider">
                          {accountNumber}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard('acc', accountNumber)}
                          className="text-neutral-400 hover:text-[#1557B0] p-1 rounded cursor-pointer transition-colors"
                          title="Copy Account Number"
                        >
                          {copiedField === 'acc' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* IFSC Code */}
                  {ifscCode && (
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3 bg-neutral-50/50">
                      <span className="text-neutral-500 font-medium">IFSC Code</span>
                      <div className="flex items-center gap-2 text-right">
                        <span className="font-mono font-bold text-sm text-[#0B1F3A] tracking-wider uppercase">
                          {ifscCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard('ifsc', ifscCode)}
                          className="text-neutral-400 hover:text-[#1557B0] p-1 rounded cursor-pointer transition-colors"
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
                  )}

                  {/* UPI ID (Only rendered when show_upi_id is true) */}
                  {showUpiId && upiId && (
                    <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-neutral-500 font-medium">UPI ID</span>
                      <div className="flex items-center gap-2 text-right">
                        <span className="font-mono font-bold text-xs text-[#C79A3B]">{upiId}</span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard('upi-row', upiId)}
                          className="text-neutral-400 hover:text-[#1557B0] p-1 rounded cursor-pointer transition-colors"
                          title="Copy UPI ID"
                        >
                          {copiedField === 'upi-row' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Configured Instructions from ZSM/Platform */}
              {instructions && (
                <div className="p-3.5 bg-amber-50/80 border border-amber-200/90 rounded-xl space-y-1 text-xs text-amber-950">
                  <p className="font-bold flex items-center gap-1.5 text-amber-800">
                    <ShieldCheck className="w-4 h-4 text-amber-700" />
                    <span>Manager Payment Instructions</span>
                  </p>
                  <p className="text-[12px] text-amber-900 whitespace-pre-line leading-relaxed">
                    {instructions}
                  </p>
                </div>
              )}

              {/* Payment Steps Instructions */}
              <div className="p-3.5 bg-blue-50/60 border border-blue-200/70 rounded-xl space-y-1.5 text-xs text-blue-950">
                <p className="font-bold flex items-center gap-1.5 text-[#1557B0]">
                  <ShieldCheck className="w-4 h-4 text-[#1557B0]" />
                  <span>Important Instructions</span>
                </p>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-neutral-700 pl-0.5">
                  <li>Transfer the exact package amount via UPI or Bank Transfer (IMPS/NEFT).</li>
                  <li>Copy or save the 12-digit <strong>UTR / Transaction Reference Number</strong>.</li>
                  <li>Take a screenshot or save the payment receipt for proof upload.</li>
                  <li>Click <strong>&quot;OK, Continue Registration&quot;</strong> below to return and complete your submission.</li>
                </ol>
              </div>
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-4 bg-white border-t border-[#DDE2E8] flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            id="ok-continue-registration-btn"
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2.5 bg-[#0B1F3A] hover:bg-[#1557B0] text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <span>OK, Continue Registration</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ManualPaymentDetailsModal;
