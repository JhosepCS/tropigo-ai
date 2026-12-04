import React from "react";
import { Loader2 } from "lucide-react";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | "primary"
    | "secondary"
    | "outline"
    | "ghost"
    | "solar"
    | "danger"
    | "subtle";
  size?: "sm" | "md" | "lg" | "icon";
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      className = "",
      variant = "primary",
      size = "md",
      isLoading = false,
      disabled,
      leftIcon,
      rightIcon,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center font-bold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/40 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none select-none active:scale-[0.98]";

    const sizeStyles = {
      sm: "h-8 px-3.5 text-xs rounded-full gap-1.5",
      md: "h-10 px-5 text-sm rounded-full gap-2",
      lg: "h-12 px-6 text-base rounded-full gap-2.5",
      icon: "h-10 w-10 rounded-full p-0",
    }[size];

    const variantStyles = {
      primary:
        "bg-light-primary hover:bg-tropical-plum text-white shadow-premium border border-light-primary",
      secondary:
        "bg-brand-pink-soft hover:bg-[#EBDCEE] text-light-primary border border-light-outline-variant",
      outline:
        "bg-white hover:bg-light-surface-container-low text-light-primary border border-light-outline-variant shadow-subtle",
      ghost:
        "bg-transparent hover:bg-brand-pink-soft text-light-primary hover:text-light-on-primary-container",
      solar:
        "bg-tropical-orange hover:bg-[#A83D05] text-white shadow-premium border border-tropical-orange",
      danger:
        "bg-[#BA1A1A] hover:bg-[#93000A] text-white shadow-premium border border-[#93000A]",
      subtle:
        "bg-light-surface-container hover:bg-light-surface-container-high text-light-on-surface-variant border border-light-outline-variant",
    }[variant];

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={`${baseStyles} ${sizeStyles} ${variantStyles} ${className}`}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        ) : (
          leftIcon && <span className="shrink-0">{leftIcon}</span>
        )}
        {children}
        {!isLoading && rightIcon && (
          <span className="shrink-0">{rightIcon}</span>
        )}
      </button>
    );
  }
);

Button.displayName = "Button";
