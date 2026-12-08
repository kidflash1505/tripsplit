import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverEffect?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  hoverEffect = false,
  padding = 'none',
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
      className={`bg-surface text-ink rounded-2xl border border-border-main shadow-[var(--shadow-card)] overflow-hidden ${
        hoverEffect
          ? 'transition-all duration-200 hover:border-border-strong hover:shadow-[var(--shadow-card-hover)] hover:-translate-y-0.5'
          : ''
      } ${paddingMap[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export interface CardHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  layout?: 'row' | 'column';
  gap?: 'sm' | 'md' | 'lg';
  wrap?: boolean;
}

export const CardHeader: React.FC<CardHeaderProps> = ({
  children,
  className = '',
  layout = 'row',
  gap = 'lg',
  wrap = false,
  ...props
}) => {
  const layoutMap = {
    row: 'flex-row items-center justify-between',
    column: 'flex-col items-stretch',
  };
  const gapMap = {
    sm: 'gap-2',
    md: 'gap-3',
    lg: 'gap-4',
  };
  const headerClasses = [
    'p-5 sm:p-6 border-b border-border-soft flex',
    layoutMap[layout],
    wrap ? 'flex-wrap' : '',
    gapMap[gap],
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={headerClasses} {...props}>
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
    <h3 className={`font-display text-lg text-ink tracking-tight ${className}`} {...props}>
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
    <p className={`text-xs sm:text-sm text-ink-muted mt-0.5 ${className}`} {...props}>
      {children}
    </p>
  );
};

export interface CardContentProps extends React.HTMLAttributes<HTMLDivElement> {
  noPadding?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export const CardContent: React.FC<CardContentProps> = ({
  children,
  className = '',
  noPadding = false,
  padding = 'md',
  ...props
}) => {
  const paddingMap = {
    none: '',
    sm: 'p-4 sm:p-5',
    md: 'p-5 sm:p-6',
    lg: 'p-6 sm:p-8',
  };
  const resolvedPadding = noPadding ? '' : paddingMap[padding];
  const contentClasses = [resolvedPadding, className].filter(Boolean).join(' ');

  return (
    <div className={contentClasses} {...props}>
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
      className={`p-5 sm:p-6 pt-0 border-t border-border-soft bg-subtle/50 flex items-center justify-between ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
