import React from "react";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      helperText,
      leftIcon,
      rightIcon,
      id,
      className = "",
      disabled,
      ...props
    },
    ref
  ) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

    return (
      <div className="w-full space-y-1.5 text-left">
        {label && (
          <label
            htmlFor={inputId}
            className="block font-body text-label-md font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface"
          >
            {label}
          </label>
        )}

        <div className="relative flex items-center">
          {leftIcon && (
            <div className="pointer-events-none absolute left-3.5 flex items-center text-light-outline dark:text-dark-outline">
              {leftIcon}
            </div>
          )}

          <input
            id={inputId}
            ref={ref}
            disabled={disabled}
            className={`h-11 w-full rounded-xl border bg-white px-3.5 font-body text-body-md text-light-on-surface transition-all duration-150 placeholder:text-light-outline focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-light-surface-container disabled:text-light-outline dark:bg-dark-surface-container dark:text-dark-on-surface dark:placeholder:text-dark-outline ${
              leftIcon ? "pl-10" : ""
            } ${rightIcon ? "pr-10" : ""} ${
              error
                ? "border-light-error focus:border-light-error focus:ring-light-error/15 text-light-error"
                : "border-light-outline-variant hover:border-light-outline focus:border-light-primary focus:ring-light-primary/10 dark:border-white/10 dark:hover:border-white/20 dark:focus:border-dark-primary"
            } ${className}`}
            {...props}
          />

          {rightIcon && (
            <div className="pointer-events-none absolute right-3.5 flex items-center text-light-outline dark:text-dark-outline">
              {rightIcon}
            </div>
          )}
        </div>

        {error ? (
          <p className="flex items-center gap-1 font-body text-[11px] font-semibold text-light-error">
            <svg
              className="w-3.5 h-3.5 shrink-0"
              viewBox="0 0 16 16"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M8 15A7 7 0 1 0 8 1a7 7 0 0 0 0 14zm-.75-9.75a.75.75 0 0 1 1.5 0v4a.75.75 0 0 1-1.5 0v-4zm.75 6.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5z"
                clipRule="evenodd"
              />
            </svg>
            <span>{error}</span>
          </p>
        ) : helperText ? (
          <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = "Input";
