import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getCustomerSafetyContext } from "@/lib/safety/alerts";
import { MAX_TRUSTED_CONTACTS } from "@/lib/safety/contacts";
import { SeguridadAppClient } from "./seguridad-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Seguridad y contactos · TropiGO",
  description:
    "Botón SOS, servicios activos y contactos de confianza para viajar y pedir con más seguridad en TropiGO.",
};

export default async function SeguridadPage() {
  const session = await getSession();
  const isCustomer = session?.role === "CUSTOMER" && Boolean(session.customerId);

  if (!isCustomer || !session?.customerId) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAF7F2] px-4 py-10 text-[#2A1B2C]">
        <div className="w-full max-w-md rounded-2xl border border-[#EDE4D7] bg-white p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF3EC] text-[#004D2E]">
            <ShieldCheck className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold">
            Seguridad TropiGO
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#786673]">
            Inicia sesión con tu cuenta de cliente para ver tus servicios
            activos, usar el botón SOS y guardar hasta {MAX_TRUSTED_CONTACTS}{" "}
            contactos de confianza.
          </p>
          <Link
            href="/login?from=/seguridad"
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#004D2E] px-5 text-sm font-bold text-white"
          >
            Iniciar sesión
          </Link>
          <Link
            href="/pedir"
            className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#E6D9C8] bg-white px-5 text-xs font-bold text-[#402B42]"
          >
            Volver a TropiGO
          </Link>
        </div>
      </main>
    );
  }

  const context = await getCustomerSafetyContext(session.customerId);

  return (
    <SeguridadAppClient
      initialContext={context}
      maxContacts={MAX_TRUSTED_CONTACTS}
      customerName={session.name || ""}
    />
  );
}
