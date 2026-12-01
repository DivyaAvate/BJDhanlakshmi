import React from 'react';
import { FileSpreadsheet, Loader2 } from 'lucide-react';

export interface AdminExcelExportButtonProps {
  onClick: () => void | Promise<void>;
  loading?: boolean;
  disabled?: boolean;
  label?: string;
  title?: string;
  className?: string;
  size?: 'sm' | 'md';
  totalCount?: number;
}

export const AdminExcelExportButton: React.FC<AdminExcelExportButtonProps> = ({
  onClick,
  loading = false,
  disabled = false,
  label = 'Export Excel',
  title = 'Export all filtered records to Microsoft Excel (.xlsx)',
  className = '',
  size = 'md'
}) => {
  const sizeClasses = size === 'sm'
    ? 'px-2.5 py-1.5 text-xs gap-1.5'
    : 'px-3.5 py-2 text-xs sm:text-sm gap-2';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      title={title}
      className={`
        inline-flex items-center justify-center font-semibold rounded-xl
        transition-all duration-150 select-none shadow-xs cursor-pointer
        border border-emerald-600/40 bg-emerald-50 text-emerald-800
        hover:bg-emerald-100 hover:border-emerald-600 active:bg-emerald-200
        disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none
        ${sizeClasses}
        ${className}
      `}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin text-emerald-700 shrink-0" />
      ) : (
        <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
      )}
      <span>{loading ? 'Exporting...' : label}</span>
    </button>
  );
};

export default AdminExcelExportButton;
