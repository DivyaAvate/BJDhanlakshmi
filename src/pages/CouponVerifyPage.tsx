import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { ShieldCheck, Ticket, Store, User, Calendar, MapPin, AlertCircle, ArrowLeft, CheckCircle2, Download, Printer } from 'lucide-react';
import { toPng } from 'html-to-image';
import OfficialCouponCard from '../components/coupon/OfficialCouponCard';
import { generateCouponPdf } from '../utils/couponPdfGenerator';
import { formatISTDate } from '../utils/timezone';

interface VerifiedCoupon {
  id: string;
  serial_no: string;
  status: string;
  is_winner: boolean;
  expiry: string | null;
  created_at: string;
  location_id: number | null;
  location_name: string | null;
  retailer_id: number;
  shop_name: string;
  owner_name: string;
  shop_city: string | null;
  customer_name: string | null;
  customer_mobile: string | null;
  loan_number: string | null;
  sale_amount: string | null;
  assigned_at: string | null;
  draw_date?: string | null;
}

export default function CouponVerifyPage() {
  const [searchParams] = useSearchParams();
  const idOrCode = searchParams.get('id') || searchParams.get('code') || searchParams.get('serial_no') || '';

  const [loading, setLoading] = useState(true);
  const [coupon, setCoupon] = useState<VerifiedCoupon | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [drawDate, setDrawDate] = useState<string>('');

  const handleDownload = async () => {
    if (!coupon) {
      window.print();
      return;
    }
    try {
      setDownloading(true);
      await generateCouponPdf({
        couponNumber: coupon.serial_no || coupon.id,
        shopName: coupon.shop_name,
        shopOwner: coupon.owner_name,
        territory: coupon.location_name,
        loanNumber: coupon.loan_number,
        eventDate: coupon.draw_date || drawDate,
        mobile: coupon.customer_mobile,
        customerName: coupon.customer_name,
        amount: coupon.sale_amount,
        issuedDate: coupon.assigned_at,
        elementId: 'printable-coupon',
      });
    } catch (err) {
      console.error('Error generating coupon PDF:', err);
      window.print();
    } finally {
      setDownloading(false);
    }
  };

  useEffect(() => {
    if (!idOrCode) {
      setLoading(false);
      setError('No coupon identifier provided in the verification URL.');
      return;
    }

    const verifyCoupon = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch(`/api/coupons/verify?id=${encodeURIComponent(idOrCode)}`);
        const data = await res.json();

        if (res.ok && data.success && data.coupon) {
          setCoupon(data.coupon);
          if (data.coupon.draw_date || data.draw_date) {
            setDrawDate(data.coupon.draw_date || data.draw_date);
          }
        } else {
          setError(data.error || 'Invalid or non-existent coupon.');
        }
      } catch (err: any) {
        console.error('Verification error:', err);
        setError('Network error while verifying coupon. Please check your connection.');
      } finally {
        setLoading(false);
      }
    };

    verifyCoupon();

    // Fallback: fetch active draw date from draw-settings if not already set
    fetch('/api/draw-settings')
      .then(res => res.json())
      .then(data => {
        if (data?.draw_date) {
          setDrawDate(prev => prev || data.draw_date);
        }
      })
      .catch(err => console.error('Failed to fetch draw settings:', err));
  }, [idOrCode]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-amber-50/20 py-12 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto">
        {/* Top Branding Header */}
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-2 mb-3">
            <span className="text-2xl font-black tracking-tight text-[#0B1F3A]">
              BJ DHANLAKSHMI
            </span>
            <span className="text-xs uppercase font-bold tracking-widest px-2 py-0.5 rounded bg-amber-100 text-amber-800">
              EVENTS
            </span>
          </Link>
          <p className="text-sm font-medium text-slate-500">
            Official Public Coupon Verification Portal
          </p>
        </div>

        {/* Verification Card */}
        <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
          {loading ? (
            <div className="py-20 text-center space-y-3">
              <div className="w-12 h-12 border-4 border-[#1557B0] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm font-semibold text-slate-600">Verifying coupon authenticity...</p>
            </div>
          ) : error || !coupon ? (
            <div className="p-8 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                <AlertCircle className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900">Verification Failed</h3>
                <p className="text-sm text-slate-500 mt-1">{error || 'Unable to locate coupon records.'}</p>
              </div>
              <div className="pt-4">
                <Link
                  to="/"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-sm font-semibold transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" /> Return to Home
                </Link>
              </div>
            </div>
          ) : (
            <div>
              {/* Authenticity Banner */}
              <div className="bg-emerald-600 px-6 py-4 text-white flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-6 h-6 text-white" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base leading-tight">Authentic Coupon Verified</h3>
                    <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                  </div>
                  <p className="text-xs text-emerald-100 mt-0.5">
                    Officially issued by BJ Dhanlakshmi Maha Events
                  </p>
                </div>
              </div>

              {/* Official Approved Coupon Display */}
              <div className="p-4 sm:p-6 bg-slate-900/5 border-b border-slate-200/80 flex flex-col items-center">
                <OfficialCouponCard
                  id="printable-coupon"
                  shopName={coupon.shop_name}
                  ownerName={coupon.owner_name}
                  locationName={coupon.location_name}
                  eventDate={coupon.draw_date || drawDate}
                  loanNumber={coupon.loan_number}
                  couponNumber={coupon.serial_no || coupon.id}
                  mobile={coupon.customer_mobile}
                  customerName={coupon.customer_name}
                  amount={coupon.sale_amount}
                  issuedDate={coupon.assigned_at}
                />
              </div>

              {/* Coupon Details Section */}
              <div className="p-6 space-y-5">
                {/* Serial & Territory Header */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Coupon Serial No</span>
                    <p className="text-2xl font-mono font-black text-slate-900 tracking-wider">
                      {coupon.serial_no}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">ID: {coupon.id}</p>
                  </div>

                  <div className="sm:text-right">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">Status</span>
                    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold ${
                      coupon.status === 'Assigned'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}>
                      {coupon.status}
                    </span>
                  </div>
                </div>

                {/* Territory Location Highlight (Prompt Requirement) */}
                <div className="bg-gradient-to-r from-blue-50 to-indigo-50/50 p-4 rounded-xl border border-blue-100 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#1557B0] text-white flex items-center justify-center shrink-0 shadow-sm">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                        Territory Location
                      </span>
                      <p className="text-base font-bold text-[#0B1F3A]">
                        {coupon.location_name ? coupon.location_name : '—'}
                      </p>
                    </div>
                  </div>
                  {coupon.location_name && (
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-white border border-blue-200 text-[#1557B0] shadow-xs">
                      Official Territory
                    </span>
                  )}
                </div>

                {/* Shop Information */}
                <div className="border-t border-slate-100 pt-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                    <Store className="w-4 h-4 text-[#1557B0]" />
                    <span>Issuing Retailer / Shop</span>
                  </div>
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100 flex justify-between items-center">
                    <div>
                      <p className="font-bold text-slate-900 text-sm">{coupon.shop_name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">Proprietor: {coupon.owner_name || '—'}</p>
                    </div>
                    {coupon.shop_city && (
                      <span className="text-xs text-slate-600 font-medium bg-white px-2 py-1 rounded border border-slate-200">
                        {coupon.shop_city}
                      </span>
                    )}
                  </div>
                </div>

                {/* Customer Information (if assigned) */}
                {coupon.customer_name && (
                  <div className="border-t border-slate-100 pt-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                      <User className="w-4 h-4 text-emerald-600" />
                      <span>Registered Customer</span>
                    </div>
                    <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100 flex justify-between items-center">
                      <div>
                        <p className="font-bold text-slate-900 text-sm">{coupon.customer_name}</p>
                        {coupon.customer_mobile && (
                          <p className="font-mono text-xs text-slate-500 mt-0.5">
                            {coupon.customer_mobile.replace(/(\d{3})\d{4}(\d{3})/, '$1****$2')}
                          </p>
                        )}
                        <p className="text-xs text-slate-600 mt-1 font-medium">
                          Loan Number: <span className="font-mono text-slate-800 font-bold">{coupon.loan_number || '—'}</span>
                        </p>
                      </div>
                      {coupon.sale_amount && (
                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 uppercase font-bold block">Purchase</span>
                          <span className="font-bold text-emerald-600 text-sm">₹{coupon.sale_amount}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Date & Validity */}
                <div className="border-t border-slate-100 pt-4 flex items-center justify-between text-xs text-slate-500">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-slate-400" />
                    <span>
                      {coupon.assigned_at
                        ? `Issued: ${formatISTDate(coupon.assigned_at)}`
                        : `Generated: ${formatISTDate(coupon.created_at)}`}
                    </span>
                  </div>
                  {coupon.expiry && (
                    <span>
                      Valid until: {formatISTDate(coupon.expiry)}
                    </span>
                  )}
                </div>
              </div>

              {/* Card Footer */}
              <div className="bg-slate-50 px-6 py-4 border-t border-slate-100 flex flex-col sm:flex-row gap-3 justify-between items-center text-xs text-slate-500">
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleDownload}
                    disabled={downloading}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1557B0] hover:bg-[#0F4591] active:bg-[#0D3B7C] text-white text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{downloading ? 'Generating PDF...' : 'Download Coupon PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold transition shadow-xs cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print</span>
                  </button>
                </div>
                <div className="flex items-center gap-4">
                  <span>BJ Dhanlakshmi Events</span>
                  <Link to="/" className="text-[#1557B0] font-semibold hover:underline">
                    Visit Main Portal &rarr;
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
