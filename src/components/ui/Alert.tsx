import React, { useState } from 'react';
import { cn } from '../../lib/utils';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

export type AlertType = 'success' | 'error' | 'warning' | 'info';

export interface AlertProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  type?: AlertType;
  title?: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
  isDismissible?: boolean;
  onDismiss?: () => void;
}

export function Alert({
  type = 'info',
  title,
  children,
  action,
  isDismissible = false,
  onDismiss,
  className,
  ...props
}: AlertProps) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  const handleClose = () => {
    setDismissed(true);
    if (onDismiss) onDismiss();
  };

  const config: Record<AlertType, { border: string; bg: string; text: string; icon: React.ReactNode }> = {
    success: {
      border: 'border-[#218838]/30',
      bg: 'bg-[#EAF5ED]',
      text: 'text-[#1E7230]',
      icon: <CheckCircle2 className="w-5 h-5 text-[#218838] shrink-0" />,
    },
    error: {
      border: 'border-[#C62828]/30',
      bg: 'bg-[#FDE8E8]',
      text: 'text-[#A91E1E]',
      icon: <AlertCircle className="w-5 h-5 text-[#C62828] shrink-0" />,
    },
    warning: {
      border: 'border-[#D97706]/30',
      bg: 'bg-[#FEF3C7]',
      text: 'text-[#92400E]',
      icon: <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0" />,
    },
    info: {
      border: 'border-[#1557B0]/30',
      bg: 'bg-[#EBF2FD]',
      text: 'text-[#124994]',
      icon: <Info className="w-5 h-5 text-[#1557B0] shrink-0" />,
    },
  };

  const current = config[type];

  return (
    <div
      role="alert"
      className={cn(
        'rounded-xl border p-4 flex items-start gap-3 text-sm transition-all duration-200',
        current.bg,
        current.border,
        current.text,
        className
      )}
      {...props}
    >
      <div className="mt-0.5">{current.icon}</div>
      <div className="flex-1 space-y-0.5">
        {title && <h5 className="font-bold text-sm tracking-tight">{title}</h5>}
        <div className="text-xs leading-relaxed opacity-95">{children}</div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
      {isDismissible && (
        <button
          type="button"
          onClick={handleClose}
          className="p-1 rounded-md hover:bg-black/5 transition-colors shrink-0 text-current"
          aria-label="Dismiss alert"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export default Alert;
