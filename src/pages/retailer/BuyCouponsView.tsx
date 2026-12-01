import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Ticket,
  Plus,
  Minus,
  CheckCircle,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  ArrowRight,
  ShoppingBag,
  Sparkles,
  Receipt,
  FileText,
  Clock,
  HelpCircle,
  TrendingUp,
  CreditCard,
  QrCode,
  Upload,
  Building,
  Check,
  X
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ManualPaymentDetailsModal } from '../../components/payment/ManualPaymentDetailsModal';
import { formatISTDate } from '../../utils/timezone';
import { useSystemSettings } from '../../context/SystemSettingsContext';

// Dynamic Razorpay script loader
const loadRazorpayScript = (): Promise<boolean> => {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && (window as any).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

interface PricingData {
  available: boolean;
  price: number;
  singleCouponPrice: number;
  gstApplicable: boolean;
  gstRate: number;
  status: 'Active' | 'Inactive';
  packageId?: number | null;
  packageName?: string;
  isPopular?: boolean;
  isUnlimited?: boolean;
}

interface PurchaseHistoryItem {
  id: number;
  purchase_ref: string;
  quantity: number;
  single_coupon_price: string | number;
  subtotal: string | number;
  gst_rate: string | number;
  gst_amount: string | number;
  total_amount: string | number;
  payment_method?: 'RAZORPAY' | 'MANUAL';
  transaction_id?: string | null;
  payment_proof?: string | null;
  payment_status: 'PENDING' | 'SUCCESS' | 'PAID' | 'FAILED' | 'REJECTED';
  rejection_reason?: string | null;
  invoice_no?: string | null;
  created_at: string;
  reviewed_at?: string | null;
}

export default function BuyCouponsView() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pauseOperations } = useSystemSettings();

  // Pricing & Retailer State
  const [pricing, setPricing] = useState<PricingData | null>(null);
  const [retailerInfo, setRetailerInfo] = useState<any>(null);
  const [loadingInfo, setLoadingInfo] = useState(true);
  const [infoError, setInfoError] = useState<string | null>(null);

  // Payment Method & Settings State
  const [paymentSettings, setPaymentSettings] = useState<any>(null);
  const [paymentMethodSetting, setPaymentMethodSetting] = useState<'RAZORPAY' | 'MANUAL' | 'BOTH'>('BOTH');
  const [manualAvailable, setManualAvailable] = useState<boolean>(true);
  const [razorpayAvailable, setRazorpayAvailable] = useState<boolean>(true);
  const [selectedMethod, setSelectedMethod] = useState<'RAZORPAY' | 'MANUAL'>('RAZORPAY');

  // Manual Payment Form State
  const [showManualDetailsModal, setShowManualDetailsModal] = useState<boolean>(false);
  const [utrNumber, setUtrNumber] = useState<string>('');
  const [paymentProofUrl, setPaymentProofUrl] = useState<string | null>(null);
  const [paymentProofFilename, setPaymentProofFilename] = useState<string | null>(null);
  const [uploadingProof, setUploadingProof] = useState<boolean>(false);
  const [proofUploadError, setProofUploadError] = useState<string | null>(null);
  const [submittingManual, setSubmittingManual] = useState<boolean>(false);

  // Success State
  const [purchaseSuccess, setPurchaseSuccess] = useState<{
    purchaseId: number;
    invoiceId: number;
    invoiceNo?: string;
    couponsGenerated: number;
    totalAmount: number;
  } | null>(null);

  // Manual Submission Success Banner
  const [manualSuccessBanner, setManualSuccessBanner] = useState<{
    purchaseId: number;
    purchaseRef: string;
    quantity: number;
    totalAmount: number;
    transactionId: string;
  } | null>(null);

  // Purchase State
  const [quantity, setQuantity] = useState<number>(10);
  const [customQtyInput, setCustomQtyInput] = useState<string>('10');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // History State
  const [history, setHistory] = useState<PurchaseHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Retailer Session Helper (compatible with existing Retailer Panel architecture)
  const getRetailerSession = () => {
    try {
      const stored = localStorage.getItem('retailer');
      if (!stored) return null;
      const parsed = JSON.parse(stored);
      if (parsed && (parsed.id || parsed.contact_no)) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  };

  // Auth Headers Helper: Passes Bearer token if available, plus existing session credentials
  const getAuthHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    const retailer = getRetailerSession();
    let token = localStorage.getItem('retailerToken');
    if (!token && retailer?.token) {
      token = retailer.token;
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    if (retailer?.id) {
      headers['x-retailer-id'] = String(retailer.id);
      if (retailer.contact_no) headers['x-retailer-contact'] = String(retailer.contact_no);
      if (retailer.pin) headers['x-retailer-pin'] = String(retailer.pin);
    }
    return headers;
  };

  // Interceptor helper to cache any refreshed token returned by the server
  const handleAuthResponseHeaders = (res: Response) => {
    const freshToken = res.headers.get('x-retailer-token');
    if (freshToken) {
      localStorage.setItem('retailerToken', freshToken);
      try {
        const stored = localStorage.getItem('retailer');
        if (stored) {
          const parsed = JSON.parse(stored);
          parsed.token = freshToken;
          localStorage.setItem('retailer', JSON.stringify(parsed));
        }
      } catch {}
    }
  };

  // Fetch Pricing & Info
  const fetchPurchaseInfo = useCallback(async () => {
    setLoadingInfo(true);
    setInfoError(null);
    const retailer = getRetailerSession();

    if (!retailer?.id) {
      setInfoError('Retailer session not found. Please log in again.');
      setLoadingInfo(false);
      return;
    }

    try {
      const res = await fetch(`/api/retailer/coupon-purchase-info?retailer_id=${retailer.id}`, {
        headers: getAuthHeaders()
      });
      handleAuthResponseHeaders(res);

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || 'Failed to fetch coupon pricing');
      }

      const isAvailable = data.available !== false && data.pricing?.status !== 'Inactive' && data.pricing?.available !== false;
      const unitPrice = Number(data.price ?? data.pricing?.price ?? data.pricing?.singleCouponPrice ?? 150);
      const isGstApplicable = Boolean(data.gst_applicable ?? data.pricing?.gstApplicable ?? data.pricing?.gst_applicable ?? true);
      const effectiveGstRate = Number(data.gst_rate ?? data.pricing?.gstRate ?? data.pricing?.gst_rate ?? 18);

      const regMethod = (data.registration_payment_method || 'BOTH').toUpperCase() as 'RAZORPAY' | 'MANUAL' | 'BOTH';
      const isManAvail = Boolean(data.manual_payment_available ?? (data.paymentSettings?.status === 'Active' && regMethod !== 'RAZORPAY'));
      const isRzpAvail = Boolean(data.razorpay_available ?? (regMethod !== 'MANUAL'));

      setPaymentMethodSetting(regMethod);
      setManualAvailable(isManAvail);
      setRazorpayAvailable(isRzpAvail);
      if (data.paymentSettings) {
        setPaymentSettings(data.paymentSettings);
      }

      // Auto-select valid payment method
      if (!isRzpAvail && isManAvail) {
        setSelectedMethod('MANUAL');
      } else {
        setSelectedMethod('RAZORPAY');
      }

      setPricing({
        available: isAvailable,
        price: unitPrice,
        singleCouponPrice: unitPrice,
        gstApplicable: isGstApplicable,
        gstRate: effectiveGstRate,
        status: isAvailable ? 'Active' : 'Inactive'
      });
      setRetailerInfo(data.retailer);
    } catch (err: any) {
      console.error('Error fetching coupon purchase info:', err);
      setInfoError(err.message || 'Unable to retrieve campaign coupon pricing.');
    } finally {
      setLoadingInfo(false);
    }
  }, []);

  // Fetch Purchase History
  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    const retailer = getRetailerSession();
    if (!retailer?.id) {
      setLoadingHistory(false);
      return;
    }

    try {
      const res = await fetch(`/api/retailer/coupon-purchases?retailer_id=${retailer.id}`, {
        headers: getAuthHeaders()
      });
      handleAuthResponseHeaders(res);
      const data = await res.json();
      if (res.ok && data.success) {
        setHistory(data.purchases || []);
      }
    } catch (err) {
      console.error('Error fetching coupon history:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    fetchPurchaseInfo();
    fetchHistory();
  }, [fetchPurchaseInfo, fetchHistory]);

  // Quantity Handlers
  const handleQuantityChange = (val: number) => {
    const cleanVal = Math.max(1, Math.min(50000, Math.floor(val)));
    setQuantity(cleanVal);
    setCustomQtyInput(String(cleanVal));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setCustomQtyInput(raw);
    const parsed = parseInt(raw, 10);
    if (!isNaN(parsed) && parsed >= 1 && parsed <= 50000) {
      setQuantity(parsed);
    }
  };

  const handleInputBlur = () => {
    const parsed = parseInt(customQtyInput, 10);
    if (isNaN(parsed) || parsed < 1) {
      setQuantity(1);
      setCustomQtyInput('1');
    } else if (parsed > 50000) {
      setQuantity(50000);
      setCustomQtyInput('50000');
    }
  };

  // Authoritative Calculations for Display
  const isAvailable = pricing?.available !== false && pricing?.status !== 'Inactive';
  const unitPrice = pricing ? Number(pricing.singleCouponPrice) : 0;
  const subtotal = Math.round(unitPrice * quantity * 100) / 100;
  const gstRate = pricing?.gstApplicable ? Number(pricing.gstRate) : 0;
  const gstAmount = pricing?.gstApplicable
    ? Math.round((subtotal * gstRate) / 100 * 100) / 100
    : 0;
  const grandTotal = Math.round((subtotal + gstAmount) * 100) / 100;

  // Checkout Flow
  const handleProceedToPayment = async () => {
    setErrorMessage(null);
    const retailer = getRetailerSession();

    if (!retailer?.id) {
      setErrorMessage('Retailer session expired or not found. Please log in again.');
      return;
    }

    if (pauseOperations) {
      setErrorMessage('Coupon purchases are temporarily paused by administration.');
      return;
    }

    if (!isAvailable) {
      setErrorMessage('Single coupon purchases are currently unavailable.');
      return;
    }

    if (quantity < 1) {
      setErrorMessage('Please select a valid quantity of at least 1 coupon.');
      return;
    }

    setIsProcessing(true);

    try {
      // 1. Ensure Razorpay SDK is available
      const isScriptLoaded = await loadRazorpayScript();
      if (!isScriptLoaded) {
        throw new Error('Could not load Razorpay payment gateway. Check your internet connection.');
      }

      // 2. Create order on backend (Server calculates amount & binds to active package)
      const orderRes = await fetch('/api/retailer/create-coupon-payment-order', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ quantity, retailer_id: retailer.id })
      });
      handleAuthResponseHeaders(orderRes);

      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.success) {
        throw new Error(orderData.error || orderData.message || 'Failed to initialize payment order.');
      }

      // 3. Open Razorpay Checkout Modal
      const options = {
        key: orderData.keyId,
        amount: orderData.amountInPaise,
        currency: orderData.currency || 'INR',
        name: 'BJ Dhanlakshmi Events',
        description: `Purchase of ${quantity} Lucky Draw Coupons`,
        image: '/Dhan_BackGround_Image.png',
        order_id: orderData.orderId,
        prefill: {
          name: orderData.retailer?.owner_name || orderData.retailer?.shop_name || retailer.owner_name || retailer.shop_name || 'Retailer',
          contact: orderData.retailer?.contact_no || retailer.contact_no || '',
          email: orderData.retailer?.email || retailer.email || ''
        },
        notes: {
          flow: 'COUPON_PURCHASE',
          quantity: String(quantity),
          retailer_id: String(orderData.retailer?.id || retailer.id)
        },
        theme: {
          color: '#1557B0'
        },
        handler: async (response: any) => {
          // 4. Verify payment with backend
          try {
            const verifyRes = await fetch('/api/retailer/verify-coupon-payment', {
              method: 'POST',
              headers: getAuthHeaders(),
              body: JSON.stringify({
                orderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature,
                retailer_id: retailer.id
              })
            });
            handleAuthResponseHeaders(verifyRes);

            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData.success) {
              throw new Error(verifyData.error || verifyData.message || 'Payment signature verification failed.');
            }

            // Success state
            setPurchaseSuccess({
              purchaseId: verifyData.purchaseId || verifyData.purchase_id,
              invoiceId: verifyData.invoiceId || verifyData.invoice_id,
              invoiceNo: verifyData.invoiceNo,
              couponsGenerated: verifyData.couponsGenerated || quantity,
              totalAmount: verifyData.totalAmount || grandTotal
            });

            // Refresh history and inventory
            fetchPurchaseInfo();
            fetchHistory();
          } catch (verifyErr: any) {
            console.error('Verification error:', verifyErr);
            setErrorMessage(verifyErr.message || 'Payment completed but coupon generation verification failed. Our support team will reconcile your order.');
          } finally {
            setIsProcessing(false);
          }
        },
        modal: {
          ondismiss: () => {
            setIsProcessing(false);
          }
        }
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on('payment.failed', (failResp: any) => {
        setIsProcessing(false);
        const reason = failResp?.error?.description || 'Payment was cancelled or declined by your bank.';
        setErrorMessage(`Payment failed: ${reason}`);
      });
      rzp.open();

    } catch (err: any) {
      console.error('Checkout error:', err);
      setErrorMessage(err.message || 'Unable to start checkout. Please try again.');
      setIsProcessing(false);
    }
  };

  // Upload Manual Payment Proof Screenshot/PDF
  const handleProofFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setProofUploadError(null);
    setUploadingProof(true);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const retailer = getRetailerSession();
      const token = localStorage.getItem('retailerToken') || retailer?.token;
      const res = await fetch('/api/retailer/upload-payment-proof', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to upload payment proof');
      }

      setPaymentProofUrl(data.url);
      setPaymentProofFilename(file.name);
    } catch (err: any) {
      console.error('Proof upload error:', err);
      setProofUploadError(err.message || 'Failed to upload payment proof.');
    } finally {
      setUploadingProof(false);
    }
  };

  // Submit Manual Coupon Payment Request
  const handleSubmitManualPayment = async () => {
    setErrorMessage(null);
    const retailer = getRetailerSession();

    if (!retailer?.id) {
      setErrorMessage('Retailer session expired or not found. Please log in again.');
      return;
    }

    if (pauseOperations) {
      setErrorMessage('Coupon purchases are temporarily paused by administration.');
      return;
    }

    if (!isAvailable) {
      setErrorMessage('Single coupon purchases are currently unavailable.');
      return;
    }

    if (quantity < 1) {
      setErrorMessage('Please select a valid quantity of at least 1 coupon.');
      return;
    }

    if (!utrNumber.trim()) {
      setErrorMessage('Please enter the Transaction ID / UTR number from your payment.');
      return;
    }

    if (!paymentProofUrl) {
      setErrorMessage('Please upload a screenshot or receipt of your payment proof.');
      return;
    }

    setSubmittingManual(true);

    try {
      const res = await fetch('/api/retailer/submit-manual-coupon-payment', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          quantity,
          retailer_id: retailer.id,
          transaction_id: utrNumber.trim(),
          payment_proof: paymentProofUrl
        })
      });
      handleAuthResponseHeaders(res);

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || data.message || 'Failed to submit manual coupon payment.');
      }

      // Set manual success banner
      setManualSuccessBanner({
        purchaseId: data.purchaseId || data.purchase_id,
        purchaseRef: data.purchaseRef || data.purchase_ref,
        quantity,
        totalAmount: grandTotal,
        transactionId: utrNumber.trim()
      });

      // Reset form
      setUtrNumber('');
      setPaymentProofUrl(null);
      setPaymentProofFilename(null);

      // Refresh history & inventory
      fetchPurchaseInfo();
      fetchHistory();
    } catch (err: any) {
      console.error('Manual payment submission error:', err);
      setErrorMessage(err.message || 'Failed to submit payment for review.');
    } finally {
      setSubmittingManual(false);
    }
  };

  const presetQuantities = [1, 2, 5, 10, 25, 50, 100];

  return (
    <div className="space-y-8 pb-12 max-w-6xl mx-auto">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-[#1557B0]/10 text-[#1557B0]">
              <ShoppingBag className="w-5 h-5" />
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A] tracking-tight">
              {t('retailerBuyCoupons.title', 'Buy Campaign Coupons')}
            </h1>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            {t('retailerBuyCoupons.subtitle', 'Purchase additional official lucky draw coupons individually for your store campaign.')}
          </p>
        </div>

        {retailerInfo && (
          <div className="flex items-center gap-3 bg-white px-4 py-2 rounded-xl border border-gray-200 shadow-xs text-xs">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <div>
              <p className="text-gray-500 font-medium">Available Inventory</p>
              <p className="font-bold text-[#0B1F3A] text-sm">
                {retailerInfo.unlimited_coupons ? 'Unlimited' : `${retailerInfo.availableCoupons || 0} Coupons`}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* ── Error Banner ── */}
      {errorMessage && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-center justify-between text-sm text-red-700">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={() => setErrorMessage(null)}
            className="text-red-500 hover:text-red-700 text-xs font-bold uppercase"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ── Success Celebration Card ── */}
      {purchaseSuccess && (
        <div className="bg-gradient-to-r from-emerald-900 to-[#0B1F3A] text-white p-6 sm:p-8 rounded-3xl shadow-lg border border-emerald-700/50">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-emerald-500 text-white rounded-2xl shadow-md">
                <CheckCircle className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold uppercase tracking-wider bg-emerald-400/20 text-emerald-300 border border-emerald-400/30">
                  Payment Confirmed & Verified
                </span>
                <h2 className="text-2xl font-black tracking-tight">
                  Successfully Generated {purchaseSuccess.couponsGenerated} New Coupons!
                </h2>
                <p className="text-sm text-emerald-200">
                  Total Paid: <strong>₹{purchaseSuccess.totalAmount.toFixed(2)}</strong> (incl. statutory taxes).
                  {purchaseSuccess.invoiceNo && ` Tax Invoice #${purchaseSuccess.invoiceNo} has been generated.`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <button
                onClick={() => navigate('/dashboard/coupons')}
                className="flex-1 md:flex-initial inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#C79A3B] text-[#071426] font-bold text-sm hover:bg-[#B3862B] transition-colors shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Ticket className="w-4 h-4 shrink-0" />
                <span>Issue Coupons Now</span>
              </button>
              <button
                onClick={() => navigate('/dashboard/invoices')}
                className="flex-1 md:flex-initial inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition-colors border border-white/20 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span>View Invoice</span>
              </button>
              <button
                onClick={() => setPurchaseSuccess(null)}
                className="px-3 py-3 rounded-xl text-white/70 hover:text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Buy More
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Manual Submission Pending Card ── */}
      {manualSuccessBanner && (
        <div className="bg-gradient-to-r from-[#0B1F3A] to-[#1557B0] text-white p-6 sm:p-8 rounded-3xl shadow-lg border border-[#C79A3B]/40">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-[#C79A3B] text-[#071426] rounded-2xl shadow-md shrink-0">
                <Clock className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold uppercase tracking-wider bg-[#C79A3B]/20 text-[#C79A3B] border border-[#C79A3B]/40">
                    Payment Submitted for Approval
                  </span>
                  <span className="text-xs text-neutral-300 font-mono">
                    #{manualSuccessBanner.purchaseRef}
                  </span>
                </div>
                <h2 className="text-2xl font-black tracking-tight">
                  Purchase Request Submitted & Under Review
                </h2>
                <p className="text-sm text-neutral-200">
                  Quantity: <strong>{manualSuccessBanner.quantity} coupons</strong> &bull; Total: <strong>₹{manualSuccessBanner.totalAmount.toFixed(2)}</strong> &bull; UTR: <strong>{manualSuccessBanner.transactionId}</strong>
                </p>
                <p className="text-xs text-amber-200/90 pt-1">
                  Your payment is under Admin review. Coupons will be available after approval.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto">
              <button
                onClick={() => setManualSuccessBanner(null)}
                className="flex-1 md:flex-initial px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition-colors border border-white/20 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Unlimited Package Informational Notice ── */}
      {retailerInfo?.unlimited_coupons ? (
        <div className="p-5 bg-gradient-to-r from-[#C79A3B]/15 via-amber-50 to-white rounded-2xl border border-[#C79A3B]/40 flex items-start gap-4">
          <div className="p-2.5 bg-[#C79A3B] text-white rounded-xl shadow-xs shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="font-bold text-[#0B1F3A] text-sm">
              Unlimited Coupon Campaign Plan Active
            </h3>
            <p className="text-xs text-gray-600 leading-relaxed">
              Your store is registered on an <strong>Unlimited Coupon Plan</strong>, entitling you to ongoing coupon allocations without restriction. If you require additional dedicated serial blocks or separate tax invoice allocations, you can proceed below at the active rate of <strong>₹{unitPrice} / coupon</strong>.
            </p>
          </div>
        </div>
      ) : null}

      {/* ── Main Purchase Section: Dual Column ── */}
      {loadingInfo ? (
        <div className="p-12 bg-white rounded-3xl border border-gray-100 flex flex-col items-center justify-center text-center space-y-3">
          <div className="w-10 h-10 border-4 border-[#1557B0] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-semibold text-gray-600">Retrieving official campaign coupon pricing...</p>
        </div>
      ) : infoError ? (
        <div className="p-8 bg-red-50 rounded-3xl border border-red-200 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-red-600 mx-auto" />
          <p className="text-sm font-semibold text-red-800">{infoError}</p>
          <button
            onClick={fetchPurchaseInfo}
            className="px-4 py-2 rounded-xl bg-red-600 text-white font-bold text-xs hover:bg-red-700 transition-colors"
          >
            Retry Pricing Check
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Quantity Configuration */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-xs space-y-6">
              {/* Dynamic Price Banner */}
              <div className="p-5 rounded-2xl bg-gradient-to-br from-[#0B1F3A] to-[#1557B0] text-white flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#C79A3B] block">
                    CURRENT SINGLE COUPON RATE
                  </span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-3xl sm:text-4xl font-black tracking-tight">₹{unitPrice}</span>
                    <span className="text-sm text-neutral-300 font-medium">/ coupon</span>
                  </div>
                  <p className="text-xs text-neutral-300 mt-1">
                    GST: <span className="font-semibold text-white">{pricing?.gstApplicable ? `${gstRate}%` : 'Exempt'}</span>
                  </p>
                </div>
                <div className="hidden sm:block p-3 bg-white/10 rounded-2xl border border-white/10 text-center">
                  <Ticket className="w-8 h-8 text-[#C79A3B] mx-auto mb-1" />
                  <span className="text-[10px] font-bold text-white/80 block uppercase">100% Validated</span>
                </div>
              </div>

              {/* Operational Lockdown Warning */}
              {pauseOperations && (
                <div className="p-4 bg-amber-50 border-2 border-amber-400 rounded-2xl flex items-center gap-3 text-amber-900 shadow-xs">
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                  <div>
                    <h4 className="font-bold text-sm">Coupon Purchases Temporarily Paused</h4>
                    <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                      Purchasing new coupons is temporarily suspended by administrative settings. Existing purchased coupons and invoices remain accessible in your history below.
                    </p>
                  </div>
                </div>
              )}

              {/* Unavailable Warning if Inactive */}
              {!isAvailable && !pauseOperations && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center gap-3 text-amber-800">
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                  <div>
                    <h4 className="font-bold text-sm">Single Coupon Purchase Currently Unavailable</h4>
                    <p className="text-xs text-amber-700 mt-0.5">
                      Single coupon purchases are currently disabled by administration.
                    </p>
                  </div>
                </div>
              )}

              {/* Quantity Stepper & Direct Input */}
              <div className="space-y-3">
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Select Coupon Quantity
                </label>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleQuantityChange(quantity - 1)}
                    disabled={!isAvailable || quantity <= 1 || isProcessing}
                    className="w-12 h-12 rounded-2xl border border-gray-200 bg-gray-50 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-gray-700 font-bold transition-colors"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-5 h-5" />
                  </button>

                  <div className="flex-1 relative">
                    <input
                      type="number"
                      min={1}
                      max={50000}
                      step={1}
                      value={customQtyInput}
                      onChange={handleInputChange}
                      onBlur={handleInputBlur}
                      disabled={!isAvailable || isProcessing}
                      className="w-full h-12 text-center text-xl font-extrabold text-[#0B1F3A] bg-gray-50 border border-gray-200 rounded-2xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1557B0] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400 pointer-events-none">
                      coupons
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleQuantityChange(quantity + 1)}
                    disabled={!isAvailable || quantity >= 50000 || isProcessing}
                    className="w-12 h-12 rounded-2xl border border-gray-200 bg-gray-50 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-gray-700 font-bold transition-colors"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Preset Quantity Quick Buttons */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-gray-500 block">Quick Quantities:</span>
                <div className="flex flex-wrap gap-2">
                  {presetQuantities.map((preset) => {
                    const isSelected = quantity === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleQuantityChange(preset)}
                        disabled={!isAvailable || isProcessing}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                          isSelected
                            ? 'bg-[#1557B0] text-white shadow-sm shadow-[#1557B0]/30 scale-105'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        +{preset}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Assurance Trust Badges */}
              <div className="pt-4 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-gray-500">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Instant Activation</span>
                </div>
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#1557B0] shrink-0" />
                  <span>GST Tax Invoice</span>
                </div>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#C79A3B] shrink-0" />
                  <span>Unique DM Serials</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Order Summary & Payment Button */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-xs space-y-6">
              <div className="border-b border-gray-100 pb-4">
                <h3 className="text-lg font-bold text-[#0B1F3A]">Order Summary</h3>
                <p className="text-xs text-gray-500 mt-0.5">Authoritative invoice price breakdown</p>
              </div>

              <div className="space-y-3.5 text-sm">
                <div className="flex justify-between items-center text-gray-600">
                  <span>Coupons Quantity</span>
                  <span className="font-bold text-gray-900">{quantity} units</span>
                </div>

                <div className="flex justify-between items-center text-gray-600">
                  <span>Unit Price</span>
                  <span className="font-medium text-gray-900">₹{unitPrice.toFixed(2)}</span>
                </div>

                <div className="flex justify-between items-center text-gray-600">
                  <span>Subtotal Amount</span>
                  <span className="font-bold text-gray-900">₹{subtotal.toFixed(2)}</span>
                </div>

                <div className="flex justify-between items-center text-gray-600">
                  <div className="flex items-center gap-1.5">
                    <span>Statutory GST</span>
                    <span className="text-xs px-1.5 py-0.5 rounded bg-blue-50 text-[#1557B0] font-semibold">
                      {pricing?.gstApplicable ? `${gstRate}%` : 'Exempt'}
                    </span>
                  </div>
                  <span className="font-medium text-gray-900">₹{gstAmount.toFixed(2)}</span>
                </div>

                <div className="pt-4 border-t border-gray-200 flex justify-between items-baseline">
                  <div>
                    <span className="text-base font-extrabold text-[#0B1F3A] block">Total Payable</span>
                    <span className="text-[11px] text-gray-400">All applicable taxes included</span>
                  </div>
                  <div className="text-right">
                    <span className="text-2xl sm:text-3xl font-black text-[#1557B0]">
                      ₹{grandTotal.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Payment Method Selection */}
              <div className="space-y-3 pt-2">
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Payment Method
                </label>

                {razorpayAvailable && manualAvailable ? (
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedMethod('RAZORPAY')}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        selectedMethod === 'RAZORPAY'
                          ? 'border-[#1557B0] bg-[#1557B0]/5 ring-2 ring-[#1557B0]/20'
                          : 'border-gray-200 hover:border-gray-300 bg-gray-50/50'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <CreditCard className={`w-5 h-5 ${selectedMethod === 'RAZORPAY' ? 'text-[#1557B0]' : 'text-gray-400'}`} />
                        <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                          selectedMethod === 'RAZORPAY' ? 'border-[#1557B0] bg-[#1557B0]' : 'border-gray-300'
                        }`}>
                          {selectedMethod === 'RAZORPAY' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </span>
                      </div>
                      <div className="mt-2">
                        <span className="text-xs font-bold text-gray-900 block">Razorpay</span>
                        <span className="text-[10px] text-gray-500">Instant Online</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedMethod('MANUAL')}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        selectedMethod === 'MANUAL'
                          ? 'border-[#1557B0] bg-[#1557B0]/5 ring-2 ring-[#1557B0]/20'
                          : 'border-gray-200 hover:border-gray-300 bg-gray-50/50'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <Building className={`w-5 h-5 ${selectedMethod === 'MANUAL' ? 'text-[#1557B0]' : 'text-gray-400'}`} />
                        <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                          selectedMethod === 'MANUAL' ? 'border-[#1557B0] bg-[#1557B0]' : 'border-gray-300'
                        }`}>
                          {selectedMethod === 'MANUAL' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </span>
                      </div>
                      <div className="mt-2">
                        <span className="text-xs font-bold text-gray-900 block">Manual Payment</span>
                        <span className="text-[10px] text-gray-500">Bank Transfer / UPI</span>
                      </div>
                    </button>
                  </div>
                ) : razorpayAvailable ? (
                  <div className="p-3 bg-blue-50/60 border border-blue-100 rounded-2xl flex items-center gap-3">
                    <CreditCard className="w-5 h-5 text-[#1557B0] shrink-0" />
                    <div>
                      <span className="text-xs font-bold text-gray-900 block">Online Payment (Razorpay)</span>
                      <span className="text-[11px] text-gray-500">Fast and secure automated checkout</span>
                    </div>
                  </div>
                ) : manualAvailable ? (
                  <div className="p-3 bg-purple-50/60 border border-purple-100 rounded-2xl flex items-center gap-3">
                    <Building className="w-5 h-5 text-purple-700 shrink-0" />
                    <div>
                      <span className="text-xs font-bold text-gray-900 block">Manual Payment (Bank / UPI)</span>
                      <span className="text-[11px] text-gray-500">Direct transfer with admin approval</span>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700">
                    No payment methods currently enabled. Please contact support.
                  </div>
                )}
              </div>

              {/* Conditional Payment Action Forms */}
              {selectedMethod === 'MANUAL' ? (
                <div className="space-y-4 pt-2 border-t border-gray-100">
                  {/* Bank Details Modal Trigger Card */}
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Bank & UPI Instructions</h4>
                      <p className="text-[11px] text-slate-500">Scan QR or transfer directly to our account</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowManualDetailsModal(true)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1F3A] hover:bg-[#1557B0] text-white font-bold text-xs shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <QrCode className="w-4 h-4 text-[#C79A3B] shrink-0" />
                      <span>View Payment Details</span>
                    </button>
                  </div>

                  {/* UTR / Transaction ID Field */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                      Transaction Reference / UTR Number <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value)}
                      placeholder="e.g. 425612345678 or UPI reference number"
                      disabled={submittingManual}
                      className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1557B0] transition-all"
                    />
                  </div>

                  {/* Payment Proof Upload Field */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                      Payment Proof (Receipt / Screenshot) <span className="text-red-500">*</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <label className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 border-2 border-dashed border-gray-300 rounded-xl hover:border-[#1557B0] bg-gray-50 hover:bg-gray-100 cursor-pointer text-xs font-semibold text-gray-600 transition-colors">
                        <Upload className="w-4 h-4 text-[#1557B0] shrink-0" />
                        <span className="truncate">
                          {uploadingProof ? 'Uploading Proof...' : paymentProofFilename ? paymentProofFilename : 'Select Proof (Max 5MB)'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,application/pdf"
                          onChange={handleProofFileUpload}
                          disabled={uploadingProof || submittingManual}
                          className="hidden"
                        />
                      </label>
                      {paymentProofUrl && (
                        <span className="p-2 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-200 text-xs font-bold flex items-center gap-1 shrink-0">
                          <Check className="w-4 h-4 text-emerald-600" />
                          <span>Uploaded</span>
                        </span>
                      )}
                    </div>
                    {proofUploadError && (
                      <p className="text-xs text-red-600 mt-1">{proofUploadError}</p>
                    )}
                  </div>

                  {/* Manual Submit Button */}
                  <button
                    type="button"
                    onClick={handleSubmitManualPayment}
                    disabled={pauseOperations || !isAvailable || submittingManual || uploadingProof || quantity < 1 || !utrNumber.trim() || !paymentProofUrl}
                    className={`w-full py-4 px-6 rounded-2xl ${pauseOperations ? 'bg-neutral-200 text-neutral-500 cursor-not-allowed border border-neutral-300' : 'bg-[#1557B0] hover:bg-[#0F4591] active:bg-[#0D3B7C] text-white cursor-pointer'} disabled:opacity-50 disabled:cursor-not-allowed font-bold text-base shadow-xs transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap active:scale-98 mt-2`}
                  >
                    {pauseOperations ? (
                      <span>Coupon Purchases Temporarily Paused</span>
                    ) : submittingManual ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
                        <span>Submitting for Approval...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <span>Submit Payment for Approval</span>
                        <ArrowRight className="w-4 h-4 ml-1 shrink-0" />
                      </>
                    )}
                  </button>

                  <p className="text-[11px] text-center text-gray-400">
                    Your manual payment will be verified by Dhanlakshmi Admin. Coupons will be generated upon approval.
                  </p>
                </div>
              ) : (
                /* Razorpay Payment Button */
                <div className="space-y-3 pt-2">
                  <button
                    type="button"
                    onClick={handleProceedToPayment}
                    disabled={pauseOperations || !isAvailable || isProcessing || quantity < 1 || !razorpayAvailable}
                    className={`w-full py-4 px-6 rounded-2xl ${pauseOperations ? 'bg-neutral-200 text-neutral-500 cursor-not-allowed border border-neutral-300' : 'bg-[#1557B0] hover:bg-[#0F4591] active:bg-[#0D3B7C] text-white cursor-pointer'} disabled:opacity-50 disabled:cursor-not-allowed font-bold text-base shadow-xs transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap active:scale-98`}
                  >
                    {pauseOperations ? (
                      <span>Coupon Purchases Temporarily Paused</span>
                    ) : !isAvailable ? (
                      <span>Single Coupon Purchase Currently Unavailable</span>
                    ) : isProcessing ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
                        <span>Processing Gateway...</span>
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-5 h-5 shrink-0" />
                        <span>Proceed to Pay ₹{grandTotal.toFixed(2)}</span>
                        <ArrowRight className="w-4 h-4 ml-1 shrink-0" />
                      </>
                    )}
                  </button>

                  <p className="text-[11px] text-center text-gray-400">
                    Secured by 256-bit Razorpay Payment Gateway. Server-verified with instant coupon generation.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Purchase History Table ── */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-xs p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-4">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-gray-500" />
            <h3 className="text-lg font-bold text-[#0B1F3A]">Coupon Purchase History</h3>
          </div>
          <span className="text-xs text-gray-500">
            {history.length} {history.length === 1 ? 'order' : 'orders'} recorded
          </span>
        </div>

        {loadingHistory ? (
          <div className="py-8 text-center text-sm text-gray-500">Loading purchase records...</div>
        ) : history.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Ticket className="w-10 h-10 text-gray-300 mx-auto" />
            <p className="text-sm font-semibold text-gray-600">No additional coupon purchases yet</p>
            <p className="text-xs text-gray-400">Purchased single coupons will be recorded here with invoice references.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-gray-400 uppercase text-[11px] font-bold">
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Reference</th>
                  <th className="py-3 px-3 text-center">Method</th>
                  <th className="py-3 px-3 text-center">Quantity</th>
                  <th className="py-3 px-3 text-right">Price/Unit</th>
                  <th className="py-3 px-3 text-right">GST</th>
                  <th className="py-3 px-3 text-right">Total</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3 text-right">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                    <td className="py-3.5 px-3 text-gray-600 font-medium">
                      {formatISTDate(item.created_at)}
                    </td>
                    <td className="py-3.5 px-3 font-mono font-bold text-gray-800">
                      <div>{item.purchase_ref}</div>
                      {item.transaction_id && (
                        <div className="text-[10px] text-gray-400 font-normal">
                          UTR: {item.transaction_id}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-center">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        item.payment_method === 'MANUAL'
                          ? 'bg-purple-100 text-purple-700'
                          : 'bg-blue-100 text-[#1557B0]'
                      }`}>
                        {item.payment_method === 'MANUAL' ? 'Manual' : 'Razorpay'}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-center font-bold text-[#1557B0]">
                      {item.quantity} coupons
                    </td>
                    <td className="py-3.5 px-3 text-right text-gray-600">
                      ₹{parseFloat(String(item.single_coupon_price)).toFixed(2)}
                    </td>
                    <td className="py-3.5 px-3 text-right text-gray-500">
                      ₹{parseFloat(String(item.gst_amount)).toFixed(2)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-extrabold text-[#0B1F3A]">
                      ₹{parseFloat(String(item.total_amount)).toFixed(2)}
                    </td>
                    <td className="py-3.5 px-3 text-center">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                          item.payment_status === 'SUCCESS' || item.payment_status === 'PAID'
                            ? 'bg-emerald-100 text-emerald-700'
                            : item.payment_status === 'PENDING'
                            ? 'bg-amber-100 text-amber-700'
                            : item.payment_status === 'REJECTED'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                        title={item.rejection_reason ? `Reason: ${item.rejection_reason}` : undefined}
                      >
                        {item.payment_status === 'PAID' || item.payment_status === 'SUCCESS'
                          ? 'Paid'
                          : item.payment_status === 'PENDING'
                          ? 'Under Review'
                          : item.payment_status === 'REJECTED'
                          ? 'Rejected'
                          : item.payment_status}
                      </span>
                      {item.rejection_reason && (
                        <p className="text-[10px] text-rose-600 mt-0.5 max-w-[130px] truncate mx-auto" title={item.rejection_reason}>
                          {item.rejection_reason}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-right font-medium">
                      {item.invoice_no ? (
                        <button
                          onClick={() => navigate('/dashboard/invoices')}
                          className="text-[#1557B0] hover:underline font-semibold text-xs flex items-center justify-end gap-1 ml-auto cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{item.invoice_no}</span>
                        </button>
                      ) : (
                        <span className="text-gray-400 text-xs">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Reusable Manual Payment Details Modal ── */}
      <ManualPaymentDetailsModal
        isOpen={showManualDetailsModal}
        onClose={() => setShowManualDetailsModal(false)}
        settings={paymentSettings}
      />
    </div>
  );
}
