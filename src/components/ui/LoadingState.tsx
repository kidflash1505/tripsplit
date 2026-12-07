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
            className="bg-white rounded-2xl p-5 border border-[#BCDDFC]/60 animate-pulse space-y-3"
          >
            <div className="h-3.5 bg-[#D9EEFF] rounded w-20" />
            <div className="h-7 bg-[#D9EEFF]/80 rounded w-28" />
            <div className="h-3 bg-[#D9EEFF]/50 rounded w-36" />
          </div>
        ))}
      </div>
    );
  }

  if (type === 'table') {
    return (
      <div className={`bg-white rounded-2xl border border-[#BCDDFC]/60 overflow-hidden divide-y divide-[#E8F5FF] ${className}`}>
        {items.map((_, i) => (
          <div key={i} className="p-4 flex items-center justify-between gap-4 animate-pulse">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#D9EEFF]" />
              <div className="space-y-1.5">
                <div className="h-4 bg-[#D9EEFF] rounded w-32" />
                <div className="h-3 bg-[#D9EEFF]/60 rounded w-20" />
              </div>
            </div>
            <div className="space-y-1.5 text-right">
              <div className="h-4 bg-[#D9EEFF] rounded w-16 ml-auto" />
              <div className="h-3 bg-[#D9EEFF]/60 rounded w-24 ml-auto" />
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
            className="bg-white rounded-2xl p-5 border border-[#BCDDFC]/60 animate-pulse flex items-center gap-4"
          >
            <div className="w-10 h-10 rounded-xl bg-[#D9EEFF] shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-[#D9EEFF] rounded w-40" />
              <div className="h-3 bg-[#D9EEFF]/60 rounded w-60" />
            </div>
            <div className="h-6 bg-[#D9EEFF] rounded w-20" />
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
          className="bg-white rounded-2xl p-6 border border-[#BCDDFC]/60 animate-pulse space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="h-5 bg-[#D9EEFF] rounded w-32" />
            <div className="h-5 bg-[#D9EEFF] rounded-md w-16" />
          </div>
          <div className="h-3 bg-[#D9EEFF]/60 rounded w-48" />
          <div className="pt-4 border-t border-[#E8F5FF] flex items-center justify-between">
            <div className="h-8 bg-[#D9EEFF] rounded-xl w-24" />
            <div className="h-4 bg-[#D9EEFF] rounded w-16" />
          </div>
        </div>
      ))}
    </div>
  );
};
