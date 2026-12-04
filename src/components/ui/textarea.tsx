import React from "react";

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, helperText, id, className = "", disabled, ...props }, ref) => {
    const textareaId =
      id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

    return (
      <div className="w-full space-y-1.5 text-left">
        {label && (
          <label
            htmlFor={textareaId}
            className="block font-body text-label-md font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface"
          >
            {label}
          </label>
        )}

        <textarea
          id={textareaId}
          ref={ref}
          disabled={disabled}
          className={`w-full rounded-xl border bg-white p-3.5 font-body text-body-md text-light-on-surface transition-all duration-150 placeholder:text-light-outline focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-light-surface-container disabled:text-light-outline dark:bg-dark-surface-container dark:text-dark-on-surface dark:placeholder:text-dark-outline ${
            error
              ? "border-light-error text-light-error focus:border-light-error focus:ring-light-error/15"
              : "border-light-outline-variant hover:border-light-outline focus:border-light-primary focus:ring-light-primary/10 dark:border-white/10 dark:hover:border-white/20 dark:focus:border-dark-primary"
          } ${className}`}
          {...props}
        />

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

Textarea.displayName = "Textarea";
