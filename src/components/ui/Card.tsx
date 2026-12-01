import React from 'react';
import { cn } from '../../lib/utils';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'subtle' | 'navy' | 'prestige';
  isHoverable?: boolean;
}

export function Card({
  className,
  variant = 'default',
  isHoverable = false,
  children,
  ...props
}: CardProps) {
  const variants = {
    default: 'bg-white border border-[#DDE2E8] shadow-sm',
    subtle: 'bg-[#F7F8FA] border border-[#EEF1F4]',
    navy: 'bg-[#0B1F3A] text-white border border-[#162B4D] shadow-md',
    prestige: 'bg-white border border-[#DDE2E8] shadow-xs hover:border-[#BAC2CB] transition-all',
  };

  return (
    <div
      className={cn(
        'rounded-xl transition-all duration-200 box-border',
        variants[variant],
        isHoverable && 'hover:shadow-md hover:border-[#BAC2CB] hover:-translate-y-0.5 cursor-pointer',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('px-6 pt-5 pb-4 border-b border-[#EEF1F4]', className)} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={cn('text-base font-bold text-[#0B1F3A] tracking-tight leading-snug', className)} {...props}>
      {children}
    </h3>
  );
}

export function CardDescription({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn('text-xs text-[#5F6878] mt-1 leading-relaxed', className)} {...props}>
      {children}
    </p>
  );
}

export function CardContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('p-6', className)} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('px-6 py-4 bg-[#F7F8FA]/60 rounded-b-xl border-t border-[#EEF1F4]', className)} {...props}>
      {children}
    </div>
  );
}

// ══════════════════════════════════════════════════════
// SPECIALIZED STAT CARD FOR CORPORATE DASHBOARDS
// ══════════════════════════════════════════════════════
export interface StatCardProps {
  title: React.ReactNode;
  value: string | number;
  change?: string;
  isPositive?: boolean;
  subValue?: string;
  icon?: React.ReactNode;
  iconBg?: string;
  className?: string;
  onClick?: () => void;
}

export function StatCard({
  title,
  value,
  change,
  isPositive,
  subValue,
  icon,
  iconBg = 'bg-[#1557B0]/10 text-[#1557B0]',
  className,
  onClick,
}: StatCardProps) {
  return (
    <Card
      isHoverable={Boolean(onClick)}
      onClick={onClick}
      className={cn('p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden min-w-0 w-full', className)}
    >
      <div className="flex items-start justify-between gap-2.5 sm:gap-3 w-full min-w-0">
        <div className="space-y-1 min-w-0 flex-1">
          <p className="text-xs font-semibold text-[#5F6878] uppercase tracking-wider leading-snug break-words">
            {title}
          </p>
          <div className="flex items-baseline flex-wrap gap-x-2 gap-y-0.5 min-w-0 mt-1">
            <h4 className="text-xl sm:text-2xl font-bold text-[#0B1F3A] tracking-tight truncate max-w-full">
              {value}
            </h4>
            {subValue && (
              <span className="text-xs font-medium text-[#5F6878] break-words">
                {subValue}
              </span>
            )}
          </div>
        </div>

        {icon && (
          <div className={cn('w-9 h-9 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center shrink-0 self-start', iconBg)}>
            {icon}
          </div>
        )}
      </div>

      {change && (
        <div className="mt-3 pt-3 border-t border-[#EEF1F4] flex items-center gap-1.5 text-xs min-w-0">
          <span className={cn('font-bold shrink-0', isPositive ? 'text-[#218838]' : 'text-[#C62828]')}>
            {change}
          </span>
          <span className="text-[#8E98A8] truncate">vs previous period</span>
        </div>
      )}
    </Card>
  );
}

export default Card;
