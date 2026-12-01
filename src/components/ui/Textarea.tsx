import React, { forwardRef, useId } from 'react';
import { cn } from '../../lib/utils';
import { AlertCircle } from 'lucide-react';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(({
  className,
  label,
  error,
  helperText,
  id,
  disabled,
  required,
  rows = 4,
  ...props
}, ref) => {
  const generatedId = useId();
  const textareaId = id || generatedId;

  return (
    <div className="w-full space-y-1.5 text-left">
      {label && (
        <label
          htmlFor={textareaId}
          className="block text-xs font-semibold text-[#172033] tracking-wide"
        >
          {label}
          {required && <span className="text-[#C62828] ml-1">*</span>}
        </label>
      )}

      <textarea
        id={textareaId}
        ref={ref}
        rows={rows}
        disabled={disabled}
        required={required}
        className={cn(
          'w-full bg-white text-[#172033] text-sm rounded-lg border transition-all duration-150 p-3 outline-none resize-y',
          'placeholder:text-[#8E98A8]',
          error
            ? 'border-[#C62828] focus:border-[#C62828] focus:ring-2 focus:ring-[#C62828]/20'
            : 'border-[#DDE2E8] hover:border-[#BAC2CB] focus:border-[#1557B0] focus:ring-2 focus:ring-[#1557B0]/20',
          disabled && 'bg-[#F7F8FA] text-[#8E98A8] border-[#EEF1F4] cursor-not-allowed opacity-75',
          className
        )}
        {...props}
      />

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

Textarea.displayName = 'Textarea';
export default Textarea;
