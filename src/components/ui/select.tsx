import React from "react";
import { ChevronDown } from "lucide-react";

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, helperText, id, children, className = "", disabled, ...props }, ref) => {
    const selectId =
      id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

    return (
      <div className="w-full space-y-1.5 text-left">
        {label && (
          <label
            htmlFor={selectId}
            className="block font-body text-label-md font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface"
          >
            {label}
          </label>
        )}

        <div className="relative">
          <select
            id={selectId}
            ref={ref}
            disabled={disabled}
            className={`h-11 w-full appearance-none rounded-xl border bg-white pl-3.5 pr-10 font-body text-body-md text-light-on-surface transition-all duration-150 focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-light-surface-container disabled:text-light-outline dark:bg-dark-surface-container dark:text-dark-on-surface ${
              error
                ? "border-light-error text-light-error focus:border-light-error focus:ring-light-error/15"
                : "border-light-outline-variant hover:border-light-outline focus:border-light-primary focus:ring-light-primary/10 dark:border-white/10 dark:hover:border-white/20 dark:focus:border-dark-primary"
            } ${className}`}
            {...props}
          >
            {children}
          </select>

          <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-light-outline dark:text-dark-outline">
            <ChevronDown className="w-4 h-4" />
          </div>
        </div>

        {error ? (
          <p className="font-body text-[11px] font-semibold text-light-error">{error}</p>
        ) : helperText ? (
          <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);

Select.displayName = "Select";
