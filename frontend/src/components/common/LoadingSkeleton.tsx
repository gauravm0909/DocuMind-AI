import React from 'react';

export const LoadingSkeleton: React.FC<{ lines?: number; className?: string }> = ({
  lines = 3,
  className = '',
}) => (
  <div className={`animate-pulse space-y-3 ${className}`} aria-busy="true" aria-label="Loading">
    {Array.from({ length: lines }).map((_, idx) => (
      <div
        key={idx}
        className={`h-4 rounded-lg bg-slate-200 dark:bg-slate-800 ${
          idx === lines - 1 ? 'w-2/3' : 'w-full'
        }`}
      />
    ))}
  </div>
);

export const CardSkeleton: React.FC = () => (
  <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
    <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
    <div className="mt-4 h-8 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
    <div className="mt-3 h-3 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
  </div>
);
