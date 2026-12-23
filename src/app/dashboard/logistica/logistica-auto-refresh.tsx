"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Refresca la foto de demanda y las próximas programaciones cada minuto. */
export function LogisticaAutoRefresh({
  intervalMs = 60000,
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
