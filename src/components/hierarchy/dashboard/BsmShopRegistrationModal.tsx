import React, { useState, useEffect, useMemo } from 'react';
import {
  Store,
  User,
  Phone,
  Mail,
  MapPin,
  Building,
  FileText,
  IndianRupee,
  CheckCircle2,
  Sparkles,
  ShieldCheck,
  Receipt,
  Layers,
  Lock,
  ArrowRight,
  AlertCircle,
  RefreshCw,
  CreditCard,
  Clock,
  QrCode
} from 'lucide-react';
import Modal from '../../ui/Modal';
import Button from '../../ui/Button';
import Input from '../../ui/Input';
import Alert from '../../ui/Alert';
import Badge from '../../ui/Badge';
import { sanitizeMobileInput, isValidIndianMobile } from '../../../utils/mobileValidation';
import { getHierarchyToken } from '../../../services/hierarchyPortalService';
import ManualPaymentDetailsModal from '../../payment/ManualPaymentDetailsModal';
import { useSystemSettings } from '../../../context/SystemSettingsContext';

// @ts-ignore
import countryStateDistrict from '@coffeebeanslabs/country_state_district';
// @ts-ignore
import {
  useFetchStates,
  useFetchDistrictsByState,
  useFetchSubDistrictsByDistrict,
  useFetchVillagesBySubDistrict,
} from 'geodata-utils';

interface BsmShopRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface EventPackage {
  id: number;
  name: string;
  registration_base_fee: string | number;
  coupon_count: number;
  is_unlimited_coupons: number;
  single_coupon_price: string | number;
  gst_applicable: number;
  gst_rate: string | number;
  is_popular: number;
  status: string;
}

// ─── Razorpay Script Loader Helper ──────────────────────────────────────────
const loadRazorpayScript = (): Promise<boolean> => {
  return new Promise((resolve) => {
    if ((window as any).Razorpay) {
      return resolve(true);
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

export default function BsmShopRegistrationModal({
  isOpen,
  onClose,
  onSuccess,
}: BsmShopRegistrationModalProps) {
  const { pauseOperations } = useSystemSettings();
  const [packages, setPackages] = useState<EventPackage[]>([]);
  const [formData, setFormData] = useState({
    shop_name: '',
    owner_name: '',
    contact_no: '',
    email: '',
    address: '',
    city: '',
    district: '',
    state: '',
    stateId: '',
    districtId: '',
    taluka: '',
    country: 'India',
    pin: '1234',
    category: 'Retail Shop',
    gst_number: '',
    package_id: undefined as number | undefined,
    event_fees: 11000,
    location_id: '' as string | number,
    payment_method: 'RAZORPAY' as 'RAZORPAY' | 'MANUAL',
    transaction_id: '',
    payment_proof: '',
  });

  const [paymentSettings, setPaymentSettings] = useState<any | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [proofError, setProofError] = useState('');
  const [showPaymentDetailsModal, setShowPaymentDetailsModal] = useState(false);

  const [assignedLocations, setAssignedLocations] = useState<{ id: number; location_name: string; base_name: string }[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [paymentState, setPaymentState] = useState<
    'idle' | 'creating_order' | 'checkout' | 'verifying' | 'success' | 'failed'
  >('idle');
  const [successData, setSuccessData] = useState<any>(null);

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setProofError('');
    if (file.size > 5 * 1024 * 1024) {
      setProofError('File size exceeds 5 MB limit.');
      return;
    }

    const validExtensions = ['.jpg', '.jpeg', '.png', '.pdf'];
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!validExtensions.includes(ext)) {
      setProofError('Only JPG, PNG, and PDF files are allowed.');
      return;
    }

    setUploadingProof(true);
    try {
      const formDataUpload = new FormData();
      formDataUpload.append('file', file);

      const res = await fetch('/api/retailer/upload-payment-proof', {
        method: 'POST',
        body: formDataUpload,
      });

      const data = await res.json();
      if (res.ok && data.success && data.url) {
        setFormData((prev) => ({ ...prev, payment_proof: data.url }));
      } else {
        setProofError(data.error || 'Failed to upload proof.');
      }
    } catch (err: any) {
      setProofError(err.message || 'Network error during proof upload.');
    } finally {
      setUploadingProof(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setPaymentState('idle');
      setError('');
      setSuccessData(null);
      setShowPaymentDetailsModal(false);
      return;
    }

    const hierarchyToken = getHierarchyToken();

    const fetchActivePaymentSettings = (bsmId?: number | string, locId?: string | number) => {
      const query = new URLSearchParams();
      query.set('_t', String(Date.now()));
      if (bsmId) query.set('bsm_id', String(bsmId));
      if (locId) query.set('location_id', String(locId));

      fetch(`/api/payment-settings/active?${query.toString()}`, {
        cache: 'no-store',
        headers: hierarchyToken ? { Authorization: `Bearer ${hierarchyToken}` } : {}
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.settings) {
            setPaymentSettings(data.settings);
            const method = (data.settings.registration_payment_method || data.settings.payment_mode || 'BOTH').toUpperCase();
            const manualAvail = Boolean(data.settings.manual_payment_available ?? (data.settings.status === 'Active'));
            const razorpayAvail = Boolean(data.settings.razorpay_available ?? data.settings.razorpay_payment_available);

            if (method === 'MANUAL' && manualAvail) {
              setFormData((prev) => ({ ...prev, payment_method: 'MANUAL' }));
            } else if (method === 'RAZORPAY' && razorpayAvail) {
              setFormData((prev) => ({ ...prev, payment_method: 'RAZORPAY' }));
            } else if (method === 'BOTH') {
              if (manualAvail && !razorpayAvail) {
                setFormData((prev) => ({ ...prev, payment_method: 'MANUAL' }));
              } else if (!manualAvail && razorpayAvail) {
                setFormData((prev) => ({ ...prev, payment_method: 'RAZORPAY' }));
              }
            }
          }
        })
        .catch((err) => console.error('Failed to load payment settings in BSM Shop Modal:', err));
    };

    if (hierarchyToken) {
      setLoadingLocations(true);
      fetch('/api/hierarchy/me', {
        headers: { Authorization: `Bearer ${hierarchyToken}` }
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.user) {
            const bsmId = data.user.id;
            let chosenLocId = formData.location_id;
            if (Array.isArray(data.user.locations)) {
              setAssignedLocations(data.user.locations);
              if (data.user.locations.length === 1 && !formData.location_id) {
                chosenLocId = data.user.locations[0].id;
                setFormData((prev) => ({ ...prev, location_id: data.user.locations[0].id }));
              }
            }
            fetchActivePaymentSettings(bsmId, chosenLocId);
          } else {
            fetchActivePaymentSettings(undefined, formData.location_id);
          }
        })
        .catch((err) => {
          console.error('Failed to load BSM assigned locations:', err);
          fetchActivePaymentSettings(undefined, formData.location_id);
        })
        .finally(() => setLoadingLocations(false));
    } else {
      fetchActivePaymentSettings(undefined, formData.location_id);
    }

    fetch('/api/event-packages')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          const activeOnly = data.filter((p: EventPackage) => p.status === 'Active');
          setPackages(activeOnly.length > 0 ? activeOnly : data);
          const defaultPkg = activeOnly[0] || data[0];
          setFormData((prev) => ({
            ...prev,
            package_id: prev.package_id || defaultPkg.id,
            event_fees: prev.event_fees || Number(defaultPkg.registration_base_fee),
          }));
        }
      })
      .catch((err) => console.error('Failed to load packages in BSM Shop Modal:', err));
  }, [isOpen, formData.location_id]);

  const selectedPkg = packages.find((p) => p.id === formData.package_id) || packages[0];
  const baseFee = Number(selectedPkg ? selectedPkg.registration_base_fee : (formData.event_fees || 11000));
  const gstRate = selectedPkg && selectedPkg.gst_applicable ? Number(selectedPkg.gst_rate || 18) : 0;
  const gstAmount = Math.round((baseFee * gstRate) / 100);
  const cgst = Math.round(gstAmount / 2);
  const sgst = gstAmount - cgst;
  const grandTotal = baseFee + gstAmount;

  // ── Cascading Address Hooks & Calculations (Identical to Admin/Self) ──
  const allStates = useMemo(() => countryStateDistrict.getStatesByCountryId(1) || [], []);

  const districtsList = useMemo(() => {
    if (!formData.stateId) return [];
    return countryStateDistrict.getDistrictsByStateId(Number(formData.stateId)) || [];
  }, [formData.stateId]);

  const normalizeGeoName = (str: string): string => {
    return str
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .replace(/\b(district|dist|tehsil|taluka|village|city)\b/g, '')
      .replace(/w/g, 'v')
      .replace(/oo/g, 'u')
      .replace(/ee/g, 'i')
      .replace(/ya$/g, 'a')
      .replace(/ia$/g, 'a');
  };

  const geodataStates = useFetchStates() || [];

  const matchedGeodataStateName = useMemo(() => {
    if (!formData.stateId || geodataStates.length === 0) return '';
    const selectedStateObj = allStates.find((s: any) => String(s.id) === formData.stateId);
    if (!selectedStateObj) return '';
    const enName = selectedStateObj.en_name || selectedStateObj.name || '';
    const normSelected = normalizeGeoName(enName);
    const matched = geodataStates.find((s: string) => {
      const normS = normalizeGeoName(s);
      return normS === normSelected || normS.includes(normSelected) || normSelected.includes(normS);
    });
    return matched || enName;
  }, [formData.stateId, allStates, geodataStates]);

  const geodataDistricts = useFetchDistrictsByState(matchedGeodataStateName) || [];

  const matchedGeodataDistrictName = useMemo(() => {
    if (!formData.districtId || geodataDistricts.length === 0) return '';
    const selectedDistrictObj = districtsList.find((d: any) => String(d.id) === formData.districtId);
    if (!selectedDistrictObj) return '';
    const enName = selectedDistrictObj.en_name || selectedDistrictObj.name || '';
    const normSelected = normalizeGeoName(enName);
    const matched = geodataDistricts.find((d: string) => {
      const normD = normalizeGeoName(d);
      return normD === normSelected || normD.includes(normSelected) || normSelected.includes(normD);
    });
    return matched || enName;
  }, [formData.districtId, districtsList, geodataDistricts]);

  const talukas = useFetchSubDistrictsByDistrict(matchedGeodataStateName, matchedGeodataDistrictName) || [];
  const villages = useFetchVillagesBySubDistrict(matchedGeodataStateName, matchedGeodataDistrictName, formData.taluka) || [];

  const isGeodataLoading = useMemo(() => {
    if (formData.stateId && geodataStates.length === 0) return true;
    if (formData.districtId && matchedGeodataStateName && geodataDistricts.length === 0) return true;
    return false;
  }, [formData.stateId, formData.districtId, geodataStates, geodataDistricts, matchedGeodataStateName]);

  const handleStateChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    const selectedStateObj = allStates.find((s: any) => (s.name || s.en_name) === val);
    setFormData(prev => ({
      ...prev,
      state: val,
      stateId: selectedStateObj ? String(selectedStateObj.id) : '',
      district: '',
      districtId: '',
      taluka: '',
      city: '',
    }));
  };

  const handleDistrictChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    const selectedDistrictObj = districtsList.find((d: any) => (d.name || d.en_name) === val);
    setFormData(prev => ({
      ...prev,
      district: val,
      districtId: selectedDistrictObj ? String(selectedDistrictObj.id) : '',
      taluka: '',
      city: '',
    }));
  };

  const handleTalukaChange = (val: string) => {
    setFormData(prev => ({
      ...prev,
      taluka: val,
      city: '',
    }));
  };

  const handleCityChange = (val: string) => {
    setFormData(prev => ({
      ...prev,
      city: val,
    }));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === 'event_fees' ? Number(value) : (name === 'contact_no' ? sanitizeMobileInput(value) : value),
    }));
  };

  const handleSelectPackage = (pkg: EventPackage) => {
    setFormData((prev) => ({
      ...prev,
      package_id: pkg.id,
      event_fees: Number(pkg.registration_base_fee),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pauseOperations) {
      setError('Retailer registrations are temporarily paused by administration.');
      return;
    }
    setError('');

    if (!formData.shop_name || formData.shop_name.trim().length < 2) {
      setError('Shop name is required (minimum 2 characters)');
      return;
    }

    if (!formData.owner_name || formData.owner_name.trim().length < 2) {
      setError('Owner name is required (minimum 2 characters)');
      return;
    }

    const cleanPhone = sanitizeMobileInput(formData.contact_no);
    if (!isValidIndianMobile(cleanPhone)) {
      setError('Contact number must be a valid 10-digit mobile number starting with 6, 7, 8, or 9');
      return;
    }

    if (formData.email && formData.email.trim() !== '') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email.trim())) {
        setError('Invalid email address format');
        return;
      }
    }

    const cleanPin = (formData.pin || '1234').trim();
    if (cleanPin.length !== 4) {
      setError('Login PIN must be exactly 4 numeric digits');
      return;
    }

    if (!formData.location_id) {
      setError('Please select an authorized Territory Location for this shop');
      return;
    }

    if (!formData.address || !formData.address.trim()) {
      setError('Street address is required.');
      return;
    }

    if (!formData.state || !formData.state.trim()) {
      setError('State is required.');
      return;
    }

    if (!formData.district || !formData.district.trim()) {
      setError('District is required.');
      return;
    }

    if (!formData.taluka || !formData.taluka.trim()) {
      setError('Taluka/Tehsil is required.');
      return;
    }

    if (!formData.city || !formData.city.trim()) {
      setError('Village/City is required.');
      return;
    }

    // ── Manual Payment Flow for Silver Registration ──
    if (formData.payment_method === 'MANUAL') {
      const cleanUtr = (formData.transaction_id || '').trim();
      if (!cleanUtr) {
        setError('Please enter a valid UTR or Bank Transaction Reference number.');
        return;
      }
      if (!formData.payment_proof) {
        setError('Please upload a valid payment proof (screenshot/receipt).');
        return;
      }

      setLoading(true);
      try {
        const hierarchyToken = getHierarchyToken();
        if (!hierarchyToken) {
          setError('Silver session token not found. Please log in again to register shops.');
          setLoading(false);
          return;
        }

        const manualPayload = {
          shop_name: formData.shop_name.trim(),
          owner_name: formData.owner_name.trim(),
          contact_no: cleanPhone,
          pin: cleanPin,
          package_id: selectedPkg?.id || formData.package_id,
          address: formData.address.trim(),
          city: formData.city.trim(),
          state: formData.state.trim(),
          district: formData.district.trim(),
          taluka: formData.taluka.trim(),
          country: (formData.country || 'India').trim(),
          category: formData.category?.trim() || 'Retail Shop',
          gst_number: formData.gst_number?.trim() || undefined,
          email: formData.email?.trim() || undefined,
          location_id: Number(formData.location_id),
          transaction_id: cleanUtr,
          payment_proof: formData.payment_proof,
          terms_accepted: true,
          agreement_accepted_at: new Date().toISOString(),
          agreement_version: '2026_MAHAEVENTS_V1',
        };

        const res = await fetch('/api/retailer/manual-register', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${hierarchyToken}`,
          },
          body: JSON.stringify(manualPayload),
        });

        const data = await res.json();
        if (res.ok && data.success) {
          setSuccessData({
            isManual: true,
            retailerId: data.retailerId,
            shopName: formData.shop_name,
            ownerName: formData.owner_name,
            contactNo: cleanPhone,
            amount: grandTotal,
            packageName: selectedPkg?.name || 'Package',
            transactionId: cleanUtr,
          });
          setPaymentState('success');
        } else {
          setError(data.error || data.message || 'Failed to submit manual shop registration.');
          setPaymentState('failed');
        }
      } catch (err: any) {
        console.error('Manual registration error:', err);
        setError(err.message || 'Network error during manual shop registration.');
        setPaymentState('failed');
      } finally {
        setLoading(false);
      }
      return;
    }

    // ── Online Razorpay Flow for Silver Registration ──
    setLoading(true);
    setPaymentState('creating_order');

    try {
      // 1. Ensure Razorpay script is loaded
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        setError('Unable to load Razorpay payment gateway SDK. Please check your network connection.');
        setLoading(false);
        setPaymentState('failed');
        return;
      }

      // 2. Obtain authenticated BSM hierarchy token
      const hierarchyToken = getHierarchyToken();
      if (!hierarchyToken) {
        setError('Silver session token not found. Please log in again to register shops.');
        setLoading(false);
        setPaymentState('failed');
        return;
      }

      // 3. Create payment order via unified backend endpoint
      const orderPayload = {
        shop_name: formData.shop_name.trim(),
        owner_name: formData.owner_name.trim(),
        contact_no: cleanPhone,
        pin: cleanPin,
        package_id: selectedPkg?.id || formData.package_id,
        address: formData.address.trim(),
        city: formData.city.trim(),
        state: formData.state.trim(),
        district: formData.district.trim(),
        taluka: formData.taluka.trim(),
        country: (formData.country || 'India').trim(),
        category: formData.category?.trim() || 'Retail Shop',
        gst_number: formData.gst_number?.trim() || undefined,
        email: formData.email?.trim() || undefined,
        location_id: Number(formData.location_id),
        terms_accepted: true,
        agreement_accepted_at: new Date().toISOString(),
        agreement_version: '2026_MAHAEVENTS_V1',
      };

      const orderRes = await fetch('/api/retailer/create-payment-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${hierarchyToken}`
        },
        body: JSON.stringify(orderPayload)
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.success) {
        setError(orderData.message || orderData.error || 'Failed to initiate Razorpay payment order.');
        setLoading(false);
        setPaymentState('failed');
        return;
      }

      const { order_id, key_id, amount, currency } = orderData;
      const amountInPaise = orderData.amount_in_paise || orderData.amountInPaise || Math.round(Number(amount) * 100);

      setPaymentState('checkout');

      // 4. Open Razorpay Checkout modal
      const options = {
        key: key_id,
        amount: amountInPaise,
        currency: currency || 'INR',
        name: 'BJ Dhanlakshmi Events',
        description: `Silver Shop Registration - ${selectedPkg?.name || 'Package'}`,
        order_id: order_id,
        prefill: {
          name: formData.owner_name,
          contact: cleanPhone,
          email: formData.email || '',
        },
        theme: {
          color: '#1557B0',
        },
        handler: async function (response: any) {
          try {
            setLoading(true);
            setPaymentState('verifying');

            const verifyRes = await fetch('/api/retailer/verify-payment', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${hierarchyToken}`
              },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json();
            if (verifyRes.ok && verifyData.success) {
              setSuccessData({
                retailerId: verifyData.retailerId || verifyData.retailer_id,
                invoiceId: verifyData.invoiceId || verifyData.invoice_id,
                orderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                shopName: formData.shop_name,
                ownerName: formData.owner_name,
                contactNo: cleanPhone,
                amount: grandTotal,
                couponCount: selectedPkg?.coupon_count || 40,
                packageName: selectedPkg?.name || 'Package',
              });
              setPaymentState('success');
            } else {
              setError(verifyData.message || verifyData.error || 'Payment verification failed. If payment was deducted, registration will be reconciled automatically.');
              setPaymentState('failed');
            }
          } catch (vErr: any) {
            console.error('Payment verification network error:', vErr);
            setError('Payment verification network error. Please do not re-pay; the payment is safely recorded.');
            setPaymentState('failed');
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: function () {
            console.log('[Razorpay Checkout] Dismissed by Silver user.');
            setLoading(false);
            setPaymentState('failed');
            setError('Payment was not completed. Your shop registration has not been activated.');
          },
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on('payment.failed', function (resp: any) {
        console.error('[Razorpay Payment Failed]:', resp.error);
        const details = resp.error?.description || resp.error?.reason || 'Payment failed at Razorpay gateway. Please try again.';
        setError(details);
        setLoading(false);
        setPaymentState('failed');
      });
      rzp.open();

    } catch (err: any) {
      console.error('Error during registration checkout:', err);
      setError('An unexpected error occurred while initiating payment. Please try again.');
      setLoading(false);
      setPaymentState('failed');
    }
  };

  const handleFinishSuccess = () => {
    setFormData({
      shop_name: '',
      owner_name: '',
      contact_no: '',
      email: '',
      address: '',
      city: '',
      district: '',
      state: '',
      stateId: '',
      districtId: '',
      taluka: '',
      country: 'India',
      pin: '1234',
      category: 'Retail Shop',
      gst_number: '',
      package_id: packages[0]?.id,
      event_fees: 11000,
      location_id: assignedLocations.length === 1 ? assignedLocations[0].id : '',
      payment_method: 'RAZORPAY',
      transaction_id: '',
      payment_proof: '',
    });
    onSuccess();
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (paymentState === 'success') {
          handleFinishSuccess();
        } else {
          onClose();
        }
      }}
      title={
        <div className="flex items-center gap-2 text-[#0B1F3A]">
          <div className="w-8 h-8 rounded-lg bg-[#0B1F3A]/5 border border-[#0B1F3A]/10 flex items-center justify-center text-[#1557B0]">
            <Store className="w-4 h-4" />
          </div>
          <div>
            <div className="text-base font-bold text-[#0B1F3A]">Register New Retail Shop</div>
            <div className="text-xs text-neutral-500 font-normal">
              Onboard a merchant shop directly to your Silver territory via Razorpay
            </div>
          </div>
        </div>
      }
      size="xl"
    >
      {paymentState === 'success' && successData ? (
        successData.isManual ? (
          <div className="p-6 text-center space-y-6">
            <div className="w-16 h-16 rounded-full bg-amber-500/10 border-2 border-amber-500 flex items-center justify-center mx-auto text-amber-600 animate-pulse">
              <Clock className="w-9 h-9" />
            </div>

            <div>
              <h3 className="text-xl font-extrabold text-[#0B1F3A]">
                Registration Submitted — Payment Verification Pending
              </h3>
              <p className="text-xs text-[#5F6878] mt-1 max-w-md mx-auto">
                Your shop onboarding has been received. This shop will remain in Pending status until your manual payment is verified and approved.
              </p>
            </div>

            <div className="bg-[#F7F8FA] border border-[#DDE2E8] rounded-2xl p-5 max-w-lg mx-auto text-left space-y-3">
              <div className="flex justify-between items-center text-xs pb-2 border-b border-neutral-200">
                <span className="text-[#5F6878]">Shop Name</span>
                <span className="font-bold text-[#0B1F3A]">{successData.shopName}</span>
              </div>
              <div className="flex justify-between items-center text-xs pb-2 border-b border-neutral-200">
                <span className="text-[#5F6878]">Owner & Mobile</span>
                <span className="font-bold text-[#0B1F3A]">{successData.ownerName} ({successData.contactNo})</span>
              </div>
              <div className="flex justify-between items-center text-xs pb-2 border-b border-neutral-200">
                <span className="text-[#5F6878]">Event Package</span>
                <span className="font-bold text-[#1557B0]">{successData.packageName}</span>
              </div>
              <div className="flex justify-between items-center text-xs pb-2 border-b border-neutral-200">
                <span className="text-[#5F6878]">Total Amount</span>
                <span className="font-bold text-[#0B1F3A] font-mono">₹{successData.amount.toLocaleString('en-IN')}.00</span>
              </div>
              <div className="flex justify-between items-center text-xs pb-2 border-b border-neutral-200">
                <span className="text-[#5F6878]">Payment Method</span>
                <span className="font-bold text-amber-800">Manual (Bank Transfer / UPI)</span>
              </div>
              <div className="flex justify-between items-center text-xs pb-2 border-b border-neutral-200">
                <span className="text-[#5F6878]">UTR / Transaction ID</span>
                <span className="font-mono text-xs font-bold text-gray-800">{successData.transactionId}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-[#5F6878]">Coupons Active</span>
                <span className="font-bold text-gray-500 font-mono">0 (Credited upon approval)</span>
              </div>
            </div>

            <Button
              type="button"
              onClick={handleFinishSuccess}
              className="w-full sm:w-auto px-8 bg-[#0B1F3A] hover:bg-[#1557B0] text-white font-bold py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
            >
              <span>Done & View in Territory Shops</span>
              <ArrowRight className="w-4 h-4 ml-1.5 inline" />
            </Button>
          </div>
        ) : (
          <div className="p-6 text-center space-y-6">
            <div className="w-16 h-16 rounded-full bg-emerald-500/10 border-2 border-emerald-500 flex items-center justify-center mx-auto text-emerald-600 animate-bounce">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div>
              <h3 className="text-xl font-extrabold text-[#0B1F3A]">
                Payment Successful & Shop Registered!
              </h3>
              <p className="text-xs text-[#5F6878] mt-1 max-w-md mx-auto">
                The shop has been activated, an official GST invoice generated, and campaign lucky draw coupons have been credited.
              </p>
            </div>

            <div className="bg-[#F7F8FA] border border-[#DDE2E8] rounded-2xl p-5 max-w-lg mx-auto text-left space-y-3">
              <div className="flex justify-between items-center text-xs pb-2 border-b border-neutral-200">
                <span className="text-[#5F6878]">Shop Name</span>
                <span className="font-bold text-[#0B1F3A]">{successData.shopName}</span>
              </div>
              <div className="flex justify-between items-center text-xs pb-2 border-b border-neutral-200">
                <span className="text-[#5F6878]">Owner & Mobile</span>
                <span className="font-bold text-[#0B1F3A]">{successData.ownerName} ({successData.contactNo})</span>
              </div>
              <div className="flex justify-between items-center text-xs pb-2 border-b border-neutral-200">
                <span className="text-[#5F6878]">Event Package</span>
                <span className="font-bold text-[#1557B0]">{successData.packageName}</span>
              </div>
              <div className="flex justify-between items-center text-xs pb-2 border-b border-neutral-200">
                <span className="text-[#5F6878]">Amount Paid</span>
                <span className="font-bold text-emerald-600 font-mono">₹{successData.amount.toLocaleString('en-IN')}.00</span>
              </div>
              <div className="flex justify-between items-center text-xs pb-2 border-b border-neutral-200">
                <span className="text-[#5F6878]">Coupons Allocated</span>
                <span className="font-bold text-[#C79A3B] font-mono">{successData.couponCount} Coupons</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-[#5F6878]">Payment Reference</span>
                <span className="font-mono text-[11px] text-neutral-600">{successData.paymentId}</span>
              </div>
            </div>

            <Button
              type="button"
              onClick={handleFinishSuccess}
              className="w-full sm:w-auto px-8 bg-[#0B1F3A] hover:bg-[#1557B0] text-white font-bold py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
            >
              <span>Done & View in Territory Shops</span>
              <ArrowRight className="w-4 h-4 ml-1.5 inline" />
            </Button>
          </div>
        )
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6 pt-2">
          {error && (
            <Alert type="error" title="Registration Alert">
              {error}
            </Alert>
          )}

          {pauseOperations && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-2.5 text-xs text-amber-800">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Registrations Temporarily Paused:</span> New retailer registrations and shop provisioning are currently suspended by system administration.
              </div>
            </div>
          )}

          {/* SECTION 1: SHOP INFORMATION */}
          <div className="bg-[#F7F8FA] border border-neutral-200/80 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-neutral-200">
              <span className="w-5 h-5 rounded-full bg-[#1557B0] text-white text-[11px] font-bold flex items-center justify-center">
                1
              </span>
              <h4 className="text-xs font-bold text-[#0B1F3A] uppercase tracking-wider">
                Shop Information
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-[#1557B0]" />
                  Shop / Establishment Name <span className="text-red-500">*</span>
                </label>
                <Input
                  name="shop_name"
                  placeholder="e.g. Mahalakshmi Jewellers & Traders"
                  value={formData.shop_name}
                  onChange={handleChange}
                  required
                  disabled={loading}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1.5">
                  <Building className="w-3.5 h-3.5 text-[#1557B0]" />
                  Business Category
                </label>
                <Input
                  name="category"
                  placeholder="e.g. Retail, Grocery, Electronics"
                  value={formData.category || ''}
                  onChange={handleChange}
                  disabled={loading}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#1557B0]" />
                  GST Number (Optional)
                </label>
                <Input
                  name="gst_number"
                  placeholder="e.g. 27AAAAA0000A1Z5"
                  value={formData.gst_number || ''}
                  onChange={handleChange}
                  disabled={loading}
                />
              </div>
            </div>
          </div>

          {/* SECTION 2: OWNER & CONTACT DETAILS */}
          <div className="bg-[#F7F8FA] border border-neutral-200/80 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-neutral-200">
              <span className="w-5 h-5 rounded-full bg-[#1557B0] text-white text-[11px] font-bold flex items-center justify-center">
                2
              </span>
              <h4 className="text-xs font-bold text-[#0B1F3A] uppercase tracking-wider">
                Owner & Contact Details
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="space-y-1.5 sm:col-span-1">
                <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#1557B0]" />
                  Owner Full Name <span className="text-red-500">*</span>
                </label>
                <Input
                  name="owner_name"
                  placeholder="Owner's Name"
                  value={formData.owner_name}
                  onChange={handleChange}
                  required
                  disabled={loading}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-1">
                <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#1557B0]" />
                  Mobile Number <span className="text-red-500">*</span>
                </label>
                <Input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  maxLength={10}
                  name="contact_no"
                  placeholder="10-digit Mobile Number"
                  value={formData.contact_no}
                  onChange={handleChange}
                  required
                  disabled={loading}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-1">
                <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#1557B0]" />
                  Email Address
                </label>
                <Input
                  type="email"
                  name="email"
                  placeholder="owner@example.com"
                  value={formData.email || ''}
                  onChange={handleChange}
                  disabled={loading}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-1">
                <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#1557B0]" />
                  4-Digit Login PIN <span className="text-red-500">*</span>
                </label>
                <Input
                  type="password"
                  maxLength={4}
                  name="pin"
                  placeholder="e.g. 1234"
                  value={formData.pin || ''}
                  onChange={handleChange}
                  required
                  disabled={loading}
                />
              </div>
            </div>
          </div>

          {/* SECTION 3: TERRITORY ADDRESS */}
          <div className="bg-[#F7F8FA] border border-neutral-200/80 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-neutral-200">
              <span className="w-5 h-5 rounded-full bg-[#1557B0] text-white text-[11px] font-bold flex items-center justify-center">
                3
              </span>
              <h4 className="text-xs font-bold text-[#0B1F3A] uppercase tracking-wider">
                Territory Address
              </h4>
            </div>

            <div className="space-y-3.5">
              {/* Mandatory Assigned Territory Location */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-700 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#1557B0]" />
                    Assigned Territory Location <span className="text-red-500">*</span>
                  </span>
                  {assignedLocations.length > 0 && (
                    <span className="text-[11px] text-[#1557B0] font-medium">
                      {assignedLocations.length} location{assignedLocations.length > 1 ? 's' : ''} authorized
                    </span>
                  )}
                </label>
                <select
                  required
                  name="location_id"
                  value={formData.location_id || ''}
                  onChange={handleChange}
                  disabled={loading || loadingLocations}
                  className="w-full px-3.5 py-2.5 bg-white border border-neutral-200 rounded-xl text-xs sm:text-sm font-medium text-neutral-800 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0] disabled:bg-neutral-100 disabled:text-neutral-400"
                >
                  <option value="">
                    {loadingLocations
                      ? 'Loading assigned locations...'
                      : assignedLocations.length === 0
                      ? 'No locations assigned to your Silver account'
                      : '-- Select Authorized Territory Location * --'}
                  </option>
                  {assignedLocations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.location_name}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-neutral-500">
                  Select which of your authorized territory locations this shop operates within.
                </p>
              </div>

              {/* 1. Full Street Address * (Full Width) */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#1557B0]" />
                  Full Street Address <span className="text-red-500">*</span>
                </label>
                <Input
                  name="address"
                  required
                  placeholder="Shop No, Building, Street"
                  value={formData.address || ''}
                  onChange={handleChange}
                  disabled={loading}
                />
              </div>

              {/* 2. State * and 3. District * (2 Columns) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-neutral-700 block">
                    State <span className="text-red-500">*</span>
                  </label>
                  <Input
                    name="state"
                    required
                    placeholder="Enter State"
                    value={formData.state}
                    onChange={handleChange}
                    disabled={loading}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-neutral-700 block">
                    District <span className="text-red-500">*</span>
                  </label>
                  <Input
                    name="district"
                    required
                    placeholder="Enter District"
                    value={formData.district}
                    onChange={handleChange}
                    disabled={loading}
                  />
                </div>
              </div>

              {/* 4. Taluka / Tehsil *, 5. Village / City *, 6. Country (3 Columns) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {/* Taluka / Tehsil */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-neutral-700 block">
                    Taluka / Tehsil <span className="text-red-500">*</span>
                  </label>
                  <Input
                    name="taluka"
                    required
                    placeholder="Enter Taluka / Tehsil"
                    value={formData.taluka}
                    onChange={handleChange}
                    disabled={loading}
                  />
                </div>

                {/* Village / City */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-neutral-700 block">
                    Village / City <span className="text-red-500">*</span>
                  </label>
                  <Input
                    name="city"
                    required
                    placeholder="Enter Village / City"
                    value={formData.city}
                    onChange={handleChange}
                    disabled={loading}
                  />
                </div>

                {/* Country */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-neutral-700 block">
                    Country
                  </label>
                  <input
                    type="text"
                    readOnly
                    disabled
                    value="India"
                    className="w-full px-3.5 py-2.5 bg-neutral-100 border border-neutral-200 rounded-xl text-xs sm:text-sm font-medium text-neutral-500 cursor-not-allowed"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 4: EVENT PACKAGE SELECTION */}
          <div className="bg-[#F7F8FA] border border-neutral-200/80 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-200">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#1557B0] text-white text-[11px] font-bold flex items-center justify-center">
                  4
                </span>
                <h4 className="text-xs font-bold text-[#0B1F3A] uppercase tracking-wider">
                  Select Event Package
                </h4>
              </div>
              <span className="text-[11px] text-neutral-500 font-medium">
                Authoritative tiers from database
              </span>
            </div>

            {packages.length === 0 ? (
              <div className="p-4 text-center text-xs text-neutral-500">
                Loading available event packages...
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {packages.map((pkg) => {
                  const isSelected = (formData.package_id || selectedPkg?.id) === pkg.id;
                  const pkgBase = Number(pkg.registration_base_fee);
                  const pkgGst = pkg.gst_applicable ? Math.round((pkgBase * Number(pkg.gst_rate || 18)) / 100) : 0;
                  const pkgTotal = pkgBase + pkgGst;

                  return (
                    <div
                      key={pkg.id}
                      onClick={() => handleSelectPackage(pkg)}
                      className={`relative cursor-pointer rounded-xl p-3.5 border transition-all duration-200 ${
                        isSelected
                          ? 'border-[#1557B0] bg-[#1557B0]/5 ring-2 ring-[#1557B0]/20 shadow-sm'
                          : 'border-neutral-200 bg-white hover:border-[#1557B0]/40'
                      }`}
                    >
                      {pkg.is_popular === 1 && (
                        <div className="absolute -top-2.5 right-2">
                          <span className="bg-[#C79A3B] text-white text-[9px] font-bold px-2 py-0.5 rounded-full shadow-xs uppercase tracking-wider">
                            Popular
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-xs font-bold text-[#0B1F3A] truncate">
                          {pkg.name}
                        </span>
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-[#1557B0] shrink-0" />
                        )}
                      </div>

                      <div className="text-base font-extrabold text-[#0B1F3A] font-mono">
                        ₹{pkgTotal.toLocaleString('en-IN')}
                      </div>

                      <div className="text-[11px] text-neutral-500 flex items-center justify-between mt-2 pt-2 border-t border-neutral-100">
                        <span>Coupons:</span>
                        <span className="font-semibold text-neutral-800">
                          {pkg.is_unlimited_coupons ? 'Unlimited' : `${pkg.coupon_count} coupons`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* SECTION 5: PAYMENT METHOD SELECTION */}
          <div className="bg-[#F7F8FA] border border-neutral-200/80 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-200">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#1557B0] text-white text-[11px] font-bold flex items-center justify-center">
                  5
                </span>
                <h4 className="text-xs font-bold text-[#0B1F3A] uppercase tracking-wider">
                  Payment Method
                </h4>
              </div>
            </div>

            {/* Payment Method Selection (Obeying Admin Global Payment Setting) */}
            {(() => {
              const configMethod = (paymentSettings?.registration_payment_method || 'BOTH').toUpperCase();
              const manualAvailable = Boolean(paymentSettings?.manual_payment_available ?? (paymentSettings?.status === 'Active'));
              const isRazorpayAllowed = configMethod === 'RAZORPAY' || configMethod === 'BOTH';
              const isManualAllowed = (configMethod === 'MANUAL' || configMethod === 'BOTH') && manualAvailable;
              const isManualDisabled = configMethod === 'MANUAL' && !manualAvailable;

              if (isManualDisabled) {
                return (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
                    <strong>Manual Payment Unavailable:</strong> Platform manual payment details are currently inactive.
                  </div>
                );
              }

              if (isRazorpayAllowed && isManualAllowed) {
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, payment_method: 'RAZORPAY' }))}
                      className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all cursor-pointer ${
                        formData.payment_method === 'RAZORPAY'
                          ? 'border-[#1557B0] bg-blue-50/50 text-[#0B1F3A] ring-2 ring-[#1557B0]/20'
                          : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                      }`}
                    >
                      <CreditCard className={`w-4 h-4 mt-0.5 shrink-0 ${formData.payment_method === 'RAZORPAY' ? 'text-[#1557B0]' : 'text-neutral-400'}`} />
                      <div>
                        <p className="text-xs font-bold">Online Gateway (Razorpay)</p>
                        <p className="text-[11px] text-neutral-500">Instant activation & coupons</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, payment_method: 'MANUAL' }))}
                      className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all cursor-pointer ${
                        formData.payment_method === 'MANUAL'
                          ? 'border-[#C79A3B] bg-amber-50/50 text-[#0B1F3A] ring-2 ring-[#C79A3B]/30'
                          : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                      }`}
                    >
                      <Building className={`w-4 h-4 mt-0.5 shrink-0 ${formData.payment_method === 'MANUAL' ? 'text-[#C79A3B]' : 'text-neutral-400'}`} />
                      <div>
                        <p className="text-xs font-bold">Manual Payment (Bank / UPI)</p>
                        <p className="text-[11px] text-neutral-500">UTR & proof verification</p>
                      </div>
                    </button>
                  </div>
                );
              }

              if (isRazorpayAllowed && !isManualAllowed) {
                return (
                  <div className="p-3.5 bg-blue-50/60 border border-blue-200 rounded-xl flex items-center justify-between text-xs">
                    <span className="font-bold text-[#0B1F3A] flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-[#1557B0]" />
                      <span>Payment Method: Online Razorpay Gateway</span>
                    </span>
                    <Badge variant="success" size="sm">Online</Badge>
                  </div>
                );
              }

              if (isManualAllowed && !isRazorpayAllowed) {
                return (
                  <div className="p-3.5 bg-amber-50/60 border border-amber-200 rounded-xl flex items-center justify-between text-xs">
                    <span className="font-bold text-[#0B1F3A] flex items-center gap-2">
                      <Building className="w-4 h-4 text-[#C79A3B]" />
                      <span>Payment Method: Manual Bank Transfer</span>
                    </span>
                    <Badge variant="warning" size="sm">Manual</Badge>
                  </div>
                );
              }

              return null;
            })()}

            {formData.payment_method === 'MANUAL' && (
              <div className="bg-amber-50/40 border border-amber-200/80 rounded-xl p-3.5 space-y-4 pt-3">
                {/* Prominent Payment Details Action Bar */}
                <div className="p-3.5 bg-white border border-amber-200 rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B1F3A]">
                      <Building className="w-4 h-4 text-[#C79A3B]" />
                      <span>Payment Method: Manual Bank Transfer</span>
                    </div>
                    <p className="text-[11px] text-neutral-500">
                      Scan platform QR code or transfer directly to bank details.
                    </p>
                  </div>
                  <button
                    type="button"
                    id="bsm-view-payment-details-btn"
                    onClick={() => setShowPaymentDetailsModal(true)}
                    className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0B1F3A] hover:bg-[#1557B0] text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer border border-[#0B1F3A] whitespace-nowrap"
                  >
                    <QrCode className="w-4 h-4 text-[#C79A3B] shrink-0" />
                    <span>View Payment Details</span>
                  </button>
                </div>

                {/* UTR Input */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1">
                    UTR / Bank Reference / Transaction ID <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required={formData.payment_method === 'MANUAL'}
                    maxLength={100}
                    placeholder="e.g. UTR123456789012 or IMPS Reference"
                    value={formData.transaction_id}
                    onChange={(e) => setFormData((prev) => ({ ...prev, transaction_id: e.target.value }))}
                    className="w-full px-3.5 py-2 border border-neutral-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 bg-white"
                  />
                </div>

                {/* Payment Proof Receipt */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1">
                    Payment Receipt / Screenshot <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf"
                    required={formData.payment_method === 'MANUAL' && !formData.payment_proof}
                    onChange={handleProofUpload}
                    disabled={uploadingProof}
                    className="w-full text-xs text-neutral-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#1557B0] file:text-white hover:file:bg-[#124690] cursor-pointer"
                  />
                  {uploadingProof && (
                    <p className="text-xs text-blue-600 mt-1 flex items-center gap-1">
                      <span className="w-3 h-3 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                      Uploading proof document...
                    </p>
                  )}
                  {proofError && (
                    <p className="text-xs text-red-600 mt-1">{proofError}</p>
                  )}
                  {formData.payment_proof && !uploadingProof && (
                    <p className="text-xs text-emerald-700 mt-1 flex items-center gap-1 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Proof uploaded successfully ({formData.payment_proof.split('/').pop()})
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* SECTION 6: AUTHORITATIVE FINANCIAL SUMMARY */}
          <div className="bg-[#F7F8FA] border border-neutral-200/80 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-200">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#1557B0]" />
                <h4 className="text-xs font-bold text-[#0B1F3A] uppercase tracking-wider">
                  Payment Breakdown (Authoritative)
                </h4>
              </div>
              <Badge
                variant={formData.payment_method === 'MANUAL' ? 'warning' : 'success'}
                className={`text-[10px] ${
                  formData.payment_method === 'MANUAL'
                    ? 'text-amber-800 bg-amber-50 border-amber-200'
                    : 'text-emerald-700 bg-emerald-50 border-emerald-200'
                }`}
              >
                {formData.payment_method === 'MANUAL' ? 'Manual Verification' : 'Razorpay Protected'}
              </Badge>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-neutral-600">
                <span>Selected Package:</span>
                <span className="font-semibold text-neutral-900">{selectedPkg?.name || 'Standard'}</span>
              </div>
              <div className="flex items-center justify-between text-neutral-600">
                <span>Registration Base Fee:</span>
                <span className="font-semibold text-neutral-900">₹{baseFee.toLocaleString('en-IN')}.00</span>
              </div>

              {selectedPkg && selectedPkg.gst_applicable ? (
                <>
                  <div className="flex items-center justify-between text-neutral-600">
                    <span>CGST ({gstRate / 2}%):</span>
                    <span className="font-semibold text-neutral-900">₹{cgst.toLocaleString('en-IN')}.00</span>
                  </div>
                  <div className="flex items-center justify-between text-neutral-600">
                    <span>SGST ({gstRate / 2}%):</span>
                    <span className="font-semibold text-neutral-900">₹{sgst.toLocaleString('en-IN')}.00</span>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between text-neutral-500">
                  <span>GST ({gstRate}%):</span>
                  <span>₹0.00 (Exempted)</span>
                </div>
              )}

              <div className="pt-2 border-t border-neutral-200 flex items-center justify-between text-sm font-bold text-[#0B1F3A]">
                <span>Total Payable ({formData.payment_method === 'MANUAL' ? 'Manual Transfer' : 'incl. GST'}):</span>
                <span className="text-base text-[#1557B0] font-mono">
                  ₹{grandTotal.toLocaleString('en-IN')}.00
                </span>
              </div>
            </div>
          </div>

          {/* SECTION 7: CONFIRMATION CTA & SUMMARY */}
          <div className="bg-[#0B1F3A] text-white rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-lg">
            <div className="space-y-0.5 text-center sm:text-left">
              <div className="text-xs text-neutral-300 uppercase tracking-wider font-semibold flex items-center justify-center sm:justify-start gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#C79A3B]" />
                Official Silver Registration
              </div>
              <div className="text-base font-bold text-white font-mono">
                Grand Total: ₹{grandTotal.toLocaleString('en-IN')}.00
              </div>
              <div className="text-[11px] text-neutral-400">
                {formData.payment_method === 'MANUAL'
                  ? 'Manual submission will be saved in Pending status under your Silver account awaiting verification.'
                  : 'Secured via Razorpay. Automatically assigned to your Silver territory upon payment.'}
              </div>
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={loading}
                className="flex-1 sm:flex-none border-white/20 text-white hover:bg-white/10 hover:text-white"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={pauseOperations || loading || (formData.payment_method === 'MANUAL' && (!formData.transaction_id || !formData.payment_proof || uploadingProof))}
                className="flex-1 sm:flex-none bg-[#1557B0] hover:bg-[#1557B0]/90 text-white font-bold px-6 shadow-md"
              >
                {pauseOperations
                  ? 'Registrations Temporarily Paused'
                  : loading && formData.payment_method === 'MANUAL'
                  ? 'Submitting Registration...'
                  : paymentState === 'creating_order'
                  ? 'Creating Payment Order...'
                  : paymentState === 'verifying'
                  ? 'Verifying Payment...'
                  : paymentState === 'checkout'
                  ? 'Complete Payment...'
                  : paymentState === 'failed'
                  ? `Retry Payment (₹${grandTotal.toLocaleString('en-IN')})`
                  : formData.payment_method === 'MANUAL'
                  ? `Submit Registration (₹${grandTotal.toLocaleString('en-IN')})`
                  : `Proceed to Payment (₹${grandTotal.toLocaleString('en-IN')})`}
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* Manual Payment Details Modal (Centered Above Registration Form) */}
      <ManualPaymentDetailsModal
        isOpen={showPaymentDetailsModal}
        onClose={() => setShowPaymentDetailsModal(false)}
        settings={paymentSettings}
      />
    </Modal>
  );
}
