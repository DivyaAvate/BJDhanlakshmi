import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Phone,
  Lock,
  ArrowLeft,
  Store,
  Briefcase,
  User,
  Eye,
  EyeOff,
  Globe,
  ShieldCheck,
  PhoneCall,
  Building2,
  HelpCircle,
  X,
  AlertCircle,
  Clock,
  CheckCircle2,
  Upload
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Alert from '../components/ui/Alert';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { sanitizeMobileInput, isValidIndianMobile } from '../utils/mobileValidation';
import { RESELLER_FEATURE_ENABLED } from '../config/features';
import { hierarchyLogin } from '../services/hierarchyPortalService';
import { consumeSessionExpiredMessage, AUTH_STORAGE_KEYS, LOGIN_ROUTES } from '../utils/authSession';

type LoginTab = 'retailer' | 'manager';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();

  // URL query parameter synchronization
  const searchParams = new URLSearchParams(location.search);
  const initialTypeParam = searchParams.get('type');
  const initialTab: LoginTab = (initialTypeParam === 'operator' || initialTypeParam === 'manager' || initialTypeParam === 'hierarchy')
    ? 'manager'
    : 'retailer';

  const [activeTab, setActiveTab] = useState<LoginTab>(initialTab);

  // Sync state if URL query changes
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const type = params.get('type');
    if (type === 'admin') {
      navigate('/admin-login', { replace: true });
      return;
    }
    if (type === 'operator' || type === 'manager' || type === 'hierarchy') {
      setActiveTab('manager');
    } else {
      setActiveTab('retailer');
    }
  }, [location.search, navigate]);

  // Tab 1 — Retailer Form State
  const [retailerMobile, setRetailerMobile] = useState('');
  const [retailerPin, setRetailerPin] = useState('');
  const [showRetailerPin, setShowRetailerPin] = useState(false);
  const [retailerRememberMe, setRetailerRememberMe] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [isRetailerLoading, setIsRetailerLoading] = useState(false);

  // Manual Payment Notice State
  const [pendingPaymentNotice, setPendingPaymentNotice] = useState('');
  const [rejectionNotice, setRejectionNotice] = useState<{
    retailerId: number;
    reason: string;
    shopName?: string;
  } | null>(null);

  // Resubmission Modal State
  const [showResubmitModal, setShowResubmitModal] = useState(false);
  const [resubmitUtr, setResubmitUtr] = useState('');
  const [resubmitProofUrl, setResubmitProofUrl] = useState('');
  const [resubmitUploading, setResubmitUploading] = useState(false);
  const [resubmitError, setResubmitError] = useState('');
  const [resubmitSuccess, setResubmitSuccess] = useState('');
  const [resubmitSubmitting, setResubmitSubmitting] = useState(false);

  const handleResubmitProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setResubmitError('');
    if (file.size > 5 * 1024 * 1024) {
      setResubmitError('File size exceeds 5 MB limit.');
      return;
    }

    const validExtensions = ['.jpg', '.jpeg', '.png', '.pdf'];
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!validExtensions.includes(ext)) {
      setResubmitError('Only JPG, PNG, and PDF files are allowed.');
      return;
    }

    setResubmitUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/retailer/upload-payment-proof', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (res.ok && data.success && data.url) {
        setResubmitProofUrl(data.url);
      } else {
        setResubmitError(data.error || 'Failed to upload payment proof.');
      }
    } catch (err: any) {
      setResubmitError(err.message || 'Network error during upload.');
    } finally {
      setResubmitUploading(false);
    }
  };

  const handleResubmitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectionNotice?.retailerId) return;

    const cleanUtr = resubmitUtr.trim();
    if (!cleanUtr) {
      setResubmitError('UTR / Transaction reference is required.');
      return;
    }

    if (!resubmitProofUrl) {
      setResubmitError('Please upload a new payment receipt / screenshot.');
      return;
    }

    setResubmitSubmitting(true);
    setResubmitError('');
    try {
      const res = await fetch('/api/retailer/resubmit-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          retailer_id: rejectionNotice.retailerId,
          transaction_id: cleanUtr,
          payment_proof: resubmitProofUrl,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setResubmitSuccess(data.message || 'Payment details resubmitted successfully!');
        setTimeout(() => {
          setShowResubmitModal(false);
          setRejectionNotice(null);
          setPendingPaymentNotice(
            'Payment Verification Pending: Your payment details have been resubmitted successfully and are now awaiting review.'
          );
        }, 1500);
      } else {
        setResubmitError(data.error || data.message || 'Failed to resubmit payment.');
      }
    } catch (err: any) {
      setResubmitError(err.message || 'Network error while resubmitting.');
    } finally {
      setResubmitSubmitting(false);
    }
  };

  // Tab 2 — Manager / Hierarchy Form State
  const [managerMobile, setManagerMobile] = useState('');
  const [managerPassword, setManagerPassword] = useState('');
  const [showManagerPassword, setShowManagerPassword] = useState(false);
  const [isManagerLoading, setIsManagerLoading] = useState(false);

  // Shared Error Banner
  const [error, setError] = useState('');

  useEffect(() => {
    const expiredMsg = consumeSessionExpiredMessage();
    if (expiredMsg) {
      setError(expiredMsg);
    }
  }, []);

  // Tab Switch Handler
  const handleTabSwitch = (tab: LoginTab) => {
    if (activeTab === tab) return;
    setActiveTab(tab);
    setError('');
    const newParams = new URLSearchParams(location.search);
    newParams.set('type', tab === 'manager' ? 'operator' : 'retailer');
    navigate(`?${newParams.toString()}`, { replace: true });
  };

  // Submit Tab 1: Retailer Authentication
  const handleRetailerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setPendingPaymentNotice('');
    setRejectionNotice(null);

    const cleanMobile = retailerMobile.trim();
    const cleanPin = retailerPin.trim();

    if (!cleanMobile || !cleanPin) {
      setError('Mobile Number and Access PIN are required.');
      return;
    }

    if (!isValidIndianMobile(cleanMobile)) {
      setError('Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.');
      return;
    }

    if (cleanPin.length < 4 || cleanPin.length > 6) {
      setError('PIN must be 4 to 6 numeric digits.');
      return;
    }

    setIsRetailerLoading(true);
    try {
      const res = await fetch('/api/retailer/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: cleanMobile, pin: cleanPin }),
      });
      const data = await res.json();
      if (res.ok) {
        if (!RESELLER_FEATURE_ENABLED && data.retailer?.role === 'Reseller') {
          setError('Reseller functionality is currently disabled.');
          return;
        }
        localStorage.setItem('retailer', JSON.stringify(data.retailer));
        if (data.token) {
          localStorage.setItem('retailerToken', data.token);
        }
        navigate('/dashboard');
      } else {
        // Handle Phase 1 HTTP 403 structured responses
        if (res.status === 403 && data.payment_method === 'MANUAL') {
          if (data.payment_status === 'Rejected') {
            setRejectionNotice({
              retailerId: data.retailer_id,
              reason: data.rejection_reason || 'UTR or proof document was rejected by reviewer.',
              shopName: data.shop_name,
            });
            setError('');
            return;
          }
          if (data.payment_status === 'Pending') {
            setPendingPaymentNotice(
              'Payment Verification Pending: Your manual payment has been recorded and is currently awaiting verification by our Admin or Silver Manager. Once approved, you will be able to log in.'
            );
            setError('');
            return;
          }
        }
        setError(data.message || 'Invalid credentials');
      }
    } catch {
      setError('Failed to connect to authentication server');
    } finally {
      setIsRetailerLoading(false);
    }
  };

  // Submit Tab 2: Manager / Hierarchy Authentication
  const handleManagerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanMobile = sanitizeMobileInput(managerMobile);
    const cleanPassword = managerPassword.trim();

    if (!cleanMobile) {
      setError('Mobile Number is required.');
      return;
    }

    if (!isValidIndianMobile(cleanMobile)) {
      setError('Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.');
      return;
    }

    if (!cleanPassword) {
      setError('Password / PIN is required.');
      return;
    }

    setIsManagerLoading(true);
    try {
      const res = await hierarchyLogin(cleanMobile, cleanPassword);
      if (res.success && res.data?.token) {
        sessionStorage.setItem(AUTH_STORAGE_KEYS.OPERATOR_LOGIN_ROUTE, LOGIN_ROUTES.OPERATOR);
        navigate('/hierarchy/dashboard');
      } else {
        setError(res.message || 'Invalid credentials or account is inactive');
      }
    } catch {
      setError('Failed to connect to the authentication server');
    } finally {
      setIsManagerLoading(false);
    }
  };

  const currentLanguage = i18n.resolvedLanguage || 'en';
  const changeLanguage = (e: React.ChangeEvent<HTMLSelectElement>) => {
    i18n.changeLanguage(e.target.value);
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col font-sans text-[#172033] antialiased selection:bg-[#1557B0]/10 selection:text-[#1557B0]">
      {/* ── Top Corporate Header Bar ── */}
      <header className="bg-[#0B1F3A] text-white border-b border-[#162B4D] sticky top-0 z-40 shadow-xs">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link
            to="/"
            className="flex items-center gap-3 group focus:outline-none focus:ring-2 focus:ring-[#C79A3B]/40 rounded-lg p-1"
          >
            <div className="w-9 h-9 rounded-full overflow-hidden border border-[#C79A3B] bg-white/10 shrink-0">
              <img
                src="/logo2.png"
                alt="Dhanlakshmi Logo"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-white block leading-none">
                BJ Dhanlakshmi
              </span>
              <span className="text-[11px] font-semibold text-[#C79A3B] tracking-wider uppercase mt-1 block leading-none">
                Events
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3 sm:gap-5">
            {/* Language Switcher */}
            <div className="flex items-center gap-1.5 bg-[#162B4D]/60 border border-[#21385C] rounded-lg px-2.5 py-1 text-xs text-white">
              <Globe className="w-3.5 h-3.5 text-[#C79A3B] shrink-0" />
              <select
                aria-label="Select Language"
                value={currentLanguage}
                onChange={changeLanguage}
                className="bg-transparent text-xs text-white outline-none cursor-pointer font-medium pr-1"
              >
                <option value="en" className="bg-[#0B1F3A] text-white">English</option>
                <option value="hi" className="bg-[#0B1F3A] text-white">हिन्दी (Hindi)</option>
                <option value="mr" className="bg-[#0B1F3A] text-white">मराठी (Marathi)</option>
              </select>
            </div>

            {/* Back to Home Link */}
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-300 hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-white/30 rounded px-2 py-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('login.back', 'Back to Home')}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* ── Main Portal Form Container ── */}
      <main className="flex-1 flex flex-col justify-center py-10 px-4 sm:px-6">
        <div className="w-full max-w-md mx-auto space-y-6">

          {/* Card Container */}
          <Card className="shadow-sm border-[#DDE2E8] overflow-hidden">

            {/* Two-Tab Navigation: Retailer Login / Operator Login */}
            <div className="grid grid-cols-2 p-1.5 bg-[#F7F8FA] border-b border-[#DDE2E8] gap-1.5">
              <button
                id="tab-retailer-login"
                type="button"
                onClick={() => handleTabSwitch('retailer')}
                className={`py-3 px-3 text-xs sm:text-sm font-bold tracking-wide flex items-center justify-center gap-2 rounded-lg transition-all cursor-pointer ${activeTab === 'retailer'
                  ? 'bg-[#1557B0] text-white shadow-xs'
                  : 'text-[#5F6878] hover:text-[#0B1F3A] hover:bg-white/80'
                  }`}
              >
                <Store className="w-4 h-4 shrink-0" />
                <span>Retailer Login</span>
              </button>
              <button
                id="tab-manager-login"
                type="button"
                onClick={() => handleTabSwitch('manager')}
                className={`py-3 px-3 text-xs sm:text-sm font-bold tracking-wide flex items-center justify-center gap-2 rounded-lg transition-all cursor-pointer ${activeTab === 'manager'
                  ? 'bg-[#1557B0] text-white shadow-xs'
                  : 'text-[#5F6878] hover:text-[#0B1F3A] hover:bg-white/80'
                  }`}
              >
                <Briefcase className="w-4 h-4 shrink-0" />
                <span>Operator Login</span>
              </button>
            </div>

            <CardHeader className="pt-6 pb-4 text-center">
              <div className="flex justify-center mb-2">
                <Badge variant="primary" size="sm">
                  {activeTab === 'retailer' ? 'RETAILER PORTAL ACCESS' : 'CORPORATE HIERARCHY ACCESS'}
                </Badge>
              </div>
              <CardTitle className="text-xl sm:text-2xl font-extrabold text-[#0B1F3A]">
                {activeTab === 'retailer' ? 'Retailer Login' : 'Operator Login'}
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm text-[#5F6878]">
                {activeTab === 'retailer'
                  ? 'Access your shop dashboard with your mobile number and PIN'
                  : 'Authorized access for Diamond, Platinum, Gold, and Silver officers'}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4 pt-0">
              {/* Error Alert */}
              {error && (
                <Alert type="error" isDismissible onDismiss={() => setError('')}>
                  {error}
                </Alert>
              )}

              {/* Pending Payment Verification Notice */}
              {pendingPaymentNotice && (
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1.5 text-xs text-amber-900 animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <span className="font-bold flex items-center gap-1.5 text-amber-800">
                      <Clock className="w-4 h-4 text-amber-600" /> Payment Verification Pending
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingPaymentNotice('')}
                      className="text-amber-600 hover:text-amber-900 p-0.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="leading-relaxed text-amber-800">
                    {pendingPaymentNotice}
                  </p>
                </div>
              )}

              {/* Payment Rejection Notice with Resubmit Action */}
              {rejectionNotice && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl space-y-2.5 text-xs text-rose-900 animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <span className="font-bold flex items-center gap-1.5 text-rose-800">
                      <AlertCircle className="w-4 h-4 text-rose-600" /> Payment Submission Rejected
                    </span>
                    <button
                      type="button"
                      onClick={() => setRejectionNotice(null)}
                      className="text-rose-600 hover:text-rose-900 p-0.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="leading-relaxed">
                    Your previous payment submission was reviewed and rejected.
                  </p>
                  <div className="bg-white/80 p-2 rounded-lg border border-rose-200/60 font-medium text-rose-800">
                    <strong>Reason:</strong> {rejectionNotice.reason}
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setShowResubmitModal(true);
                        setResubmitError('');
                        setResubmitSuccess('');
                        setResubmitUtr('');
                        setResubmitProofUrl('');
                      }}
                      className="bg-[#1557B0] text-white text-xs font-bold py-1 px-3 shadow-xs cursor-pointer"
                    >
                      Resubmit Payment Proof
                    </Button>
                  </div>
                </div>
              )}

              {/* Forgot PIN Guidance Alert (Retailer Tab Only) */}
              {activeTab === 'retailer' && showForgotHelp && (
                <div className="p-3.5 bg-[#1557B0]/5 border border-[#1557B0]/20 rounded-xl relative text-xs text-[#172033] space-y-1.5 animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#1557B0] flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5" /> PIN Recovery Assistance
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowForgotHelp(false)}
                      className="text-[#5F6878] hover:text-[#172033] p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="leading-relaxed">
                    To securely reset your merchant security PIN, please contact our support desk directly at{' '}
                    <span className="font-semibold text-[#0B1F3A]">+91 89838 89883</span> with your registered shop name.
                  </p>
                </div>
              )}

              {/* ── TAB 1: RETAILER LOGIN FORM ── */}
              {activeTab === 'retailer' && (
                <form onSubmit={handleRetailerSubmit} className="space-y-4">
                  {/* Mobile Input */}
                  <Input
                    id="retailer-mobile"
                    name="mobile"
                    label={t('login.mobileNumber', 'Mobile Number')}
                    required
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    placeholder={t('login.placeholderMobile', '10-digit mobile number')}
                    leftIcon={<Phone className="w-4 h-4 text-[#5F6878]" />}
                    value={retailerMobile}
                    onChange={(e) => setRetailerMobile(sanitizeMobileInput(e.target.value))}
                    helperText="Enter your registered 10-digit primary contact number."
                  />

                  {/* PIN Input with Password Toggle */}
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label
                        htmlFor="retailer-pin"
                        className="block text-xs font-semibold text-[#172033] tracking-wide"
                      >
                        {t('login.accessPin', 'Access PIN')} <span className="text-[#DC2626]">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowForgotHelp(!showForgotHelp)}
                        className="text-xs font-medium text-[#1557B0] hover:underline focus:outline-none"
                      >
                        {t('login.forgotPin', 'Forgot PIN?')}
                      </button>
                    </div>
                    <div className="relative">
                      <Input
                        id="retailer-pin"
                        name="pin"
                        required
                        type={showRetailerPin ? 'text' : 'password'}
                        pattern="[0-9]{4,6}"
                        maxLength={6}
                        placeholder={t('login.placeholderPin', '••••')}
                        leftIcon={<Lock className="w-4 h-4 text-[#5F6878]" />}
                        rightIcon={
                          <button
                            type="button"
                            aria-label={showRetailerPin ? 'Hide PIN' : 'Show PIN'}
                            onClick={() => setShowRetailerPin(!showRetailerPin)}
                            className="hover:text-[#172033] focus:outline-none p-1"
                          >
                            {showRetailerPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        }
                        value={retailerPin}
                        onChange={(e) => setRetailerPin(e.target.value.replace(/[^0-9]/g, ''))}
                        helperText="4 to 6 digit numeric security code."
                        className="tracking-widest font-mono"
                      />
                    </div>
                  </div>

                  {/* Remember Me Checkbox */}
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="retailer-remember"
                      checked={retailerRememberMe}
                      onChange={(e) => setRetailerRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded border-[#DDE2E8] text-[#1557B0] focus:ring-[#1557B0]/30 cursor-pointer"
                    />
                    <label
                      htmlFor="retailer-remember"
                      className="text-xs text-[#5F6878] cursor-pointer select-none font-medium"
                    >
                      {t('login.remember', 'Remember me on this device')}
                    </label>
                  </div>

                  {/* Retailer Submit Action */}
                  <div className="pt-2">
                    <Button
                      id="retailer-login-submit-btn"
                      type="submit"
                      variant="primary"
                      size="lg"
                      fullWidth
                      isLoading={isRetailerLoading}
                    >
                      {isRetailerLoading ? t('login.loggingIn', 'Logging in...') : t('login.loginBtn', 'Login Now')}
                    </Button>
                  </div>
                </form>
              )}

              {/* ── TAB 2: MANAGER / HIERARCHY LOGIN FORM ── */}
              {activeTab === 'manager' && (
                <form onSubmit={handleManagerSubmit} className="space-y-4">
                  {/* Manager Mobile Input */}
                  <Input
                    id="manager-mobile"
                    name="mobile"
                    label="Mobile Number"
                    required
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    placeholder="10-digit mobile number"
                    leftIcon={<Phone className="w-4 h-4 text-[#5F6878]" />}
                    value={managerMobile}
                    onChange={(e) => setManagerMobile(sanitizeMobileInput(e.target.value))}
                    helperText="Enter your registered 10-digit primary mobile number."
                  />

                  {/* Manager Password / PIN Input */}
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label
                        htmlFor="manager-password"
                        className="block text-xs font-semibold text-[#172033] tracking-wide"
                      >
                        4-Digit PIN <span className="text-[#DC2626]">*</span>
                      </label>
                    </div>
                    <div className="relative">
                      <Input
                        id="manager-password"
                        name="password"
                        required
                        type={showManagerPassword ? 'text' : 'password'}
                        pattern="[0-9]{4}"
                        maxLength={4}
                        inputMode="numeric"
                        placeholder="••••"
                        leftIcon={<Lock className="w-4 h-4 text-[#5F6878]" />}
                        rightIcon={
                          <button
                            type="button"
                            aria-label={showManagerPassword ? 'Hide PIN' : 'Show PIN'}
                            onClick={() => setShowManagerPassword(!showManagerPassword)}
                            className="hover:text-[#172033] focus:outline-none p-1"
                          >
                            {showManagerPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        }
                        value={managerPassword}
                        onChange={(e) => setManagerPassword(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        helperText="Enter your 4-digit numeric security PIN."
                        // className="tracking-widest font-mono text-center"
                        className="tracking-widest font-mono text-left"
                      />
                    </div>
                  </div>

                  {/* Manager Submit Action */}
                  <div className="pt-2">
                    <Button
                      id="manager-login-submit-btn"
                      type="submit"
                      variant="primary"
                      size="lg"
                      fullWidth
                      isLoading={isManagerLoading}
                    >
                      {isManagerLoading ? 'Authenticating...' : 'Login Now'}
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>

          {/* ── Verified Corporate Support Card ── */}
          <div className="p-4 bg-white border border-[#DDE2E8] rounded-xl shadow-xs space-y-2 text-xs text-[#5F6878]">
            <div className="flex items-center gap-2 text-[#0B1F3A] font-bold pb-1.5 border-b border-[#EEF1F4]">
              <ShieldCheck className="w-4 h-4 text-[#1557B0]" />
              <span>Official Merchant & Manager Onboarding Support</span>
            </div>
            <div className="flex items-center justify-between flex-wrap gap-2 pt-0.5">
              <div className="flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5 text-[#C79A3B]" />
                <span>Helpline: <strong className="text-[#172033]">+91 89838 89883</strong></span>
              </div>
              <span className="text-[11px] text-[#5F6878]">(Mon–Sat, 9AM to 6PM)</span>
            </div>
            <div className="flex items-center gap-1.5 pt-0.5 text-[11px]">
              <Building2 className="w-3.5 h-3.5 text-[#5F6878] shrink-0" />
              <span>Head Office: At.Post: Akluj, Tal. Malshiras, Dist. Solapur</span>
            </div>
          </div>
        </div>
      </main>

      {/* ── Corporate Portal Footer ── */}
      <footer className="border-t border-[#DDE2E8] bg-white py-4 px-4 text-center text-xs text-[#5F6878]">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>© 2026 BJ Dhanlakshmi Events. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <Link to="/terms" className="hover:text-[#1557B0] transition-colors">Terms & Conditions</Link>
            <span>•</span>
            <Link to="/privacy" className="hover:text-[#1557B0] transition-colors">Privacy Policy</Link>
          </div>
        </div>
      </footer>

      {/* ── Resubmit Payment Modal ── */}
      {showResubmitModal && rejectionNotice && (
        <Modal
          isOpen={showResubmitModal}
          onClose={() => {
            if (!resubmitSubmitting) {
              setShowResubmitModal(false);
            }
          }}
          title={
            <div className="flex items-center gap-2 text-[#0B1F3A]">
              <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
                <Upload className="w-4 h-4" />
              </div>
              <div>
                <div className="text-base font-bold text-[#0B1F3A]">Resubmit Payment Details</div>
                <div className="text-xs text-neutral-500 font-normal">
                  Update your UTR and upload fresh payment proof for verification
                </div>
              </div>
            </div>
          }
          size="md"
        >
          <form onSubmit={handleResubmitSubmit} className="space-y-4 pt-2">
            {resubmitError && (
              <Alert type="error" title="Submission Error">
                {resubmitError}
              </Alert>
            )}

            {resubmitSuccess && (
              <Alert type="success" title="Success">
                {resubmitSuccess}
              </Alert>
            )}

            <div className="bg-rose-50/60 border border-rose-200 rounded-xl p-3 text-xs space-y-1">
              <span className="font-bold text-rose-900">Previous Rejection Reason:</span>
              <p className="text-rose-800">{rejectionNotice.reason}</p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1">
                New UTR / Transaction Reference Number <span className="text-red-500">*</span>
              </label>
              <Input
                required
                maxLength={100}
                placeholder="e.g. 12-digit UTR or IMPS reference"
                value={resubmitUtr}
                onChange={(e) => setResubmitUtr(e.target.value)}
                disabled={resubmitSubmitting}
                className="font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1">
                Fresh Payment Proof (JPG, PNG, PDF) <span className="text-red-500">*</span>
              </label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.pdf"
                required={!resubmitProofUrl}
                onChange={handleResubmitProofUpload}
                disabled={resubmitUploading || resubmitSubmitting}
                className="w-full text-xs text-neutral-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#1557B0] file:text-white hover:file:bg-[#124690] cursor-pointer"
              />
              {resubmitUploading && (
                <p className="text-xs text-blue-600 mt-1 flex items-center gap-1">
                  <span className="w-3 h-3 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                  Uploading proof file...
                </p>
              )}
              {resubmitProofUrl && !resubmitUploading && (
                <p className="text-xs text-emerald-700 mt-1 flex items-center gap-1 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Proof uploaded successfully ({resubmitProofUrl.split('/').pop()})
                </p>
              )}
            </div>

            <div className="pt-3 border-t border-neutral-100 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowResubmitModal(false)}
                disabled={resubmitSubmitting}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={resubmitSubmitting || resubmitUploading || !resubmitUtr.trim() || !resubmitProofUrl}
                className="text-xs font-bold bg-[#1557B0]"
              >
                {resubmitSubmitting ? (
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Submitting...
                  </span>
                ) : (
                  'Resubmit for Review'
                )}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}