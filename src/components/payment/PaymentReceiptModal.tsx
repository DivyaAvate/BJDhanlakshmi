import React, { useState } from 'react';
import { formatISTDate } from '../../utils/timezone';
import {
  X,
  Printer,
  Download,
  CheckCircle2,
  Store,
  Calendar,
  CreditCard,
  Phone,
  Mail,
  ShieldCheck,
  Loader2,
  AlertCircle
} from 'lucide-react';

export interface PaymentReceiptData {
  id: number;
  shop_name: string;
  owner_name: string;
  contact_no: string;
  email?: string | null;
  location_name?: string | null;
  city?: string | null;
  category?: string | null;
  payment_status?: string | null;
  payment_method?: string | null;
  transaction_id?: string | null;
  amount?: number | string | null;
  total_payable?: number | string | null;
  event_fees?: number | string | null;
  created_at?: string;
}

interface PaymentReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: PaymentReceiptData | null;
}

export const PaymentReceiptModal: React.FC<PaymentReceiptModalProps> = ({
  isOpen,
  onClose,
  data
}) => {
  const [downloading, setDownloading] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  if (!isOpen || !data) return null;

  const receiptNumber = `RCP-DM-${String(data.id).padStart(6, '0')}`;
  
  const paymentDate = formatISTDate(data.created_at || new Date(), {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

  const numericAmount = Number(data.amount || data.total_payable || data.event_fees || 0);
  const formattedAmount = numericAmount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const rawStatus = (data.payment_status || 'Paid').toUpperCase();
  const isPaid = rawStatus === 'PAID' || rawStatus === 'SUCCESS';
  const isRejected = rawStatus === 'REJECTED';
  const displayStatus = rawStatus;

  /**
   * Fetches the authoritative payment receipt PDF from the backend endpoint
   * and triggers a direct browser file download.
   */
  const handleDownloadPdf = async () => {
    try {
      setDownloading(true);
      setDownloadError(null);

      const adminToken =
        sessionStorage.getItem('admin_token') ||
        localStorage.getItem('token') ||
        localStorage.getItem('adminToken') ||
        '';

      const headers: Record<string, string> = {};
      if (adminToken) {
        headers['Authorization'] = `Bearer ${adminToken}`;
      }

      const res = await fetch(`/api/admin/retailers/${data.id}/receipt-pdf`, {
        method: 'GET',
        headers,
      });

      if (!res.ok) {
        let errMessage = 'Unable to download receipt. Please try again.';
        try {
          const errData = await res.json();
          if (errData && errData.message) {
            errMessage = errData.message;
          }
        } catch {
          // Response is not JSON
        }
        throw new Error(errMessage);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Dhanlakshmi-Payment-Receipt-${receiptNumber}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error('Failed to download receipt PDF:', err);
      setDownloadError('Unable to download receipt. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  /**
   * Native print handler for the rendered receipt.
   */
  const handlePrint = () => {
    try {
      setPrinting(true);
      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        window.print();
        return;
      }

      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>Payment Receipt - ${receiptNumber}</title>
            <style>
              @page {
                size: portrait;
                margin: 10mm;
              }
              * { box-sizing: border-box; margin: 0; padding: 0; }
              body {
                display: flex;
                justify-content: center;
                align-items: flex-start;
                min-height: 100vh;
                background: #ffffff;
                padding: 10px;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              }
              .receipt-box {
                width: 100%;
                max-width: 540px;
                border: 1px solid #cbd5e1;
                border-radius: 12px;
                overflow: hidden;
              }
              .header {
                background: #0B1F3A;
                color: #ffffff;
                padding: 16px;
                text-align: center;
                border-bottom: 3px solid #C79A3B;
              }
              .header img {
                width: 44px;
                height: 44px;
                margin: 0 auto 6px;
                display: block;
                border-radius: 50%;
              }
              .header h1 {
                font-size: 16px;
                font-weight: 800;
                text-transform: uppercase;
                margin-bottom: 2px;
              }
              .header p {
                color: #C79A3B;
                font-size: 9px;
                font-weight: 700;
                letter-spacing: 1.5px;
                text-transform: uppercase;
              }
              .meta-bar {
                background: #f8fafc;
                padding: 10px 16px;
                display: flex;
                justify-content: space-between;
                align-items: center;
                border-bottom: 1px solid #e2e8f0;
                font-size: 11px;
              }
              .meta-item { display: flex; flex-direction: column; }
              .meta-label { font-size: 9px; font-weight: 700; color: #64748b; text-transform: uppercase; }
              .meta-val { font-size: 11px; font-weight: 700; color: #0f172a; margin-top: 2px; }
              .status-badge {
                display: inline-block;
                padding: 3px 10px;
                border-radius: 9999px;
                font-size: 10px;
                font-weight: 800;
                text-transform: uppercase;
              }
              .status-paid { background: #dcfce7; color: #15803d; border: 1px solid #86efac; }
              .status-pending { background: #fef3c7; color: #b45309; border: 1px solid #fde68a; }
              .status-rejected { background: #ffe4e6; color: #be123c; border: 1px solid #fecdd3; }
              .content { padding: 16px; }
              .section-title {
                font-size: 10px;
                font-weight: 800;
                color: #0B1F3A;
                text-transform: uppercase;
                letter-spacing: 1px;
                border-bottom: 1px solid #e2e8f0;
                padding-bottom: 4px;
                margin-bottom: 8px;
              }
              .grid-2 {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 8px;
                margin-bottom: 12px;
              }
              .field-box {
                background: #f8fafc;
                border: 1px solid #e2e8f0;
                border-radius: 6px;
                padding: 6px 10px;
              }
              .field-label { font-size: 8px; font-weight: 700; color: #64748b; text-transform: uppercase; }
              .field-val { font-size: 11px; font-weight: 700; color: #1e293b; margin-top: 2px; }
              .col-span-2 { grid-column: span 2; }
              .amount-box {
                background: #f0fdf4;
                border: 1.5px solid #86efac;
                border-radius: 8px;
                padding: 10px 14px;
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-top: 10px;
              }
              .amount-label { font-size: 10px; font-weight: 800; color: #166534; text-transform: uppercase; }
              .amount-sub { font-size: 8px; color: #15803d; }
              .amount-val { font-size: 16px; font-weight: 800; color: #15803d; }
              .footer-note {
                margin-top: 14px;
                padding-top: 8px;
                border-top: 1px dashed #cbd5e1;
                text-align: center;
                font-size: 8px;
                color: #64748b;
                line-height: 1.4;
              }
            </style>
          </head>
          <body onload="setTimeout(function(){ window.print(); window.close(); }, 350);">
            <div class="receipt-box">
              <div class="header">
                <img src="/logo2.png" alt="Logo" />
                <h1>Dhanlakshmi Mahaevents</h1>
                <p>Official Payment Receipt</p>
              </div>
              <div class="meta-bar">
                <div class="meta-item">
                  <span class="meta-label">Receipt Number</span>
                  <span class="meta-val">${receiptNumber}</span>
                </div>
                <div class="meta-item">
                  <span class="meta-label">Payment Date</span>
                  <span class="meta-val">${paymentDate}</span>
                </div>
                <div class="meta-item" style="align-items: flex-end;">
                  <span class="meta-label">Status</span>
                  <span class="status-badge ${isPaid ? 'status-paid' : isRejected ? 'status-rejected' : 'status-pending'}">
                    ${rawStatus}
                  </span>
                </div>
              </div>
              <div class="content">
                <div class="section-title">Retailer Details</div>
                <div class="grid-2">
                  <div class="field-box"><span class="field-label">Shop Name</span><div class="field-val">${data.shop_name || 'N/A'}</div></div>
                  <div class="field-box"><span class="field-label">Owner Name</span><div class="field-val">${data.owner_name || 'N/A'}</div></div>
                  <div class="field-box"><span class="field-label">Retailer ID</span><div class="field-val">#${data.id}</div></div>
                  <div class="field-box"><span class="field-label">Mobile Number</span><div class="field-val">${data.contact_no || 'N/A'}</div></div>
                  ${data.email ? `<div class="field-box col-span-2"><span class="field-label">Email Address</span><div class="field-val">${data.email}</div></div>` : ''}
                  ${data.location_name ? `<div class="field-box col-span-2"><span class="field-label">Territory / Location</span><div class="field-val">${data.location_name} ${data.city ? `(${data.city})` : ''}</div></div>` : ''}
                </div>
                <div class="section-title">Payment Details</div>
                <div class="grid-2">
                  <div class="field-box"><span class="field-label">Transaction ID / UTR</span><div class="field-val">${data.transaction_id || 'N/A'}</div></div>
                  <div class="field-box"><span class="field-label">Payment Method</span><div class="field-val">${data.payment_method || 'Online / UPI'}</div></div>
                </div>
                <div class="amount-box">
                  <div>
                    <div class="amount-label">Amount Paid</div>
                    <div class="amount-sub">Official Dhanlakshmi Mahaevents Registration</div>
                  </div>
                  <div class="amount-val">INR ${formattedAmount}</div>
                </div>
                <div class="footer-note">
                  <p>This is a computer-generated official payment receipt for Dhanlakshmi Mahaevents.</p>
                  <p style="color: #94a3b8; margin-top: 2px;">Generated from authoritative records. No physical signature is required.</p>
                </div>
              </div>
            </div>
          </body>
        </html>
      `);
      printWindow.document.close();
    } catch (err) {
      console.error('Failed to print receipt:', err);
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl max-w-xl w-full h-[90vh] max-h-[90vh] flex flex-col overflow-hidden relative shadow-2xl border border-slate-200">
        {/* Modal Top Bar (Fixed) */}
        <div className="shrink-0 flex justify-between items-center px-5 py-3.5 border-b border-slate-100 bg-slate-50/80">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#0B1F3A] text-[#C79A3B] flex items-center justify-center font-bold">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 leading-tight">Payment Receipt</h3>
              <p className="text-[11px] text-slate-500 hidden sm:block">System-Generated Authoritative Document</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrint}
              disabled={printing || downloading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              title="Print Receipt"
            >
              {printing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Print</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading || printing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1557B0] hover:bg-[#0d47a1] text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              title="Download Receipt PDF"
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{downloading ? 'Downloading...' : 'Download PDF'}</span>
              <span className="sm:hidden">{downloading ? '...' : 'PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer ml-1"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* User-Visible Error Notification */}
        {downloadError && (
          <div className="shrink-0 mx-5 mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between animate-in fade-in duration-150">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{downloadError}</span>
            </div>
            <button
              type="button"
              onClick={() => setDownloadError(null)}
              className="text-rose-400 hover:text-rose-600 cursor-pointer p-1"
              title="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Modal Scrollable Container for Preview (Scrollable Only) */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4 sm:p-6 bg-slate-100/50 flex justify-center">
          {/* 
            THE SINGLE SOURCE OF TRUTH RECEIPT ELEMENT 
          */}
          <div
            id="dhanlakshmi-payment-receipt-print"
            className="receipt-box bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden w-full max-w-[540px] h-fit shrink-0"
          >
            {/* Receipt Header Banner */}
            <div className="header bg-[#0B1F3A] text-white p-5 text-center border-b-4 border-[#C79A3B]">
              <img
                src="/logo2.png"
                alt="Dhanlakshmi Mahaevents"
                crossOrigin="anonymous"
                className="w-13 h-13 mx-auto mb-2 object-contain rounded-full bg-white/10 p-1 shadow-xs"
              />
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white uppercase">
                Dhanlakshmi Mahaevents
              </h1>
              <p className="subtitle text-[#C79A3B] text-xs font-bold tracking-widest uppercase mt-0.5">
                Official Payment Receipt
              </p>
            </div>

            {/* Receipt Meta Bar */}
            <div className="meta-bar bg-slate-50 px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="meta-item">
                <span className="meta-label text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Receipt Number
                </span>
                <span className="meta-val font-mono font-bold text-slate-900 mt-0.5 block">
                  {receiptNumber}
                </span>
              </div>
              <div className="meta-item">
                <span className="meta-label text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Payment Date
                </span>
                <span className="meta-val font-semibold text-slate-900 mt-0.5 flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-slate-400 inline" />
                  {paymentDate}
                </span>
              </div>
              <div className="meta-item items-end">
                <span className="meta-label text-[10px] font-bold text-slate-500 uppercase tracking-wider block text-right">
                  Status
                </span>
                <span className="mt-0.5 block">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                      isPaid
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                        : isRejected
                        ? 'bg-rose-50 text-rose-700 border-rose-300'
                        : 'bg-amber-50 text-amber-700 border-amber-300'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {displayStatus}
                  </span>
                </span>
              </div>
            </div>

            <div className="content p-5 space-y-4">
              {/* Retailer Details Section */}
              <div>
                <h4 className="section-title text-[11px] font-extrabold text-[#0B1F3A] uppercase tracking-wider border-b border-slate-200 pb-1 mb-2.5 flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-[#1557B0]" />
                  <span>Retailer Details</span>
                </h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="field-box bg-slate-50/80 p-2.5 rounded-lg border border-slate-200/80">
                    <span className="field-label block text-[10px] font-semibold text-slate-500 uppercase">
                      Shop Name
                    </span>
                    <span className="field-val block font-bold text-slate-900 mt-0.5 truncate">
                      {data.shop_name}
                    </span>
                  </div>
                  <div className="field-box bg-slate-50/80 p-2.5 rounded-lg border border-slate-200/80">
                    <span className="field-label block text-[10px] font-semibold text-slate-500 uppercase">
                      Owner Name
                    </span>
                    <span className="field-val block font-semibold text-slate-800 mt-0.5 truncate">
                      {data.owner_name}
                    </span>
                  </div>
                  <div className="field-box bg-slate-50/80 p-2.5 rounded-lg border border-slate-200/80">
                    <span className="field-label block text-[10px] font-semibold text-slate-500 uppercase">
                      Retailer ID
                    </span>
                    <span className="field-val block font-mono font-bold text-slate-900 mt-0.5">
                      #{data.id}
                    </span>
                  </div>
                  <div className="field-box bg-slate-50/80 p-2.5 rounded-lg border border-slate-200/80">
                    <span className="field-label block text-[10px] font-semibold text-slate-500 uppercase">
                      Mobile Number
                    </span>
                    <span className="field-val block font-semibold text-slate-800 mt-0.5 flex items-center gap-1">
                      <Phone className="w-3 h-3 text-slate-400 inline" />
                      {data.contact_no}
                    </span>
                  </div>
                  {data.email && data.email.trim() !== '' && (
                    <div className="field-box bg-slate-50/80 p-2.5 rounded-lg border border-slate-200/80 col-span-2">
                      <span className="field-label block text-[10px] font-semibold text-slate-500 uppercase">
                        Email Address
                      </span>
                      <span className="field-val block font-semibold text-slate-800 mt-0.5 flex items-center gap-1">
                        <Mail className="w-3 h-3 text-slate-400 inline" />
                        {data.email}
                      </span>
                    </div>
                  )}
                  {data.location_name && (
                    <div className="field-box bg-slate-50/80 p-2.5 rounded-lg border border-slate-200/80 col-span-2">
                      <span className="field-label block text-[10px] font-semibold text-slate-500 uppercase">
                        Territory / Location
                      </span>
                      <span className="field-val block font-semibold text-slate-800 mt-0.5">
                        {data.location_name} {data.city ? `(${data.city})` : ''}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Details Section */}
              <div>
                <h4 className="section-title text-[11px] font-extrabold text-[#0B1F3A] uppercase tracking-wider border-b border-slate-200 pb-1 mb-2.5 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-[#1557B0]" />
                  <span>Payment Details</span>
                </h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="field-box bg-slate-50/80 p-2.5 rounded-lg border border-slate-200/80">
                    <span className="field-label block text-[10px] font-semibold text-slate-500 uppercase">
                      Transaction ID / UTR
                    </span>
                    <span className="field-val block font-mono font-bold text-slate-900 mt-0.5 truncate">
                      {data.transaction_id && data.transaction_id.trim() !== ''
                        ? data.transaction_id
                        : 'N/A'}
                    </span>
                  </div>
                  <div className="field-box bg-slate-50/80 p-2.5 rounded-lg border border-slate-200/80">
                    <span className="field-label block text-[10px] font-semibold text-slate-500 uppercase">
                      Payment Method
                    </span>
                    <span className="field-val block font-semibold text-slate-800 mt-0.5">
                      {data.payment_method || 'Online / UPI'}
                    </span>
                  </div>
                </div>

                {/* Amount Paid Box */}
                <div className="amount-box bg-emerald-50/80 border border-emerald-300 rounded-xl p-3.5 mt-3 flex items-center justify-between">
                  <div>
                    <span className="amount-label text-[11px] font-extrabold text-emerald-900 uppercase tracking-wide block">
                      Amount Paid
                    </span>
                    <span className="text-[10px] text-emerald-700 font-medium">
                      Official Dhanlakshmi Mahaevents Registration
                    </span>
                  </div>
                  <span className="amount-val text-xl font-extrabold text-emerald-800 font-mono">
                    ₹{formattedAmount}
                  </span>
                </div>
              </div>

              {/* Computer Generated Notice */}
              <div className="footer-note pt-3 border-t border-dashed border-slate-300 text-center text-[10px] text-slate-500 leading-relaxed">
                <p>
                  This is a computer-generated official payment receipt for Dhanlakshmi Mahaevents.
                </p>
                <p className="text-slate-400 mt-0.5">
                  Generated from authoritative records. No physical signature is required.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Action Bottom Bar (Fixed) */}
        <div className="shrink-0 px-5 py-3 border-t border-slate-100 bg-white flex justify-end items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={printing || downloading}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {printing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
            <span>Print Receipt</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading || printing}
            className="px-4 py-2 bg-[#1557B0] hover:bg-[#0d47a1] text-white font-bold text-xs rounded-xl transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
          >
            {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>{downloading ? 'Downloading...' : 'Download Receipt'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default PaymentReceiptModal;
