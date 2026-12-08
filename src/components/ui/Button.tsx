import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'azure' | 'primary' | 'navy' | 'accent' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'azure',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  className = '',
  disabled,
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center font-semibold transition-all duration-150 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed select-none whitespace-nowrap shrink-0 active:scale-[0.98] cursor-pointer';

  const sizeStyles = {
    xs: 'text-[11px] px-2.5 py-1 gap-1 min-h-[28px]',
    sm: 'text-xs px-3.5 py-2 gap-1.5 min-h-[34px]',
    md: 'text-sm px-4 py-2.5 gap-2 min-h-[42px]',
    lg: 'text-base px-6 py-3.5 gap-2.5 min-h-[48px]',
  };

  const variantStyles = {
    // Sky blue / Azure for primary actions & highlights as requested
    azure: 'bg-[#0284C7] text-white hover:bg-[#0369A1] focus-visible:ring-[#0284C7] shadow-sm hover:shadow-[0_4px_16px_rgba(2,132,199,0.3)]',
    primary: 'bg-[#0284C7] text-white hover:bg-[#0369A1] focus-visible:ring-[#0284C7] shadow-sm',
    // Deep navy for authoritative executive actions
    navy: 'bg-[#0B1238] text-white hover:bg-[#11145A] focus-visible:ring-[#0B1238] shadow-sm',
    // Small orange accent
    accent: 'bg-[#F28C28] text-white hover:bg-[#E07D1B] focus-visible:ring-[#F28C28] shadow-sm',
    secondary: 'bg-[#E0F2FE] text-[#0284C7] hover:bg-[#BAE6FD] focus-visible:ring-[#0284C7]',
    outline: 'border border-[#D4E7FA] bg-white text-[#0B1238] hover:bg-[#F0F8FF] hover:border-[#BAE6FD] focus-visible:ring-[#0284C7] shadow-[0_1px_2px_rgba(11,18,56,0.04)]',
    ghost: 'text-[#0B1238] hover:bg-[#E0F2FE]/70 focus-visible:ring-[#0284C7]',
    danger: 'bg-[#E11D48] text-white hover:bg-[#BE123C] focus-visible:ring-[#E11D48] shadow-sm',
    success: 'bg-[#0D9488] text-white hover:bg-[#0F766E] focus-visible:ring-[#0D9488] shadow-sm',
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
