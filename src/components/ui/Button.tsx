import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'accent' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success';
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
  const baseStyles = 'inline-flex items-center justify-center font-medium transition-all duration-150 rounded-xl focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed select-none whitespace-nowrap shrink-0 active:scale-[0.98]';

  const sizeStyles = {
    sm: 'text-xs px-3 py-1.5 gap-1.5 min-h-[32px]',
    md: 'text-sm px-4 py-2.5 gap-2 min-h-[40px]',
    lg: 'text-base px-5 py-3 gap-2.5 min-h-[48px]',
  };

  const variantStyles = {
    primary: 'bg-[#11145A] text-white hover:bg-[#0A0D3A] focus:ring-[#11145A] shadow-sm',
    accent: 'bg-[#F28C28] text-white hover:bg-[#E07D1B] focus:ring-[#F28C28] shadow-sm',
    secondary: 'bg-[#D9EEFF] text-[#11145A] hover:bg-[#C5E4FD] focus:ring-[#11145A]',
    outline: 'border border-[#BCDDFC] bg-white text-[#11145A] hover:bg-[#F0F7FF] focus:ring-[#11145A]',
    ghost: 'text-[#172B4D] hover:bg-[#D9EEFF]/60 focus:ring-[#11145A]',
    danger: 'bg-[#DC4C4C] text-white hover:bg-[#C93B3B] focus:ring-[#DC4C4C] shadow-sm',
    success: 'bg-[#16A36A] text-white hover:bg-[#128254] focus:ring-[#16A36A] shadow-sm',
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
