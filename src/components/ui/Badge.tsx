import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'navy' | 'orange' | 'green' | 'red' | 'sky' | 'neutral';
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
    navy: 'bg-[#11145A]/10 text-[#11145A] border border-[#11145A]/20',
    orange: 'bg-[#F28C28]/15 text-[#B65B0A] border border-[#F28C28]/30',
    green: 'bg-[#16A36A]/15 text-[#117C50] border border-[#16A36A]/30',
    red: 'bg-[#DC4C4C]/15 text-[#B52F2F] border border-[#DC4C4C]/30',
    sky: 'bg-[#D9EEFF] text-[#11145A] border border-[#BCDDFC]',
    neutral: 'bg-slate-100 text-[#172B4D] border border-slate-200',
  };

  const sizeStyles = {
    sm: 'text-[11px] px-2 py-0.5 gap-1 rounded-md font-medium tracking-wide',
    md: 'text-xs px-2.5 py-1 gap-1.5 rounded-lg font-medium tracking-wide',
  };

  return (
    <span className={`inline-flex items-center uppercase whitespace-nowrap shrink-0 ${variantStyles[variant]} ${sizeStyles[size]}`}>
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
};
