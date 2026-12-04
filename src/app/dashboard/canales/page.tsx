import { prisma } from "@/lib/prisma";
import { getMaskedWhatsAppStatus } from "@/lib/whatsapp/meta-manager";
import { CanalesClient } from "./canales-client";

export const dynamic = "force-dynamic";

export default async function CanalesPage() {
  const [wpChannel, webChannel, business, wpStatus] = await Promise.all([
    prisma.channel.findUnique({ where: { type: "whatsapp" } }),
    prisma.channel.findUnique({ where: { type: "webchat" } }),
    prisma.businessProfile.findFirst(),
    getMaskedWhatsAppStatus(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#1E1620]">Canales de Comunicación</h2>
        <p className="text-xs text-[#786673] mt-0.5">
          Conexión oficial de WhatsApp Business Cloud API de Meta y personalización de la burbuja web para TropiGO AI.
        </p>
      </div>

      <CanalesClient
        initialWpChannel={wpChannel as any}
        initialWebChannel={webChannel as any}
        initialWhatsAppStatus={wpStatus}
        businessName={business?.name || "TropiGO Ivirgarzama"}
      />
    </div>
  );
}
