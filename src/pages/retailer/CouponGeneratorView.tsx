
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Ticket, Download, Printer, User, CheckCircle, Smartphone, ShoppingBag, Share2, Plus, FileText } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { toPng, toBlob } from 'html-to-image';
import { useTranslation } from 'react-i18next';
import SearchableSelect from '../../components/SearchableSelect';
import { sanitizeMobileInput, isValidIndianMobile } from '../../utils/mobileValidation';
import OfficialCouponCard from '../../components/coupon/OfficialCouponCard';
import { generateCouponPdf } from '../../utils/couponPdfGenerator';
import { formatISTDateTime } from '../../utils/timezone';
import { useSystemSettings } from '../../context/SystemSettingsContext';
import { RetailerPager, RetailerSearchBar, RetailerSearchEmpty, getRetailerBearerToken, useRetailerListSearch } from '../../components/retailer/RetailerListSearch';

const SALES_PAGE_SIZE = 20;

export interface AvailableCoupon {
  id: string;
  serial_no: string;
  prize?: string;
  location_id?: number | null;
  location_name?: string | null;
  location?: { id: number; name: string } | null;
}

export interface GeneratedCoupon {
  id: string;
  serial_no: string;
  name: string;
  phone: string;
  amount: string;
  date: string;
  shopName?: string;
  ownerName?: string;
  location_id?: number | null;
  location_name?: string | null;
  location?: { id: number; name: string } | null;
  invoice_id?: number | null;
  loan_number?: string | null;
}

export interface SaleRecord {
  date: string;
  customer_name: string;
  customer_mobile: string;
  amount?: number | string;
  coupon_id?: string;
  coupon_serial: string;
  location_id?: number | null;
  location_name?: string | null;
  invoice_id?: number | null;
  loan_number?: string | null;
}

export default function CouponGeneratorView() {
  const { t } = useTranslation();
  const { pauseOperations } = useSystemSettings();
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [loanNumber, setLoanNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [couponId, setCouponId] = useState('');
  const [availableCoupons, setAvailableCoupons] = useState<AvailableCoupon[]>([]);
  const [generatedCoupon, setGeneratedCoupon] = useState<GeneratedCoupon | null>(null);
  const [salesHistory, setSalesHistory] = useState<SaleRecord[]>([]);
  const [salesPage, setSalesPage] = useState(1);
  const [salesTotal, setSalesTotal] = useState(0);
  const [salesTotalPages, setSalesTotalPages] = useState(1);
  const [salesLoading, setSalesLoading] = useState(true);
  const [salesError, setSalesError] = useState<string | null>(null);
  // server-side search over this retailer's issued coupons; back to page 1 when the text changes
  const salesSearch = useRetailerListSearch(() => setSalesPage(1));
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [loanError, setLoanError] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [drawDate, setDrawDate] = useState<string>('');

  // Fetch active draw date from draw_settings
  useEffect(() => {
    fetch('/api/draw-settings')
      .then(res => res.json())
      .then(data => {
        if (data?.draw_date) {
          setDrawDate(data.draw_date);
        }
      })
      .catch(err => console.error('Failed to load draw settings:', err));
  }, []);

  // Initialize retailer safely
  const retailer = React.useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('retailer') || '{}');
    } catch {
      return {};
    }
  }, []);

  // Issued coupons: the server takes the retailer from the token (never from the request)
  const fetchSalesHistory = React.useCallback(async () => {
    const token = getRetailerBearerToken();
    if (!token) {
      setSalesHistory([]);
      setSalesLoading(false);
      setSalesError(t('retailerWinners.authError', 'Your retailer session has expired. Please log in again.'));
      return;
    }
    setSalesLoading(true);
    setSalesError(null);
    try {
      const params = new URLSearchParams({ page: String(salesPage), limit: String(SALES_PAGE_SIZE) });
      if (salesSearch.activeSearch) params.set('search', salesSearch.activeSearch);
      const res = await fetch(`/api/retailer/sales?${params.toString()}`, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) throw new Error(data?.error || data?.message || `HTTP ${res.status}`);
      setSalesHistory(Array.isArray(data.rows) ? data.rows : []);
      setSalesTotal(Number(data.pagination?.total || 0));
      setSalesTotalPages(Math.max(1, Number(data.pagination?.total_pages || 1)));
    } catch (err: any) {
      console.error(err);
      setSalesError(err?.message || 'Failed to load issued coupons');
      setSalesHistory([]);
    } finally {
      setSalesLoading(false);
    }
  }, [salesPage, salesSearch.activeSearch, t]);

  useEffect(() => {
    fetchSalesHistory();
  }, [fetchSalesHistory]);

  useEffect(() => {
    if (retailer?.id) {
      fetch(`/api/coupons/unassigned?retailer_id=${retailer.id}`)
        .then(res => res.json())
        .then(data => {
          const list = Array.isArray(data) ? data : [];
          setAvailableCoupons(list);
          if (list.length > 0) {
            setCouponId(list[0].id);
          }
        })
        .catch(err => console.error(err));
    }
  }, [retailer?.id]);

  const handleSell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pauseOperations) {
      setErrorMessage("Coupon assignments and customer operations are temporarily paused by administration.");
      return;
    }
    setErrorMessage(null); // Clear previous errors
    setPhoneError(null);
    setLoanError(null);
    if (!couponId) {
      setErrorMessage(t('couponGenerator.noCoupons'));
      return;
    }
    if (!loanNumber.trim()) {
      setErrorMessage("Loan Number is required");
      return;
    }
    if (!isValidIndianMobile(customerPhone)) {
      setErrorMessage("Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.");
      return;
    }

    if (isSubmitting) return;

    const retailer = JSON.parse(localStorage.getItem('retailer') || '{}');
    const selectedCoupon = availableCoupons.find(c => c.id === couponId);

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/retailer/customer-sale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          retailer_id: retailer.id,
          name: customerName,
          mobile: customerPhone,
          loan_number: loanNumber.trim(),
          amount: parseFloat(amount) || 0,
          coupon_id: couponId
        })
      });

      if (res.ok) {
        const saleData = await res.json().catch(() => ({}));
        if (saleData?.draw_date) {
          setDrawDate(saleData.draw_date);
        }
        const date = formatISTDateTime(new Date());

        const resolvedLocationId =
          saleData.location_id ??
          saleData.location?.id ??
          selectedCoupon?.location_id ??
          null;

        const resolvedLocationName =
          saleData.location_name ??
          saleData.location?.name ??
          selectedCoupon?.location_name ??
          null;

        setGeneratedCoupon({
          id: couponId,
          serial_no: selectedCoupon?.serial_no || '',
          name: customerName || 'Valued Customer',
          phone: customerPhone,
          amount,
          shopName: retailer.shop_name || '',
          ownerName: saleData.shop_owner || retailer.owner_name || '',
          location_id: resolvedLocationId,
          location_name: resolvedLocationName,
          location: resolvedLocationId ? {
            id: resolvedLocationId,
            name: resolvedLocationName || ''
          } : null,
          invoice_id: saleData.invoice_id ?? null,
          loan_number: saleData.loan_number || loanNumber.trim(),
          date
        });
        
        // Dispatch WhatsApp notification directly for the new sale (non-blocking, no toPng dependency)
        const soldCouponSerial = selectedCoupon?.serial_no || couponId;
        const soldCustomerName = customerName;
        const soldCustomerPhone = customerPhone;
        const soldDrawDate = saleData?.draw_date || drawDate;
        fetch('/api/retailer/send-coupon-whatsapp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            retailer_id: retailer.id,
            mobile: soldCustomerPhone,
            coupon_id: soldCouponSerial,
            name: soldCustomerName,
            shop_name: retailer.shop_name,
            draw_date: soldDrawDate
          })
        }).catch(err => {
          console.error("Failed to automatically send WhatsApp coupon:", err);
        });

        // Remove from available list
        setAvailableCoupons(prev => prev.filter(c => c.id !== couponId));
        setCouponId('');
        setCustomerName('');
        setCustomerPhone('');
        setLoanNumber('');
        setAmount('');
        
        // Refresh history
        fetchSalesHistory();
      } else {
        const data = await res.json().catch(() => ({}));
        const msg = data.error || "Failed to process sale";
        setErrorMessage(msg);
        if (data.loanError) {
          setLoanError(data.loanError);
        } else if (msg.includes("Loan number already exists")) {
          setLoanError("Loan number already exists.");
        }
        if (data.phoneError) {
          setPhoneError(data.phoneError);
        } else if (msg.includes("Customer phone number already exists")) {
          setPhoneError("Customer phone number already exists.");
        }
      }
    } catch (err) {
      setErrorMessage("Network error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectHistoricalCoupon = (sale: SaleRecord) => {
    setGeneratedCoupon({
      id: sale.coupon_id || sale.coupon_serial,
      serial_no: sale.coupon_serial,
      name: sale.customer_name || 'Valued Customer',
      phone: sale.customer_mobile,
      amount: sale.amount != null ? String(sale.amount) : '0',
      shopName: retailer.shop_name || '',
      ownerName: retailer.owner_name || '',
      location_id: sale.location_id ?? null,
      location_name: sale.location_name ?? null,
      location: sale.location_id ? {
        id: sale.location_id,
        name: sale.location_name || ''
      } : null,
      invoice_id: sale.invoice_id ?? null,
      loan_number: sale.loan_number ?? null,
      date: formatISTDateTime(sale.date)
    });

    const el = document.getElementById('printable-coupon');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = async () => {
    if (!generatedCoupon) return;
    setDownloadingPdf(true);
    try {
      await generateCouponPdf({
        couponNumber: generatedCoupon.serial_no || generatedCoupon.id,
        shopName: generatedCoupon.shopName || retailer?.shop_name,
        shopOwner: generatedCoupon.ownerName || retailer?.owner_name,
        territory: generatedCoupon.location_name,
        loanNumber: generatedCoupon.loan_number,
        eventDate: drawDate,
        mobile: generatedCoupon.phone,
        customerName: generatedCoupon.name,
        amount: generatedCoupon.amount,
        issuedDate: generatedCoupon.date,
        elementId: 'printable-coupon'
      });
    } catch (err) {
      console.error('Error generating coupon PDF:', err);
      // Fallback to image download if needed
      const printContent = document.getElementById('printable-coupon');
      if (printContent) {
        const url = await toPng(printContent, { pixelRatio: 2 });
        const link = document.createElement('a');
        link.download = `coupon-${generatedCoupon.serial_no || 'generated'}.png`;
        link.href = url;
        link.click();
      }
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleShare = async () => {
    if (!navigator.share) {
      alert('Sharing is not supported on this device/browser. Please download instead.');
      return;
    }
    const printContent = document.getElementById('printable-coupon');
    if (printContent) {
      try {
        const blob = await toBlob(printContent, { pixelRatio: 2 });
        if (blob) {
          const file = new File([blob], `coupon-${generatedCoupon?.serial_no || 'generated'}.png`, { type: 'image/png' });
          await navigator.share({
            title: 'Lucky Draw Coupon',
            text: `Check out my Lucky Draw Coupon! Serial: ${generatedCoupon?.serial_no || ''}`,
            files: [file],
          });
        }
      } catch (err) {
        console.error('Error sharing coupon image:', err);
      }
    }
  };



  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 border-b-0">{t('couponGenerator.title')}</h2>
          <p className="text-gray-500 text-sm mt-1">{t('couponGenerator.subtitle')}</p>
        </div>
        <Link
          to="/dashboard/buy-coupons"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1557B0] hover:bg-[#0F4288] text-white font-bold text-sm transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Buy More Coupons</span>
        </Link>
      </div>

      {pauseOperations && (
        <div className="p-4 bg-amber-50 border-2 border-amber-400 rounded-2xl flex items-start gap-3 shadow-xs">
          <div className="w-6 h-6 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5 font-bold text-xs">
            !
          </div>
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-amber-900">Coupon Operations Temporarily Paused</h4>
            <p className="text-xs text-amber-800 leading-relaxed">
              New coupon assignments to customers and sales submissions are temporarily suspended by the system administrator. Existing coupons, history, and customer records remain viewable.
            </p>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Generator Form */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col">
          <h3 className="text-xl font-bold text-[#0B1F3A] mb-6 flex items-center gap-2">
            <User className="w-5 h-5 text-[#1557B0]" /> {t('couponGenerator.customerDetails')}
          </h3>
          
          {errorMessage && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm font-medium">
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSell} className="space-y-5 flex-1 flex flex-col">
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1.5">{t('couponGenerator.customerName')}</label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input 
                  required 
                  type="text" 
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full pl-12 pr-4 py-3 bg-[#F7F8FA] border border-gray-200 rounded-xl focus:bg-white focus:border-[#1557B0] focus:ring-2 focus:ring-[#1557B0]/20 outline-none transition-all"
                  placeholder={t('couponGenerator.customerNamePlaceholder')}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1.5">{t('couponGenerator.mobileNumber')}</label>
              <div className="relative">
                <Smartphone className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input 
                  required 
                  type="tel" 
                  inputMode="numeric"
                  autoComplete="tel"
                  maxLength={10}
                  pattern="[0-9]{10}"
                  value={customerPhone}
                  onChange={(e) => {
                    setCustomerPhone(sanitizeMobileInput(e.target.value));
                    setPhoneError(null);
                    setErrorMessage(null);
                  }}
                  className={`w-full pl-12 pr-4 py-3 bg-[#F7F8FA] border ${phoneError ? 'border-red-500 focus:border-red-500 focus:ring-red-200' : 'border-gray-200 focus:border-[#1557B0] focus:ring-[#1557B0]/20'} rounded-xl focus:bg-white focus:ring-2 outline-none transition-all`}
                  placeholder={t('couponGenerator.mobilePlaceholder')}
                />
              </div>
              {phoneError && (
                <p className="mt-1.5 text-xs text-red-600 font-semibold">{phoneError}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1.5">Loan Number *</label>
              <div className="relative">
                <FileText className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input 
                  required 
                  type="text" 
                  value={loanNumber}
                  onChange={(e) => {
                    setLoanNumber(e.target.value);
                    setLoanError(null);
                    setErrorMessage(null);
                  }}
                  className={`w-full pl-12 pr-4 py-3 bg-[#F7F8FA] border ${loanError ? 'border-red-500 focus:border-red-500 focus:ring-red-200' : 'border-gray-200 focus:border-[#1557B0] focus:ring-[#1557B0]/20'} rounded-xl focus:bg-white focus:ring-2 outline-none transition-all`}
                  placeholder="Enter loan number"
                />
              </div>
              {loanError && (
                <p className="mt-1.5 text-xs text-red-600 font-semibold">{loanError}</p>
              )}
            </div>
            
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1.5">{t('couponGenerator.shoppingAmount')}</label>
              <div className="relative">
                <ShoppingBag className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input 
                  required 
                  type="number" 
                  min="0"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full pl-12 pr-4 py-3 bg-[#F7F8FA] border border-gray-200 rounded-xl focus:bg-white focus:border-[#1557B0] focus:ring-2 focus:ring-[#1557B0]/20 outline-none transition-all"
                  placeholder="0.00"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1.5 flex items-center justify-between">
                <span>{t('couponGenerator.assignCoupon')}</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#C79A3B] font-bold">{availableCoupons.length} {t('couponGenerator.available')}</span>
                  <Link to="/dashboard/buy-coupons" className="text-xs font-bold text-[#1557B0] hover:underline flex items-center gap-0.5">
                    <Plus className="w-3 h-3" /> Buy More
                  </Link>
                </div>
              </label>
              <SearchableSelect 
                required
                value={couponId}
                onChange={(val) => setCouponId(val)}
                className="bg-white"
                placeholder={t('couponGenerator.selectCoupon')}
                options={availableCoupons.map((coupon) => ({ value: coupon.id, label: coupon.serial_no }))}
              />
            </div>

            <div className="mt-auto pt-6">
              <button 
                type="submit" 
                disabled={isSubmitting || pauseOperations}
                className={`w-full ${pauseOperations ? 'bg-neutral-200 text-neutral-500 cursor-not-allowed border border-neutral-300' : 'bg-[#1557B0] hover:bg-[#0F4591] active:bg-[#0D3B7C] text-white cursor-pointer'} py-3.5 px-4 rounded-xl font-semibold shadow-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap ${isSubmitting ? 'opacity-70 cursor-not-allowed' : ''}`}
              >
                {pauseOperations ? (
                  <span>Coupon Operations Temporarily Paused</span>
                ) : isSubmitting ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin shrink-0" />
                    <span>Processing...</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-5 h-5 shrink-0" />
                    <span>{t('couponGenerator.sellGenerate')}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Coupon Preview & Export */}
        <div className="bg-gray-100 p-6 rounded-2xl border border-gray-200 flex flex-col relative shadow-inner overflow-hidden h-[600px]">
          {!generatedCoupon ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-400">
              <Ticket className="w-16 h-16 mx-auto mb-4 opacity-50" />
              <p className="font-semibold">{t('couponGenerator.couponPreview')}</p>
            </div>
          ) : (
            <div className="w-full h-full flex flex-col">
              <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
                <div>
                  <h3 className="font-bold text-[#0B1F3A]">{t('couponGenerator.generatedCoupon')}</h3>
                  <p className="text-sm text-gray-500">{t('couponGenerator.readyToPrint')}</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button onClick={handleShare} className="inline-flex items-center justify-center gap-2 bg-white px-3 py-2 rounded-lg text-sm font-semibold shadow-xs border border-gray-200 hover:text-[#1557B0] hover:bg-gray-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer">
                    <Share2 className="w-4 h-4 shrink-0" />
                    <span>{t('couponGenerator.share')}</span>
                  </button>
                  <button
                    onClick={handleDownload}
                    disabled={downloadingPdf}
                    title="Download Official Coupon PDF"
                    className="inline-flex items-center justify-center gap-2 bg-[#1557B0] text-white px-3.5 py-2 rounded-lg text-sm font-semibold shadow-xs hover:bg-[#0F4591] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>{downloadingPdf ? 'Generating PDF...' : 'Download Coupon PDF'}</span>
                  </button>
                  <button onClick={handlePrint} className="inline-flex items-center justify-center gap-2 bg-white px-3 py-2 rounded-lg text-sm font-semibold shadow-xs border border-gray-200 hover:text-[#1557B0] hover:bg-gray-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer">
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>{t('couponGenerator.print')}</span>
                  </button>
                </div>
              </div>

              {/* Printable Area */}
              <div className="overflow-y-auto flex-1 pr-2 pb-4 space-y-4">
                <OfficialCouponCard
                  id="printable-coupon"
                  shopName={generatedCoupon.shopName || retailer?.shop_name}
                  ownerName={generatedCoupon.ownerName || retailer?.owner_name}
                  locationName={generatedCoupon.location_name}
                  eventDate={drawDate}
                  loanNumber={generatedCoupon.loan_number}
                  couponNumber={generatedCoupon.serial_no || generatedCoupon.id}
                  mobile={generatedCoupon.phone}
                  customerName={generatedCoupon.name}
                  amount={generatedCoupon.amount}
                  issuedDate={generatedCoupon.date}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Sales History List */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mt-6">
        <div className="p-6 border-b border-gray-100">
          <h3 className="text-lg font-bold text-gray-900">{t('couponGenerator.recentSales')}</h3>
          <p className="text-sm text-gray-500 mt-1">{t('couponGenerator.recentSalesSubtitle')}</p>
          <div className="mt-4">
            <RetailerSearchBar
              input={salesSearch.input}
              onInput={salesSearch.setInput}
              onClear={salesSearch.clear}
              activeSearch={salesSearch.activeSearch}
              tooShort={salesSearch.tooShort}
              total={salesTotal}
              loading={salesLoading}
              idleInfo={
                salesTotal > 0
                  ? t('retailerSearch.showing', {
                      from: (salesPage - 1) * SALES_PAGE_SIZE + 1,
                      to: Math.min(salesTotal, salesPage * SALES_PAGE_SIZE),
                      total: salesTotal,
                    })
                  : null
              }
            />
          </div>
        </div>
        {salesError && !salesLoading && (
          <div className="mx-6 mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">{salesError}</div>
        )}
        {!salesLoading && salesHistory.length === 0 && salesSearch.activeSearch ? (
          <RetailerSearchEmpty query={salesSearch.activeSearch} onClear={salesSearch.clear} />
        ) : (
        <>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 text-gray-600 text-sm border-b border-gray-100">
                <th className="p-4 font-semibold whitespace-nowrap">{t('couponGenerator.dateCol')}</th>
                <th className="p-4 font-semibold">{t('couponGenerator.customerCol')}</th>
                <th className="p-4 font-semibold">{t('couponGenerator.mobileCol')}</th>
                <th className="p-4 font-semibold">Loan Number</th>
                <th className="p-4 font-semibold">{t('couponGenerator.couponSerial')}</th>
                <th className="p-4 font-semibold">Territory Location</th>
                <th className="p-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {salesLoading && salesHistory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gray-500">
                    {t('retailerSearch.loading')}
                  </td>
                </tr>
              ) : salesHistory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gray-500">
                    {t('couponGenerator.noSales')}
                  </td>
                </tr>
              ) : (
                salesHistory.map((sale, idx) => (
                  <tr
                    key={sale.coupon_id || idx}
                    onClick={() => handleSelectHistoricalCoupon(sale)}
                    className="hover:bg-blue-50/40 transition-colors cursor-pointer group"
                    title="Click to preview, print or download this coupon"
                  >
                    <td className="p-4 text-sm whitespace-nowrap text-gray-600">
                      {formatISTDateTime(sale.date)}
                    </td>
                    <td className="p-4 font-medium text-gray-900">{sale.customer_name}</td>
                    <td className="p-4 text-gray-600 font-mono text-xs">{sale.customer_mobile}</td>
                    <td className="p-4 font-mono text-xs font-semibold text-[#1557B0]">{sale.loan_number || '—'}</td>
                    <td className="p-4 font-mono text-xs font-bold text-gray-800">{sale.coupon_serial}</td>
                    <td className="p-4 text-sm text-gray-700">
                      {sale.location_name ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-[#1557B0] border border-blue-100">
                          {sale.location_name}
                        </span>
                      ) : (
                        <span className="text-gray-400 text-xs">—</span>
                      )}
                    </td>
                    <td className="p-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectHistoricalCoupon(sale);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 group-hover:bg-[#1557B0] text-[#1557B0] group-hover:text-white font-semibold text-xs transition-all shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 shrink-0" />
                        <span>Print / View</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <RetailerPager page={salesPage} totalPages={salesTotalPages} onPage={setSalesPage} />
        </>
        )}
      </div>
    </div>
  );
}