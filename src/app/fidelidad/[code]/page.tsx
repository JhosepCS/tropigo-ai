import type { Metadata } from "next";
import Link from "next/link";
import {
  BadgeCheck,
  CalendarClock,
  Gift,
  History,
  MapPin,
  MessageCircle,
  Phone,
  QrCode,
  Store,
  TrendingUp,
} from "lucide-react";
import {
  buildLoyaltyQrDataUrl,
  getLoyaltyCardByCode,
} from "@/lib/loyalty/service";
import LoyaltyWheel from "./loyalty-wheel";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const card = await getLoyaltyCardByCode(code);
  return {
    title: card
      ? `Tarjeta de fidelidad ${card.code} · TropiGO`
      : "Tarjeta de fidelidad · TropiGO",
    description: card
      ? `${card.displayName} tiene ${card.stamps} de ${card.stampsNeeded} sellos en su tarjeta de fidelidad TropiGO.`
      : "Tarjeta de fidelidad de TropiGO Ivirgarzama.",
  };
}

export default async function PublicLoyaltyCardPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const card = await getLoyaltyCardByCode(code);

  if (!card) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#402B42] via-[#352235] to-[#2A1A2C] px-4 py-10">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <QrCode className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold text-[#1E1620]">
            Tarjeta no encontrada
          </h1>
          <p className="mt-1 text-sm text-[#52434E]">
            El código <span className="font-mono font-bold">{code}</span> no
            corresponde a una tarjeta de fidelidad activa. Pide a TropiGO que
            genere tu QR personal.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex rounded-xl bg-[#004D2E] px-4 py-2 text-xs font-bold text-white hover:bg-[#003824]"
          >
            Volver a TropiGO
          </Link>
        </div>
      </main>
    );
  }

  const qrDataUrl = await buildLoyaltyQrDataUrl(card.code);
  const whatsappPhone = card.settings.businessPhone.replace(/\D/g, "");
  const whatsappUrl = whatsappPhone
    ? `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(
        `Hola TropiGO, quiero consultar mi tarjeta de fidelidad ${card.code}.`
      )}`
    : null;

  return (
    <main className="min-h-screen bg-gradient-to-br from-[#402B42] via-[#352235] to-[#2A1A2C] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-lg">
        <div className="mb-4 flex items-center justify-between text-[#F2E6F3]">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-sm font-black backdrop-blur">
              TG
            </div>
            <div>
              <p className="text-sm font-black tracking-tight">TropiGO</p>
              <p className="text-[10px] text-[#DEC4E0]">
                Ivirgarzama · Trópico de Cochabamba
              </p>
            </div>
          </div>
          <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-[#F2E6F3]">
            Tarjeta digital
          </span>
        </div>

        <div className="overflow-hidden rounded-3xl bg-white shadow-2xl">
          <div className="relative bg-gradient-to-r from-[#402B42] via-[#573B59] to-[#A91D48] px-5 py-5 text-white">
            <div className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/10" />
            <div className="absolute -bottom-12 right-10 h-28 w-28 rounded-full bg-white/5" />
            <div className="relative flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DEC4E0]">
                  {card.settings.businessName}
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold tracking-tight">
                  Tarjeta de Fidelidad
                </h1>
                <p className="mt-1 text-xs text-[#F2E6F3]">
                  {card.settings.rewardDescription}
                </p>
              </div>
              <div className="rounded-2xl bg-white/15 p-2.5 backdrop-blur">
                <Gift className="h-7 w-7" />
              </div>
            </div>
          </div>

          <div className="space-y-5 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#786673]">
                  Titular
                </p>
                <p className="font-display text-lg font-bold text-[#1E1620]">
                  {card.displayName}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-black text-amber-800">
                    {card.levelEmoji} Nivel {card.levelLabel}
                  </span>
                  <span className="font-mono text-[10px] text-[#786673]">
                    {card.code}
                  </span>
                </div>
              </div>
              <img
                src={qrDataUrl}
                alt={`QR de la tarjeta ${card.code}`}
                className="h-24 w-24 rounded-xl border border-[#E6D9C8] bg-white p-1 shadow-2xs"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#786673]">
                  Sellos
                </p>
                <p className="text-[10px] font-bold text-emerald-700">
                  {card.stamps} de {card.stampsNeeded}
                </p>
              </div>
              <div className="mt-2 grid grid-cols-6 gap-2">
                {Array.from({ length: card.stampsNeeded }).map((_, index) => {
                  const filled = index < card.stamps;
                  const isFirstWheel = index === card.firstStampsNeeded - 1;
                  const isFullWheel = index === card.stampsNeeded - 1;

                  if (isFullWheel) {
                    return (
                      <div
                        key={index}
                        className={`relative flex aspect-square items-center justify-center rounded-full border-2 ${
                          filled
                            ? "border-amber-400 bg-amber-100 text-amber-700"
                            : "border-dashed border-amber-300 bg-amber-50/60 text-amber-400"
                        }`}
                        title={`Ruleta final · servicio ${card.stampsRequired}`}
                      >
                        <Gift className="h-4 w-4" />
                      </div>
                    );
                  }

                  return (
                    <div
                      key={index}
                      className={`relative flex aspect-square items-center justify-center rounded-full border-2 text-[10px] font-black ${
                        filled
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-dashed border-[#E6D9C8] bg-[#FDF6EC] text-[#786673]"
                      }`}
                      title={
                        isFirstWheel
                          ? `Primera ruleta · servicio ${card.firstPrizeAt}`
                          : undefined
                      }
                    >
                      {filled ? (
                        <BadgeCheck className="h-4 w-4" />
                      ) : (
                        index + 1
                      )}
                      {isFirstWheel && (
                        <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border border-amber-300 bg-amber-100 text-amber-700 shadow-sm">
                          <Gift className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex items-center justify-between text-[9px] font-bold text-[#786673]">
                <span>🎁 Ruleta {card.firstPrizeAt}</span>
                <span>🏆 Ruleta {card.stampsRequired}</span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E6D9C8]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#004D2E] to-[#9ED2B5] transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((card.stamps / Math.max(1, card.stampsNeeded)) * 100)
                    )}%`,
                  }}
                />
              </div>
              {card.doubleStampsActive && (
                <p className="mt-2 flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800">
                  <CalendarClock className="h-3 w-3" />
                  Promoción activa: cada servicio suma 2 sellos
                  {card.doubleStampsUntil
                    ? ` hasta el ${new Date(card.doubleStampsUntil).toLocaleDateString(
                        "es-BO"
                      )}`
                    : ""}
                  .
                </p>
              )}
            </div>

            <LoyaltyWheel
              code={card.code}
              stamps={card.stamps}
              firstPrizeAt={card.firstPrizeAt}
              firstStampsNeeded={card.firstStampsNeeded}
              fullPrizeAt={card.stampsRequired}
              fullStampsNeeded={card.stampsNeeded}
              firstCanSpin={card.firstRewardAvailable}
              fullCanSpin={card.canSpin && card.firstWheelClaimed}
              firstWheelClaimed={card.firstWheelClaimed}
              firstMissing={card.missingForFirstReward}
              fullMissing={card.missingForReward}
              firstPrizes={card.firstPrizes}
              fullPrizes={card.fullPrizes}
              initialClaims={card.prizeClaims}
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="rounded-xl border border-[#E6D9C8] bg-[#FDF6EC] px-2 py-2">
                <p className="text-[9px] font-bold uppercase text-[#786673]">
                  Pedidos entregados
                </p>
                <p className="text-base font-black text-[#1E1620]">
                  {card.completedOrders}
                </p>
              </div>
              <div className="rounded-xl border border-[#E6D9C8] bg-[#FDF6EC] px-2 py-2">
                <p className="text-[9px] font-bold uppercase text-[#786673]">
                  Carreras
                </p>
                <p className="text-base font-black text-[#1E1620]">
                  {card.completedRides}
                </p>
              </div>
              <div className="rounded-xl border border-[#E6D9C8] bg-[#FDF6EC] px-2 py-2">
                <p className="text-[9px] font-bold uppercase text-[#786673]">
                  Sellos
                </p>
                <p className="text-base font-black text-[#1E1620]">
                  {card.totalEarned}
                </p>
              </div>
              <div className="rounded-xl border border-[#E6D9C8] bg-[#FDF6EC] px-2 py-2">
                <p className="text-[9px] font-bold uppercase text-[#786673]">
                  Premios
                </p>
                <p className="text-base font-black text-[#1E1620]">
                  {card.rewardsRedeemed}
                </p>
              </div>
            </div>

            {card.recentEvents.length > 0 && (
              <div className="rounded-2xl border border-[#E6D9C8] bg-[#FDF6EC]/80 p-3">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#786673]">
                  <History className="h-3 w-3 text-emerald-600" />
                  Historial reciente
                </p>
                <div className="mt-2 space-y-1.5">
                  {card.recentEvents.map((event, index) => (
                    <div
                      key={`${event.createdAt}-${index}`}
                      className="flex items-start justify-between gap-2 text-[10px]"
                    >
                      <div className="flex items-start gap-1.5">
                        <TrendingUp className="mt-0.5 h-3 w-3 shrink-0 text-[#F2E6F3]0" />
                        <div>
                          <p className="font-semibold text-[#52434E]">
                            {event.description || event.type}
                          </p>
                          <p className="text-[9px] text-[#786673]">
                            {new Date(event.createdAt).toLocaleDateString("es-BO")}
                          </p>
                        </div>
                      </div>
                      {event.stampsDelta !== 0 && (
                        <span
                          className={`shrink-0 font-black ${
                            event.stampsDelta > 0
                              ? "text-emerald-600"
                              : "text-amber-600"
                          }`}
                        >
                          {event.stampsDelta > 0 ? "+" : ""}
                          {event.stampsDelta}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!card.settings.enabled && (
              <div className="rounded-xl border border-[#E6D9C8] bg-[#FDF6EC] px-3 py-2 text-[10px] text-[#52434E]">
                El programa de fidelidad está temporalmente pausado. Tu tarjeta
                conserva sus sellos.
              </div>
            )}

            <div className="space-y-1.5 border-t border-[#E6D9C8] pt-3 text-[10px] text-[#52434E]">
              <p className="flex items-center gap-1.5">
                <Store className="h-3 w-3 text-emerald-600" />
                {card.settings.businessName}
              </p>
              {card.settings.businessAddress && (
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3 w-3 text-emerald-600" />
                  {card.settings.businessAddress}
                </p>
              )}
              {card.settings.businessPhone && (
                <p className="flex items-center gap-1.5">
                  <Phone className="h-3 w-3 text-emerald-600" />
                  {card.settings.businessPhone}
                </p>
              )}
            </div>

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#003824]"
              >
                <MessageCircle className="h-4 w-4" />
                Consultar por WhatsApp
              </a>
            )}
          </div>
        </div>

        <p className="mt-4 text-center text-[10px] text-[#DEC4E0]/70">
          Tarjeta personal e intransferible · TropiGO AI · Ivirgarzama, Bolivia
        </p>
      </div>
    </main>
  );
}
