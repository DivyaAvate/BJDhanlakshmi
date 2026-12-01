import React from 'react';
import { cn } from '../../../lib/utils';

interface DashboardContentProps extends React.HTMLAttributes<HTMLElement> {
  children: React.ReactNode;
  noPadding?: boolean;
}

export const DashboardContent: React.FC<DashboardContentProps> = ({
  children,
  noPadding = false,
  className,
  ...props
}) => {
  return (
    <main
      className={cn(
        'flex-1 overflow-y-auto w-full',
        noPadding ? '' : 'p-4 sm:p-6 lg:p-8',
        className
      )}
      {...props}
    >
      <div className="max-w-7xl mx-auto w-full">{children}</div>
    </main>
  );
};
