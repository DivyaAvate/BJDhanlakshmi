import React, { useState, useEffect } from 'react';
import { Modal } from '../ui/Modal';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import Alert from '../ui/Alert';
import {
  Store,
  Phone,
  Mail,
  MapPin,
  FileText,
  Copy,
  Check,
  CheckCircle2,
  XCircle,
  ExternalLink,
  ShieldCheck
} from 'lucide-react';

export interface RetailerReviewItem {
  id: number;
  shop_name: string;
  owner_name: string;
  contact_no: string;
  email?: string | null;
  city?: string | null;
  district?: string | null;
  state?: string | null;
  location_name?: string | null;
  package_name?: string | null;
  event_fees?: number | string | null;
  total_payable?: number | string | null;
  payment_method?: string | null;
  transaction_id?: string | null;
  payment_proof?: string | null;
  created_at?: string;
  bsm_name?: string | null;
  bsm_phone?: string | null;
  payment_status?: string | null;
  status?: string | null;
}

export interface ManualPaymentReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  retailer: RetailerReviewItem | null;
  reviewerRole: 'ADMIN' | 'BSM';
  onApprove?: (retailerId: number) => Promise<{ success: boolean; message?: string; error?: string }>;
  onReject?: (retailerId: number, reason: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  onSuccess?: () => void;
}

export default function ManualPaymentReviewModal({
  isOpen,
  onClose,
  retailer,
  reviewerRole,
  onApprove,
  onReject,
  onSuccess,
}: ManualPaymentReviewModalProps) {
  const [copiedUtr, setCopiedUtr] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [imageLoadError, setImageLoadError] = useState(false);

  useEffect(() => {
    setImageLoadError(false);
  }, [retailer?.id, retailer?.payment_proof, isOpen]);

  if (!retailer) return null;

  const handleCopyUtr = () => {
    if (retailer.transaction_id) {
      navigator.clipboard.writeText(retailer.transaction_id.trim());
      setCopiedUtr(true);
      setTimeout(() => setCopiedUtr(false), 2000);
    }
  };

  const formatProofUrl = (raw?: string | null) => {
    if (!raw) return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
      return trimmed;
    }
    if (trimmed.startsWith('/uploads/')) {
      return trimmed;
    }
    if (trimmed.startsWith('uploads/')) {
      return `/${trimmed}`;
    }
    if (trimmed.startsWith('/payment_proofs/')) {
      return `/uploads${trimmed}`;
    }
    if (trimmed.startsWith('payment_proofs/')) {
      return `/uploads/${trimmed}`;
    }
    if (trimmed.startsWith('/')) {
      return trimmed;
    }
    return `/uploads/payment_proofs/${trimmed}`;
  };

  const isPdfProof = (url?: string | null) => {
    if (!url) return false;
    const clean = url.split('?')[0].toLowerCase();
    return clean.endsWith('.pdf');
  };

  const handleApproveClick = async () => {
    if (reviewerRole !== 'ADMIN' || !onApprove) return;
    if (!confirmApprove) {
      setConfirmApprove(true);
      setShowRejectForm(false);
      setActionError('');
      return;
    }

    setIsSubmitting(true);
    setActionError('');
    setActionSuccess('');

    try {
      const res = await onApprove(retailer.id);
      if (res.success) {
        setActionSuccess(res.message || 'Payment successfully approved! Retailer is now active.');
        setTimeout(() => {
          onSuccess?.();
          onClose();
        }, 1200);
      } else {
        setActionError(res.error || 'Failed to approve payment.');
      }
    } catch (err: any) {
      setActionError(err.message || 'Network error during approval.');
    } finally {
      setIsSubmitting(false);
      setConfirmApprove(false);
    }
  };

  const handleRejectClick = async () => {
    if (reviewerRole !== 'ADMIN' || !onReject) return;
    if (!showRejectForm) {
      setShowRejectForm(true);
      setConfirmApprove(false);
      setActionError('');
      return;
    }

    const cleanReason = rejectionReason.trim();
    if (!cleanReason) {
      setActionError('Please enter a clear reason for rejecting this payment.');
      return;
    }

    setIsSubmitting(true);
    setActionError('');
    setActionSuccess('');

    try {
      const res = await onReject(retailer.id, cleanReason);
      if (res.success) {
        setActionSuccess(res.message || 'Payment has been rejected.');
        setTimeout(() => {
          onSuccess?.();
          onClose();
        }, 1200);
      } else {
        setActionError(res.error || 'Failed to reject payment.');
      }
    } catch (err: any) {
      setActionError(err.message || 'Network error during rejection.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleModalClose = () => {
    if (isSubmitting) return;
    setConfirmApprove(false);
    setShowRejectForm(false);
    setRejectionReason('');
    setActionError('');
    setActionSuccess('');
    onClose();
  };

  const proofUrl = formatProofUrl(retailer.payment_proof);
  const totalPayableFormatted = retailer.total_payable
    ? Number(retailer.total_payable).toLocaleString('en-IN')
    : retailer.event_fees
    ? Number(retailer.event_fees).toLocaleString('en-IN')
    : '—';

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleModalClose}
      size="xl"
      title={
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#0B1F3A]/10 text-[#0B1F3A] flex items-center justify-center font-bold">
            <ShieldCheck className="w-5 h-5 text-[#1557B0]" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#0B1F3A]">Review Manual Payment</h3>
            <p className="text-xs text-neutral-500 font-normal">
              {reviewerRole === 'ADMIN'
                ? 'Verify UTR transaction and payment receipt before approving activation'
                : 'View submitted UTR transaction and payment receipt proof'}
            </p>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {actionError && (
          <Alert type="error" title="Action Failed">
            {actionError}
          </Alert>
        )}

        {actionSuccess && (
          <Alert type="success" title="Success">
            {actionSuccess}
          </Alert>
        )}

        {/* ── Retailer Summary Grid ── */}
        <div className="bg-[#F7F8FA] border border-neutral-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-2">
              <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wide">Shop Profile</span>
              <Badge variant="warning" size="sm">
                {retailer.payment_status || 'Pending'}
              </Badge>
            </div>

            <div className="flex items-start gap-2 text-xs">
              <Store className="w-4 h-4 text-[#1557B0] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-neutral-900">{retailer.shop_name}</span>
                <span className="text-neutral-500 block">Owner: {retailer.owner_name}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-neutral-700">
              <Phone className="w-4 h-4 text-neutral-400 shrink-0" />
              <span className="font-mono font-semibold">{retailer.contact_no}</span>
            </div>

            {retailer.email && (
              <div className="flex items-center gap-2 text-xs text-neutral-700">
                <Mail className="w-4 h-4 text-neutral-400 shrink-0" />
                <span>{retailer.email}</span>
              </div>
            )}

            <div className="flex items-center gap-2 text-xs text-neutral-600">
              <MapPin className="w-4 h-4 text-neutral-400 shrink-0" />
              <span>
                {retailer.location_name || retailer.city || retailer.district || 'Location Unassigned'}
                {retailer.state ? `, ${retailer.state}` : ''}
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-2">
              <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wide">Payment Details</span>
              <Badge variant="default" size="sm" className="bg-[#C79A3B]/15 text-[#8F6A1A] border-[#C79A3B]/30">
                Manual Transfer
              </Badge>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-neutral-500">Package:</span>
              <span className="font-semibold text-neutral-900">{retailer.package_name || 'Standard Package'}</span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-neutral-500">Total Payable:</span>
              <span className="font-bold text-sm text-[#0B1F3A]">₹{totalPayableFormatted}</span>
            </div>

            {reviewerRole === 'ADMIN' && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-neutral-500">Assigned Silver:</span>
                <span className="font-medium text-neutral-800">
                  {retailer.bsm_name || 'Unassigned'}
                  {retailer.bsm_phone && ` (${retailer.bsm_phone})`}
                </span>
              </div>
            )}

            {retailer.created_at && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-neutral-500">Submitted On:</span>
                <span className="text-neutral-700">
                  {new Date(retailer.created_at).toLocaleString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </span>
              </div>
            )}

            {/* UTR / Transaction ID */}
            <div className="mt-2 pt-2 border-t border-dashed border-neutral-200">
              <span className="text-[11px] font-medium text-neutral-500 block mb-1">Transaction UTR Number</span>
              <div className="flex items-center justify-between bg-white border border-neutral-300 rounded-lg px-2.5 py-1.5 font-mono text-xs text-neutral-900 min-w-0">
                <span className="font-bold tracking-wide break-all min-w-0">{retailer.transaction_id || 'Not Provided'}</span>
                {retailer.transaction_id && (
                  <button
                    type="button"
                    onClick={handleCopyUtr}
                    className="text-[#1557B0] hover:text-[#0B1F3A] inline-flex items-center gap-1 text-[11px] ml-2 whitespace-nowrap shrink-0 cursor-pointer"
                    title="Copy UTR"
                  >
                    {copiedUtr ? <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
                    <span>{copiedUtr ? 'Copied' : 'Copy'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── Payment Proof Preview ── */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-[#0B1F3A] uppercase tracking-wide flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-[#1557B0]" />
              <span>Payment Proof Receipt</span>
            </label>
            {proofUrl && (
              <a
                href={proofUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-[#1557B0] hover:underline flex items-center gap-1 font-semibold"
              >
                <span>Open full document</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          <div className="border border-neutral-200 rounded-xl bg-white p-2.5 sm:p-3 overflow-hidden">
            {!proofUrl ? (
              <div className="py-8 text-center text-xs text-neutral-400">No payment proof uploaded.</div>
            ) : isPdfProof(proofUrl) ? (
              <div className="flex flex-col items-center justify-center py-8 px-4 bg-[#F7F8FA] rounded-lg border border-dashed border-neutral-300 text-center">
                <FileText className="w-12 h-12 text-rose-500 mb-2" />
                <span className="text-xs font-semibold text-neutral-800">PDF Payment Document</span>
                <span className="text-[11px] text-neutral-500 mb-3">Receipt uploaded in PDF format</span>
                <a
                  href={proofUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#0B1F3A] text-white rounded-lg text-xs font-semibold hover:bg-[#1557B0] transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>View PDF in New Tab</span>
                </a>
              </div>
            ) : imageLoadError ? (
              <div className="flex flex-col items-center justify-center py-6 px-4 bg-amber-50/60 rounded-lg border border-dashed border-amber-300 text-center space-y-2">
                <FileText className="w-10 h-10 text-amber-600 mb-1" />
                <span className="text-xs font-semibold text-neutral-800">Payment Proof Preview Unavailable</span>
                <span className="text-[11px] text-neutral-500 break-all max-w-xs">
                  {retailer.payment_proof || 'Proof document file'}
                </span>
                {proofUrl && (
                  <a
                    href={proofUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B1F3A] hover:bg-[#1557B0] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open in New Tab</span>
                  </a>
                )}
              </div>
            ) : (
              <div className="relative group flex justify-center bg-neutral-900/5 rounded-lg overflow-hidden max-h-[380px]">
                <img
                  src={proofUrl}
                  alt="Manual Payment Proof"
                  onError={() => setImageLoadError(true)}
                  className="max-h-[380px] w-auto max-w-full object-contain rounded-lg shadow-xs"
                />
                <a
                  href={proofUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute bottom-3 right-3 bg-black/75 hover:bg-black text-white text-xs px-2.5 py-1 rounded-md flex items-center gap-1.5 shadow-md backdrop-blur-xs transition-opacity"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Expand Image</span>
                </a>
              </div>
            )}
          </div>
        </div>

        {/* ── Confirmation Alerts for Approve / Reject (ADMIN ONLY) ── */}
        {reviewerRole === 'ADMIN' && confirmApprove && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs font-bold text-emerald-900">Confirm Payment Approval</h4>
                <p className="text-xs text-emerald-700 leading-relaxed">
                  Approving this payment will activate the retailer account, mark the registration invoice as Paid, and generate package lucky draw coupons.
                </p>
              </div>
            </div>
          </div>
        )}

        {reviewerRole === 'ADMIN' && showRejectForm && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl space-y-2">
            <div className="flex items-start gap-2">
              <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <h4 className="text-xs font-bold text-rose-900">Specify Reason for Rejection</h4>
                <p className="text-xs text-rose-700 leading-relaxed mb-2">
                  This reason will be visible to the retailer upon login so they can correct their payment details.
                </p>
                <textarea
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. UTR number not found in platform bank statement, or payment proof is unreadable..."
                  rows={2}
                  className="w-full text-xs p-2.5 border border-rose-300 rounded-lg bg-white focus:ring-2 focus:ring-rose-500 focus:outline-hidden"
                />
              </div>
            </div>
          </div>
        )}

        {/* ── Modal Footer Controls ── */}
        <div className="sticky bottom-0 bg-white pt-3 pb-1 border-t border-neutral-100 z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 w-full">
          {reviewerRole === 'ADMIN' ? (
            <>
              {/* Action Buttons: Stacked on mobile in order (Reject -> Approve), side-by-side on desktop */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto sm:justify-end order-1 sm:order-2">
                {!confirmApprove && (
                  <Button
                    type="button"
                    variant="danger"
                    onClick={handleRejectClick}
                    disabled={isSubmitting}
                    className="w-full sm:w-auto text-xs h-10 font-semibold px-4"
                  >
                    {showRejectForm ? (isSubmitting ? 'Rejecting...' : 'Confirm Rejection') : 'Reject Payment'}
                  </Button>
                )}

                {!showRejectForm && (
                  <Button
                    type="button"
                    variant="primary"
                    onClick={handleApproveClick}
                    disabled={isSubmitting}
                    className="w-full sm:w-auto text-xs h-10 font-semibold px-4 bg-[#1557B0] hover:bg-[#0B1F3A]"
                  >
                    {confirmApprove
                      ? isSubmitting
                        ? 'Activating & Generating Coupons...'
                        : 'Yes, Approve & Activate'
                      : 'Approve Payment'}
                  </Button>
                )}
              </div>

              {/* Cancel Button: 3rd on mobile (below Reject and Approve), on the left on desktop */}
              <div className="w-full sm:w-auto order-2 sm:order-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleModalClose}
                  disabled={isSubmitting}
                  className="w-full sm:w-auto text-xs h-10 font-semibold px-4"
                >
                  Cancel
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 px-3 py-2 rounded-lg border border-amber-200 w-full sm:w-auto order-1 sm:order-2">
                <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
                <span>View-only mode: Payment approval is restricted to Super Admin.</span>
              </div>
              <div className="w-full sm:w-auto order-2 sm:order-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleModalClose}
                  disabled={isSubmitting}
                  className="w-full sm:w-auto text-xs h-10 font-semibold px-4"
                >
                  Close
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
