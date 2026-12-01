import React from 'react';
import { cn } from '../../lib/utils';

export type BadgeVariant =
  | 'success'
  | 'warning'
  | 'error'
  | 'danger'
  | 'info'
  | 'primary'
  | 'neutral'
  | 'default'
  | 'gold'
  | 'accent'
  | 'navy';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  hasDot?: boolean;
}

export function Badge({
  children,
  className,
  variant = 'neutral',
  size = 'md',
  hasDot = false,
  ...props
}: BadgeProps) {
  const variants: Record<BadgeVariant, { container: string; dot: string }> = {
    success: {
      container: 'bg-[#EAF5ED] text-[#218838] border-[#218838]/25',
      dot: 'bg-[#218838]',
    },
    warning: {
      container: 'bg-[#FEF3C7] text-[#B45309] border-[#D97706]/30',
      dot: 'bg-[#D97706]',
    },
    error: {
      container: 'bg-[#FDE8E8] text-[#C62828] border-[#C62828]/25',
      dot: 'bg-[#C62828]',
    },
    danger: {
      container: 'bg-[#FDE8E8] text-[#C62828] border-[#C62828]/25',
      dot: 'bg-[#C62828]',
    },
    info: {
      container: 'bg-[#EBF2FD] text-[#1557B0] border-[#1557B0]/25',
      dot: 'bg-[#1557B0]',
    },
    primary: {
      container: 'bg-[#EBF2FD] text-[#1557B0] border-[#1557B0]/25',
      dot: 'bg-[#1557B0]',
    },
    gold: {
      container: 'bg-[#FBF6E9] text-[#A67C24] border-[#C79A3B]/40',
      dot: 'bg-[#C79A3B]',
    },
    accent: {
      container: 'bg-[#FBF6E9] text-[#A67C24] border-[#C79A3B]/40',
      dot: 'bg-[#C79A3B]',
    },
    navy: {
      container: 'bg-[#0B1F3A]/10 text-[#0B1F3A] border-[#0B1F3A]/20',
      dot: 'bg-[#0B1F3A]',
    },
    neutral: {
      container: 'bg-[#F1F3F6] text-[#5F6878] border-[#DDE2E8]',
      dot: 'bg-[#8E98A8]',
    },
    default: {
      container: 'bg-[#F1F3F6] text-[#5F6878] border-[#DDE2E8]',
      dot: 'bg-[#8E98A8]',
    },
  };

  const currentStyle = variants[variant] || variants.neutral;

  const sizes = {
    sm: 'text-[11px] px-2 py-0.5 gap-1',
    md: 'text-xs px-2.5 py-1 gap-1.5',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center font-semibold rounded-full border tracking-wide uppercase',
        currentStyle.container,
        sizes[size] || sizes.md,
        className
      )}
      {...props}
    >
      {hasDot && (
        <span
          className={cn('w-1.5 h-1.5 rounded-full shrink-0', currentStyle.dot)}
        />
      )}
      <span>{children}</span>
    </span>
  );
}

/**
 * Convenience helper to map domain status strings to appropriate semantic badges.
 */
export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  if (!status) return null;

  const normalized = status.toLowerCase().trim();

  let variant: BadgeVariant = 'neutral';
  if (['active', 'approved', 'paid', 'completed', 'success', 'delivered'].includes(normalized)) {
    variant = 'success';
  } else if (['pending', 'processing', 'in progress', 'waiting'].includes(normalized)) {
    variant = 'warning';
  } else if (['inactive', 'rejected', 'revoked', 'unpaid', 'failed', 'cancelled'].includes(normalized)) {
    variant = 'error';
  } else if (['winner', 'won', 'gold'].includes(normalized)) {
    variant = 'gold';
  } else if (['retailer', 'reseller', 'admin'].includes(normalized)) {
    variant = 'info';
  }

  return (
    <Badge variant={variant} hasDot className={className}>
      {status}
    </Badge>
  );
}

export default Badge;
