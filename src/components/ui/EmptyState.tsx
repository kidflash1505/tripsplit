import React from 'react';
import { Compass } from 'lucide-react';
import { Button } from './Button';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center p-8 sm:p-12 bg-white rounded-3xl border border-dashed border-[#D4E7FA] shadow-[0_1px_2px_rgba(11,18,56,0.03)] ${className}`}
    >
      <div className="w-14 h-14 rounded-2xl bg-[#E6F2FF] border border-[#D4E7FA] text-[#0284C7] flex items-center justify-center mb-4">
        {icon || <Compass className="w-7 h-7 stroke-[1.75]" />}
      </div>
      <h3 className="text-base sm:text-lg font-extrabold text-[#0B1238] tracking-tight mb-1.5">
        {title}
      </h3>
      <p className="text-sm text-[#475569] max-w-sm mb-6 leading-relaxed">
        {description}
      </p>
      {(actionLabel || secondaryActionLabel) && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          {actionLabel && onAction && (
            <Button variant="primary" size="sm" onClick={onAction}>
              {actionLabel}
            </Button>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <Button variant="outline" size="sm" onClick={onSecondaryAction}>
              {secondaryActionLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
