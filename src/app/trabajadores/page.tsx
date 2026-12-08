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
    <div className="min-h-screen bg-[#FDF6EC] px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-3xl space-y-5">
        <Link
          href="/pedir"
          className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#004D2E]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver a la tienda
        </Link>

        <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#402B42] via-[#573B59] to-[#2A1B2C] p-5 text-white shadow-xl sm:p-7">
          <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#F5C22B]/20 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-12 -left-8 h-32 w-32 rounded-full bg-[#C84B09]/20 blur-2xl" />
          <div className="relative z-10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5C22B] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#1E1620]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Acceso de trabajadores
            </span>
            <h1 className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Tu panel para tomar pedidos
            </h1>
            <p className="mt-1.5 max-w-xl text-[12px] leading-relaxed text-white/75 sm:text-sm">
              Repartidores y comercios trabajan desde el celular, sin instalar otra
              app: entra con el enlace que TropiGO te envía por WhatsApp.
            </p>
          </div>
        </header>

        <WorkerAccessClient />

        <div className="rounded-2xl border border-[#E6D9C8] bg-white/70 p-4 text-[11px] leading-relaxed text-[#786673]">
          <p className="font-black text-[#1E1620]">¿Cómo se toman los pedidos?</p>
          <p className="mt-1">
            En el panel del comercio aceptas el pedido, lo marcas en cocina y luego
            listo para recojo. En el panel del repartidor ves la carrera asignada,
            confirmas que llegaste al local, recoges el pedido y marcas entregado.
            El cliente sigue el estado en vivo desde su app.
          </p>
        </div>

        <p className="pb-2 text-center text-[10px] text-[#786673]">
          TropiGO · Delivery, viajes y envíos en Ivirgarzama 🌴
        </p>
      </div>
    </div>
  );
}
