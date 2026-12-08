import React from 'react';

export interface LoadingSkeletonProps {
  count?: number;
  type?: 'card' | 'table' | 'metric' | 'route';
  className?: string;
}

export const LoadingState: React.FC<LoadingSkeletonProps> = ({
  count = 3,
  type = 'card',
  className = '',
}) => {
  const items = Array.from({ length: count });

  if (type === 'metric') {
    return (
      <div className={`grid grid-cols-2 md:grid-cols-4 gap-4 ${className}`}>
        {items.map((_, i) => (
          <div
            key={i}
            className="bg-surface rounded-2xl p-5 border border-border-main animate-pulse space-y-3"
          >
            <div className="h-3.5 bg-subtle rounded w-20" />
            <div className="h-7 bg-hover-tint rounded w-28" />
            <div className="h-3 bg-subtle rounded w-36" />
          </div>
        ))}
      </div>
    );
  }

  if (type === 'table') {
    return (
      <div
        className={`bg-surface rounded-2xl border border-border-main overflow-hidden divide-y divide-border-soft ${className}`}
      >
        {items.map((_, i) => (
          <div key={i} className="p-4 flex items-center justify-between gap-4 animate-pulse">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-subtle" />
              <div className="space-y-1.5">
                <div className="h-4 bg-subtle rounded w-36" />
                <div className="h-3 bg-hover-tint/70 rounded w-24" />
              </div>
            </div>
            <div className="space-y-1.5 text-right">
              <div className="h-4 bg-subtle rounded w-16 ml-auto" />
              <div className="h-3 bg-hover-tint/70 rounded w-24 ml-auto" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (type === 'route') {
    return (
      <div className={`space-y-4 ${className}`}>
        {items.map((_, i) => (
          <div
            key={i}
            className="bg-surface rounded-2xl p-5 border border-border-main animate-pulse flex items-center gap-4"
          >
            <div className="w-12 h-12 rounded-xl bg-subtle shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-subtle rounded w-44" />
              <div className="h-3 bg-hover-tint/70 rounded w-64" />
            </div>
            <div className="h-7 bg-subtle rounded-lg w-24" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 ${className}`}>
      {items.map((_, i) => (
        <div
          key={i}
          className="bg-surface rounded-2xl border border-border-main animate-pulse overflow-hidden"
        >
          <div className="aspect-[16/10] bg-subtle w-full" />
          <div className="p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="h-5 bg-subtle rounded w-36" />
              <div className="h-5 bg-hover-tint rounded-md w-16" />
            </div>
            <div className="h-3.5 bg-subtle rounded w-48" />
            <div className="pt-3 border-t border-border-soft flex items-center justify-between">
              <div className="h-6 bg-subtle rounded-lg w-24" />
              <div className="h-4 bg-hover-tint rounded w-20" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
