import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  Phone,
  Eye,
  EyeOff,
  ArrowLeft,
  Globe,
  Briefcase,
  Layers
} from 'lucide-react';
import i18n from '../../i18n';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Alert from '../../components/ui/Alert';
import Badge from '../../components/ui/Badge';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '../../components/ui/Card';
import { hierarchyLogin } from '../../services/hierarchyPortalService';
import { sanitizeMobileInput, isValidIndianMobile } from '../../utils/mobileValidation';
import { consumeSessionExpiredMessage, AUTH_STORAGE_KEYS } from '../../utils/authSession';

export default function HierarchyLoginPage() {
  const navigate = useNavigate();

  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const expiredMsg = consumeSessionExpiredMessage();
    if (expiredMsg) {
      setError(expiredMsg);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanMobile = sanitizeMobileInput(mobile);
    const cleanPassword = password.trim();

    if (!cleanMobile) {
      setError('Mobile Number is required');
      return;
    }

    if (!isValidIndianMobile(cleanMobile)) {
      setError('Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9');
      return;
    }

    if (!cleanPassword) {
      setError('PIN is required');
      return;
    }

    setLoading(true);
    try {
      const res = await hierarchyLogin(cleanMobile, cleanPassword);
      if (res.success && res.data?.token) {
        sessionStorage.setItem(AUTH_STORAGE_KEYS.OPERATOR_LOGIN_ROUTE, '/hierarchy/login');
        navigate('/hierarchy/dashboard');
      } else {
        setError(res.message || 'Invalid mobile number or PIN, or account is inactive');
      }
    } catch {
      setError('Failed to connect to the authentication server');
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
      {/* ── Corporate Header Bar ── */}
      <header className="bg-[#0B1F3A]/90 backdrop-blur-md border-b border-[#162B4D] sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link
            to="/"
            className="flex items-center gap-3 group focus:outline-none focus:ring-2 focus:ring-[#C79A3B]/40 rounded-lg p-1"
          >
            <div className="w-9 h-9 rounded-lg bg-[#1557B0]/20 border border-[#1557B0]/40 flex items-center justify-center text-[#C79A3B] shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight text-white block leading-none">
                BJ Dhanlakshmi Events
              </span>
              <span className="text-[11px] font-semibold text-[#C79A3B] tracking-wider uppercase mt-1 block leading-none">
                CORPORATE OPERATOR PORTAL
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

            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-300 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Public Portal</span>
            </Link>
          </div>
        </div>
      </header>

      {/* ── Main Login Layout ── */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-md space-y-4">
          <Card className="border border-[#1E3A5F] shadow-2xl bg-[#0C1E38] text-white">
            <CardHeader className="text-center pb-4 pt-6">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-[#1557B0]/20 border border-[#1557B0]/40 flex items-center justify-center text-[#C79A3B] mb-3 shadow-inner">
                <Briefcase className="w-7 h-7" />
              </div>
              <Badge variant="accent" size="sm" className="mx-auto mb-2 text-xs uppercase">
                MANAGEMENT ACCESS ONLY
              </Badge>
              <CardTitle className="text-2xl font-bold tracking-tight text-white">
                Operator Login
              </CardTitle>
              <CardDescription className="text-neutral-400 text-xs mt-1">
                Authorized access for corporate operators
              </CardDescription>
            </CardHeader>

            <CardContent>
              {error && (
                <Alert
                  type="error"
                  title="Authentication Failed"
                  className="mb-4 bg-red-950/40 border-red-800 text-red-200"
                >
                  {error}
                </Alert>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#C79A3B]" />
                    Mobile Number
                  </label>
                  <Input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="e.g. 9876543210"
                    value={mobile}
                    onChange={(e) => setMobile(sanitizeMobileInput(e.target.value))}
                    required
                    disabled={loading}
                    autoComplete="tel"
                    className="bg-[#071426] border-[#1E3A5F] text-white placeholder:text-neutral-500 focus:border-[#C79A3B] focus:ring-[#C79A3B]/20 font-mono"
                  />
                  <p className="text-[11px] text-neutral-400">Enter your 10-digit registered mobile number</p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[#C79A3B]" />
                    4-Digit PIN
                  </label>
                  <div className="relative">
                    <Input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="••••"
                      maxLength={4}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={password}
                      onChange={(e) => setPassword(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      required
                      disabled={loading}
                      autoComplete="current-password"
                      className="bg-[#071426] border-[#1E3A5F] text-white placeholder:text-neutral-500 pr-10 focus:border-[#C79A3B] focus:ring-[#C79A3B]/20 font-mono tracking-widest text-center"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      tabIndex={-1}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white"
                      aria-label={showPassword ? 'Hide Password' : 'Show Password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-neutral-400">Enter your assigned 4-digit security PIN</p>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  fullWidth
                  disabled={loading}
                  className="mt-2 bg-[#1557B0] hover:bg-[#11468F] text-white py-2.5 font-semibold text-sm shadow-md"
                >
                  {loading ? 'Authenticating...' : 'Sign In to Operator Portal'}
                </Button>
              </form>
            </CardContent>

            <CardFooter className="pt-2 pb-6 border-t border-[#1E3A5F]/60 flex flex-col gap-2.5 text-center text-xs text-neutral-400">
              <div className="flex items-center justify-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Protected by Territory-Scoped Authorization</span>
              </div>
              <div className="flex items-center justify-center gap-3 pt-1">
                <Link to="/admin-login" className="text-[#C79A3B] hover:underline">
                  Super Admin Portal
                </Link>
                <span className="text-neutral-600">•</span>
                <Link to="/login" className="text-neutral-400 hover:text-white">
                  Login
                </Link>
              </div>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
}
