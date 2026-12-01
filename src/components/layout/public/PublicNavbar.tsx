import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Menu, ArrowRight } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { Button } from '../../ui/Button';

interface NavLink {
  name: string;
  href: string;
}

interface PublicNavbarProps {
  isScrolled: boolean;
  isTransparent?: boolean;
  navLinks: NavLink[];
  onNavClick: (e: React.MouseEvent<HTMLAnchorElement>, href: string) => void;
  onMobileMenuToggle: () => void;
}

export const PublicNavbar: React.FC<PublicNavbarProps> = ({
  isScrolled,
  isTransparent = false,
  navLinks,
  onNavClick,
  onMobileMenuToggle,
}) => {
  const { t } = useTranslation();

  const useLightText = isTransparent && !isScrolled;

  return (
    <nav
      className={cn(
        'w-full transition-all duration-300',
        isScrolled
          ? 'bg-white shadow-sm border-b border-[#DDE2E8] py-3'
          : isTransparent
          ? 'bg-transparent py-4'
          : 'bg-white border-b border-[#DDE2E8] py-3.5'
      )}
      aria-label="Main Navigation"
    >
      <div className="container mx-auto px-4 md:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          {/* Brand Logo & Name */}
          <Link to="/" className="flex items-center gap-3 group">
            <div
              className={cn(
                'w-10 h-10 rounded-full overflow-hidden flex items-center justify-center shrink-0 border transition-all duration-300',
                useLightText
                  ? 'border-[#D4AF37] bg-[#071426]/60 shadow-md'
                  : 'border-[#C79A3B] bg-white shadow-xs'
              )}
            >
              <img
                src="/logo2.png"
                alt="BJ Dhanlakshmi Events"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="flex flex-col">
              <span
                className={cn(
                  'text-lg sm:text-xl font-bold tracking-tight leading-none transition-colors',
                  useLightText ? 'text-white' : 'text-[#0B1F3A]'
                )}
              >
                BJ Dhanlakshmi
              </span>
              <span
                className={cn(
                  'text-xs font-semibold tracking-wider uppercase mt-0.5 transition-colors',
                  useLightText ? 'text-[#D4AF37]' : 'text-[#1557B0]'
                )}
              >
                Events
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <div className="hidden lg:flex items-center gap-7">
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                onClick={(e) => onNavClick(e, link.href)}
                className={cn(
                  'text-sm font-medium transition-colors relative py-1',
                  useLightText
                    ? 'text-white/95 hover:text-[#D4AF37] drop-shadow-xs'
                    : 'text-[#172033] hover:text-[#1557B0]'
                )}
              >
                {link.name}
              </a>
            ))}
          </div>

          {/* Action CTAs */}
          <div className="hidden lg:flex items-center gap-3">
            <Link to="/register">
              <Button
                variant={useLightText ? 'accent' : 'primary'}
                size="sm"
                icon={<ArrowRight className="w-3.5 h-3.5" />}
                iconPosition="right"
                className={cn(
                  useLightText
                    ? 'bg-[#C79A3B] text-[#071426] hover:bg-[#B3862B] font-bold shadow-md shadow-[#C79A3B]/20'
                    : 'bg-[#1557B0] text-white hover:bg-[#0F4591] font-semibold'
                )}
              >
                {t('nav.retailerReg')}
              </Button>
            </Link>
          </div>

          {/* Mobile Menu Button */}
          <button
            onClick={onMobileMenuToggle}
            className={cn(
              'lg:hidden p-2 rounded-lg transition-colors cursor-pointer',
              useLightText
                ? 'text-white hover:bg-white/10'
                : 'text-[#0B1F3A] hover:bg-neutral-100'
            )}
            aria-label="Open mobile menu"
          >
            <Menu className="w-6 h-6" />
          </button>
        </div>
      </div>
    </nav>
  );
};
