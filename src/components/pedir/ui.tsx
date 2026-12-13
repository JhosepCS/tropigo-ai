"use client";

import type { ReactNode } from "react";
import { ChevronRight, Minus, Plus } from "lucide-react";

const BORDER = "border-[#EDE4D7]";
const INK = "text-[#2A1B2C]";
const MUTED = "text-[#7A6A75]";

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="font-display text-[19px] font-bold leading-tight text-[#2A1B2C]">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-0.5 text-[12px] leading-snug text-[#7A6A75]">{subtitle}</p>
        )}
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="shrink-0 text-[12.5px] font-bold text-[#004D2E]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function QtyStepper({
  quantity,
  onDecrease,
  onIncrease,
  min = 0,
  size = "sm",
  label = "Cantidad",
}: {
  quantity: number;
  onDecrease: () => void;
  onIncrease: () => void;
  min?: number;
  size?: "sm" | "md";
  label?: string;
}) {
  const button =
    size === "md"
      ? "flex h-10 w-10 items-center justify-center rounded-xl text-[#402B42] disabled:opacity-30"
      : "flex h-8 w-8 items-center justify-center rounded-lg text-[#402B42] disabled:opacity-30";
  const value = size === "md" ? "min-w-6 text-[15px]" : "min-w-5 text-[13px]";

  return (
    <div
      className={`flex items-center gap-0.5 rounded-xl border ${BORDER} bg-white p-0.5 shadow-sm`}
      role="group"
      aria-label={label}
    >
      <button
        type="button"
        onClick={onDecrease}
        disabled={quantity <= min}
        aria-label="Quitar uno"
        className={button}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className={`${value} text-center font-bold text-[#2A1B2C]`}>
        {quantity}
      </span>
      <button
        type="button"
        onClick={onIncrease}
        aria-label="Agregar uno"
        className={button}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

export function ServiceTile({
  icon,
  label,
  hint,
  onClick,
  tone = "plum",
}: {
  icon: ReactNode;
  label: string;
  hint: string;
  onClick: () => void;
  tone?: "green" | "yellow" | "orange" | "plum";
}) {
  const tones: Record<string, string> = {
    green: "bg-[#EAF3EC] text-[#004D2E]",
    yellow: "bg-[#FDF2CC] text-[#7A5200]",
    orange: "bg-[#FBEADF] text-[#C84B09]",
    plum: "bg-[#F2E9F3] text-[#402B42]",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-[104px] flex-col items-start justify-between rounded-2xl border ${BORDER} bg-white p-3 text-left transition-transform active:scale-[0.98]`}
    >
      <span
        className={`flex h-10 w-10 items-center justify-center rounded-xl ${tones[tone]}`}
      >
        {icon}
      </span>
      <span className="mt-2 block">
        <span className={`block text-[14px] font-bold leading-tight ${INK}`}>
          {label}
        </span>
        <span className={`mt-0.5 block text-[11.5px] leading-tight ${MUTED}`}>
          {hint}
        </span>
      </span>
    </button>
  );
}

export function MerchantRow({
  name,
  image,
  meta,
  description,
  rating,
  onClick,
}: {
  name: string;
  image: string;
  meta: string;
  description?: string | null;
  rating?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-2xl border ${BORDER} bg-white p-2.5 text-left transition-transform active:scale-[0.995]`}
    >
      <img
        src={image}
        alt={name}
        loading="lazy"
        className="h-[74px] w-[74px] shrink-0 rounded-xl object-cover"
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className={`truncate text-[15px] font-bold leading-tight ${INK}`}>
            {name}
          </span>
          {typeof rating === "number" && (
            <span className="shrink-0 rounded-md bg-[#FDF2CC] px-1.5 py-0.5 text-[11px] font-bold text-[#7A5200]">
              ★ {rating.toFixed(1)}
            </span>
          )}
        </span>
        <span className={`mt-1 block truncate text-[12px] ${MUTED}`}>{meta}</span>
        {description && (
          <span className={`mt-0.5 block truncate text-[12px] ${MUTED}`}>
            {description}
          </span>
        )}
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-[#B8AAB3]" />
    </button>
  );
}

export function ProductCard({
  name,
  image,
  price,
  merchantName,
  onClick,
}: {
  name: string;
  image: string;
  price: string;
  merchantName: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`overflow-hidden rounded-2xl border ${BORDER} bg-white text-left transition-transform active:scale-[0.99]`}
    >
      <span className="block h-[108px] w-full bg-[#FAF7F2]">
        <img
          src={image}
          alt={name}
          loading="lazy"
          className="h-full w-full object-contain p-2"
        />
      </span>
      <span className="block p-3">
        <span className={`block truncate text-[11px] font-semibold ${MUTED}`}>
          {merchantName}
        </span>
        <span
          className={`mt-0.5 line-clamp-2 block min-h-[36px] text-[13.5px] font-bold leading-snug ${INK}`}
        >
          {name}
        </span>
        <span className="mt-2 flex items-center justify-between">
          <span className="text-[14.5px] font-black text-[#004D2E]">{price}</span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#004D2E] text-white">
            <Plus className="h-4 w-4" />
          </span>
        </span>
      </span>
    </button>
  );
}

export function ProductRow({
  name,
  image,
  price,
  description,
  quantity,
  onOpen,
  onAdd,
  onDecrease,
  onIncrease,
}: {
  name: string;
  image: string;
  price: string;
  description?: string | null;
  quantity: number;
  onOpen: () => void;
  onAdd: () => void;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  return (
    <div
      className={`flex gap-3 rounded-2xl border ${BORDER} bg-white p-3`}
    >
      <button
        type="button"
        onClick={onOpen}
        className="min-w-0 flex-1 text-left"
      >
        <span className={`block text-[14.5px] font-bold leading-snug ${INK}`}>
          {name}
        </span>
        {description && (
          <span className={`mt-0.5 line-clamp-2 block text-[12px] leading-snug ${MUTED}`}>
            {description}
          </span>
        )}
        <span className="mt-1.5 block text-[15px] font-black text-[#004D2E]">
          {price}
        </span>
      </button>

      <div className="relative shrink-0 pb-2">
        <button type="button" onClick={onOpen} aria-label={`Ver ${name}`}>
          <img
            src={image}
            alt={name}
            loading="lazy"
            className="h-[84px] w-[84px] rounded-xl bg-[#FAF7F2] object-contain p-1.5"
          />
        </button>
        <div className="absolute -bottom-0.5 -right-0.5">
          {quantity > 0 ? (
            <QtyStepper
              quantity={quantity}
              onDecrease={onDecrease}
              onIncrease={onIncrease}
              min={0}
            />
          ) : (
            <button
              type="button"
              onClick={onAdd}
              aria-label={`Agregar ${name}`}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#EDE4D7] bg-white text-[#004D2E] shadow-sm"
            >
              <Plus className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyPanel({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className={`rounded-2xl border border-dashed ${BORDER} bg-white px-6 py-10 text-center`}>
      <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#F2E9F3] text-[#402B42]">
        {icon}
      </span>
      <p className={`mt-3 text-[15px] font-bold ${INK}`}>{title}</p>
      <p className={`mt-1 text-[12.5px] leading-snug ${MUTED}`}>{description}</p>
      <button
        type="button"
        onClick={onAction}
        className="mt-4 min-h-11 rounded-xl bg-[#004D2E] px-5 text-[13px] font-bold text-white"
      >
        {actionLabel}
      </button>
    </div>
  );
}
