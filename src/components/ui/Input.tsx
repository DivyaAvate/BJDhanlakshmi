import React, { forwardRef, useId } from 'react';
import { cn } from '../../lib/utils';
import { AlertCircle } from 'lucide-react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(({
  className,
  type = 'text',
  label,
  error,
  helperText,
  leftIcon,
  rightIcon,
  id,
  disabled,
  required,
  ...props
}, ref) => {
  const generatedId = useId();
  const inputId = id || generatedId;

  return (
    <div className="w-full space-y-1.5 text-left">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold text-[#172033] tracking-wide"
        >
          {label.replace(/\s*\*+$/, '')}
          {required && <span className="text-[#C62828] ml-1">*</span>}
        </label>
      )}

      <div className="relative flex items-center">
        {leftIcon && (
          <div className="absolute left-3 flex items-center pointer-events-none text-[#5F6878]">
            {leftIcon}
          </div>
        )}

        <input
          id={inputId}
          ref={ref}
          type={type}
          disabled={disabled}
          required={required}
          className={cn(
            'w-full bg-white text-[#172033] text-sm rounded-lg border transition-all duration-150 py-2.5 outline-none',
            'placeholder:text-[#8E98A8]',
            leftIcon ? 'pl-9' : 'pl-3.5',
            rightIcon ? 'pr-9' : 'pr-3.5',
            error
              ? 'border-[#C62828] focus:border-[#C62828] focus:ring-2 focus:ring-[#C62828]/20'
              : 'border-[#DDE2E8] hover:border-[#BAC2CB] focus:border-[#1557B0] focus:ring-2 focus:ring-[#1557B0]/20',
            disabled && 'bg-[#F7F8FA] text-[#8E98A8] border-[#EEF1F4] cursor-not-allowed opacity-75',
            className
          )}
          {...props}
        />

        {rightIcon && (
          <div className="absolute right-3 flex items-center text-[#5F6878] z-10">
            {rightIcon}
          </div>
        )}
      </div>

      {error && (
        <p className="text-xs text-[#C62828] flex items-center gap-1 font-medium mt-1">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {!error && helperText && (
        <p className="text-xs text-[#5F6878] mt-1">
          {helperText}
        </p>
      )}
    </div>
  );
});

Input.displayName = 'Input';
export default Input;
