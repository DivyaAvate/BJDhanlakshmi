import React from 'react';
import { PublicHeader } from './PublicHeader';
import { PublicFooter } from './PublicFooter';
import { cn } from '../../../lib/utils';

interface PublicLayoutProps {
  children: React.ReactNode;
  className?: string;
  transparentOnHero?: boolean;
}

export const PublicLayout: React.FC<PublicLayoutProps> = ({
  children,
  className,
  transparentOnHero = true,
}) => {
  return (
    <div className="min-h-screen flex flex-col font-sans bg-neutral-50 text-neutral-900">
      <PublicHeader transparentOnHero={transparentOnHero} />
      <main className={cn('flex-1 flex flex-col w-full', className)}>
        {children}
      </main>
      <PublicFooter />
    </div>
  );
};
