import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Menu, Bell, Globe } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { UserProfile } from './types';

interface DashboardTopbarProps {
  onMenuToggle: () => void;
  user?: UserProfile;
  title?: string;
  subtitle?: string;
  unreadNotificationsCount?: number;
  onNotificationsClick?: () => void;
  actions?: React.ReactNode;
  showLanguageSelector?: boolean;
}

export const DashboardTopbar: React.FC<DashboardTopbarProps> = ({
  onMenuToggle,
  user,
  title,
  subtitle,
  unreadNotificationsCount = 0,
  onNotificationsClick,
  actions,
  showLanguageSelector = true,
}) => {
  const { t, i18n } = useTranslation();
  const [langMenuOpen, setLangMenuOpen] = useState(false);

  const changeLanguage = (lng: string) => {
    i18n.changeLanguage(lng);
    setLangMenuOpen(false);
  };

  return (
    <header className="bg-white border-b border-neutral-200 sticky top-0 z-40 px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between shadow-2xs">
      {/* Left Area: Mobile Menu Toggle & Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          className="lg:hidden p-2 rounded-lg text-neutral-600 hover:bg-neutral-100 transition-colors cursor-pointer"
          onClick={onMenuToggle}
          aria-label="Open sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          {title ? (
            <div>
              <h1 className="text-base sm:text-lg font-bold text-navy-950 truncate leading-tight">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-neutral-500 truncate hidden sm:block">
                  {subtitle}
                </p>
              )}
            </div>
          ) : user ? (
            <div>
              <h1 className="text-sm sm:text-base font-bold text-navy-950 truncate leading-tight">
                {t('dashboard.welcome', 'Welcome')}, {user.name}
              </h1>
              {user.idDisplay && (
                <p className="text-xs text-neutral-500 truncate hidden sm:block">
                  {user.idDisplay}
                </p>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* Right Area: Actions, Language, Notifications, User Badge */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Contextual Actions Slot */}
        {actions && <div className="hidden md:flex items-center gap-2">{actions}</div>}

        {/* Language Selector */}
        {showLanguageSelector && (
          <div className="relative">
            <button
              onClick={() => setLangMenuOpen(!langMenuOpen)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-700 hover:bg-neutral-50 hover:border-neutral-300 transition-colors cursor-pointer"
              aria-label="Change language"
              aria-expanded={langMenuOpen}
            >
              <Globe className="w-3.5 h-3.5 text-neutral-500" />
              <span className="uppercase">{i18n.language || 'en'}</span>
            </button>

            {langMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setLangMenuOpen(false)}
                />
                <div className="absolute right-0 mt-1.5 w-36 bg-white rounded-lg shadow-lg border border-neutral-200 py-1 z-50 animate-in fade-in zoom-in-95 duration-150">
                  {[
                    { code: 'en', label: 'English' },
                    { code: 'hi', label: 'हिंदी (Hindi)' },
                    { code: 'mr', label: 'मराठी (Marathi)' },
                  ].map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => changeLanguage(lang.code)}
                      className={cn(
                        'w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer',
                        i18n.language === lang.code
                          ? 'bg-primary-50 text-primary-700 font-semibold'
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
        )}

        {/* Notifications Bell */}
        {onNotificationsClick && (
          <button
            onClick={onNotificationsClick}
            className="p-2 relative text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
            aria-label="View notifications"
          >
            <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute top-1 right-1 min-w-4 h-4 px-1 bg-rose-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white leading-none">
                {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
              </span>
            )}
          </button>
        )}

        {/* User Monogram & Badge */}
        {user && (
          <div className="flex items-center gap-2.5 pl-2 sm:pl-3 border-l border-neutral-200">
            <div className="w-8 h-8 rounded-lg bg-navy-900 text-gold-400 border border-gold-500/30 flex items-center justify-center text-xs font-bold shadow-xs shrink-0">
              {user.initials || (user.name ? user.name.charAt(0).toUpperCase() : 'U')}
            </div>
            <div className="hidden lg:block text-left min-w-0 max-w-[130px]">
              <p className="text-xs font-bold text-navy-950 truncate leading-tight">
                {user.name}
              </p>
              <p className="text-[11px] text-neutral-500 truncate leading-tight">
                {user.role || user.idDisplay || 'Active'}
              </p>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
