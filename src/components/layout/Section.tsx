import React from 'react';
import { cn } from '../../lib/utils';
import Container from './Container';

export interface SectionProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  variant?: 'white' | 'offwhite' | 'navy';
  badge?: React.ReactNode;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  isCentered?: boolean;
  noContainer?: boolean;
}

export function Section({
  children,
  className,
  variant = 'white',
  badge,
  title,
  subtitle,
  isCentered = false,
  noContainer = false,
  ...props
}: SectionProps) {
  const backgrounds = {
    white: 'bg-white text-[#172033]',
    offwhite: 'bg-[#F7F8FA] text-[#172033]',
    navy: 'bg-[#0B1F3A] text-white',
  };

  const content = (
    <>
      {(badge || title || subtitle) && (
        <div
          className={cn(
            'mb-12 max-w-3xl space-y-3',
            isCentered && 'mx-auto text-center'
          )}
        >
          {badge && (
            <div className={cn('inline-flex', isCentered && 'justify-center')}>
              {badge}
            </div>
          )}
          {title && (
            <h2
              className={cn(
                'text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight',
                variant === 'navy' ? 'text-white' : 'text-[#172033]'
              )}
            >
              {title}
            </h2>
          )}
          {subtitle && (
            <p
              className={cn(
                'text-sm sm:text-base leading-relaxed',
                variant === 'navy' ? 'text-gray-300' : 'text-[#5F6878]'
              )}
            >
              {subtitle}
            </p>
          )}
        </div>
      )}
      {children}
    </>
  );

  return (
    <section
      className={cn('py-16 md:py-24 relative overflow-hidden', backgrounds[variant], className)}
      {...props}
    >
      {noContainer ? content : <Container>{content}</Container>}
    </section>
  );
}

export default Section;
