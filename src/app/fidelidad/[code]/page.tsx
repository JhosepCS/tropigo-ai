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
      <main className="flex min-h-screen items-center justify-center bg-[#FAF7F2] px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-[#EDE4D7] bg-white p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FDF2CC] text-[#7A5200]">
            <QrCode className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-[22px] font-bold leading-tight text-[#2A1B2C]">
            Tarjeta no encontrada
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#7A6A75]">
            El código <span className="font-mono font-bold text-[#2A1B2C]">{code}</span> no
            corresponde a una tarjeta de fidelidad activa. Pide a TropiGO que
            genere tu QR personal.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex min-h-12 items-center justify-center rounded-xl bg-[#004D2E] px-5 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2"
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
    <main className="min-h-screen bg-[#FAF7F2] px-4 py-6 text-[#2A1B2C] sm:py-10">
      <div className="mx-auto max-w-lg">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F5C22B] text-[12px] font-bold text-[#402B42]">
              TG
            </div>
            <div>
              <p className="font-display text-[15px] font-bold tracking-tight text-[#2A1B2C]">
                TropiGO
              </p>
              <p className="text-[11.5px] text-[#7A6A75]">
                Ivirgarzama · Trópico de Cochabamba
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-[#EDE4D7] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#7A6A75]">
            Tarjeta digital
          </span>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#EDE4D7] bg-white">
          <div className="flex items-start justify-between gap-3 border-b border-[#EDE4D7] bg-[#FAF7F2] px-5 py-4">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A6A75]">
                {card.settings.businessName}
              </p>
              <h1 className="mt-1 font-display text-[22px] font-bold leading-tight tracking-tight text-[#2A1B2C]">
                Tarjeta de Fidelidad
              </h1>
              <p className="mt-1 text-[12.5px] leading-snug text-[#7A6A75]">
                {card.settings.rewardDescription}
              </p>
            </div>
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#FDF2CC] text-[#7A5200]">
              <Gift className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>

          <div className="space-y-5 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  Titular
                </p>
                <p className="mt-0.5 font-display text-[18px] font-bold leading-tight text-[#2A1B2C]">
                  {card.displayName}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF2CC] px-2.5 py-1 text-[11px] font-semibold text-[#7A5200]">
                    <span aria-hidden="true">{card.levelEmoji}</span> Nivel{" "}
                    {card.levelLabel}
                  </span>
                  <span className="font-mono text-[11px] text-[#7A6A75]">
                    {card.code}
                  </span>
                </div>
              </div>
              <img
                src={qrDataUrl}
                alt={`QR de la tarjeta ${card.code}`}
                className="h-24 w-24 shrink-0 rounded-xl border border-[#EDE4D7] bg-white p-1"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  Sellos
                </p>
                <p className="text-[12px] font-bold tabular-nums text-[#004D2E]">
                  {card.stamps} de {card.stampsNeeded}
                </p>
              </div>
              <div
                className="mt-2 grid grid-cols-6 gap-2"
                role="img"
                aria-label={`${card.stamps} de ${card.stampsNeeded} sellos completados`}
              >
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
                            ? "border-[#F5C22B] bg-[#FDF2CC] text-[#7A5200]"
                            : "border-dashed border-[#E8D69A] bg-white text-[#B99A4A]"
                        }`}
                        title={`Ruleta final · servicio ${card.stampsRequired}`}
                      >
                        <Gift className="h-4 w-4" aria-hidden="true" />
                      </div>
                    );
                  }

                  return (
                    <div
                      key={index}
                      className={`relative flex aspect-square items-center justify-center rounded-full border-2 text-[11px] font-bold ${
                        filled
                          ? "border-[#004D2E] bg-[#004D2E] text-white"
                          : "border-dashed border-[#D8CEC4] bg-[#FAF7F2] text-[#7A6A75]"
                      }`}
                      title={
                        isFirstWheel
                          ? `Primera ruleta · servicio ${card.firstPrizeAt}`
                          : undefined
                      }
                    >
                      {filled ? (
                        <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        index + 1
                      )}
                      {isFirstWheel && (
                        <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#E8D69A] bg-[#FDF2CC] text-[#7A5200]">
                          <Gift className="h-2.5 w-2.5" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-[#7A6A75]">
                <span>Ruleta {card.firstPrizeAt}</span>
                <span>Ruleta {card.stampsRequired}</span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#EDE4D7]">
                <div
                  className="h-full rounded-full bg-[#004D2E] transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((card.stamps / Math.max(1, card.stampsNeeded)) * 100)
                    )}%`,
                  }}
                />
              </div>
              {card.doubleStampsActive && (
                <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-[#F3E2A8] bg-[#FDF2CC] px-2.5 py-1.5 text-[11.5px] font-semibold leading-snug text-[#7A5200]">
                  <CalendarClock
                    className="mt-0.5 h-3 w-3 shrink-0"
                    aria-hidden="true"
                  />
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

            <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
              <div className="rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-2 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  Pedidos
                </p>
                <p className="text-[17px] font-bold tabular-nums text-[#2A1B2C]">
                  {card.completedOrders}
                </p>
              </div>
              <div className="rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-2 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  Carreras
                </p>
                <p className="text-[17px] font-bold tabular-nums text-[#2A1B2C]">
                  {card.completedRides}
                </p>
              </div>
              <div className="rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-2 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  Sellos
                </p>
                <p className="text-[17px] font-bold tabular-nums text-[#2A1B2C]">
                  {card.totalEarned}
                </p>
              </div>
              <div className="rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-2 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  Premios
                </p>
                <p className="text-[17px] font-bold tabular-nums text-[#2A1B2C]">
                  {card.rewardsRedeemed}
                </p>
              </div>
            </div>

            {card.recentEvents.length > 0 && (
              <div className="rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  <History className="h-3.5 w-3.5 text-[#004D2E]" aria-hidden="true" />
                  Historial reciente
                </p>
                <div className="mt-2 space-y-1.5">
                  {card.recentEvents.map((event, index) => (
                    <div
                      key={`${event.createdAt}-${index}`}
                      className="flex items-start justify-between gap-2 text-[12px]"
                    >
                      <div className="flex items-start gap-1.5">
                        <TrendingUp
                          className="mt-0.5 h-3 w-3 shrink-0 text-[#004D2E]"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="font-semibold leading-snug text-[#2A1B2C]">
                            {event.description || event.type}
                          </p>
                          <p className="text-[11px] text-[#7A6A75]">
                            {new Date(event.createdAt).toLocaleDateString("es-BO")}
                          </p>
                        </div>
                      </div>
                      {event.stampsDelta !== 0 && (
                        <span
                          className={`shrink-0 text-[12px] font-bold ${
                            event.stampsDelta > 0
                              ? "text-[#004D2E]"
                              : "text-[#C84B09]"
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
              <div className="rounded-xl border border-[#F3E2A8] bg-[#FDF2CC] px-3 py-2.5 text-[12px] leading-snug text-[#7A5200]">
                El programa de fidelidad está temporalmente pausado. Tu tarjeta
                conserva sus sellos.
              </div>
            )}

            <div className="space-y-1.5 border-t border-[#EDE4D7] pt-3 text-[12px] text-[#7A6A75]">
              <p className="flex items-center gap-1.5">
                <Store className="h-3.5 w-3.5 shrink-0 text-[#004D2E]" aria-hidden="true" />
                {card.settings.businessName}
              </p>
              {card.settings.businessAddress && (
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#004D2E]" aria-hidden="true" />
                  {card.settings.businessAddress}
                </p>
              )}
              {card.settings.businessPhone && (
                <p className="flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-[#004D2E]" aria-hidden="true" />
                  {card.settings.businessPhone}
                </p>
              )}
            </div>

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Consultar por WhatsApp
              </a>
            )}
          </div>
        </div>

        <p className="mt-4 text-center text-[11px] text-[#7A6A75]">
          Tarjeta personal e intransferible · TropiGO AI · Ivirgarzama, Bolivia
        </p>
      </div>
    </main>
  );
}
