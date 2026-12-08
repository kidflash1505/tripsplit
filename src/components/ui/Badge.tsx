import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'navy' | 'azure' | 'orange' | 'green' | 'red' | 'sky' | 'neutral' | 'brand' | 'accent';
  size?: 'sm' | 'md';
  icon?: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'sky',
  size = 'sm',
  icon,
}) => {
  const variantStyles = {
    navy: 'bg-brand-soft text-brand border border-brand/25',
    brand: 'bg-brand text-brand-fg border border-brand',
    azure: 'bg-info-bg text-info border border-info-border',
    orange: 'bg-accent-soft text-accent border border-accent/30',
    accent: 'bg-accent text-accent-fg border border-accent',
    green: 'bg-positive-bg text-positive border border-positive-border',
    red: 'bg-negative-bg text-negative border border-negative-border',
    sky: 'bg-subtle text-ink border border-border-main',
    neutral: 'bg-subtle/70 text-ink-secondary border border-border-main',
  };

  const sizeStyles = {
    sm: 'text-[11px] px-2 py-0.5 gap-1 rounded-md font-semibold tracking-wide',
    md: 'text-xs px-2.5 py-1 gap-1.5 rounded-lg font-semibold tracking-wide',
  };

  return (
    <span
      className={`inline-flex items-center uppercase whitespace-nowrap shrink-0 ${variantStyles[variant]} ${sizeStyles[size]}`}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
};
