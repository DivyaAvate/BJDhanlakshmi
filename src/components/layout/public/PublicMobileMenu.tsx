import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { X, Shield, User, ArrowRight } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { Button } from '../../ui/Button';

interface NavLink {
  name: string;
  href: string;
}

interface PublicMobileMenuProps {
  isOpen: boolean;
  onClose: () => void;
  navLinks: NavLink[];
  onNavClick: (e: React.MouseEvent<HTMLAnchorElement>, href: string) => void;
}

export const PublicMobileMenu: React.FC<PublicMobileMenuProps> = ({
  isOpen,
  onClose,
  navLinks,
  onNavClick,
}) => {
  const { t, i18n } = useTranslation();

  if (!isOpen) return null;

  const changeLanguage = (code: string) => {
    i18n.changeLanguage(code);
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#071426]/70 backdrop-blur-sm z-50 lg:hidden transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <div
        className="fixed top-0 right-0 bottom-0 w-full max-w-sm bg-white z-50 lg:hidden shadow-2xl flex flex-col transition-transform duration-300 ease-in-out border-l border-[#DDE2E8]"
        role="dialog"
        aria-modal="true"
        aria-label="Mobile Navigation"
      >
        {/* Drawer Header */}
        <div className="p-5 border-b border-[#162B4D] flex items-center justify-between bg-[#071426] text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full overflow-hidden border border-[#D4AF37] bg-white/10 shrink-0">
              <img
                src="/logo2.png"
                alt="BJ Dhanlakshmi Events Logo"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight block leading-tight text-white">
                BJ Dhanlakshmi
              </span>
              <span className="text-xs font-semibold text-[#D4AF37] block leading-tight">
                Events
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <div className="flex-1 overflow-y-auto p-5 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 px-3 pb-2">
            Navigation
          </p>
          {navLinks.map((link) => (
            <a
              key={link.name}
              href={link.href}
              onClick={(e) => onNavClick(e, link.href)}
              className="flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-neutral-800 hover:bg-neutral-50 hover:text-primary-600 transition-colors"
            >
              <span>{link.name}</span>
              <ArrowRight className="w-4 h-4 text-neutral-400 opacity-60" />
            </a>
          ))}

          <div className="pt-4 pb-2">
            <div className="h-px bg-neutral-100" />
          </div>

          {/* Language Selector */}
          <div className="px-3 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 pb-2.5">
              Select Language
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[
                { code: 'en', label: 'English' },
                { code: 'hi', label: 'हिंदी' },
                { code: 'mr', label: 'मराठी' },
              ].map((lang) => (
                <button
                  key={lang.code}
                  onClick={() => changeLanguage(lang.code)}
                  className={cn(
                    'py-2 px-2 text-xs font-medium rounded-lg border text-center transition-all cursor-pointer',
                    i18n.language === lang.code
                      ? 'border-primary-600 bg-primary-50 text-primary-700 font-semibold shadow-xs'
                      : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                  )}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Action Buttons Footer */}
        <div className="p-5 border-t border-neutral-100 bg-neutral-50 space-y-2.5">
          <Link to="/register" onClick={onClose} className="block w-full">
            <Button variant="primary" fullWidth size="md">
              {t('nav.retailerReg')}
            </Button>
          </Link>
          <div className="grid grid-cols-2 gap-2">
            <Link to="/login" onClick={onClose} className="w-full">
              <Button variant="outline" fullWidth size="sm" icon={<User className="w-3.5 h-3.5" />}>
                {t('nav.login')}
              </Button>
            </Link>
            <Link to="/login?type=admin" onClick={onClose} className="w-full">
              <Button variant="ghost" fullWidth size="sm" icon={<Shield className="w-3.5 h-3.5" />}>
                Admin
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </>
  );
};
