import React from 'react';
import { Card } from './Card';

export interface SkeletonBlockProps {
  className?: string;
}

export const SkeletonBlock: React.FC<SkeletonBlockProps> = ({ className = 'h-4 w-full' }) => (
  <div
    aria-hidden="true"
    className={`alba-skeleton rounded-[var(--alba-radius-sm)] ${className}`}
  />
);

export type SectionSkeletonVariant = 'page' | 'card' | 'feed' | 'list' | 'inline';

export interface SectionSkeletonProps {
  variant?: SectionSkeletonVariant;
  label?: string;
  count?: number;
  className?: string;
}

export const SectionSkeleton: React.FC<SectionSkeletonProps> = ({
  variant = 'page',
  label = 'Contenido en carga',
  count = 3,
  className = '',
}) => {
  if (variant === 'inline') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={label}
        className={`space-y-2.5 py-2 ${className}`.trim()}
      >
        {Array.from({ length: count }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-3">
            <SkeletonBlock className="h-8 w-8 rounded-full shrink-0" />
            <div className="flex-1 min-w-0 space-y-1.5">
              <SkeletonBlock className="h-3.5 w-32" />
              <SkeletonBlock className="h-3 w-4/5" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <Card
        as="div"
        padding="md"
        className={`space-y-4 ${className}`.trim()}
        aria-label={label}
      >
        <div role="status" aria-busy="true" aria-label={label} className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <SkeletonBlock className="h-5 w-40" />
            <SkeletonBlock className="h-5 w-16" />
          </div>
          <SkeletonBlock className="h-36 w-full rounded-[var(--alba-radius-md)]" />
          <div className="grid grid-cols-2 gap-3">
            <SkeletonBlock className="h-10 w-full" />
            <SkeletonBlock className="h-10 w-full" />
          </div>
        </div>
      </Card>
    );
  }

  if (variant === 'list') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={label}
        className={`space-y-3 ${className}`.trim()}
      >
        {Array.from({ length: count }).map((_, idx) => (
          <Card key={idx} as="div" padding="sm" className="flex items-center gap-3">
            <SkeletonBlock className="h-11 w-11 rounded-[var(--alba-radius-md)] shrink-0" />
            <div className="flex-1 min-w-0 space-y-2">
              <SkeletonBlock className="h-4 w-2/3" />
              <SkeletonBlock className="h-3 w-1/2" />
            </div>
            <SkeletonBlock className="h-10 w-20 shrink-0" />
          </Card>
        ))}
      </div>
    );
  }

  if (variant === 'feed') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={label}
        className={`space-y-4 ${className}`.trim()}
      >
        {Array.from({ length: count }).map((_, idx) => (
          <Card key={idx} as="div" padding="md" className="space-y-4">
            <div className="flex items-center gap-3">
              <SkeletonBlock className="h-11 w-11 rounded-full shrink-0" />
              <div className="flex-1 min-w-0 space-y-2">
                <SkeletonBlock className="h-4 w-36" />
                <SkeletonBlock className="h-3 w-24" />
              </div>
            </div>
            <div className="space-y-2">
              <SkeletonBlock className="h-3.5 w-full" />
              <SkeletonBlock className="h-3.5 w-5/6" />
            </div>
            <SkeletonBlock className="h-48 w-full rounded-[var(--alba-radius-md)]" />
            <div className="flex items-center gap-3 pt-1">
              <SkeletonBlock className="h-9 w-20" />
              <SkeletonBlock className="h-9 w-20" />
              <SkeletonBlock className="h-9 w-20" />
            </div>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className={`space-y-5 ${className}`.trim()}
    >
      <Card as="div" padding="md" className="space-y-4">
        <SkeletonBlock className="h-4 w-28" />
        <SkeletonBlock className="h-8 w-64 max-w-full" />
        <SkeletonBlock className="h-4 w-full max-w-md" />
      </Card>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: count }).map((_, idx) => (
          <Card key={idx} as="div" padding="md" className="space-y-3">
            <SkeletonBlock className="h-3.5 w-24" />
            <SkeletonBlock className="h-9 w-28" />
            <SkeletonBlock className="h-3.5 w-40" />
          </Card>
        ))}
      </div>
      <Card as="div" padding="md" className="space-y-3">
        <SkeletonBlock className="h-5 w-48" />
        <SkeletonBlock className="h-24 w-full rounded-[var(--alba-radius-md)]" />
      </Card>
    </div>
  );
};
