import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverEffect?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  highlight?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  hoverEffect = false,
  padding = 'none',
  highlight = false,
  ...props
}) => {
  const paddingMap = {
    none: '',
    sm: 'p-4',
    md: 'p-6',
    lg: 'p-8',
  };

  return (
    <div
      className={`bg-white rounded-2xl border ${
        highlight ? 'border-[#0284C7] ring-1 ring-[#0284C7]/20' : 'border-[#D4E7FA]'
      } shadow-[0_2px_14px_-2px_rgba(11,18,56,0.05),0_1px_3px_rgba(11,18,56,0.03)] overflow-hidden ${
        hoverEffect
          ? 'transition-all duration-200 hover:shadow-[0_16px_36px_-6px_rgba(11,18,56,0.09),0_4px_12px_-2px_rgba(11,18,56,0.04)] hover:-translate-y-0.5 hover:border-[#BAE6FD]'
          : ''
      } ${paddingMap[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className = '',
  ...props
}) => {
  return (
    <div
      className={`p-5 sm:p-6 border-b border-[#F0F7FF] flex items-center justify-between gap-4 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({
  children,
  className = '',
  ...props
}) => {
  return (
    <h3 className={`text-base sm:text-lg font-bold text-[#0B1238] tracking-tight ${className}`} {...props}>
      {children}
    </h3>
  );
};

export const CardDescription: React.FC<React.HTMLAttributes<HTMLParagraphElement>> = ({
  children,
  className = '',
  ...props
}) => {
  return (
    <p className={`text-xs sm:text-sm text-[#64748B] mt-0.5 leading-relaxed ${className}`} {...props}>
      {children}
    </p>
  );
};

export const CardContent: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className = '',
  ...props
}) => {
  return (
    <div className={`p-5 sm:p-6 ${className}`} {...props}>
      {children}
    </div>
  );
};

export const CardFooter: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  children,
  className = '',
  ...props
}) => {
  return (
    <div
      className={`p-4 sm:p-6 pt-3 border-t border-[#F0F7FF] bg-[#FAFDFE] flex items-center justify-between ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
