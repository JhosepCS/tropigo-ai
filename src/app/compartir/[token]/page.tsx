import type { Metadata } from "next";
import Link from "next/link";
import { getSharedTrackingData } from "@/lib/tracking/service";
import { CompartirClient } from "./compartir-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Seguimiento compartido · TropiGO",
  description:
    "Sigue en tiempo real un pedido o viaje de TropiGO compartido por un contacto de confianza.",
  robots: { index: false, follow: false },
};

export default async function CompartirPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const tracking = await getSharedTrackingData(token);

  if (!tracking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAF7F2] px-4 py-10 text-[#2A1B2C]">
        <div className="w-full max-w-md rounded-2xl border border-[#EDE4D7] bg-white p-8 text-center">
          <h1 className="font-display text-xl font-bold">
            Enlace no válido o vencido
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#786673]">
            Pide a la persona que te compartió el enlace que te envíe uno nuevo
            desde la app de TropiGO.
          </p>
          <Link
            href="/pedir"
            className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#004D2E] px-5 text-xs font-bold text-white"
          >
            Ir a TropiGO
          </Link>
        </div>
      </main>
    );
  }

  return <CompartirClient token={token} initialTracking={tracking} />;
}
