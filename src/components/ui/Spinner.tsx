import React from 'react';
import { cn } from '../../lib/utils';
import { Loader2 } from 'lucide-react';

export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  color?: 'royal' | 'navy' | 'gold' | 'white' | 'muted';
  variant?: 'primary' | 'royal' | 'navy' | 'gold' | 'white' | 'muted';
  className?: string;
  isCentered?: boolean;
  label?: string;
}

export function Spinner({
  size = 'md',
  color,
  variant,
  className,
  isCentered = false,
  label,
}: SpinnerProps) {
  const sizes = {
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-8 h-8',
    xl: 'w-12 h-12',
  };

  const colors = {
    royal: 'text-[#1557B0]',
    primary: 'text-[#1557B0]',
    navy: 'text-[#0B1F3A]',
    gold: 'text-[#C79A3B]',
    white: 'text-white',
    muted: 'text-[#8E98A8]',
  };

  const resolvedColor = (variant || color || 'royal') as keyof typeof colors;

  const spinner = (
    <div className={cn('inline-flex items-center gap-2', className)}>
      <Loader2 className={cn('animate-spin shrink-0', sizes[size], colors[resolvedColor])} />
      {label && <span className="text-xs font-medium text-[#5F6878]">{label}</span>}
    </div>
  );

  if (isCentered) {
    return (
      <div className="w-full flex items-center justify-center py-12">
        {spinner}
      </div>
    );
  }

  return spinner;
}

export default Spinner;
