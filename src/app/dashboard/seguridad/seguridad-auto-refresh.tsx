"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Refresca la central de seguridad sin recargar la página para que una
 * alerta SOS recién enviada aparezca mientras el operador tiene el panel abierto.
 */
export function SeguridadAutoRefresh({
  intervalMs = 10000,
}: {
  intervalMs?: number;
}) {
  const router = useRouter();

  useEffect(() => {
    const timer = window.setInterval(() => router.refresh(), intervalMs);
    return () => window.clearInterval(timer);
  }, [router, intervalMs]);

  return null;
}
