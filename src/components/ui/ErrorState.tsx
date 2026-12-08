import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { Button } from './Button';

export interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Something went wrong',
  message = 'We encountered an error loading this section. Please try again.',
  onRetry,
  className = '',
}) => {
  return (
    <div
      role="alert"
      className={`p-6 sm:p-8 bg-white rounded-3xl border border-[#FECDD3] shadow-travel-card text-center max-w-lg mx-auto ${className}`}
    >
      <div className="w-12 h-12 rounded-2xl bg-[#FFF1F3] text-[#E11D48] flex items-center justify-center mx-auto mb-3 border border-[#FECDD3]">
        <AlertCircle className="w-6 h-6 stroke-[2]" />
      </div>
      <h3 className="text-base font-bold text-[#0B1238] mb-1">{title}</h3>
      <p className="text-xs sm:text-sm text-[#64748B] mb-5 leading-relaxed">{message}</p>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          leftIcon={<RotateCcw className="w-4 h-4 text-[#0284C7]" />}
        >
          Try Again
        </Button>
      )}
    </div>
  );
};
