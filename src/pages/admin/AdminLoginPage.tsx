import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { 
  ShieldCheck, 
  Lock, 
  User, 
  Eye, 
  EyeOff, 
  ArrowLeft, 
  Globe, 
  ShieldAlert, 
  Server,
  KeyRound
} from 'lucide-react';
import i18n from '../../i18n';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Alert from '../../components/ui/Alert';
import Badge from '../../components/ui/Badge';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '../../components/ui/Card';
import { sanitizeMobileInput, isValidIndianMobile } from '../../utils/mobileValidation';
import { consumeSessionExpiredMessage } from '../../utils/authSession';

export default function AdminLoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();

  const redirectTarget =
    searchParams.get('redirect') ||
    (location.state as any)?.from ||
    '/admin';

  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const expiredMsg = consumeSessionExpiredMessage();
    if (expiredMsg) {
      setError(expiredMsg);
    }
  }, []);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanMobile = mobile.trim();
    if (!isValidIndianMobile(cleanMobile)) {
      setError('Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: cleanMobile, pin, password: pin }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        sessionStorage.setItem('admin', JSON.stringify(data.admin));
        sessionStorage.setItem('admin_id', String(data.admin.id));
        if (data.token) {
          sessionStorage.setItem('admin_token', data.token);
          localStorage.setItem('admin_token', data.token);
          localStorage.setItem('token', data.token);
        }
        navigate(redirectTarget, { replace: true });
      } else {
        setError(data.message || 'Login failed');
      }
    } catch {
      setError(t('adminLogin.networkError', 'Network error'));
    } finally {
      setLoading(false);
    }
  };

  const currentLanguage = i18n.resolvedLanguage || 'en';

  const changeLanguage = (e: React.ChangeEvent<HTMLSelectElement>) => {
    i18n.changeLanguage(e.target.value);
  };

  return (
    <div className="min-h-screen bg-[#071426] flex flex-col font-sans text-neutral-200 antialiased selection:bg-[#1557B0]/30 selection:text-white">
      {/* ── Enterprise Header Bar ── */}
      <header className="bg-[#0B1F3A]/90 backdrop-blur-md border-b border-[#162B4D] sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link
            to="/"
            className="flex items-center gap-3 group focus:outline-none focus:ring-2 focus:ring-[#C79A3B]/40 rounded-lg p-1"
          >
            <div className="w-9 h-9 rounded-lg bg-[#1557B0]/20 border border-[#1557B0]/40 flex items-center justify-center text-[#C79A3B] shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight text-white block leading-none">
                BJ Dhanlakshmi Events
              </span>
              <span className="text-[11px] font-semibold text-[#C79A3B] tracking-wider uppercase mt-1 block leading-none">
                System Operations Portal
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3 sm:gap-5">
            {/* Language Switcher */}
            <div className="flex items-center gap-1.5 bg-[#162B4D] border border-[#21385C] rounded-lg px-2.5 py-1 text-xs text-white">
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

            {/* Return to Website */}
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-300 hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-white/30 rounded px-2 py-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('adminLogin.return', 'Return to Website')}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* ── Main Operations Card Container ── */}
      <main className="flex-1 flex flex-col justify-center py-12 px-4 sm:px-6">
        <div className="w-full max-w-md mx-auto space-y-6">
          
          <Card className="bg-white border-[#DDE2E8] shadow-xl overflow-hidden">
            <CardHeader className="pt-8 pb-4 text-center">
              <div className="w-12 h-12 rounded-xl bg-[#0B1F3A] text-[#C79A3B] border border-[#162B4D] flex items-center justify-center mx-auto mb-3 shadow-sm">
                <KeyRound className="w-6 h-6" />
              </div>
              <div className="flex justify-center mb-1">
                <Badge variant="warning" size="sm">
                  RESTRICTED ACCESS / OPERATIONS CONSOLE
                </Badge>
              </div>
              <CardTitle className="text-2xl font-extrabold text-[#0B1F3A] tracking-tight">
                {t('adminLogin.title', 'System Control Center')}
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm text-[#5F6878]">
                {t('adminLogin.subtitle', 'Restricted Admin Access')}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4 pt-2">
              {/* Error Alert */}
              {error && (
                <Alert type="error" isDismissible onDismiss={() => setError('')}>
                  {error}
                </Alert>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                {/* Admin Mobile/Username */}
                <Input
                  id="admin_mobile"
                  name="admin_mobile"
                  label={t('adminLogin.mobileNumber', 'Mobile Number')}
                  required
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  maxLength={10}
                  placeholder={t('adminLogin.placeholderMobile', 'Enter mobile number')}
                  leftIcon={<User className="w-4 h-4 text-[#5F6878]" />}
                  value={mobile}
                  onChange={(e) => setMobile(sanitizeMobileInput(e.target.value))}
                  helperText="Registered administrator contact credential."
                />

                {/* Admin Password/PIN */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label
                      htmlFor="admin_password"
                      className="block text-xs font-semibold text-[#172033] tracking-wide"
                    >
                      {t('adminLogin.password', 'Password / Access PIN')} <span className="text-[#C62828]">*</span>
                    </label>
                  </div>
                  <div className="relative">
                    <Input
                      id="admin_password"
                      name="admin_password"
                      required
                      type={showPin ? 'text' : 'password'}
                      placeholder={t('adminLogin.placeholderPassword', '••••••••')}
                      leftIcon={<Lock className="w-4 h-4 text-[#5F6878]" />}
                      rightIcon={
                        <button
                          type="button"
                          aria-label={showPin ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPin(!showPin)}
                          className="hover:text-[#172033] focus:outline-none p-1 text-[#5F6878]"
                        >
                          {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      }
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      className="font-mono"
                      helperText="Security authorization credential."
                    />
                  </div>
                </div>

                {/* Submit Action */}
                <div className="pt-2">
                  <Button
                    id="admin-login-submit-btn"
                    type="submit"
                    variant="primary"
                    size="lg"
                    fullWidth
                    isLoading={loading}
                    className="bg-[#0B1F3A] hover:bg-[#162B4D] text-white"
                  >
                    {loading ? t('adminLogin.authenticating', 'Authenticating...') : t('adminLogin.loginBtn', 'Access Portal')}
                  </Button>
                </div>
              </form>
            </CardContent>

            <CardFooter className="bg-[#F7F8FA] border-t border-[#EEF1F4] py-3.5 px-6 text-center justify-center">
              <Link
                to="/"
                className="text-xs font-semibold text-[#5F6878] hover:text-[#0B1F3A] transition-colors"
              >
                ← {t('adminLogin.return', 'Return to Website')}
              </Link>
            </CardFooter>
          </Card>

          {/* ── Security Operations Notice Card ── */}
          <div className="p-4 bg-[#0B1F3A]/80 border border-[#162B4D] rounded-xl text-xs text-neutral-400 space-y-2">
            <div className="flex items-center gap-2 text-[#C79A3B] font-bold">
              <ShieldAlert className="w-4 h-4" />
              <span>Security & Audit Notice</span>
            </div>
            <p className="text-[11px] leading-relaxed text-neutral-300">
              This environment is strictly intended for authorized BJ Dhanlakshmi Events administrative personnel. All IP addresses, session tokens, and administrative modifications are securely logged.
            </p>
          </div>

        </div>
      </main>

      {/* ── Operations Footer ── */}
      <footer className="border-t border-[#162B4D] bg-[#071426] py-4 px-4 text-center text-xs text-neutral-500">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>© 2026 BJ Dhanlakshmi Events Platform • Administrative Operations Console</p>
          <div className="flex items-center gap-2 text-neutral-400">
            <Server className="w-3.5 h-3.5 text-[#C79A3B]" />
            <span className="text-[11px]">System Status: Operational</span>
          </div>
        </div>
      </footer>
    </div>
  );
}