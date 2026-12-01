import React, { forwardRef, useId } from 'react';
import { cn } from '../../lib/utils';
import { ChevronDown, AlertCircle } from 'lucide-react';

export interface SelectOption {
  value: string | number;
  label: string;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
  options?: SelectOption[];
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(({
  className,
  children,
  label,
  error,
  helperText,
  options,
  placeholder,
  id,
  disabled,
  required,
  ...props
}, ref) => {
  const generatedId = useId();
  const selectId = id || generatedId;

  return (
    <div className="w-full space-y-1.5 text-left">
      {label && (
        <label
          htmlFor={selectId}
          className="block text-xs font-semibold text-[#172033] tracking-wide"
        >
          {label}
          {required && <span className="text-[#C62828] ml-1">*</span>}
        </label>
      )}

      <div className="relative flex items-center">
        <select
          id={selectId}
          ref={ref}
          disabled={disabled}
          required={required}
          className={cn(
            'w-full bg-white text-[#172033] text-sm rounded-lg border transition-all duration-150 py-2.5 pl-3.5 pr-9 outline-none appearance-none cursor-pointer',
            error
              ? 'border-[#C62828] focus:border-[#C62828] focus:ring-2 focus:ring-[#C62828]/20'
              : 'border-[#DDE2E8] hover:border-[#BAC2CB] focus:border-[#1557B0] focus:ring-2 focus:ring-[#1557B0]/20',
            disabled && 'bg-[#F7F8FA] text-[#8E98A8] border-[#EEF1F4] cursor-not-allowed opacity-75',
            className
          )}
          {...props}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options
            ? options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))
            : children}
        </select>

        <div className="absolute right-3 pointer-events-none text-[#5F6878]">
          <ChevronDown className="w-4 h-4" />
        </div>
      </div>

      {error && (
        <p className="text-xs text-[#C62828] flex items-center gap-1 font-medium mt-1 text-left">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {!error && helperText && (
        <p className="text-xs text-[#5F6878] mt-1 text-left">
          {helperText}
        </p>
      )}
    </div>
  );
});

Select.displayName = 'Select';
export default Select;
