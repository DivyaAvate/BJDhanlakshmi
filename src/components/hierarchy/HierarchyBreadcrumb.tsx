import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Layers } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface HierarchyCrumbItem {
  label: string;
  href?: string;
  onClick?: () => void;
  role?: 'ADMIN' | 'ZSM' | 'RSM' | 'ASM' | 'BSM' | 'SHOP' | 'CUSTOMER';
}

interface HierarchyBreadcrumbProps {
  items: HierarchyCrumbItem[];
  className?: string;
}

export const HierarchyBreadcrumb: React.FC<HierarchyBreadcrumbProps> = ({
  items,
  className,
}) => {
  return (
    <nav
      aria-label="Hierarchy Breadcrumb"
      className={cn('flex items-center text-xs text-[#5F6878] mb-4 bg-white px-4 py-2.5 rounded-xl border border-[#DDE2E8] shadow-xs', className)}
    >
      <ol className="flex items-center flex-wrap gap-1.5">
        <li>
          <Link
            to="/admin/hierarchy"
            className="text-[#5F6878] hover:text-[#1557B0] transition-colors flex items-center gap-1.5 font-medium"
          >
            <Layers className="w-3.5 h-3.5 text-[#1557B0]" />
            <span>Hierarchy</span>
          </Link>
        </li>
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={idx} className="flex items-center gap-1.5">
              <ChevronRight className="w-3.5 h-3.5 text-[#8E98A8] shrink-0" />
              {!isLast && item.onClick ? (
                <button
                  type="button"
                  onClick={item.onClick}
                  className="hover:text-[#1557B0] transition-colors font-medium text-[#5F6878] cursor-pointer"
                >
                  {item.label}
                </button>
              ) : item.href && !isLast ? (
                <Link
                  to={item.href}
                  className="hover:text-[#1557B0] transition-colors font-medium text-[#5F6878]"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  className={cn(
                    'font-semibold',
                    isLast ? 'text-[#172033]' : 'text-[#5F6878]'
                  )}
                  aria-current={isLast ? 'page' : undefined}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};

export default HierarchyBreadcrumb;
