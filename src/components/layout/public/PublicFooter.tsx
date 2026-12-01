import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Facebook,
  Instagram,
  Youtube,
  Twitter,
  Phone,
  Mail,
  MapPin,
  ChevronRight,
  Shield,
} from 'lucide-react';
import { cn } from '../../../lib/utils';

interface PublicFooterProps {
  className?: string;
}

export const PublicFooter: React.FC<PublicFooterProps> = ({ className }) => {
  const { t } = useTranslation();

  const quickLinks = [
    { name: t('nav.home'), path: '/' },
    { name: t('nav.about'), path: '/#about' },
    { name: t('nav.luckyDraw'), path: '/#lucky-draw' },
    { name: t('nav.howItWorks'), path: '/#how-it-works' },
    { name: t('nav.gallery'), path: '/#gallery' },
    { name: t('nav.retailerReg'), path: '/register' },
    { name: 'Admin Login', path: '/login?type=admin' },
  ];

  const policyLinks = [
    { name: t('footer.terms'), path: '/terms' },
    { name: t('footer.privacy'), path: '/privacy' },
    { name: t('nav.contact'), path: '/#contact' },
  ];

  return (
    <footer
      className={cn(
        'bg-[#F7F8FA] text-[#5F6878] mt-auto border-t border-[#DDE2E8]',
        className
      )}
    >
      <div className="container mx-auto px-4 md:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand Column */}
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 border border-[#C79A3B] bg-white shadow-2xs">
                <img
                  src="/logo2.png"
                  alt="BJ Dhanlakshmi Events Logo"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div>
                <span className="text-xl font-bold tracking-tight text-[#0B1F3A] block leading-none">
                  BJ Dhanlakshmi
                </span>
                <span className="text-xs font-semibold text-[#1557B0] tracking-wider uppercase mt-0.5 block">
                  Events
                </span>
              </div>
            </div>
            <p className="text-sm text-[#5F6878] leading-relaxed">
              {t('about.description')}
            </p>
            {/* Social Channels */}
            <div className="flex items-center gap-3 pt-1">
              <a
                href="https://www.facebook.com/share/1B5xnKiqit/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="w-9 h-9 rounded-lg bg-white border border-[#DDE2E8] text-[#5F6878] flex items-center justify-center hover:bg-[#1557B0] hover:text-white hover:border-[#1557B0] transition-colors"
              >
                <Facebook className="w-4 h-4" />
              </a>
              <a
                href="https://www.instagram.com/dhanlakshmimaha.events?igsh=MXJybHkzeG5nbGF6aA=="
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="w-9 h-9 rounded-lg bg-white border border-[#DDE2E8] text-[#5F6878] flex items-center justify-center hover:bg-[#1557B0] hover:text-white hover:border-[#1557B0] transition-colors"
              >
                <Instagram className="w-4 h-4" />
              </a>
              <a
                href="https://www.youtube.com/channel/UCIxkzPJdyLVrHgQnkJ-1-cg"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="YouTube"
                className="w-9 h-9 rounded-lg bg-white border border-[#DDE2E8] text-[#5F6878] flex items-center justify-center hover:bg-[#1557B0] hover:text-white hover:border-[#1557B0] transition-colors"
              >
                <Youtube className="w-4 h-4" />
              </a>
              <a
                href="https://x.com/UttamBhagat15"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Twitter"
                className="w-9 h-9 rounded-lg bg-white border border-[#DDE2E8] text-[#5F6878] flex items-center justify-center hover:bg-[#1557B0] hover:text-white hover:border-[#1557B0] transition-colors"
              >
                <Twitter className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="text-[#0B1F3A] text-sm font-bold uppercase tracking-wider mb-5 flex items-center gap-2">
              <span className="w-6 h-0.5 bg-[#C79A3B] rounded-full" />
              {t('footer.quickLinks')}
            </h3>
            <ul className="space-y-2.5">
              {quickLinks.map((item) => (
                <li key={item.name}>
                  {item.path.startsWith('/#') ? (
                    <a
                      href={item.path}
                      className="text-sm text-[#172033] hover:text-[#1557B0] transition-colors flex items-center gap-1.5 font-medium"
                    >
                      <ChevronRight className="w-3.5 h-3.5 text-[#1557B0]" />
                      {item.name}
                    </a>
                  ) : (
                    <Link
                      to={item.path}
                      className="text-sm text-[#172033] hover:text-[#1557B0] transition-colors flex items-center gap-1.5 font-medium"
                    >
                      <ChevronRight className="w-3.5 h-3.5 text-[#1557B0]" />
                      {item.name}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Policies & Compliance */}
          <div>
            <h3 className="text-[#0B1F3A] text-sm font-bold uppercase tracking-wider mb-5 flex items-center gap-2">
              <span className="w-6 h-0.5 bg-[#C79A3B] rounded-full" />
              {t('footer.about')}
            </h3>
            <ul className="space-y-2.5">
              {policyLinks.map((item) => (
                <li key={item.name}>
                  {item.path.startsWith('/#') ? (
                    <a
                      href={item.path}
                      className="text-sm text-[#172033] hover:text-[#1557B0] transition-colors flex items-center gap-1.5 font-medium"
                    >
                      <ChevronRight className="w-3.5 h-3.5 text-[#1557B0]" />
                      {item.name}
                    </a>
                  ) : (
                    <Link
                      to={item.path}
                      className="text-sm text-[#172033] hover:text-[#1557B0] transition-colors flex items-center gap-1.5 font-medium"
                    >
                      <ChevronRight className="w-3.5 h-3.5 text-[#1557B0]" />
                      {item.name}
                    </Link>
                  )}
                </li>
              ))}
            </ul>

            <div className="mt-6 pt-5 border-t border-[#DDE2E8] flex items-center gap-2 text-xs text-[#5F6878]">
              <Shield className="w-4 h-4 text-[#1557B0] shrink-0" />
              <span>Dhanlakshmi Official Platform</span>
            </div>
          </div>

          {/* Contact Details */}
          <div>
            <h3 className="text-[#0B1F3A] text-sm font-bold uppercase tracking-wider mb-5 flex items-center gap-2">
              <span className="w-6 h-0.5 bg-[#C79A3B] rounded-full" />
              {t('contact.title')}
            </h3>
            <ul className="space-y-3.5">
              <li className="flex items-start gap-3 text-sm text-[#5F6878]">
                <MapPin className="w-4 h-4 text-[#1557B0] shrink-0 mt-0.5" />
                <span>{t('contact.headOfficeAddress')}</span>
              </li>
              <li className="flex items-center gap-3 text-sm text-[#5F6878]">
                <Phone className="w-4 h-4 text-[#1557B0] shrink-0" />
                <a
                  href="tel:+919604025645"
                  className="text-[#172033] hover:text-[#1557B0] transition-colors font-medium"
                >
                  +91 9604025645
                </a>
              </li>
              <li className="flex items-center gap-3 text-sm text-[#5F6878]">
                <Mail className="w-4 h-4 text-[#1557B0] shrink-0" />
                <a
                  href="mailto:bjdhanlakshmi@gmail.com"
                  className="text-[#172033] hover:text-[#1557B0] transition-colors break-all font-medium"
                >
                  {t('contact.emailAddress')}
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-12 pt-6 border-t border-[#DDE2E8] flex flex-col sm:flex-row items-center justify-between text-xs text-[#5F6878] gap-4">
          <p>© {new Date().getFullYear()} BJ Dhanlakshmi Events. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <Link to="/terms" className="text-[#5F6878] hover:text-[#1557B0] transition-colors">
              {t('footer.terms')}
            </Link>
            <Link to="/privacy" className="text-[#5F6878] hover:text-[#1557B0] transition-colors">
              {t('footer.privacy')}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
