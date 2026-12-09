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
    <main className="min-h-screen bg-[#FBF7F1] text-[#1E1620]">
      <header className="border-b border-[#E6D9C8] bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4">
          <Link
            href="/trabajadores"
            className="inline-flex items-center gap-2 text-xs font-bold text-[#52434E] transition hover:text-[#402B42]"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#402B42] px-3 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-[#F2E6F3]">
            <Store className="h-3.5 w-3.5" />
            Comercios
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
        <div className="mb-6 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E0CBE2] bg-white px-3 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-[#573B59]">
            Registro de comercio
          </span>
          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">
            Vende más en {city?.name || "Ivirgarzama"}
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[#52434E]">
            Restaurantes, tiendas, farmacias y mercados. Cuéntanos tus datos y
            TropiGO revisa tu comercio para activar tu panel de pedidos.
          </p>
        </div>

        <RegistroComercioClient />
      </div>
    </main>
  );
}
