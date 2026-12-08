import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'navy' | 'azure' | 'orange' | 'green' | 'red' | 'sky' | 'neutral';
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
    navy: 'bg-[#0B1238]/10 text-[#0B1238] border border-[#0B1238]/20',
    azure: 'bg-[#E0F2FE] text-[#0369A1] border border-[#0284C7]/25',
    orange: 'bg-[#FFF4E8] text-[#B45309] border border-[#F28C28]/35',
    green: 'bg-[#F0FDFA] text-[#0F766E] border border-[#0D9488]/30',
    red: 'bg-[#FFF1F2] text-[#BE123C] border border-[#E11D48]/30',
    sky: 'bg-[#F0F7FF] text-[#0B1238] border border-[#D4E7FA]',
    neutral: 'bg-slate-100 text-[#334155] border border-slate-200',
  };

  const sizeStyles = {
    sm: 'text-[11px] px-2 py-0.5 gap-1 rounded-md font-semibold tracking-wide',
    md: 'text-xs px-2.5 py-1 gap-1.5 rounded-lg font-semibold tracking-wide',
  };

  return (
    <span className={`inline-flex items-center uppercase whitespace-nowrap shrink-0 ${variantStyles[variant]} ${sizeStyles[size]}`}>
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
};
