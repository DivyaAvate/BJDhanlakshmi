import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Phone, Mail, Globe, Shield, User } from 'lucide-react';
import { cn } from '../../../lib/utils';

interface PublicUtilityBarProps {
  className?: string;
  isTransparent?: boolean;
}

export const PublicUtilityBar: React.FC<PublicUtilityBarProps> = ({
  className,
  isTransparent = false,
}) => {
  const { t, i18n } = useTranslation();
  const [langMenuOpen, setLangMenuOpen] = useState(false);

  const changeLanguage = (lng: string) => {
    i18n.changeLanguage(lng);
    setLangMenuOpen(false);
  };

  return (
    <div
      className={cn(
        'w-full py-1.5 text-xs transition-colors duration-200 border-b',
        isTransparent
          ? 'bg-[#071426]/85 backdrop-blur-md text-white/90 border-white/15'
          : 'bg-[#F7F8FA] text-[#5F6878] border-[#DDE2E8]',
        className
      )}
    >
      <div className="container mx-auto px-4 md:px-6 lg:px-8 flex items-center justify-between">
        {/* Left: Contact Information */}
        <div className="flex items-center gap-4 sm:gap-6">
          <a
            href="tel:+919604025645"
            className={cn(
              'flex items-center gap-1.5 transition-colors',
              isTransparent ? 'text-white/90 hover:text-white' : 'text-[#5F6878] hover:text-[#0B1F3A]'
            )}
          >
            <Phone className={cn('w-3.5 h-3.5', isTransparent ? 'text-[#D4AF37]' : 'text-[#1557B0]')} />
            <span className="hidden sm:inline font-medium">+91 9604025645</span>
          </a>
          <a
            href="mailto:bjdhanlakshmi@gmail.com"
            className={cn(
              'hidden md:flex items-center gap-1.5 transition-colors',
              isTransparent ? 'text-white/90 hover:text-white' : 'text-[#5F6878] hover:text-[#0B1F3A]'
            )}
          >
            <Mail className={cn('w-3.5 h-3.5', isTransparent ? 'text-[#D4AF37]' : 'text-[#1557B0]')} />
            <span>bjdhanlakshmi@gmail.com</span>
          </a>
        </div>

        {/* Right: Language Selector & Quick Portal Access */}
        <div className="flex items-center gap-3 sm:gap-5">
          {/* Language Selector */}
          <div className="relative">
            <button
              onClick={() => setLangMenuOpen(!langMenuOpen)}
              className={cn(
                'flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer',
                isTransparent
                  ? 'text-white/90 hover:text-white hover:bg-white/10'
                  : 'text-[#5F6878] hover:text-[#0B1F3A] hover:bg-black/5'
              )}
              aria-label="Select language"
              aria-expanded={langMenuOpen}
            >
              <Globe className={cn('w-3.5 h-3.5', isTransparent ? 'text-[#D4AF37]' : 'text-[#1557B0]')} />
              <span className="uppercase font-semibold">{i18n.language || 'en'}</span>
            </button>

            {langMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setLangMenuOpen(false)}
                />
                <div className="absolute right-0 mt-1 w-36 bg-white text-neutral-800 rounded-lg shadow-xl border border-neutral-200 py-1 z-50 animate-in fade-in zoom-in-95 duration-150">
                  {[
                    { code: 'en', label: 'English' },
                    { code: 'hi', label: 'हिंदी (Hindi)' },
                    { code: 'mr', label: 'मराठी (Marathi)' },
                  ].map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => changeLanguage(lang.code)}
                      className={cn(
                        'w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer font-medium',
                        i18n.language === lang.code
                          ? 'bg-primary-50 text-primary-700 font-bold'
                          : 'hover:bg-neutral-50 text-neutral-700'
                      )}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className={cn('h-3 w-px', isTransparent ? 'bg-white/20' : 'bg-[#DDE2E8]')} />

          {/* Admin Login Quick Link */}
          <Link
            to="/admin-login"
            className={cn(
              'flex items-center gap-1 transition-colors font-medium',
              isTransparent ? 'text-white/90 hover:text-white' : 'text-[#5F6878] hover:text-[#0B1F3A]'
            )}
          >
            <Shield className={cn('w-3.5 h-3.5', isTransparent ? 'text-[#D4AF37]' : 'text-[#1557B0]')} />
            <span className="hidden sm:inline">Admin Login</span>
          </Link>

          {/* Member Login */}
          <Link
            to="/login"
            className={cn(
              'flex items-center gap-1 transition-colors font-semibold',
              isTransparent ? 'text-white hover:text-white' : 'text-[#1557B0] hover:text-[#0F4591]'
            )}
          >
            <User className={cn('w-3.5 h-3.5', isTransparent ? 'text-[#D4AF37]' : 'text-[#1557B0]')} />
            <span>{t('nav.login')}</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
