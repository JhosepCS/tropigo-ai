import React from "react";

export type BadgeVariant =
  | "emerald"
  | "amber"
  | "blue"
  | "slate"
  | "rose"
  | "purple"
  | "outline";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: "sm" | "md";
  dot?: boolean;
}

export function Badge({
  children,
  variant = "emerald",
  size = "md",
  dot = false,
  className = "",
  ...props
}: BadgeProps) {
  const sizeStyles = {
    sm: "px-2 py-0.5 text-[11px] gap-1 rounded-full font-semibold",
    md: "px-2.5 py-1 text-xs gap-1.5 rounded-full font-bold",
  }[size];

  const variantStyles = {
    emerald: "bg-[#E7F7EE] text-[#004D2E] border border-[#BEE8D0]",
    amber: "bg-[#FFEAD8] text-[#8A3306] border border-[#F7CFAC]",
    blue: "bg-[#E0F2F3] text-[#004D56] border border-[#BCE3E6]",
    slate: "bg-[#F7EBD9] text-[#52434E] border border-[#E6D9C8]",
    rose: "bg-[#FBE4EA] text-[#A91D48] border border-[#F4C3D1]",
    purple: "bg-[#F2E6F3] text-[#573B59] border border-[#E0CBE2]",
    outline: "bg-white text-[#402B42] border border-[#E6D9C8] shadow-subtle",
  }[variant];

  const dotColors = {
    emerald: "bg-[#004D2E]",
    amber: "bg-[#C84B09]",
    blue: "bg-[#004D56]",
    slate: "bg-[#786673]",
    rose: "bg-[#A91D48]",
    purple: "bg-[#573B59]",
    outline: "bg-[#786673]",
  }[variant];

  return (
    <span
      className={`inline-flex items-center tracking-tight transition-colors ${sizeStyles} ${variantStyles} ${className}`}
      {...props}
    >
      {dot && (
        <span className={`h-1.5 w-1.5 shrink-0 animate-pulse rounded-full ${dotColors}`} />
      )}
      {children}
    </span>
  );
}

/**
 * Presets de Estado de Pedidos y Movilidad TropiGO
 */
export function OrderStatusBadge({ status }: { status: string }) {
  switch (status) {
    case "RECIBIDO":
      return (
        <Badge variant="blue" dot>
          1. Recibido
        </Badge>
      );
    case "EN_PREPARACION":
      return (
        <Badge variant="amber" dot>
          2. En Preparación
        </Badge>
      );
    case "LISTO_RECOJO":
      return (
        <Badge variant="purple" dot>
          3. Listo para Recojo
        </Badge>
      );
    case "ASIGNADO":
      return (
        <Badge variant="amber" dot>
          4. Con Repartidor
        </Badge>
      );
    case "EN_CAMINO":
      return (
        <Badge variant="purple" dot>
          5. En Camino
        </Badge>
      );
    case "ENTREGADO":
      return <Badge variant="emerald">✓ Entregado</Badge>;
    case "CANCELADO":
      return <Badge variant="rose">✕ Cancelado</Badge>;
    default:
      return <Badge variant="slate">{status}</Badge>;
  }
}

export function PaymentStatusBadge({ status }: { status: string }) {
  switch (status) {
    case "PAGADO_VERIFICADO":
      return <Badge variant="emerald">✓ Pago Verificado</Badge>;
    case "PENDIENTE":
      return (
        <Badge variant="amber" dot>
          Pago Pendiente
        </Badge>
      );
    case "RECHAZADO":
      return <Badge variant="rose">Pago Rechazado</Badge>;
    default:
      return <Badge variant="slate">{status}</Badge>;
  }
}
