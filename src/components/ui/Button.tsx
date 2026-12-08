import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | 'primary'
    | 'azure'
    | 'accent'
    | 'secondary'
    | 'outline'
    | 'ghost'
    | 'danger'
    | 'danger-ghost'
    | 'success'
    | 'hero';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  className = '',
  disabled,
  ...props
}) => {
  const baseStyles = 'inline-flex items-center justify-center font-semibold transition-all duration-150 rounded-xl focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed select-none whitespace-nowrap shrink-0 active:scale-[0.98]';

  const sizeStyles = {
    sm: 'text-xs px-3 py-1.5 gap-1.5 min-h-[32px]',
    md: 'text-sm px-4 py-2.5 gap-2 min-h-[40px]',
    lg: 'text-base px-5 py-3 gap-2.5 min-h-[48px]',
  };

  const variantStyles = {
    primary: 'bg-[#0B1238] text-white hover:bg-[#142057] focus:ring-[#0B1238] shadow-xs',
    azure: 'bg-[#0284C7] text-white hover:bg-[#0369A1] focus:ring-[#0284C7] shadow-xs',
    accent: 'bg-[#F28C28] text-white hover:bg-[#DE7A1A] focus:ring-[#F28C28] shadow-xs',
    secondary: 'bg-[#E6F2FF] text-[#0B1238] border border-[#D4E7FA] hover:bg-[#D4E7FA] focus:ring-[#0284C7]',
    outline: 'border border-[#D4E7FA] bg-white text-[#0B1238] hover:bg-[#F0F7FF] hover:border-[#9CC8F5] focus:ring-[#0284C7]',
    ghost: 'text-[#334155] hover:bg-[#E6F2FF]/80 hover:text-[#0B1238] focus:ring-[#0284C7]',
    danger: 'bg-[#E11D48] text-white hover:bg-[#BE123C] focus:ring-[#E11D48] shadow-xs',
    'danger-ghost': 'text-[#BE123C] hover:bg-[#FFF1F2] hover:text-[#BE123C] focus:ring-[#E11D48]',
    success: 'bg-[#0D9488] text-white hover:bg-[#0F766E] focus:ring-[#0D9488] shadow-xs',
    hero: 'bg-white/12 text-white border border-white/25 hover:bg-white/20 hover:text-white focus:ring-white/40 focus:ring-offset-[#0B1238]',
  };

  return (
    <button
      className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
      ) : (
        leftIcon && <span className="shrink-0">{leftIcon}</span>
      )}
      <span>{children}</span>
      {!isLoading && rightIcon && <span className="shrink-0">{rightIcon}</span>}
    </button>
  );
};
