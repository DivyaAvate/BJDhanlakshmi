import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, Globe, ShieldCheck, PhoneCall, Building2 } from 'lucide-react';
import { cn } from '../../../lib/utils';
import i18n from '../../../i18n';

export interface RegistrationStep {
  number: number;
  title: string;
  description?: string;
}

interface RegistrationLayoutProps {
  currentStep: number;
  totalSteps?: number;
  steps?: RegistrationStep[];
  children: React.ReactNode;
  className?: string;
}

export const RegistrationLayout: React.FC<RegistrationLayoutProps> = ({
  currentStep,
  totalSteps = 3,
  steps,
  children,
  className,
}) => {
  const { t } = useTranslation();
  const currentLang = i18n.resolvedLanguage || 'en';

  const defaultSteps: RegistrationStep[] = [
    {
      number: 1,
      title: t('registration.details', 'Business & Personal Details'),
      description: t('registration.step1Sub', 'Store Profile & Location'),
    },
    {
      number: 2,
      title: t('registration.agreement', 'Terms & Agreement'),
      description: t('registration.step2Sub', 'Compliance & Payment Proof'),
    },
    {
      number: 3,
      title: t('registration.success', 'Confirmation'),
      description: t('registration.step3Sub', 'Status & Reference ID'),
    },
  ];

  const activeSteps = steps || defaultSteps;

  const handleLanguageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    i18n.changeLanguage(e.target.value);
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col font-sans text-[#172033] antialiased selection:bg-[#1557B0]/10 selection:text-[#1557B0]">
      {/* ── Top Header Bar ── */}
      <header className="bg-[#0B1F3A] text-white border-b border-[#162B4D] sticky top-0 z-40 shadow-xs">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
          <Link to="/" className="flex items-center gap-2.5 group focus:outline-none focus:ring-2 focus:ring-[#C79A3B]/40 rounded-lg p-1 shrink-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full overflow-hidden border border-[#C79A3B] bg-white/10 shrink-0">
              <img
                src="/logo2.png"
                alt="BJ Dhanlakshmi Events Logo"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div>
              <span className="text-sm sm:text-base font-bold tracking-tight text-white block leading-none">
                BJ Dhanlakshmi
              </span>
              <span className="text-[10px] sm:text-[11px] font-semibold text-[#C79A3B] tracking-wider uppercase mt-1 block leading-none">
                Events
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-5 shrink-0">
            {/* Language Switcher */}
            <div className="flex items-center gap-1.5 bg-[#162B4D]/60 border border-[#21385C] rounded-lg px-2.5 py-1 text-xs text-white">
              <Globe className="w-3.5 h-3.5 text-[#C79A3B] shrink-0" />
              <select
                aria-label="Select Language"
                value={currentLang}
                onChange={handleLanguageChange}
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
              <span className="hidden sm:inline">{t('registration.back', 'Back to Home')}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* ── Main Container ── */}
      <main className="flex-1 py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto space-y-6 sm:space-y-8">
          
          {/* ── Registration Intro ── */}
          <div className="text-center max-w-2xl mx-auto px-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1557B0]/10 border border-[#1557B0]/20 text-[#1557B0] text-xs font-semibold uppercase tracking-wider mb-2.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Official Retailer Onboarding</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A] tracking-tight">
              {t('registration.title', 'Become a Dhanlakshmi Retail Partner')}
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-[#5F6878] leading-relaxed">
              {t('registration.subtitle', 'Join the BJ Dhanlakshmi Events retail network and participate in our campaign ecosystem.')}
            </p>
          </div>

          {/* ── 3-Step Indicator ── */}
          <div className="bg-white rounded-xl border border-[#DDE2E8] p-4 sm:p-6 shadow-xs">
            <div className="relative">
              {/* Stepper Progress Connector Line (Desktop) */}
              <div
                className="hidden sm:block absolute top-5 left-16 right-16 h-0.5 bg-[#EEF1F4] -z-0"
                aria-hidden="true"
              >
                <div
                  className="h-full bg-[#1557B0] transition-all duration-300"
                  style={{
                    width: `${((currentStep - 1) / (totalSteps - 1)) * 100}%`,
                  }}
                />
              </div>

              {/* Steps */}
              <ol className="relative z-10 grid grid-cols-3 gap-2 sm:gap-4">
                {activeSteps.map((step) => {
                  const isCompleted = currentStep > step.number;
                  const isCurrent = currentStep === step.number;

                  return (
                    <li
                      key={step.number}
                      className="flex flex-col items-center text-center"
                    >
                      <div
                        className={cn(
                          'w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-xs sm:text-sm font-bold border-2 transition-all bg-white mb-2 shadow-xs',
                          isCompleted
                            ? 'bg-[#C79A3B] border-[#C79A3B] text-white shadow-[#C79A3B]/20'
                            : isCurrent
                            ? 'border-[#1557B0] text-[#1557B0] bg-[#1557B0]/10 ring-4 ring-[#1557B0]/20'
                            : 'border-[#DDE2E8] text-[#8E98A8] bg-[#F7F8FA]'
                        )}
                      >
                        {isCompleted ? (
                          <Check className="w-5 h-5 stroke-[2.5]" />
                        ) : (
                          `0${step.number}`
                        )}
                      </div>
                      <p
                        className={cn(
                          'text-xs sm:text-sm font-bold leading-tight',
                          isCurrent
                            ? 'text-[#0B1F3A]'
                            : isCompleted
                            ? 'text-[#172033]'
                            : 'text-[#8E98A8]'
                        )}
                      >
                        {step.title}
                      </p>
                      {step.description && (
                        <p className="text-[11px] text-[#5F6878] hidden sm:block mt-1 font-normal">
                          {step.description}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          {/* ── Main Form Slot ── */}
          <div className={cn('bg-white rounded-xl border border-[#DDE2E8] p-5 sm:p-8 md:p-10 shadow-xs', className)}>
            {children}
          </div>

          {/* ── Assurance / Trust Area ── */}
          <div className="bg-white rounded-xl border border-[#DDE2E8] p-5 shadow-xs grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-[#5F6878]">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#1557B0]/10 text-[#1557B0] flex items-center justify-center shrink-0 mt-0.5">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <p className="font-bold text-[#172033]">Direct Verification</p>
                <p className="mt-0.5 text-[11px] leading-relaxed">
                  All retailer registrations are reviewed and activated by our team.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#C79A3B]/15 text-[#9E7321] flex items-center justify-center shrink-0 mt-0.5">
                <PhoneCall className="w-4 h-4" />
              </div>
              <div>
                <p className="font-bold text-[#172033]">Onboarding Support</p>
                <p className="mt-0.5 text-[11px] leading-relaxed">
                  Call +91 89838 89883 (Mon-Sat, 9AM to 6PM) for assistance.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#0B1F3A]/10 text-[#0B1F3A] flex items-center justify-center shrink-0 mt-0.5">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <p className="font-bold text-[#172033]">Head Office</p>
                <p className="mt-0.5 text-[11px] leading-relaxed">
                  At.Post: Akluj, Tal. Malshiras, Dist. Solapur, Maharashtra.
                </p>
              </div>
            </div>
          </div>

        </div>
      </main>

      {/* ── Footer ── */}
      <footer className="py-6 border-t border-[#DDE2E8] bg-white text-center text-xs text-[#5F6878] mt-auto">
        <div className="max-w-5xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p>© {new Date().getFullYear()} BJ Dhanlakshmi Events. Official Retailer Registration Portal.</p>
          <div className="flex items-center gap-4">
            <Link to="/terms" className="hover:text-[#1557B0] transition-colors">
              Terms & Conditions
            </Link>
            <span className="text-[#DDE2E8]">|</span>
            <Link to="/privacy" className="hover:text-[#1557B0] transition-colors">
              Privacy Policy
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default RegistrationLayout;
