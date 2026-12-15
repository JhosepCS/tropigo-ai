import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { RegistroComercioClient } from "./registro-comercio-client";
import { ArrowLeft, Store } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Registro de comercios · TropiGO",
  description:
    "Suma tu restaurante, tienda o farmacia a TropiGO en Ivirgarzama. Carga tus datos y recibe pedidos por WhatsApp.",
};

export default async function RegistroComercioPage() {
  const city = await prisma.city.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
    select: { name: true },
  });

  return (
    <main className="min-h-screen bg-[#FAF7F2] text-[#2A1B2C]">
      <header className="border-b border-[#EDE4D7] bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <Link
            href="/trabajadores"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-[13px] font-bold text-[#2A1B2C] transition-colors hover:text-[#402B42] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDF2CC] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A5200]">
            <Store className="h-3.5 w-3.5" aria-hidden="true" />
            Comercios
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
        <div className="mb-6 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EDE4D7] bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A6A75]">
            Registro de comercio
          </span>
          <h1 className="mt-3 font-display text-[28px] font-bold leading-tight tracking-tight sm:text-[34px]">
            Vende más en {city?.name || "Ivirgarzama"}
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-[13.5px] leading-relaxed text-[#7A6A75]">
            Restaurantes, tiendas, farmacias y mercados. Cuéntanos tus datos y
            TropiGO revisa tu comercio para activar tu panel de pedidos.
          </p>
        </div>

        <RegistroComercioClient />
      </div>
    </main>
  );
}
