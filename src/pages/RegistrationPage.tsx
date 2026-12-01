import { useState, useRef, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Store,
  MapPin,
  Lock,
  CheckCircle2,
  Upload,
  Phone,
  Camera,
  X,
  CreditCard,
  FileText,
  Download,
  Check,
  ArrowRight,
  ShieldCheck,
  Copy,
  Clock,
  ExternalLink,
  QrCode,
  Building,
  AlertCircle,
  Info,
  RefreshCw,
  RotateCcw,
  Trash2
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { motion } from 'motion/react';
import { formatISTDate } from '../utils/timezone';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';
import { sanitizeMobileInput, isValidIndianMobile } from '../utils/mobileValidation';

// ─── Razorpay Script Loader ──────────────────────────────────────────────────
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

// ─── Geo Data ───────────────────────────────────────────────────────────────
// @ts-ignore
import countryStateDistrict from '@coffeebeanslabs/country_state_district';
// @ts-ignore
import {
  useFetchStates,
  useFetchDistrictsByState,
  useFetchSubDistrictsByDistrict,
  useFetchVillagesBySubDistrict,
} from 'geodata-utils';

// ─── Design System & Layout ─────────────────────────────────────────────────
import { RegistrationLayout } from '../components/layout/registration/RegistrationLayout';
import SearchableSelect from '../components/SearchableSelect';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { RESELLER_FEATURE_ENABLED } from '../config/features';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import ManualPaymentDetailsModal from '../components/payment/ManualPaymentDetailsModal';
import { ManualPaymentInstructions } from '../components/payment/ManualPaymentInstructions';
import { useSystemSettings } from '../context/SystemSettingsContext';
import { ApprovedRetailerAgreement } from '../components/registration/ApprovedRetailerAgreement';
import { downloadRetailerAgreementPdf, RetailerAgreementPdfData } from '../utils/retailerAgreementPdf';

export default function RegistrationPage() {
  const { t } = useTranslation();
  const { pauseOperations } = useSystemSettings();

  // ── Steps & UI State ────────────────────────────────────────────────────────
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);

  // ── Storefront Photo & Webcam State ─────────────────────────────────────────
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);

  // ── Form State ──────────────────────────────────────────────────────────────
  const [formData, setFormData] = useState({
    shop_name: '',
    address: '',
    owner_name: '',
    contact_no: '',
    pin: '',
    confirm_pin: '',
    category: '',
    gst_number: '',
    email: '',
    stateId: '',
    stateName: '',
    districtId: '',
    districtName: '',
    taluka: '',
    city: '',
    country: 'India',
    package_id: null as number | null,
    event_fees: '',
    role: 'Retailer',
    referred_by: '',
    commission_level: '1',
  });

  const [generatedRefId, setGeneratedRefId] = useState('');

  // ── Dynamic Event Packages State ────────────────────────────────────────────
  const [packages, setPackages] = useState<any[]>([]);
  const [packagesLoading, setPackagesLoading] = useState<boolean>(true);

  // ── Finalization Result State ───────────────────────────────────────────────
  const [finalizationResult, setFinalizationResult] = useState<any>(null);

  // ── BSM Registration Reference & Identity State ─────────────────────────────
  const [registrationRef, setRegistrationRef] = useState<string>('');
  const [bsmInfo, setBsmInfo] = useState<{ id: number; name: string; role: string; status: string; locations?: any[] } | null>(null);
  const [bsmLoading, setBsmLoading] = useState<boolean>(true);
  const [bsmError, setBsmError] = useState<string>('');
  // For Flow 1 (Normal Registration without ?ref)
  const [activeBsms, setActiveBsms] = useState<any[]>([]);
  const [selectedBsmId, setSelectedBsmId] = useState<string>('');
  const [activeBsmsLoading, setActiveBsmsLoading] = useState<boolean>(false);

  // Territory Location State (BSM Location Assignment)
  const [bsmLocations, setBsmLocations] = useState<{ id: number; location_name: string; base_name: string }[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<string>('');
  const [bsmLocationsLoading, setBsmLocationsLoading] = useState<boolean>(false);

  // ── Manual Payment State ────────────────────────────────────────────────────
  const [paymentMethod, setPaymentMethod] = useState<'RAZORPAY' | 'MANUAL' | null>(null);
  const [paymentSettings, setPaymentSettings] = useState<any | null>(null);
  const [paymentSettingsError, setPaymentSettingsError] = useState<string>('');
  const paymentSettingsRequestIdRef = useRef<number>(0);
  const [loadingSettings, setLoadingSettings] = useState<boolean>(false);
  const [manualUtr, setManualUtr] = useState<string>('');
  const [manualProofUrl, setManualProofUrl] = useState<string>('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [uploadingProof, setUploadingProof] = useState<boolean>(false);
  const [proofUploadError, setProofUploadError] = useState<string>('');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [manualSubmitting, setManualSubmitting] = useState<boolean>(false);
  const [manualRegistrationResult, setManualRegistrationResult] = useState<any | null>(null);
  const [showManualDetailsModal, setShowManualDetailsModal] = useState<boolean>(false);

  const copyToClipboard = (field: string, text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text.trim());
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const fetchPaymentSettings = async (force: boolean = false) => {
    if (paymentSettings && !force) return;
    const currentRequestId = ++paymentSettingsRequestIdRef.current;
    if (force) {
      setPaymentSettings(null);
      setPaymentMethod(null);
    }
    setLoadingSettings(true);
    setPaymentSettingsError('');

    try {
      const searchParams = new URLSearchParams(window.location.search);
      const refParam = searchParams.get('ref') || registrationRef || '';
      const bsmParam = selectedBsmId || (bsmInfo?.id ? String(bsmInfo.id) : '');
      const locationParam = selectedLocationId || '';

      const query = new URLSearchParams();
      query.set('_t', String(Date.now()));
      if (refParam) query.set('ref', refParam);
      if (bsmParam) query.set('bsm_id', bsmParam);
      if (locationParam) query.set('location_id', locationParam);

      const res = await fetch(`/api/payment-settings/active?${query.toString()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' }
      });
      const data = await res.json();

      // Guard against race conditions from rapid BSM switching
      if (currentRequestId !== paymentSettingsRequestIdRef.current) {
        return;
      }

      if (!res.ok || !data.success) {
        setPaymentSettings(null);
        setPaymentMethod(null);
        setPaymentSettingsError(
          data.error || data.message || 'Payment methods could not be loaded for the selected territory.'
        );
        return;
      }

      if (data.settings) {
        const settings = data.settings;
        const configMethod = (settings.registration_payment_method || settings.payment_mode || 'BOTH').toUpperCase();
        const isPaymentAvail = settings.payment_available !== false && configMethod !== 'NONE';
        const isManualAvail = Boolean(settings.manual_payment_available ?? (settings.status === 'Active'));
        const isRazorpayAvail = Boolean(settings.razorpay_available ?? settings.razorpay_payment_available);

        if (!isPaymentAvail) {
          setPaymentSettings(settings);
          setPaymentMethod(null);
          setPaymentSettingsError(
            settings.error || settings.message || data.error || data.message ||
            'Payment methods are not yet configured for this Silver manager territory.'
          );
          return;
        }

        setPaymentSettings(settings);
        setPaymentSettingsError('');

        if (configMethod === 'MANUAL') {
          if (isManualAvail) {
            setPaymentMethod('MANUAL');
          } else {
            setPaymentMethod(null);
          }
        } else if (configMethod === 'RAZORPAY') {
          if (isRazorpayAvail) {
            setPaymentMethod('RAZORPAY');
          } else {
            setPaymentMethod(null);
          }
        } else if (configMethod === 'BOTH') {
          if (!isManualAvail && isRazorpayAvail) {
            setPaymentMethod('RAZORPAY');
          } else if (isManualAvail && !isRazorpayAvail) {
            setPaymentMethod('MANUAL');
          } else if (!isManualAvail && !isRazorpayAvail) {
            setPaymentMethod(null);
          } else {
            // Require user to choose an option; preserve current choice if already selected
            setPaymentMethod((prev) => (prev === 'RAZORPAY' || prev === 'MANUAL' ? prev : null));
          }
        } else {
          setPaymentMethod(null);
        }
      }
    } catch (err: any) {
      if (currentRequestId === paymentSettingsRequestIdRef.current) {
        console.error('Failed to load payment settings:', err);
        setPaymentSettings(null);
        setPaymentMethod(null);
        setPaymentSettingsError('Unable to connect to payment services. Please check your connection.');
      }
    } finally {
      if (currentRequestId === paymentSettingsRequestIdRef.current) {
        setLoadingSettings(false);
      }
    }
  };

  useEffect(() => {
    fetchPaymentSettings(true);
  }, [selectedBsmId, selectedLocationId, registrationRef, bsmInfo?.id]);

  useEffect(() => {
    if (step === 2 || step === 3) {
      fetchPaymentSettings(true);
    }
  }, [step]);

  const handleProofFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setProofUploadError('');
    if (file.size > 5 * 1024 * 1024) {
      setProofUploadError('File size exceeds 5 MB limit. Please upload a smaller file.');
      return;
    }

    const validExtensions = ['.jpg', '.jpeg', '.png', '.pdf'];
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!validExtensions.includes(ext)) {
      setProofUploadError('Invalid format. Only JPG, JPEG, PNG, and PDF files are allowed.');
      return;
    }

    setProofFile(file);
    setUploadingProof(true);

    try {
      const uploadData = new FormData();
      uploadData.append('file', file);

      const res = await fetch('/api/retailer/upload-payment-proof', {
        method: 'POST',
        body: uploadData,
      });

      const data = await res.json();
      if (res.ok && data.success && data.url) {
        setManualProofUrl(data.url);
      } else {
        setProofUploadError(data.error || 'Failed to upload payment proof.');
        setManualProofUrl('');
      }
    } catch (err: any) {
      setProofUploadError(err.message || 'Network error during upload.');
      setManualProofUrl('');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleManualPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualSubmitting(true);
    setError('');

    if (registrationRef && !bsmInfo) {
      setError(bsmError || 'Shop registration requires a valid Silver registration link.');
      setStep(1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setManualSubmitting(false);
      return;
    }

    if (!registrationRef && !selectedBsmId) {
      setError('Please select an authorized Silver Manager.');
      setStep(1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setManualSubmitting(false);
      return;
    }

    if (!selectedLocationId) {
      setError('Please select an authorized Territory Location for your shop.');
      setStep(1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setManualSubmitting(false);
      return;
    }

    const cleanUtr = manualUtr.trim();
    if (!cleanUtr) {
      setError('Transaction ID / UTR Number is required for manual payment.');
      setManualSubmitting(false);
      return;
    }
    if (cleanUtr.length > 100) {
      setError('Transaction ID / UTR Number cannot exceed 100 characters.');
      setManualSubmitting(false);
      return;
    }

    if (!manualProofUrl) {
      setError('Payment proof receipt is required. Please upload your payment screenshot or PDF.');
      setManualSubmitting(false);
      return;
    }

    if (!termsAccepted) {
      setError('Please read and accept the Retailer Agreement to continue.');
      setManualSubmitting(false);
      const termsElem = document.getElementById('accept_terms');
      if (termsElem) {
        termsElem.scrollIntoView({ behavior: 'smooth', block: 'center' });
        termsElem.focus();
      }
      return;
    }

    try {
      const payload: any = {
        shop_name: formData.shop_name.trim(),
        address: formData.address.trim(),
        owner_name: formData.owner_name.trim(),
        contact_no: formData.contact_no.trim(),
        pin: formData.pin.trim(),
        category: formData.category,
        gst_number: formData.gst_number ? formData.gst_number.trim() : undefined,
        email: formData.email ? formData.email.trim() : undefined,
        state: formData.stateName,
        district: formData.districtName,
        taluka: formData.taluka,
        city: formData.city,
        country: formData.country,
        package_id: formData.package_id || selectedPackage?.id,
        photo_url: photoPreview || undefined,
        location_id: Number(selectedLocationId),
        bsm_id: registrationRef ? undefined : (selectedBsmId ? Number(selectedBsmId) : undefined),
        registrationRef: registrationRef || undefined,
        transaction_id: cleanUtr,
        payment_proof: manualProofUrl,
        role: formData.role,
        referred_by: formData.referred_by ? formData.referred_by.trim() : undefined,
        terms_accepted: true,
        agreement_accepted_at: new Date().toISOString(),
        agreement_version: '2026_MAHAEVENTS_V1',
      };

      const res = await fetch('/api/retailer/manual-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setManualRegistrationResult(data);
        setStep(3);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setError(data.error || data.message || 'Failed to submit manual payment registration.');
      }
    } catch (err: any) {
      console.error('Manual registration submission error:', err);
      setError('An unexpected error occurred while submitting your registration. Please try again.');
    } finally {
      setManualSubmitting(false);
    }
  };

  useEffect(() => {
    fetch('/api/event-packages')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setPackages(data);
          const popular = data.find((p: any) => p.is_popular) || data[0];
          setFormData((prev) => ({
            ...prev,
            package_id: popular.id,
            event_fees: String(popular.registration_base_fee),
          }));
        }
      })
      .catch((err) => console.error('Failed to fetch event packages:', err))
      .finally(() => setPackagesLoading(false));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref) {
      setRegistrationRef(ref);
      resolveBsmLink(ref);
    } else {
      // Flow 1: Normal registration — load active BSMs for selection
      setBsmLoading(false);
      setActiveBsmsLoading(true);
      fetch('/api/bsms/active')
        .then((res) => res.json())
        .then((data) => {
          if (data.success && Array.isArray(data.bsms)) {
            setActiveBsms(data.bsms);
            if (data.bsms.length === 1) {
              setSelectedBsmId(String(data.bsms[0].id));
            }
          }
        })
        .catch((err) => console.error('Failed to fetch active BSMs:', err))
        .finally(() => setActiveBsmsLoading(false));
    }
  }, []);

  // Flow 1: When selected BSM changes, dynamically fetch assigned locations
  useEffect(() => {
    if (registrationRef) return;
    if (!selectedBsmId) {
      setBsmLocations([]);
      setSelectedLocationId('');
      setPaymentSettings(null);
      setPaymentMethod(null);
      return;
    }
    // Prevent previous ZSM's payment details from lingering while fetching for newly selected BSM
    setPaymentSettings(null);
    setPaymentMethod(null);
    setBsmLocationsLoading(true);
    fetch(`/api/locations?bsm_id=${selectedBsmId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.locations)) {
          setBsmLocations(data.locations);
          if (data.locations.length === 1) {
            setSelectedLocationId(String(data.locations[0].id));
          } else {
            setSelectedLocationId('');
          }
        } else {
          setBsmLocations([]);
          setSelectedLocationId('');
        }
      })
      .catch((err) => {
        console.error('Failed to load locations for BSM:', err);
        setBsmLocations([]);
        setSelectedLocationId('');
      })
      .finally(() => setBsmLocationsLoading(false));
  }, [selectedBsmId, registrationRef]);

  const resolveBsmLink = async (refToken: string) => {
    setBsmLoading(true);
    setBsmError('');
    try {
      const res = await fetch(`/api/shop-registration/resolve?ref=${encodeURIComponent(refToken)}`);
      const data = await res.json();
      if (res.ok && data.success && data.bsm) {
        setBsmInfo(data.bsm);
        if (Array.isArray(data.bsm.locations)) {
          setBsmLocations(data.bsm.locations);
          if (data.bsm.locations.length === 1) {
            setSelectedLocationId(String(data.bsm.locations[0].id));
          }
        }
      } else {
        setBsmError(data.message || 'Invalid shop registration link.');
        setBsmInfo(null);
        setBsmLocations([]);
        setSelectedLocationId('');
      }
    } catch {
      setBsmError('Unable to verify the registration link. Please check your network connection.');
      setBsmInfo(null);
      setBsmLocations([]);
      setSelectedLocationId('');
    } finally {
      setBsmLoading(false);
    }
  };

  // ── Geo-Data Derivations ────────────────────────────────────────────────────
  const allStates = useMemo(() => countryStateDistrict.getStatesByCountryId(1), []);

  const districtsList = useMemo(() => {
    if (!formData.stateId) return [];
    return countryStateDistrict.getDistrictsByStateId(Number(formData.stateId));
  }, [formData.stateId]);

  const normalizeNameForMatching = (str: string): string => {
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
    const enName = selectedStateObj.en_name || selectedStateObj.name;
    const normSelected = normalizeNameForMatching(enName);
    const matched = geodataStates.find((s: string) => {
      const normS = normalizeNameForMatching(s);
      return normS === normSelected || normS.includes(normSelected) || normSelected.includes(normS);
    });
    return matched || enName;
  }, [formData.stateId, allStates, geodataStates]);

  const geodataDistricts = useFetchDistrictsByState(matchedGeodataStateName) || [];

  const matchedGeodataDistrictName = useMemo(() => {
    if (!formData.districtId || geodataDistricts.length === 0) return '';
    const selectedDistrictObj = districtsList.find((d: any) => String(d.id) === formData.districtId);
    if (!selectedDistrictObj) return '';
    const enName = selectedDistrictObj.en_name || selectedDistrictObj.name;
    const normSelected = normalizeNameForMatching(enName);
    const matched = geodataDistricts.find((d: string) => {
      const normD = normalizeNameForMatching(d);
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

  // ── Localized Names Helper ──────────────────────────────────────────────────
  const currentLanguage = i18n.resolvedLanguage || 'en';

  const localName = (obj: {
    en_name?: string;
    hi_name?: string;
    mr_name?: string;
    name: string;
  }) => {
    if (currentLanguage === 'hi' && obj.hi_name) return obj.hi_name;
    if (currentLanguage === 'mr' && obj.mr_name) return obj.mr_name;
    return obj.en_name || obj.name;
  };

  // ── Dynamic Selected Package ───────────────────────────────────────────────
  const selectedPackage =
    packages.find((p) => p.id === formData.package_id) ||
    packages.find((p) => Number(p.registration_base_fee) === Number(formData.event_fees));

  // ── Photo Upload & Webcam Handlers ──────────────────────────────────────────
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => setPhotoPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const startCamera = async (targetFacing: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    setCameraLoading(true);

    // Stop existing stream if any
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }

    if (!navigator?.mediaDevices?.getUserMedia) {
      setCameraError('Camera API is not supported or page is not in a secure context (HTTPS/localhost).');
      setCameraLoading(false);
      setShowCamera(true);
      return;
    }

    setShowCamera(true);

    try {
      let mediaStream: MediaStream;
      try {
        // Try ideal facingMode first (with mobile 720p ideal)
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: targetFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (e) {
        console.warn('Ideal facingMode constraint failed, falling back to basic video constraint:', e);
        // Fallback to basic video constraint (guarantees desktop webcam works without OverconstrainedError)
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      setStream(mediaStream);
      setFacingMode(targetFacing);
    } catch (err: any) {
      console.error('Camera access error:', err);
      let msg = 'Camera not accessible. Please verify camera permissions in your browser.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        msg = 'Camera permission was denied. Please allow camera access in your browser site settings.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        msg = 'No camera device found on this system.';
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        msg = 'Camera is already in use by another application or tab.';
      } else if (err.name === 'OverconstrainedError') {
        msg = 'Requested camera mode is not supported by your device hardware.';
      } else if (err.name === 'SecurityError') {
        msg = 'Camera access requires a secure connection (HTTPS or localhost).';
      }
      setCameraError(msg);
    } finally {
      setCameraLoading(false);
    }
  };

  // Switch between front and rear cameras
  const switchCamera = () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    startCamera(nextFacing);
  };

  // Reliable stream attachment and playback
  useEffect(() => {
    if (!showCamera || !stream || !videoRef.current) return;

    const videoEl = videoRef.current;
    videoEl.srcObject = stream;
    videoEl.muted = true; // Crucial for Chrome/Android autoplay policies

    const playPromise = videoEl.play();
    if (playPromise !== undefined) {
      playPromise.catch((err) => {
        console.warn('Video play was prevented or interrupted:', err);
      });
    }

    return () => {
      if (videoEl) {
        videoEl.srcObject = null;
      }
    };
  }, [showCamera, stream]);

  // Clean up media tracks on unmount
  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [stream]);

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;

    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;

    if (width === 0 || height === 0) {
      setCameraError('Camera stream is still initializing. Please wait a moment and try again.');
      return;
    }

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);

    try {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      if (dataUrl && dataUrl.length > 100) {
        setPhotoPreview(dataUrl);
        stopCamera();
      } else {
        setCameraError('Failed to capture frame from video. Please try again.');
      }
    } catch (e: any) {
      console.error('Canvas capture failed:', e);
      setCameraError('Failed to capture frame from video.');
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      setStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
    setCameraError(null);
    setCameraLoading(false);
  };

  // ── Approved Agreement Download Handler ──────────────────────────────────────
  const handleDownloadAgreement = async () => {
    // Determine location name
    const selectedLocation = bsmLocations.find(
      (l) => String(l.id) === String(selectedLocationId)
    );
    const locationName =
      selectedLocation?.location_name ||
      selectedLocation?.base_name ||
      finalizationResult?.retailer?.assigned_location ||
      manualRegistrationResult?.retailer?.assigned_location ||
      '';

    // Determine BSM name
    const selectedBsm = activeBsms.find(
      (b) => String(b.id) === String(selectedBsmId)
    );
    const bsmName =
      (bsmInfo && (bsmInfo as any).name) ||
      selectedBsm?.name ||
      finalizationResult?.retailer?.assigned_bsm ||
      manualRegistrationResult?.retailer?.assigned_bsm ||
      '';

    const baseFee = selectedPackage ? Number(selectedPackage.registration_base_fee) : 0;
    const gstRate = selectedPackage?.gst_applicable ? Number(selectedPackage.gst_rate || 18) : 18;
    const gstAmount = baseFee > 0 ? Math.round((baseFee * gstRate) / 100) : 0;
    const totalAmount = baseFee + gstAmount;

    // Reference ID
    const refId =
      generatedRefId ||
      finalizationResult?.retailer_ref_id ||
      manualRegistrationResult?.retailer_ref_id ||
      manualRegistrationResult?.retailer?.reference_id ||
      (registrationRef ? `Ref: ${registrationRef}` : '');

    const agreementData: RetailerAgreementPdfData = {
      shopName: formData.shop_name.trim(),
      ownerName: formData.owner_name.trim(),
      contactNo: formData.contact_no.trim(),
      address: formData.address.trim(),
      city: formData.city,
      taluka: formData.taluka,
      district: formData.districtName,
      state: formData.stateName || 'Maharashtra',
      pincode: formData.pin,
      gstNumber: formData.gst_number ? formData.gst_number.trim() : undefined,
      category: formData.category,
      retailerRefId: refId || undefined,
      locationName: locationName || undefined,
      bsmName: bsmName || undefined,
      packageName: selectedPackage?.name,
      packageBaseFee: baseFee,
      packageGstAmount: gstAmount,
      packageTotalAmount: totalAmount,
      paymentMethod:
        paymentMethod === 'RAZORPAY'
          ? 'Online Payment Gateway (Razorpay)'
          : paymentMethod === 'MANUAL'
          ? 'Direct Bank / UPI Transfer (Manual)'
          : undefined,
      agreementDate: formatISTDate(new Date()),
      agreementVersion: 'v1.0-2026',
      isAccepted: termsAccepted || Boolean(finalizationResult || manualRegistrationResult),
      acceptedAt: (finalizationResult || manualRegistrationResult) ? new Date().toISOString() : undefined,
    };

    await downloadRetailerAgreementPdf(agreementData);
  };

  // ── Step 1 Form Handler ─────────────────────────────────────────────────────
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pauseOperations) {
      setError('Retailer registrations are temporarily paused by administration. New submissions are currently suspended.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!formData.shop_name.trim()) {
      setError('Please enter your shop or store name.');
      window.scrollTo({ top: 150, behavior: 'smooth' });
      return;
    }
    if (!formData.owner_name.trim()) {
      setError('Please enter proprietor / owner name.');
      window.scrollTo({ top: 150, behavior: 'smooth' });
      return;
    }
    if (!formData.category) {
      setError('Please select your store category.');
      window.scrollTo({ top: 180, behavior: 'smooth' });
      return;
    }
    if (!formData.event_fees) {
      setError('Please select a campaign package.');
      window.scrollTo({ top: 300, behavior: 'smooth' });
      return;
    }
    if (!formData.address.trim()) {
      setError('Please enter your shop street address.');
      window.scrollTo({ top: 450, behavior: 'smooth' });
      return;
    }
    if (!formData.stateName || !formData.stateName.trim()) {
      setError('Please enter your state.');
      window.scrollTo({ top: 450, behavior: 'smooth' });
      return;
    }
    if (!formData.districtName || !formData.districtName.trim()) {
      setError('Please enter your district.');
      window.scrollTo({ top: 450, behavior: 'smooth' });
      return;
    }
    if (!formData.taluka || !formData.taluka.trim()) {
      setError('Please enter your Taluka / Tehsil.');
      window.scrollTo({ top: 450, behavior: 'smooth' });
      return;
    }
    if (!formData.city || !formData.city.trim()) {
      setError('Please enter your Village / City.');
      window.scrollTo({ top: 450, behavior: 'smooth' });
      return;
    }
    if (!formData.contact_no || !isValidIndianMobile(formData.contact_no)) {
      setError('Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.');
      window.scrollTo({ top: 600, behavior: 'smooth' });
      return;
    }
    if (!formData.pin || formData.pin.length < 4) {
      setError('Please enter a 4-6 digit security PIN.');
      window.scrollTo({ top: 600, behavior: 'smooth' });
      return;
    }
    if (formData.pin !== formData.confirm_pin) {
      setError('Security PINs do not match. Please re-enter.');
      window.scrollTo({ top: 600, behavior: 'smooth' });
      return;
    }

    if (registrationRef) {
      if (!bsmInfo) {
        setError(bsmError || 'Shop registration requires a valid Silver registration link. Please contact your Silver Manager.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    } else {
      if (!selectedBsmId) {
        setError('Please select an authorized Silver Manager to register under.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }

    if (!selectedLocationId) {
      setError('Please select an authorized Territory Location for your shop.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setError('');
    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ── Step 2 Razorpay Payment & Verification Handler ─────────────────────────
  const handleRazorpayPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (registrationRef && !bsmInfo) {
      setError(bsmError || 'Shop registration requires a valid Silver registration link.');
      setStep(1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setLoading(false);
      return;
    }

    if (!registrationRef && !selectedBsmId) {
      setError('Please select an authorized Silver Manager.');
      setStep(1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setLoading(false);
      return;
    }

    if (!selectedLocationId) {
      setError('Please select an authorized Territory Location for your shop.');
      setStep(1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setLoading(false);
      return;
    }

    if (!termsAccepted) {
      setError('Please read and accept the Retailer Agreement to continue.');
      setLoading(false);
      const termsElem = document.getElementById('accept_terms');
      if (termsElem) {
        termsElem.scrollIntoView({ behavior: 'smooth', block: 'center' });
        termsElem.focus();
      }
      return;
    }

    try {
      // 1. Ensure Razorpay SDK script is loaded
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        setError('Unable to load Razorpay payment gateway SDK. Please check your internet connection.');
        setLoading(false);
        return;
      }

      // 2. Prepare payload for /api/retailer/create-payment-order
      const payload: any = {
        shop_name: formData.shop_name,
        address: formData.address,
        owner_name: formData.owner_name,
        contact_no: formData.contact_no,
        pin: formData.pin,
        category: formData.category,
        gst_number: formData.gst_number || undefined,
        email: formData.email || undefined,
        state: formData.stateName,
        district: formData.districtName,
        taluka: formData.taluka,
        city: formData.city,
        country: formData.country,
        package_id: formData.package_id || selectedPackage?.id,
        photo_url: photoPreview || undefined,
        location_id: Number(selectedLocationId),
        terms_accepted: true,
        agreement_accepted_at: new Date().toISOString(),
        agreement_version: '2026_MAHAEVENTS_V1',
      };

      if (registrationRef) {
        payload.registrationRef = registrationRef;
      } else {
        payload.bsm_id = Number(selectedBsmId);
      }

      const orderRes = await fetch('/api/retailer/create-payment-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.success) {
        setError(orderData.message || orderData.error || 'Failed to initialize payment gateway order.');
        setLoading(false);
        return;
      }

      const { order_id, key_id, amount, currency } = orderData;
      const amountInPaise = orderData.amount_in_paise || orderData.amountInPaise || Math.round(Number(amount) * 100);

      // 3. Open Razorpay Checkout modal
      const options = {
        key: key_id,
        amount: amountInPaise,
        currency: currency || 'INR',
        name: 'BJ Dhanlakshmi Events',
        description: `Retailer Registration - ${selectedPackage?.name || 'Campaign Package'}`,
        order_id: order_id,
        prefill: {
          name: formData.owner_name,
          contact: formData.contact_no,
          email: formData.email || '',
        },
        theme: {
          color: '#1557B0',
        },
        handler: async function (response: any) {
          try {
            setLoading(true);
            const verifyRes = await fetch('/api/retailer/verify-payment', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json();
            if (verifyRes.ok && verifyData.success) {
              setFinalizationResult(verifyData);
              if (verifyData.retailer_ref_id) {
                setGeneratedRefId(verifyData.retailer_ref_id);
              }
              setStep(3);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
              setError(verifyData.message || verifyData.error || 'Payment verification failed. If amount was deducted, your registration will be activated automatically.');
            }
          } catch (vErr: any) {
            console.error('Payment verification network error:', vErr);
            setError('Payment verification network error. Your payment is safely recorded and will be verified automatically.');
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: function () {
            console.log('[Razorpay Checkout Modal] Dismissed / closed by user.');
            setLoading(false);
          },
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on('payment.failed', function (resp: any) {
        console.error('[Razorpay Payment Failed Diagnostics]:', {
          code: resp.error?.code,
          description: resp.error?.description,
          source: resp.error?.source,
          step: resp.error?.step,
          reason: resp.error?.reason,
          metadata: resp.error?.metadata,
          rawError: resp.error
        });

        const errorDetails = [
          resp.error?.description,
          resp.error?.reason ? `(Reason: ${resp.error.reason})` : '',
          resp.error?.code ? `[Code: ${resp.error.code}]` : ''
        ].filter(Boolean).join(' ');

        setError(errorDetails || 'Payment failed at Razorpay gateway. Please check card/UPI details and try again.');
        setLoading(false);
      });
      rzp.open();
    } catch (err: any) {
      console.error('Error initiating payment:', err);
      setError('An unexpected error occurred while initiating payment. Please try again.');
      setLoading(false);
    }
  };

  return (
    <RegistrationLayout currentStep={step}>
      {/* ── Global Alert Banner ── */}
      {error && (
        <Alert type="error" isDismissible onDismiss={() => setError('')} className="mb-8">
          {error}
        </Alert>
      )}

      {/* ── Operational Lockdown Banner ── */}
      {pauseOperations && (
        <div className="mb-8 p-4 bg-amber-50 border-2 border-amber-400 rounded-xl flex items-start gap-3 shadow-xs">
          <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-amber-900">Retailer Registrations Temporarily Paused</h4>
            <p className="text-xs text-amber-800 leading-relaxed">
              New retailer registrations, payment processing, and coupon assignments are temporarily suspended by the system administrator. You may view package options and details, but registrations cannot be completed at this time.
            </p>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          STEP 01: BUSINESS & PERSONAL DETAILS
          ══════════════════════════════════════════════════════════════════════ */}
      {step === 1 && (
        <form onSubmit={handleFormSubmit} className="space-y-8">
          
          {/* Important Notice */}
          <div className="p-4 bg-[#1557B0]/5 border-l-4 border-[#1557B0] rounded-r-lg">
            <p className="text-xs sm:text-sm text-[#172033] leading-relaxed">
              <span className="font-bold text-[#1557B0]">Registration Notice: </span>
              {t(
                'registration.disclaimer',
                'Please ensure all shop details and mobile number are accurate. Your mobile number will serve as your primary Merchant Login ID.'
              )}
            </p>
          </div>

          {/* BSM Resolution Banner (BSM Link Flow) OR BSM Selector Card (Normal Flow) */}
          {registrationRef ? (
            bsmLoading ? (
              <div className="p-4 bg-blue-50/50 border border-blue-200 rounded-xl flex items-center gap-3">
                <div className="w-5 h-5 border-2 border-[#1557B0] border-t-transparent rounded-full animate-spin shrink-0" />
                <p className="text-sm font-medium text-blue-900">Verifying Silver Registration Link...</p>
              </div>
            ) : bsmInfo ? (
              <div className="p-5 bg-gradient-to-r from-blue-50/80 to-indigo-50/50 border border-blue-200/80 rounded-xl shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#1557B0] bg-blue-100/80 px-2.5 py-0.5 rounded-md">
                        Silver
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-100 text-emerald-800">
                        Active
                      </span>
                    </div>
                    <div className="text-lg font-bold text-gray-900">
                      {bsmInfo.name}
                    </div>
                    <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5 pt-0.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>✓ This shop will be registered under Silver {bsmInfo.name}</span>
                    </p>
                  </div>
                  <div className="text-xs text-gray-500 bg-white/90 border border-blue-100 rounded-lg p-2.5 sm:text-right max-w-xs">
                    <span className="font-semibold text-gray-700 block">Read-Only Association</span>
                    Verified through secure Silver invitation token.
                  </div>
                </div>

                {/* Mandatory Territory Location Selection for BSM Link */}
                <div className="mt-4 pt-4 border-t border-blue-200/80">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1F3A] mb-1.5">
                    Assigned Territory Location <span className="text-red-500">*</span>
                  </label>
                  {bsmLocations.length === 0 ? (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
                      No active territory locations currently assigned to this Silver Manager. Please contact your Silver Manager.
                    </div>
                  ) : (
                    <select
                      required
                      value={selectedLocationId}
                      onChange={(e) => setSelectedLocationId(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-blue-200 rounded-xl text-sm font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0]"
                    >
                      <option value="">-- Select Assigned Territory Location (Mandatory) * --</option>
                      {bsmLocations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.location_name}
                        </option>
                      ))}
                    </select>
                  )}
                  <p className="text-[11px] text-gray-500 mt-1">
                    Select which of your Silver Manager's authorized territory locations this shop operates within.
                  </p>
                </div>
              </div>
            ) : (
              <Alert type="error" title="Silver Registration Required">
                {bsmError || 'Shop registration link is invalid or expired. Please request a valid registration link from your Silver Manager.'}
              </Alert>
            )
          ) : (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#1557B0]/10 text-[#1557B0] flex items-center justify-center shrink-0">
                    <Store className="w-4 h-4" />
                  </div>
                  <div>
                    <CardTitle>Select Silver Manager</CardTitle>
                    <CardDescription>Select the authorized Silver Manager managing your area or district.</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {activeBsmsLoading ? (
                  <div className="p-4 bg-blue-50/50 border border-blue-200 rounded-xl flex items-center gap-3">
                    <div className="w-5 h-5 border-2 border-[#1557B0] border-t-transparent rounded-full animate-spin shrink-0" />
                    <p className="text-sm font-medium text-blue-900">Loading authorized Silver Managers...</p>
                  </div>
                ) : activeBsms.length === 0 ? (
                  <Alert type="error" title="No Active Silver Managers Available">
                    No active Silver Managers found. Please contact BJ Dhanlakshmi Events administration.
                  </Alert>
                ) : (
                  <div className="space-y-2">
                    <SearchableSelect
                      label="Authorized Silver Manager"
                      required
                      value={selectedBsmId}
                      placeholder="Select your Silver Manager"
                      options={activeBsms.map((b: any) => ({
                        value: String(b.id),
                        label: `${b.name}${b.phone ? ` (${b.phone})` : ''}`,
                      }))}
                      onChange={(val) => setSelectedBsmId(val)}
                    />
                    <p className="text-xs text-[#5F6878]">
                      Your shop registration, lucky coupon orders, and support will be managed under this Silver Manager.
                    </p>
                  </div>
                )}

                {/* Mandatory Territory Location Selection for Normal Flow */}
                {selectedBsmId && (
                  <div className="space-y-2 pt-3 border-t border-[#EEF1F4]">
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#0B1F3A]">
                      Assigned Territory Location <span className="text-red-500">*</span>
                    </label>
                    {bsmLocationsLoading ? (
                      <div className="p-3 bg-blue-50/50 border border-blue-200 rounded-xl flex items-center gap-2.5 text-xs text-blue-900">
                        <div className="w-4 h-4 border-2 border-[#1557B0] border-t-transparent rounded-full animate-spin shrink-0" />
                        <span>Loading territory locations assigned to this Silver Manager...</span>
                      </div>
                    ) : bsmLocations.length === 0 ? (
                      <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
                        No active territory locations assigned to this Silver Manager. Please select another Silver Manager.
                      </div>
                    ) : (
                      <select
                        id="territory-location-select"
                        required
                        value={selectedLocationId}
                        onChange={(e) => setSelectedLocationId(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-[#DDE2E8] rounded-xl text-sm font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#1557B0]/20 focus:border-[#1557B0]"
                      >
                        <option value="">-- Select Assigned Territory Location (Mandatory) * --</option>
                        {bsmLocations.map((loc) => (
                          <option key={loc.id} value={loc.id}>
                            {loc.location_name}
                          </option>
                        ))}
                      </select>
                    )}
                    <p className="text-xs text-[#5F6878]">
                      Every new shop must be registered under an authorized territory location belonging to the selected Silver Manager.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* 1. Store & Business Profile */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#1557B0]/10 text-[#1557B0] flex items-center justify-center shrink-0">
                  <Store className="w-4 h-4" />
                </div>
                <div>
                  <CardTitle>{t('registration.shopInfo', 'Store & Business Information')}</CardTitle>
                  <CardDescription>Enter registered shop and proprietor details.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  id="shop_name"
                  name="shop_name"
                  label={t('registration.shopName', 'Shop / Store Name')}
                  required
                  placeholder={t('registration.placeholderShopName', 'Enter shop name')}
                  value={formData.shop_name}
                  onChange={(e) => setFormData({ ...formData, shop_name: e.target.value })}
                />

                <Input
                  id="owner_name"
                  name="owner_name"
                  label={t('registration.ownerName', 'Proprietor / Owner Name')}
                  required
                  placeholder={t('registration.placeholderOwnerName', 'Enter owner name')}
                  value={formData.owner_name}
                  onChange={(e) => setFormData({ ...formData, owner_name: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <SearchableSelect
                    label={t('registration.shopCategory', 'Store Category')}
                    required
                    value={formData.category}
                    onChange={(val) => setFormData({ ...formData, category: val })}
                    placeholder={t('registration.selectCategory', 'Select category')}
                    options={[
                      'Gold Shop',
                      'Mobile Shop',
                      'Clothes & Apparel',
                      'Furniture Shop',
                      'Kirana Shop',
                      'Petrol Pump',
                      'Two Wheeler Showroom',
                      'Restaurant',
                      'Others',
                    ].map((c) => ({ value: c, label: c }))}
                  />
                </div>

                <div>
                  <Input
                    id="gst_number"
                    name="gst_number"
                    label={t('registration.gstNumber', 'GSTIN (Optional)')}
                    pattern="^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$"
                    placeholder="22AAAAA0000A1Z5"
                    className="uppercase tracking-wider font-mono text-xs"
                    value={formData.gst_number}
                    onChange={(e) =>
                      setFormData({ ...formData, gst_number: e.target.value.toUpperCase() })
                    }
                    helperText="15-character GSTIN if applicable"
                  />
                </div>

                {RESELLER_FEATURE_ENABLED && (
                  <div>
                    <Input
                      id="referred_by"
                      name="referred_by"
                      label="Referral Code (Optional)"
                      placeholder="e.g. REF12345"
                      value={formData.referred_by}
                      onChange={(e) => setFormData({ ...formData, referred_by: e.target.value })}
                      helperText="Reseller Referral ID if referred"
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* 2. Package Selection */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#C79A3B]/15 text-[#9E7321] flex items-center justify-center shrink-0">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div>
                    <CardTitle>{t('registrationPackage.eventPackage', 'Campaign Package')}</CardTitle>
                    <CardDescription>Choose your coupon allocation tier for the lucky draw campaign.</CardDescription>
                  </div>
                </div>
                <Badge variant="gold" size="sm">
                  18% GST Applicable
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Package Tier Grid */}
              {packagesLoading ? (
                <div className="p-8 text-center text-xs text-[#5F6878]">
                  Loading official registration packages...
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {packages.map((pkg) => {
                    const isSelected = formData.package_id === pkg.id;
                    const fee = Number(pkg.registration_base_fee);
                    const isUnlimited = Boolean(pkg.is_unlimited_coupons);

                    return (
                      <div
                        key={pkg.id}
                        id={`package-tier-${pkg.id}`}
                        onClick={() =>
                          setFormData({
                            ...formData,
                            package_id: pkg.id,
                            event_fees: String(fee),
                          })
                        }
                        className={`relative p-4 rounded-xl border transition-all cursor-pointer select-none text-left flex flex-col justify-between ${
                          isSelected
                            ? 'border-[#1557B0] bg-[#1557B0]/5 ring-2 ring-[#1557B0]/20 shadow-xs'
                            : 'border-[#DDE2E8] bg-white hover:border-[#BAC2CB] hover:bg-[#F7F8FA]'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-base font-extrabold text-[#0B1F3A] tracking-tight">
                              ₹{fee.toLocaleString('en-IN')}
                            </p>
                            <p className="text-xs text-[#5F6878] mt-0.5">{pkg.name || 'Registration Base Fee'}</p>
                          </div>
                          <div
                            className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                              isSelected
                                ? 'border-[#1557B0] bg-[#1557B0] text-white'
                                : 'border-[#DDE2E8] bg-white'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                        </div>

                        <div className="mt-4 pt-3 border-t border-[#EEF1F4] flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#172033]">
                            {isUnlimited ? 'Unlimited Coupons' : `${pkg.coupon_count} Lucky Coupons`}
                          </span>
                          {Boolean(pkg.is_popular) && (
                            <Badge variant="primary" size="sm">
                              Popular
                            </Badge>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Financial Calculation Breakdown */}
              {selectedPackage && (() => {
                const baseFee = Number(selectedPackage.registration_base_fee);
                const gstRate = selectedPackage.gst_applicable ? Number(selectedPackage.gst_rate) : 0;
                const gstAmount = (baseFee * gstRate) / 100;
                const grandTotal = baseFee + gstAmount;
                const isUnlimited = Boolean(selectedPackage.is_unlimited_coupons);

                return (
                  <div className="p-4 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl space-y-2.5">
                    <p className="text-xs font-bold text-[#0B1F3A] uppercase tracking-wider mb-2">
                      Package Cost Summary
                    </p>
                    <div className="flex justify-between text-xs text-[#5F6878]">
                      <span>{t('registrationPackage.packageAmount', 'Base Package Fee')}:</span>
                      <span className="font-semibold text-[#172033]">
                        ₹{baseFee.toLocaleString('en-IN')}.00
                      </span>
                    </div>
                    <div className="flex justify-between text-xs text-[#5F6878]">
                      <span>{t('registrationPackage.couponAllocation', 'Coupon Allocation')}:</span>
                      <span className="font-semibold text-[#218838]">
                        {isUnlimited ? 'Unlimited Coupons' : `${selectedPackage.coupon_count} Verified Coupons`}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs text-[#5F6878]">
                      <span>
                        {selectedPackage.gst_applicable
                          ? `GST (${gstRate}% Statutory):`
                          : 'GST (Statutory Exempt):'}
                      </span>
                      <span className="font-semibold text-[#172033]">
                        ₹{gstAmount.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <div className="pt-2.5 border-t border-[#DDE2E8] flex justify-between items-baseline">
                      <div>
                        <span className="text-sm font-bold text-[#0B1F3A]">Total Payable Amount</span>
                        <span className="text-[11px] text-[#5F6878] block">
                          {selectedPackage.gst_applicable ? `Inclusive of ${gstRate}% GST` : 'GST Exempt'}
                        </span>
                      </div>
                      <span className="text-xl font-extrabold text-[#1557B0]">
                        ₹{grandTotal.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </CardContent>
          </Card>

          {/* 3. Storefront Photo */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#0B1F3A]/10 text-[#0B1F3A] flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4" />
                </div>
                <div>
                  <CardTitle>{t('registration.shopPhoto', 'Shop Photo')}</CardTitle>
                  <CardDescription>Upload a clear photo of your storefront (JPG or PNG).</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {/* Camera Modal */}
              {showCamera && (
                <div className="fixed inset-0 bg-[#0B1F3A]/80 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4">
                  <div className="bg-white rounded-2xl overflow-hidden w-full max-w-md shadow-2xl border border-[#DDE2E8] flex flex-col">
                    <div className="flex justify-between items-center px-4 sm:px-5 py-3.5 border-b border-[#EEF1F4] gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Camera className="w-4 h-4 text-[#1557B0] shrink-0" />
                        <h3 className="font-bold text-[#0B1F3A] text-xs sm:text-sm truncate">Capture Storefront Photo</h3>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Switch Front/Rear Camera */}
                        <button
                          type="button"
                          id="switch-camera-btn"
                          onClick={switchCamera}
                          disabled={cameraLoading}
                          title="Switch Front / Rear Camera"
                          className="px-2 py-1 rounded-lg text-[#5F6878] hover:text-[#0B1F3A] hover:bg-[#F7F8FA] border border-[#DDE2E8] transition-colors cursor-pointer flex items-center gap-1.5 text-xs"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${cameraLoading ? 'animate-spin' : ''}`} />
                          <span className="text-[11px] font-medium hidden sm:inline">
                            {facingMode === 'environment' ? 'Back Camera' : 'Front Camera'}
                          </span>
                          <span className="text-[11px] font-medium sm:hidden">
                            {facingMode === 'environment' ? 'Back' : 'Front'}
                          </span>
                        </button>
                        <button
                          type="button"
                          id="close-camera-modal-btn"
                          onClick={stopCamera}
                          className="p-1 rounded-md text-[#5F6878] hover:text-[#172033] hover:bg-[#F7F8FA] cursor-pointer"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>

                    {/* Viewfinder Video Frame */}
                    <div className="p-3 sm:p-4 bg-black flex items-center justify-center relative min-h-[240px]">
                      {cameraLoading && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 text-white z-10 gap-2">
                          <RefreshCw className="w-7 h-7 animate-spin text-[#C79A3B]" />
                          <p className="text-xs text-white/90 font-medium">Connecting to camera...</p>
                        </div>
                      )}

                      {cameraError && (
                        <div className="p-4 bg-red-950/85 border border-red-500/50 rounded-xl text-center max-w-xs text-red-200 text-xs space-y-2.5 z-10">
                          <AlertCircle className="w-6 h-6 text-red-400 mx-auto" />
                          <p className="font-bold text-red-100">Camera Notice</p>
                          <p className="leading-relaxed">{cameraError}</p>
                          <div className="flex items-center justify-center gap-2 pt-1">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="text-xs bg-white text-neutral-800"
                              onClick={() => startCamera(facingMode)}
                            >
                              Retry
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="text-xs bg-neutral-800 text-white border-neutral-700"
                              onClick={() => {
                                stopCamera();
                                nativeCameraInputRef.current?.click();
                              }}
                            >
                              Open Device Camera
                            </Button>
                          </div>
                        </div>
                      )}

                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        id="storefront-camera-video"
                        className={`w-full aspect-video object-cover rounded-lg ${cameraError ? 'hidden' : 'block'}`}
                      />
                      <canvas ref={canvasRef} id="storefront-camera-canvas" className="hidden" />
                    </div>

                    {/* Modal Controls */}
                    <div className="p-3.5 sm:p-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 bg-[#F7F8FA] border-t border-[#EEF1F4]">
                      <Button
                        id="cancel-camera-btn"
                        variant="secondary"
                        onClick={stopCamera}
                        className="w-full sm:w-1/2 sm:flex-1 shrink"
                      >
                        Cancel
                      </Button>
                      <Button
                        id="take-photo-btn"
                        variant="primary"
                        onClick={capturePhoto}
                        disabled={cameraLoading || Boolean(cameraError)}
                        leftIcon={<Camera className="w-4 h-4 shrink-0" />}
                        className="w-full sm:w-1/2 sm:flex-1 shrink shadow-sm"
                      >
                        Capture Photo
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* Upload Dropzone Container */}
              <div className="border border-dashed border-[#BAC2CB] rounded-xl bg-[#F7F8FA]/60 p-4 sm:p-6 flex flex-col items-center justify-center min-h-[160px] relative overflow-hidden transition-all hover:bg-[#F7F8FA] w-full max-w-full box-border">
                {photoPreview ? (
                  <div className="flex flex-col items-center gap-3 w-full max-w-xs sm:max-w-sm box-border">
                    <div className="relative w-full aspect-video rounded-lg overflow-hidden border border-[#DDE2E8] shadow-xs bg-neutral-900">
                      <img
                        id="storefront-photo-preview"
                        src={photoPreview}
                        alt="Store Preview"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2 right-2 bg-emerald-600 text-white p-1 rounded-full shadow-xs">
                        <Check className="w-3.5 h-3.5" />
                      </div>
                    </div>
                    {/* Accessible touch-friendly mobile and desktop action buttons */}
                    <div className="w-full max-w-full flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 box-border">
                      <Button
                        id="retake-photo-btn"
                        type="button"
                        variant="secondary"
                        size="sm"
                        leftIcon={<RotateCcw className="w-3.5 h-3.5 shrink-0 text-[#0B1F3A]" />}
                        onClick={() => {
                          setPhotoPreview(null);
                          startCamera(facingMode);
                        }}
                        className="w-full sm:w-1/2 sm:flex-1 min-w-0 shrink text-[#0B1F3A] border-[#DDE2E8] hover:border-[#BAC2CB] hover:bg-[#F7F8FA] shadow-xs"
                      >
                        Retake Photo
                      </Button>
                      <Button
                        id="remove-photo-btn"
                        type="button"
                        variant="secondary"
                        size="sm"
                        leftIcon={<Trash2 className="w-3.5 h-3.5 shrink-0 text-[#C62828]" />}
                        onClick={() => setPhotoPreview(null)}
                        className="w-full sm:w-1/2 sm:flex-1 min-w-0 shrink text-[#C62828] border-red-200 hover:border-red-300 hover:bg-red-50/70 hover:text-[#A91E1E] focus:ring-red-200 shadow-xs"
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="text-center space-y-3">
                    <p className="text-xs text-[#5F6878]">
                      Upload a clear photo of your storefront (JPG or PNG).
                    </p>
                    <div className="flex flex-wrap justify-center gap-3">
                      <Button
                        id="upload-image-btn"
                        type="button"
                        variant="secondary"
                        size="sm"
                        leftIcon={<Upload className="w-3.5 h-3.5" />}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        Upload Image
                      </Button>
                      <Button
                        id="use-camera-btn"
                        type="button"
                        variant="secondary"
                        size="sm"
                        leftIcon={<Camera className="w-3.5 h-3.5" />}
                        onClick={() => startCamera(facingMode)}
                      >
                        Use Camera
                      </Button>
                    </div>
                    <input
                      type="file"
                      id="storefront_file_input"
                      accept="image/*"
                      className="hidden"
                      ref={fileInputRef}
                      onChange={handlePhotoUpload}
                    />
                    {/* Native device camera fallback */}
                    <input
                      type="file"
                      id="native_camera_input"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      ref={nativeCameraInputRef}
                      onChange={handlePhotoUpload}
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* 4. Location & Address */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#1557B0]/10 text-[#1557B0] flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <CardTitle>{t('registration.addressInfo', 'Location & Address Details')}</CardTitle>
                  <CardDescription>Enter the physical location of your store.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <Input
                id="street_address"
                name="address"
                label={t('registration.streetAddress', 'Street Address / Shop No.')}
                required
                placeholder={t('registration.placeholderAddress', 'Shop No, Building, Commercial Complex, Street')}
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* State */}
                <div>
                  <Input
                    id="state"
                    name="state"
                    label={t('registration.state', 'State')}
                    required
                    placeholder={t('registration.enterState', 'Enter State')}
                    value={formData.stateName}
                    onChange={(e) => setFormData({ ...formData, stateName: e.target.value })}
                  />
                </div>

                {/* District */}
                <div>
                  <Input
                    id="district"
                    name="district"
                    label={t('registration.district', 'District')}
                    required
                    placeholder={t('registration.enterDistrict', 'Enter District')}
                    value={formData.districtName}
                    onChange={(e) => setFormData({ ...formData, districtName: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Taluka */}
                <div>
                  <Input
                    id="taluka"
                    name="taluka"
                    label={t('registration.taluka', 'Taluka / Tehsil')}
                    required
                    placeholder={t('registration.enterTaluka', 'Enter Taluka / Tehsil')}
                    value={formData.taluka}
                    onChange={(e) => setFormData({ ...formData, taluka: e.target.value })}
                  />
                </div>

                {/* Village / City */}
                <div>
                  <Input
                    id="city"
                    name="city"
                    label={t('registration.village', 'Village / City')}
                    required
                    placeholder={t('registration.enterVillage', 'Enter Village / City')}
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  />
                </div>

                {/* Country */}
                <div>
                  <Input
                    label={t('registration.country', 'Country')}
                    readOnly
                    disabled
                    value={formData.country}
                    className="bg-[#F7F8FA]"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 5. Account Setup & Access Credentials */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#0B1F3A]/10 text-[#0B1F3A] flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <CardTitle>{t('registration.accountSetup', 'Account Credentials & Security')}</CardTitle>
                  <CardDescription>Setup your Merchant login credentials and security PIN.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  id="contact_no"
                  name="contact_no"
                  label={t('registration.mobileId', 'Mobile Number (Merchant Login ID)')}
                  required
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  maxLength={10}
                  pattern="[0-9]{10}"
                  title="Enter a valid 10-digit mobile number"
                  leftIcon={<Phone className="w-4 h-4" />}
                  placeholder="10-digit mobile number"
                  value={formData.contact_no}
                  onChange={(e) => setFormData({ ...formData, contact_no: sanitizeMobileInput(e.target.value) })}
                  helperText="You will use this mobile number to log in."
                />

                <Input
                  id="email"
                  name="email"
                  label={t('registration.email', 'Email Address (Optional)')}
                  type="email"
                  placeholder="merchant@example.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  helperText="For receiving transactional receipts"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  id="pin"
                  name="pin"
                  label={t('registration.createPin', 'Create 4-6 Digit Security PIN')}
                  required
                  type="password"
                  pattern="[0-9]{4,6}"
                  title="4 to 6 digit numeric PIN"
                  placeholder="••••"
                  value={formData.pin}
                  onChange={(e) => setFormData({ ...formData, pin: e.target.value })}
                  helperText="Used as your secure login password."
                />

                <Input
                  id="confirm_pin"
                  name="confirm_pin"
                  label={t('registration.confirmPin', 'Confirm Security PIN')}
                  required
                  type="password"
                  pattern="[0-9]{4,6}"
                  title="4 to 6 digit numeric PIN"
                  placeholder="••••"
                  value={formData.confirm_pin}
                  onChange={(e) => setFormData({ ...formData, confirm_pin: e.target.value })}
                  helperText="Re-enter to verify"
                />
              </div>
            </CardContent>
          </Card>

          {/* Continue Action */}
          <div className="pt-2">
            <Button
              id="continue-to-step2-btn"
              type="submit"
              variant={pauseOperations ? 'secondary' : 'primary'}
              size="lg"
              fullWidth
              disabled={pauseOperations}
              rightIcon={!pauseOperations ? <ArrowRight className="w-4 h-4" /> : undefined}
            >
              {pauseOperations ? 'Registrations Temporarily Paused' : 'Continue to Terms & Agreement'}
            </Button>
          </div>
        </form>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          STEP 02: TERMS & AUTHORITATIVE PAYMENT
          ══════════════════════════════════════════════════════════════════════ */}
      {step === 2 && (
        <form onSubmit={paymentMethod === 'RAZORPAY' ? handleRazorpayPayment : handleManualPaymentSubmit} className="space-y-8">
          
          {/* Order & Pricing Breakdown Card */}
          {selectedPackage && (() => {
            const baseFee = Number(selectedPackage.registration_base_fee);
            const gstRate = selectedPackage.gst_applicable ? Number(selectedPackage.gst_rate) : 0;
            const gstAmount = Math.round((baseFee * gstRate) / 100);
            const grandTotal = baseFee + gstAmount;
            const isUnlimited = Boolean(selectedPackage.is_unlimited_coupons);
            const couponCount = isUnlimited
              ? (selectedPackage.coupon_count > 0 ? selectedPackage.coupon_count : 3333)
              : Number(selectedPackage.coupon_count);
            const singleCouponPrice = couponCount > 0 ? (grandTotal / couponCount).toFixed(2) : '0';

            return (
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-[#1557B0]/10 text-[#1557B0] flex items-center justify-center shrink-0">
                        <CreditCard className="w-4 h-4" />
                      </div>
                      <div>
                        <CardTitle>Authoritative Order & Billing Summary</CardTitle>
                        <CardDescription>Verified breakdown for package: <span className="font-bold text-[#0B1F3A]">{selectedPackage.name}</span></CardDescription>
                      </div>
                    </div>
                    <Badge variant="primary" size="sm">
                      Server Verified
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-3 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl">
                      <p className="text-[11px] text-[#5F6878] font-medium">Base Package Fee</p>
                      <p className="text-lg font-bold text-[#0B1F3A] mt-0.5">₹{baseFee.toLocaleString('en-IN')}</p>
                    </div>
                    <div className="p-3 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl">
                      <p className="text-[11px] text-[#5F6878] font-medium">GST (18% Statutory)</p>
                      <p className="text-lg font-bold text-[#0B1F3A] mt-0.5">₹{gstAmount.toLocaleString('en-IN')}</p>
                    </div>
                    <div className="p-3 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl">
                      <p className="text-[11px] text-[#5F6878] font-medium">Allocated Coupons</p>
                      <p className="text-lg font-bold text-[#218838] mt-0.5">
                        {isUnlimited ? 'Unlimited' : `${couponCount} Coupons`}
                      </p>
                    </div>
                    <div className="p-3 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl">
                      <p className="text-[11px] text-[#5F6878] font-medium">Single Coupon Price</p>
                      <p className="text-lg font-bold text-[#1557B0] mt-0.5">₹{singleCouponPrice}</p>
                    </div>
                  </div>

                  <div className="p-4 bg-gradient-to-r from-blue-50/80 to-indigo-50/60 border border-blue-200/80 rounded-xl flex items-center justify-between flex-wrap gap-4">
                    <div>
                      <span className="text-sm font-bold text-[#0B1F3A] block">Total Amount Payable</span>
                      <span className="text-xs text-[#5F6878]">
                        Includes Base Fee (₹{baseFee.toLocaleString('en-IN')}) + 18% GST (₹{gstAmount.toLocaleString('en-IN')})
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-2xl sm:text-3xl font-black text-[#1557B0]">
                        ₹{grandTotal.toLocaleString('en-IN')}.00
                      </span>
                    </div>
                  </div>

                  <div className="p-3 bg-white border border-[#DDE2E8] rounded-lg text-xs text-[#5F6878] flex items-center justify-between">
                    <span>Assigned Silver Manager:</span>
                    <span className="font-bold text-[#0B1F3A]">
                      {registrationRef ? (bsmInfo?.name || 'Verified Silver') : (activeBsms.find(b => String(b.id) === selectedBsmId)?.name || 'Selected Silver')}
                    </span>
                  </div>

                  <div className="p-3 bg-white border border-[#DDE2E8] rounded-lg text-xs text-[#5F6878] flex items-center justify-between">
                    <span>Territory Location:</span>
                    <span className="font-bold text-[#1557B0]">
                      {bsmLocations.find(l => String(l.id) === String(selectedLocationId))?.location_name || 'Selected Location'}
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })()}

          {/* Payment Method Selector (Dynamically driven by platform payment settings) */}
          {(() => {
            if (loadingSettings) {
              return (
                <div className="p-6 bg-white border border-[#DDE2E8] rounded-xl flex items-center justify-center gap-3 text-xs text-[#5F6878]">
                  <div className="w-5 h-5 border-2 border-[#1557B0] border-t-transparent rounded-full animate-spin" />
                  <span>Loading territory payment settings...</span>
                </div>
              );
            }

            const configMethod = (paymentSettings?.registration_payment_method || paymentSettings?.payment_mode || 'BOTH').toUpperCase();
            const manualAvailable = Boolean(paymentSettings?.manual_payment_available ?? (paymentSettings?.status === 'Active'));
            const isRazorpayAllowed = (configMethod === 'RAZORPAY' || configMethod === 'BOTH') && Boolean(paymentSettings?.razorpay_available ?? paymentSettings?.razorpay_payment_available);
            const isManualAllowed = (configMethod === 'MANUAL' || configMethod === 'BOTH') && manualAvailable;
            const isManualConfiguredButDisabled = configMethod === 'MANUAL' && !manualAvailable;

            if (paymentSettingsError || !paymentSettings || paymentSettings?.payment_available === false || configMethod === 'NONE') {
              return (
                <div className="p-5 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-3.5 shadow-xs">
                  <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-900 space-y-1">
                    <p className="font-bold text-sm text-amber-950">Payment Configuration Required</p>
                    <p className="text-amber-800 leading-relaxed">
                      {paymentSettingsError || paymentSettings?.error || paymentSettings?.message || 'Payment methods for the selected manager/territory are not yet configured. Please select another Silver manager or contact support.'}
                    </p>
                  </div>
                </div>
              );
            }

            if (isManualConfiguredButDisabled) {
              return (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-900">
                    <p className="font-bold">Manual Payment Registration Unavailable</p>
                    <p className="mt-0.5 text-amber-800">
                      Manual payment registration is currently offline for this manager. Please contact customer support or choose another payment method if available.
                    </p>
                  </div>
                </div>
              );
            }

            if (isRazorpayAllowed && isManualAllowed) {
              return (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#0B1F3A] uppercase tracking-wider block">
                      Choose Payment Method <span className="text-red-500">*</span>
                    </label>
                    {!paymentMethod && (
                      <span className="text-xs text-[#C79A3B] font-semibold flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" /> Please select a method
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {/* Option 1: Razorpay */}
                    <button
                      type="button"
                      id="pay-online-option"
                      onClick={() => setPaymentMethod('RAZORPAY')}
                      className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer relative ${
                        paymentMethod === 'RAZORPAY'
                          ? 'border-[#1557B0] bg-[#1557B0]/5 shadow-xs ring-1 ring-[#1557B0]'
                          : 'border-[#DDE2E8] bg-white hover:border-[#BAC2CB] hover:bg-[#F7F8FA]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-sm text-[#0B1F3A] flex items-center gap-2">
                          <CreditCard className={`w-4 h-4 ${paymentMethod === 'RAZORPAY' ? 'text-[#1557B0]' : 'text-[#5F6878]'}`} />
                          <span>Razorpay</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Badge variant={paymentMethod === 'RAZORPAY' ? 'primary' : 'default'} size="sm">
                            Online
                          </Badge>
                          <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            paymentMethod === 'RAZORPAY'
                              ? 'border-[#1557B0] bg-[#1557B0] text-white'
                              : 'border-[#DDE2E8] bg-white'
                          }`}>
                            {paymentMethod === 'RAZORPAY' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-[#5F6878] leading-relaxed">
                        Secure online payment via UPI, Net Banking, or Debit/Credit Cards. Immediate account activation.
                      </p>
                    </button>

                    {/* Option 2: Manual Payment */}
                    <button
                      type="button"
                      id="pay-manually-option"
                      onClick={() => setPaymentMethod('MANUAL')}
                      className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer relative ${
                        paymentMethod === 'MANUAL'
                          ? 'border-[#C79A3B] bg-[#C79A3B]/5 shadow-xs ring-1 ring-[#C79A3B]'
                          : 'border-[#DDE2E8] bg-white hover:border-[#BAC2CB] hover:bg-[#F7F8FA]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-sm text-[#0B1F3A] flex items-center gap-2">
                          <Building className={`w-4 h-4 ${paymentMethod === 'MANUAL' ? 'text-[#C79A3B]' : 'text-[#5F6878]'}`} />
                          <span>Manual Payment</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="default" size="sm" className={paymentMethod === 'MANUAL' ? 'bg-[#C79A3B]/20 text-[#8F6A1A] border-[#C79A3B]/40 font-semibold' : ''}>
                            Bank / UPI
                          </Badge>
                          <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            paymentMethod === 'MANUAL'
                              ? 'border-[#C79A3B] bg-[#C79A3B] text-white'
                              : 'border-[#DDE2E8] bg-white'
                          }`}>
                            {paymentMethod === 'MANUAL' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-[#5F6878] leading-relaxed">
                        Direct transfer using platform official bank account or QR code. Requires UTR and receipt submission.
                      </p>
                    </button>
                  </div>
                </div>
              );
            }

            if (isRazorpayAllowed && !isManualAllowed) {
              return (
                <div className="p-4 bg-white border border-[#DDE2E8] rounded-xl flex items-center justify-between flex-wrap gap-2">
                  <span className="font-bold text-sm text-[#0B1F3A] flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#1557B0]" />
                    <span>Payment Method: Razorpay (Secure Online Payment)</span>
                  </span>
                  <Badge variant="primary" size="sm">Online Payment</Badge>
                </div>
              );
            }

            if (isManualAllowed && !isRazorpayAllowed) {
              return (
                <div className="p-4 bg-white border border-[#DDE2E8] rounded-xl flex items-center justify-between flex-wrap gap-2">
                  <span className="font-bold text-sm text-[#0B1F3A] flex items-center gap-2">
                    <Building className="w-4 h-4 text-[#C79A3B]" />
                    <span>Payment Method: Manual Payment (UPI / Bank Transfer)</span>
                  </span>
                  <Badge variant="default" size="sm" className="bg-[#C79A3B]/20 text-[#8F6A1A] border-[#C79A3B]/40 font-semibold">Offline Verification</Badge>
                </div>
              );
            }

            return null;
          })()}

          {/* Helper notice when BOTH is available but user has not made a selection */}
          {!paymentMethod && (() => {
            const configMethod = (paymentSettings?.registration_payment_method || 'BOTH').toUpperCase();
            const manualAvailable = Boolean(paymentSettings?.manual_payment_available ?? (paymentSettings?.status === 'Active'));
            return (configMethod === 'BOTH' && manualAvailable);
          })() && (
            <div className="p-4 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl flex items-center gap-3 text-xs text-[#5F6878]">
              <Info className="w-4 h-4 text-[#1557B0] shrink-0" />
              <span>Please choose either Razorpay or Manual Payment above to view instructions and complete your retailer registration.</span>
            </div>
          )}

          {/* ── Conditional Payment Views ── */}
          {paymentMethod === 'RAZORPAY' && (
            /* Razorpay Gateway Security Card */
            <div className="p-5 bg-white border border-[#DDE2E8] rounded-xl shadow-xs space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#0B1F3A]">Instant Account Activation via Razorpay</p>
                  <p className="text-xs text-[#5F6878]">
                    Pay safely using UPI (Google Pay, PhonePe, Paytm, BHIM), Net Banking, or Debit/Credit Cards. Your retailer account and lucky coupons activate instantly upon payment verification.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-[#EEF1F4] text-[11px] text-[#5F6878] flex-wrap">
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" /> 256-bit Encrypted
                </span>
                <span>•</span>
                <span>RBI / PCI-DSS Compliant</span>
                <span>•</span>
                <span>Instant Tax Invoice Generated</span>
              </div>
            </div>
          )}

          {paymentMethod === 'MANUAL' && (
            /* Manual Payment View with inline instructions and proof upload */
            <div className="space-y-6">
              <div className="flex justify-end">
                <button
                  type="button"
                  id="view-manual-details-modal-btn"
                  onClick={() => setShowManualDetailsModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F7F8FA] hover:bg-neutral-100 text-[#0B1F3A] rounded-lg text-xs font-semibold transition-colors cursor-pointer border border-neutral-300 shadow-2xs"
                >
                  <Building className="w-3.5 h-3.5 text-[#1557B0]" />
                  <span>View Details in Pop-up Modal</span>
                </button>
              </div>

              {/* Official Platform Payment Details (Bank, UPI & QR) */}
              <ManualPaymentInstructions settings={paymentSettings} />

              {/* Manual Payment Proof & UTR Form */}
              <Card>
                <CardHeader>
                  <CardTitle>Submit Transfer Verification Details</CardTitle>
                  <CardDescription>Enter your bank UTR reference and upload a receipt screenshot</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {proofUploadError && (
                    <Alert type="error" title="Upload Error">
                      {proofUploadError}
                    </Alert>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Transaction / UTR Number */}
                    <div className="space-y-1.5">
                      <label htmlFor="manual_utr" className="block text-xs font-bold text-[#0B1F3A] uppercase tracking-wide">
                        Transaction / UTR Number <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="manual_utr"
                        type="text"
                        required={paymentMethod === 'MANUAL'}
                        value={manualUtr}
                        onChange={(e) => setManualUtr(e.target.value)}
                        placeholder="e.g. 234567890123 / UPI Ref ID"
                        maxLength={100}
                        className="w-full text-xs font-mono p-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#1557B0] focus:outline-hidden"
                      />
                      <p className="text-[11px] text-neutral-500">
                        12-digit UTR from your bank transfer or UPI payment receipt.
                      </p>
                    </div>

                    {/* Payment Proof Upload */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#0B1F3A] uppercase tracking-wide">
                        Payment Screenshot / Proof <span className="text-red-500">*</span>
                      </label>
                      <div className="border border-neutral-300 rounded-lg p-2 bg-[#F7F8FA] flex items-center justify-between flex-wrap gap-2">
                        <input
                          type="file"
                          id="manual_proof_file"
                          accept=".jpg,.jpeg,.png,.pdf"
                          onChange={handleProofFileUpload}
                          disabled={uploadingProof}
                          className="text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-[#1557B0] file:text-white hover:file:bg-[#0B1F3A] file:cursor-pointer cursor-pointer max-w-full"
                        />
                        {uploadingProof && (
                          <span className="text-xs text-[#1557B0] font-semibold animate-pulse mr-2">Uploading...</span>
                        )}
                        {manualProofUrl && !uploadingProof && (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-600 font-semibold mr-2">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Uploaded
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-500">
                        Accepted formats: JPG, PNG, PDF (Maximum 5 MB).
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

                    {/* Agreement Contract Card */}
          <Card className="w-full max-w-full box-border overflow-hidden">
            <CardHeader className="p-3.5 sm:p-5 md:p-6 w-full max-w-full box-border border-b border-[#EEF1F4]">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 w-full max-w-full">
                <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0 flex-1 w-full max-w-full">
                  <div className="w-8 h-8 rounded-lg bg-[#1557B0]/10 text-[#1557B0] flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1 w-full max-w-full">
                    <CardTitle className="text-sm sm:text-base font-bold text-[#0B1F3A] break-words leading-snug">
                      {t('registration.agreementTitle', 'व्यावसायिक जाहिरात व मार्केटिंग करारनामा')}
                    </CardTitle>
                    <CardDescription className="text-xs text-[#5F6878] mt-0.5 sm:mt-1 break-words leading-relaxed">
                      {currentLanguage === 'mr'
                        ? 'मेगा लकी ड्रॉ महायोजना २०२६ अधिकृत व्यावसायिक करारनामा.'
                        : 'Read and acknowledge the official campaign partnership agreement.'}
                    </CardDescription>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="w-full sm:w-auto shrink-0 justify-center text-xs sm:text-sm font-medium px-4 h-9 min-h-[36px]"
                  leftIcon={<Download className="w-3.5 h-3.5 shrink-0" />}
                  onClick={handleDownloadAgreement}
                >
                  Download Agreement Copy
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-3 sm:p-5 md:p-6 w-full max-w-full box-border">
              <div className="w-full max-w-full box-border bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl p-3 sm:p-5 h-[320px] sm:h-[380px] md:h-[420px] max-h-[60vh] overflow-y-auto overflow-x-hidden text-xs text-[#172033] leading-relaxed space-y-4 shadow-inner overscroll-contain">
                <ApprovedRetailerAgreement
                  formData={formData}
                  selectedPackage={selectedPackage}
                  paymentMethod={paymentMethod}
                  currentLanguage={currentLanguage}
                />
              </div>
            </CardContent>
          </Card>

          {/* Terms Acceptance Checkbox & Mandatory Help Notice */}
          <div
            className={`p-4 bg-white border rounded-xl shadow-xs transition-colors space-y-2.5 ${
              !termsAccepted && error && (error.toLowerCase().includes('agree') || error.toLowerCase().includes('retailer agreement') || error.toLowerCase().includes('continue'))
                ? 'border-red-400 bg-red-50/20'
                : 'border-[#DDE2E8]'
            }`}
          >
            <div className="flex items-start gap-3">
              <input
                required
                type="checkbox"
                id="accept_terms"
                checked={termsAccepted}
                onChange={(e) => {
                  setTermsAccepted(e.target.checked);
                  if (e.target.checked && (error.toLowerCase().includes('agree') || error.toLowerCase().includes('retailer agreement') || error.toLowerCase().includes('continue'))) {
                    setError('');
                  }
                }}
                className="mt-0.5 w-4 h-4 rounded border-[#DDE2E8] text-[#1557B0] focus:ring-[#1557B0] cursor-pointer"
              />
              <label
                htmlFor="accept_terms"
                className="text-xs font-medium text-[#172033] leading-relaxed cursor-pointer select-none"
              >
                {t(
                  'registration.agreementAccept',
                  'I have read and agree to all Terms & Conditions.'
                )}
              </label>
            </div>
            {/* Helpful message near the checkbox */}
            <p
              id="agreement-helper-text"
              className={`text-[11px] pl-7 flex items-center gap-1.5 transition-colors ${
                !termsAccepted ? 'text-[#5F6878] font-medium' : 'text-emerald-700 font-semibold'
              }`}
            >
              <Info className="w-3.5 h-3.5 text-[#1557B0] shrink-0" />
              <span>Please read and accept the Retailer Agreement to continue.</span>
            </p>
          </div>

          {/* Form Actions */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 pt-4 border-t border-[#EEF2F6]">
            <Button
              id="back-to-step1-btn"
              type="button"
              variant="secondary"
              size="lg"
              className="w-full sm:w-auto px-5 sm:px-6 h-12 justify-center text-sm sm:text-[15px] font-semibold shrink-0"
              onClick={() => {
                setStep(1);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              Back to Details
            </Button>
            <Button
              id="pay-and-register-btn"
              type="submit"
              variant="primary"
              size="lg"
              className="w-full sm:w-auto px-3.5 sm:px-7 h-12 justify-center text-[13px] sm:text-[15px] font-semibold shrink-0 shadow-sm"
              isLoading={paymentMethod === 'RAZORPAY' ? loading : manualSubmitting}
              disabled={
                !termsAccepted ||
                pauseOperations ||
                (paymentMethod === 'MANUAL' && (uploadingProof || manualSubmitting)) ||
                (paymentMethod === 'MANUAL' && (paymentSettings?.registration_payment_method === 'MANUAL' && !paymentSettings?.manual_payment_available))
              }
              rightIcon={<ArrowRight className="w-4 h-4 shrink-0" />}
            >
              {loading
                ? 'Initiating Razorpay Payment...'
                : manualSubmitting
                ? 'Submitting for Verification...'
                : 'Submit Registration for Verification'}
            </Button>
          </div>
        </form>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          STEP 03: MANUAL PENDING CONFIRMATION VIEW
          ══════════════════════════════════════════════════════════════════════ */}
      {step === 3 && paymentMethod === 'MANUAL' && (
        <div className="py-8 px-2 text-center max-w-xl mx-auto space-y-6">
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20 }}
            className="w-20 h-20 bg-[#C79A3B]/10 text-[#C79A3B] border-2 border-[#C79A3B]/40 rounded-full flex items-center justify-center mx-auto shadow-sm"
          >
            <Clock className="w-10 h-10 text-[#C79A3B]" />
          </motion.div>

          <div className="space-y-2">
            <Badge variant="default" size="md" className="mx-auto bg-[#C79A3B]/15 text-[#8F6A1A] border-[#C79A3B]/30 font-semibold">
              Payment Verification Pending
            </Badge>
            <h2 className="text-2xl font-extrabold text-[#0B1F3A] tracking-tight">
              Registration Submitted
            </h2>
            <p className="text-xs sm:text-sm text-[#5F6878] leading-relaxed">
              Your payment details have been submitted successfully. Your registration will become active after payment verification by the authorized team.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
            <div className="p-4 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl">
              <p className="text-[11px] text-[#5F6878] font-medium">Retailer Reference</p>
              <p className="text-lg font-mono font-extrabold text-[#1557B0] tracking-wider mt-0.5">
                #{manualRegistrationResult?.retailerId || 'PENDING'}
              </p>
            </div>
            <div className="p-4 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl">
              <p className="text-[11px] text-[#5F6878] font-medium">Selected Package</p>
              <p className="text-sm font-bold text-[#0B1F3A] mt-0.5">
                {selectedPackage?.name || 'Standard Package'}
              </p>
            </div>
            <div className="p-4 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl">
              <p className="text-[11px] text-[#5F6878] font-medium">Transaction / UTR</p>
              <p className="text-xs font-mono font-bold text-[#0B1F3A] mt-1 truncate">
                {manualUtr.trim()}
              </p>
            </div>
            <div className="p-4 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl">
              <p className="text-[11px] text-[#5F6878] font-medium">Payment Status</p>
              <p className="text-sm font-bold text-[#C79A3B] mt-0.5">
                Pending Verification
              </p>
            </div>
          </div>

          <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl text-left text-xs text-amber-900 space-y-2">
            <p className="font-bold uppercase tracking-wider text-[11px] text-amber-800">
              Important Verification Information
            </p>
            <p className="leading-relaxed text-[11px]">
              • Our finance and operations team will reconcile your UTR number with our bank statement.
            </p>
            <p className="leading-relaxed text-[11px]">
              • Upon approval, your retailer account will be activated and package lucky draw coupons will be generated automatically.
            </p>
            <p className="leading-relaxed text-[11px]">
              • You can check your registration status at any time on the Merchant Login page using your mobile number.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
            <Link to="/login" className="inline-block">
              <Button
                variant="primary"
                size="lg"
                className="w-full sm:w-auto font-semibold bg-[#0B1F3A] hover:bg-[#1557B0]"
              >
                Go to Merchant Login
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          STEP 03: RAZORPAY INSTANT CONFIRMATION & ACTIVATION STATUS
          ══════════════════════════════════════════════════════════════════════ */}
      {step === 3 && paymentMethod === 'RAZORPAY' && (
        <div className="py-8 px-2 text-center max-w-xl mx-auto space-y-6">
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20 }}
            className="w-20 h-20 bg-[#218838]/10 text-[#218838] border-2 border-[#218838]/30 rounded-full flex items-center justify-center mx-auto shadow-sm"
          >
            <CheckCircle2 className="w-10 h-10" />
          </motion.div>

          <div className="space-y-2">
            <Badge variant="success" size="md" className="mx-auto">
              ✓ Payment Verified & Activated Instantly
            </Badge>
            <h2 className="text-2xl font-extrabold text-[#0B1F3A] tracking-tight">
              Registration & Payment Successful!
            </h2>
            <p className="text-xs sm:text-sm text-[#5F6878] leading-relaxed">
              Congratulations, <span className="font-semibold text-[#172033]">{formData.owner_name}</span>! Your shop <span className="font-semibold text-[#172033]">{formData.shop_name}</span> is officially registered and activated on BJ Dhanlakshmi Events.
            </p>
          </div>

          {/* Reference & Billing Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
            <div className="p-4 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl">
              <p className="text-[11px] text-[#5F6878] font-medium">Retailer Reference ID</p>
              <p className="text-lg font-mono font-extrabold text-[#1557B0] tracking-wider mt-0.5">
                {generatedRefId || finalizationResult?.retailer_ref_id || 'ACTIVATED'}
              </p>
            </div>
            <div className="p-4 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl">
              <p className="text-[11px] text-[#5F6878] font-medium">Invoice Number</p>
              <p className="text-lg font-mono font-bold text-[#0B1F3A] mt-0.5">
                {finalizationResult?.invoice_no || 'Generated in Billing'}
              </p>
            </div>
            <div className="p-4 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl">
              <p className="text-[11px] text-[#5F6878] font-medium">Payment ID</p>
              <p className="text-xs font-mono font-bold text-[#0B1F3A] mt-1 truncate">
                {finalizationResult?.payment_id || 'PAID'}
              </p>
            </div>
            <div className="p-4 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl">
              <p className="text-[11px] text-[#5F6878] font-medium">Coupons Credited</p>
              <p className="text-lg font-bold text-[#218838] mt-0.5">
                {finalizationResult?.coupon_count || selectedPackage?.coupon_count || 0} Coupons
              </p>
            </div>
          </div>

          {/* Next Steps Card */}
          <div className="p-5 bg-[#F7F8FA] border border-[#DDE2E8] rounded-xl text-left text-xs text-[#5F6878] space-y-2.5">
            <p className="font-bold text-[#0B1F3A] uppercase tracking-wider text-[11px]">
              Ready for Immediate Business
            </p>
            <div className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-[#1557B0]/10 text-[#1557B0] font-bold flex items-center justify-center shrink-0 mt-0.5 text-[10px]">
                1
              </span>
              <span>Your merchant account is active. Log in with your mobile number (<span className="font-semibold text-[#0B1F3A]">{formData.contact_no}</span>) and security PIN.</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-[#1557B0]/10 text-[#1557B0] font-bold flex items-center justify-center shrink-0 mt-0.5 text-[10px]">
                2
              </span>
              <span>Your {finalizationResult?.coupon_count || selectedPackage?.coupon_count || ''} lucky draw coupons are loaded in your portal and ready to issue to customers.</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-[#1557B0]/10 text-[#1557B0] font-bold flex items-center justify-center shrink-0 mt-0.5 text-[10px]">
                3
              </span>
              <span>Your assigned Silver Manager will coordinate marketing posters and banner displays.</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
            <Button
              variant="secondary"
              size="lg"
              leftIcon={<Download className="w-4 h-4" />}
              onClick={handleDownloadAgreement}
            >
              Download Signed Agreement
            </Button>
            <Link to="/login" className="inline-block">
              <Button
                variant="primary"
                size="lg"
                rightIcon={<ArrowRight className="w-4 h-4" />}
                className="w-full sm:w-auto"
              >
                Log In to Retailer Dashboard
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* Manual Payment Details Modal */}
      <ManualPaymentDetailsModal
        isOpen={showManualDetailsModal}
        onClose={() => setShowManualDetailsModal(false)}
        settings={paymentSettings}
      />
    </RegistrationLayout>
  );
}
