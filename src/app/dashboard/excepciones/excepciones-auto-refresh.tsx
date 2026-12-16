"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Refresca la cola de excepciones sin recargar la página para que un pedido
 * escalado aparezca mientras el operador tiene el panel abierto.
 */
export function ExcepcionesAutoRefresh({
  intervalMs = 15000,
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
