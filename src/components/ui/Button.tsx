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
  const baseStyles =
    'inline-flex items-center justify-center font-semibold transition-all duration-150 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:opacity-50 disabled:cursor-not-allowed select-none whitespace-nowrap shrink-0 active:scale-[0.98]';

  const sizeStyles = {
    sm: 'text-xs px-3 py-1.5 gap-1.5 min-h-[34px]',
    md: 'text-sm px-4 py-2.5 gap-2 min-h-[40px]',
    lg: 'text-base px-5 py-3 gap-2.5 min-h-[48px]',
  };

  const variantStyles = {
    primary: 'bg-brand text-brand-fg hover:bg-brand-hover shadow-xs',
    azure: 'bg-info text-white hover:opacity-90 shadow-xs',
    accent: 'bg-accent text-accent-fg hover:bg-accent-hover shadow-xs',
    secondary:
      'bg-subtle text-ink border border-border-main hover:bg-hover-tint',
    outline:
      'border border-border-main bg-surface text-ink hover:bg-subtle hover:border-border-strong',
    ghost: 'text-ink-secondary hover:bg-subtle hover:text-ink',
    danger: 'bg-negative text-white hover:opacity-90 shadow-xs',
    'danger-ghost': 'text-negative hover:bg-negative-bg hover:text-negative',
    success: 'bg-positive text-white hover:opacity-90 shadow-xs',
    hero: 'bg-white/14 text-white border border-white/25 hover:bg-white/24 hover:text-white backdrop-blur-sm',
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
