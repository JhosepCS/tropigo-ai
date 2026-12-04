import React from "react";
import { PackageOpen } from "lucide-react";
import { Button } from "./button";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-light-outline-variant bg-white p-8 text-center shadow-premium dark:border-white/10 dark:bg-dark-surface-container-low sm:p-12 ${className}`}
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-pink-soft text-light-primary shadow-subtle dark:bg-white/5 dark:text-dark-primary">
        {icon || <PackageOpen className="h-6 w-6" />}
      </div>

      <h3 className="mb-1 font-display text-title-md font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
        {title}
      </h3>

      <p className="mb-5 max-w-sm font-body text-body-sm leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant">
        {description}
      </p>

      {actionLabel && onAction && (
        <Button variant="primary" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
