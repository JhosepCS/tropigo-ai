"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl";
}

export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidth = "md",
}: ModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const maxWidthClass = {
    sm: "max-w-sm",
    md: "max-w-md",
    lg: "max-w-lg",
    xl: "max-w-xl",
    "2xl": "max-w-2xl",
  }[maxWidth];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      {/* Backdrop con desenfoque elegante */}
      <div
        className="fixed inset-0 bg-[#1E1620]/65 backdrop-blur-sm transition-opacity animate-in fade-in duration-200 dark:bg-black/80"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Contenedor Modal */}
      <div
        className={`relative z-10 w-full ${maxWidthClass} overflow-hidden rounded-2xl border border-light-outline-variant bg-white text-light-on-surface shadow-floating transition-all transform animate-in zoom-in-95 duration-200 dark:border-white/10 dark:bg-dark-surface-container dark:text-dark-on-surface`}
      >
        {/* Encabezado */}
        <div className="flex items-start justify-between border-b border-light-outline-variant/70 p-5 pb-4 dark:border-white/10">
          <div>
            {title && (
              <h2 className="font-display text-title-lg font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
                {title}
              </h2>
            )}
            {description && (
              <p className="mt-0.5 font-body text-body-sm leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {description}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="-mr-1 rounded-full p-1.5 text-light-outline transition-colors hover:bg-light-surface-container hover:text-light-primary dark:hover:bg-white/10 dark:hover:text-dark-primary"
            aria-label="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cuerpo */}
        <div className="max-h-[75vh] overflow-y-auto p-5">{children}</div>

        {/* Pie opcional */}
        {footer && (
          <div className="flex items-center justify-end gap-2.5 border-t border-light-outline-variant/70 bg-light-surface-container-low p-4 dark:border-white/10 dark:bg-dark-surface-container">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
