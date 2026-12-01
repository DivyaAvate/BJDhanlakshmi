import React from 'react';
import { cn } from '../../lib/utils';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  backTo?: string;
  onBack?: () => void;
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  badge,
  actions,
  backTo,
  onBack,
  className,
}: PageHeaderProps) {
  const navigate = useNavigate();

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (backTo) {
      navigate(backTo);
    } else {
      navigate(-1);
    }
  };

  const showBackButton = Boolean(backTo || onBack);

  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#EEF1F4] mb-6',
        className
      )}
    >
      <div className="flex items-start gap-3">
        {showBackButton && (
          <button
            type="button"
            onClick={handleBack}
            className="p-2 rounded-lg border border-[#DDE2E8] bg-white text-[#5F6878] hover:text-[#172033] hover:bg-[#F7F8FA] transition-colors mt-0.5"
            aria-label="Go back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}

        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-[#172033] tracking-tight">
              {title}
            </h1>
            {badge && <span className="inline-flex">{badge}</span>}
          </div>

          {subtitle && (
            <p className="text-xs sm:text-sm text-[#5F6878] leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {actions && (
        <div className="flex items-center gap-3 shrink-0 flex-wrap">
          {actions}
        </div>
      )}
    </div>
  );
}

export default PageHeader;
