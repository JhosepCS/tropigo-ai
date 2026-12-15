import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { WorkerAccessClient } from "./worker-access-client";

export const metadata: Metadata = {
  title: "Portal de trabajadores · TropiGO",
  description:
    "Repartidores y comercios: regístrate, entra a tu panel y toma pedidos desde el celular.",
};

export default function TrabajadoresPage() {
  return (
    <main className="min-h-screen bg-[#FAF7F2] px-4 py-6 text-[#2A1B2C] sm:py-10">
      <div className="mx-auto max-w-3xl space-y-4">
        <Link
          href="/pedir"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg text-[12px] font-semibold text-[#004D2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Volver a la tienda
        </Link>

        <header className="rounded-2xl border border-[#EDE4D7] bg-white p-5 sm:p-7">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF3EC] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#004D2E]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Acceso de trabajadores
          </span>
          <h1 className="mt-3 font-display text-[24px] font-bold leading-tight tracking-tight sm:text-[30px]">
            Tu panel para tomar pedidos
          </h1>
          <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-[#7A6A75] sm:text-[14px]">
            Repartidores y comercios trabajan desde el celular, sin instalar otra
            app: entra con el enlace que TropiGO te envía por WhatsApp.
          </p>
        </header>

        <WorkerAccessClient />

        <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
          <h2 className="text-[14px] font-bold text-[#2A1B2C]">
            ¿Cómo se toman los pedidos?
          </h2>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[#7A6A75]">
            En el panel del comercio aceptas el pedido, lo marcas en cocina y luego
            listo para recojo. En el panel del repartidor ves la carrera asignada,
            confirmas que llegaste al local, recoges el pedido y marcas entregado.
            El cliente sigue el estado en vivo desde su app.
          </p>
        </section>

        <p className="pb-2 text-center text-[11px] text-[#7A6A75]">
          TropiGO · Delivery, viajes y envíos en Ivirgarzama
        </p>
      </div>
    </main>
  );
}
