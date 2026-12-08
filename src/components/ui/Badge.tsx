import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'azure' | 'navy' | 'orange' | 'green' | 'red' | 'sky' | 'neutral';
  size?: 'xs' | 'sm' | 'md';
  icon?: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'azure',
  size = 'sm',
  icon,
}) => {
  const variantStyles = {
    azure: 'bg-[#E0F2FE] text-[#0284C7] border border-[#BAE6FD]',
    sky: 'bg-[#F0F8FF] text-[#0369A1] border border-[#D4E7FA]',
    navy: 'bg-[#0B1238]/8 text-[#0B1238] border border-[#0B1238]/15',
    orange: 'bg-[#FFF4EB] text-[#D96B07] border border-[#FED7AA]',
    green: 'bg-[#EDFAF6] text-[#0D9488] border border-[#99F6E4]',
    red: 'bg-[#FFF1F3] text-[#E11D48] border border-[#FECDD3]',
    neutral: 'bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]',
  };

  const sizeStyles = {
    xs: 'text-[10px] px-1.5 py-0.5 gap-1 rounded font-semibold tracking-wider uppercase',
    sm: 'text-[11px] px-2 py-0.5 gap-1 rounded-md font-semibold tracking-wide uppercase',
    md: 'text-xs px-2.5 py-1 gap-1.5 rounded-lg font-semibold tracking-wide',
  };

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap shrink-0 transition-colors select-none ${variantStyles[variant]} ${sizeStyles[size]}`}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
};
