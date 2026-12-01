import React, { forwardRef } from 'react';
import { cn } from '../../lib/utils';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'dark' | 'gold' | 'accent' | 'danger' | 'ghost' | 'outline' | 'success';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({
  children,
  className,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  icon,
  iconPosition = 'left',
  disabled,
  fullWidth = false,
  type = 'button',
  ...props
}, ref) => {
  // Base styles: corporate restrained typography, subtle transition, accessible focus ring
  const baseStyles = 'inline-flex items-center justify-center font-semibold transition-all duration-150 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none select-none active:scale-[0.98] whitespace-nowrap shrink-0';

  const variants = {
    // Primary: Royal Blue (#1557B0)
    primary: 'bg-[#1557B0] text-white hover:bg-[#0F4591] focus:ring-[#1557B0]/50 shadow-sm',
    // Secondary: Light/White with Border (#DDE2E8)
    secondary: 'bg-white text-[#172033] border border-[#DDE2E8] hover:bg-[#F7F8FA] hover:border-[#BAC2CB] focus:ring-[#1557B0]/30 shadow-sm',
    // Dark: Deep Navy (#0B1F3A)
    dark: 'bg-[#0B1F3A] text-white hover:bg-[#162B4D] focus:ring-[#0B1F3A]/50 shadow-sm',
    // Gold: Muted Gold (#C79A3B) for achievement / high-value actions
    gold: 'bg-[#C79A3B] text-white hover:bg-[#B3862B] focus:ring-[#C79A3B]/50 shadow-sm',
    // Accent: alias for Gold
    accent: 'bg-[#C79A3B] text-white hover:bg-[#B3862B] focus:ring-[#C79A3B]/50 shadow-sm',
    // Success: Semantic Green (#16A34A)
    success: 'bg-[#16A34A] text-white hover:bg-[#15803D] focus:ring-[#16A34A]/50 shadow-sm',
    // Danger: Semantic Red (#C62828)
    danger: 'bg-[#C62828] text-white hover:bg-[#A91E1E] focus:ring-[#C62828]/50 shadow-sm',
    // Ghost: Transparent with subtle hover
    ghost: 'bg-transparent text-[#5F6878] hover:text-[#172033] hover:bg-black/5 focus:ring-gray-300',
    // Outline: Royal Blue border and text
    outline: 'bg-transparent text-[#1557B0] border border-[#1557B0] hover:bg-[#1557B0]/5 focus:ring-[#1557B0]/40',
  };

  const sizes = {
    sm: 'text-xs min-h-[36px] h-9 px-3.5 py-1.5 gap-1.5 tracking-tight rounded-lg',
    md: 'text-[14px] leading-5 min-h-[44px] h-11 px-4 py-2.5 gap-2 font-semibold rounded-[10px]',
    lg: 'text-[15px] leading-6 min-h-[48px] h-12 px-5 py-3 gap-2.5 font-semibold rounded-[10px]',
  };

  const effectiveLeftIcon = leftIcon || (iconPosition === 'left' ? icon : undefined);
  const effectiveRightIcon = rightIcon || (iconPosition === 'right' ? icon : undefined);

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isLoading}
      className={cn(
        baseStyles,
        variants[variant] || variants.primary,
        sizes[size] || sizes.md,
        fullWidth && 'w-full',
        className
      )}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin text-current shrink-0" />
      ) : (
        effectiveLeftIcon && <span className="inline-flex shrink-0">{effectiveLeftIcon}</span>
      )}
      {children && <span className="inline-flex items-center justify-center gap-2 whitespace-nowrap">{children}</span>}
      {!isLoading && effectiveRightIcon && (
        <span className="inline-flex shrink-0">{effectiveRightIcon}</span>
      )}
    </button>
  );
});

Button.displayName = 'Button';
export default Button;
