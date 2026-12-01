import React from 'react';
import { cn } from '../../lib/utils';
import { PackageOpen } from 'lucide-react';
import Button from './Button';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'w-full py-12 px-6 flex flex-col items-center justify-center text-center space-y-3',
        className
      )}
    >
      <div className="w-14 h-14 rounded-2xl bg-[#F1F3F6] border border-[#DDE2E8] flex items-center justify-center text-[#5F6878] shadow-sm mb-1">
        {icon || <PackageOpen className="w-7 h-7 text-[#8E98A8]" />}
      </div>

      <div className="space-y-1 max-w-sm">
        <h4 className="text-base font-bold text-[#172033] tracking-tight">
          {title}
        </h4>
        {description && (
          <p className="text-xs text-[#5F6878] leading-relaxed">
            {description}
          </p>
        )}
      </div>

      {actionLabel && onAction && (
        <div className="pt-2">
          <Button variant="primary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

export default EmptyState;
