import type { Metadata } from "next";
import Link from "next/link";
import { Gift } from "lucide-react";
import { getGiftView } from "@/lib/orders/gift-links";
import { RegaloClient } from "./regalo-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tienes un regalo · TropiGO",
  description:
    "Confirma o rechaza un regalo enviado por TropiGO Ivirgarzama.",
  robots: { index: false, follow: false },
};

export default async function RegaloPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const gift = await getGiftView(token);

  if (!gift) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAF7F2] px-4 py-10 text-[#2A1B2C]">
        <div className="w-full max-w-md rounded-2xl border border-[#EDE4D7] bg-white p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F4ECF5] text-[#402B42]">
            <Gift className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold">
            Este regalo no está disponible
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#786673]">
            El enlace no es válido o el pedido ya no existe. Pide a quien te lo
            envió que te comparta un enlace nuevo.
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

  return <RegaloClient token={token} initialGift={gift} />;
}
