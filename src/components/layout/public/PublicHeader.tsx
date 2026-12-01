import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PublicUtilityBar } from './PublicUtilityBar';
import { PublicNavbar } from './PublicNavbar';
import { PublicMobileMenu } from './PublicMobileMenu';
import { cn } from '../../../lib/utils';

interface PublicHeaderProps {
  className?: string;
  transparentOnHero?: boolean;
}

export const PublicHeader: React.FC<PublicHeaderProps> = ({
  className,
  transparentOnHero = true,
}) => {
  const { t } = useTranslation();
  const location = useLocation();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isHome = location.pathname === '/';
  const isTransparent = isHome && transparentOnHero && !isScrolled;

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navLinks = [
    { name: t('nav.home'), href: '/' },
    { name: t('nav.about'), href: '/#about' },
    { name: t('nav.luckyDraw'), href: '/#lucky-draw' },
    { name: t('nav.howItWorks'), href: '/#how-it-works' },
    { name: t('nav.gallery'), href: '/#gallery' },
    { name: t('nav.contact'), href: '/#contact' },
  ];

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    setMobileMenuOpen(false);
    if (href.startsWith('/#') && isHome) {
      e.preventDefault();
      const id = href.substring(2);
      setTimeout(() => {
        const element = document.getElementById(id);
        if (element) {
          const y = element.getBoundingClientRect().top + window.scrollY - 85;
          window.scrollTo({ top: y, behavior: 'smooth' });
        }
      }, 150);
    }
  };

  return (
    <header
      id="public-header"
      className={cn(
        'w-full z-40 transition-all duration-300',
        isHome && transparentOnHero ? 'fixed top-0 left-0 right-0' : 'sticky top-0',
        className
      )}
    >
      {/* Top Utility Bar */}
      <PublicUtilityBar isTransparent={isTransparent} />

      {/* Main Navbar */}
      <PublicNavbar
        isScrolled={isScrolled}
        isTransparent={isTransparent}
        navLinks={navLinks}
        onNavClick={handleNavClick}
        onMobileMenuToggle={() => setMobileMenuOpen(true)}
      />

      {/* Mobile Menu Drawer */}
      <PublicMobileMenu
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        navLinks={navLinks}
        onNavClick={handleNavClick}
      />
    </header>
  );
};
