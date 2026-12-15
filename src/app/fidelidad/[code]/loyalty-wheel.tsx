"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  CalendarClock,
  Gift,
  Loader2,
  Sparkles,
  Ticket,
  Trophy,
} from "lucide-react";

type PrizeOption = {
  id: string;
  title: string;
  description: string;
  emoji: string;
  color: string;
};

type ClaimView = {
  id: string;
  prizeId: string;
  title: string;
  description: string;
  emoji: string;
  color: string;
  claimCode: string;
  kind: string;
  value: number;
  expiresAt: string;
  isOrder: boolean;
  isRide: boolean;
};

type Props = {
  code: string;
  stamps: number;
  firstPrizeAt: number;
  firstStampsNeeded: number;
  fullPrizeAt: number;
  fullStampsNeeded: number;
  firstCanSpin: boolean;
  fullCanSpin: boolean;
  firstWheelClaimed: boolean;
  firstMissing: number;
  fullMissing: number;
  firstPrizes: PrizeOption[];
  fullPrizes: PrizeOption[];
  initialClaims: ClaimView[];
};

type WheelTier = "FIRST" | "FULL";

const SEGMENT_DEGREES = 360;

function WheelPanel({
  code,
  tier,
  title,
  subtitle,
  thresholdLabel,
  canSpin,
  claimed,
  lockedByFirst,
  missing,
  stamps,
  stampsNeeded,
  prizes,
  onClaim,
}: {
  code: string;
  tier: WheelTier;
  title: string;
  subtitle: string;
  thresholdLabel: string;
  canSpin: boolean;
  claimed?: boolean;
  lockedByFirst?: boolean;
  missing: number;
  stamps: number;
  stampsNeeded: number;
  prizes: PrizeOption[];
  onClaim: (claim: ClaimView) => void;
}) {
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState<ClaimView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasSpun, setHasSpun] = useState(false);

  const segment = SEGMENT_DEGREES / Math.max(1, prizes.length);
  const gradient = useMemo(() => {
    if (prizes.length === 0) return "#059669";
    return `conic-gradient(${prizes
      .map((prize, index) => {
        const start = index * segment;
        const end = start + segment;
        return `${prize.color} ${start}deg ${end}deg`;
      })
      .join(", ")})`;
  }, [prizes, segment]);

  async function handleSpin() {
    if (!canSpin || spinning || hasSpun) return;
    setSpinning(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/public/loyalty/spin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, tier }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.claim) {
        setError(data?.error || "No se pudo girar la ruleta. Intenta de nuevo.");
        setSpinning(false);
        return;
      }

      const claim = data.claim as ClaimView;
      const index = Math.max(
        0,
        prizes.findIndex((prize) => prize.id === claim.prizeId)
      );
      const target =
        360 * 6 + (SEGMENT_DEGREES - (index * segment + segment / 2));
      setRotation((current) => current + target);
      setHasSpun(true);

      window.setTimeout(() => {
        setResult(claim);
        onClaim(claim);
        setSpinning(false);
      }, 4200);
    } catch {
      setError(
        "No pudimos conectar con la ruleta. Revisa tu internet e intenta de nuevo."
      );
      setSpinning(false);
    }
  }

  const showWheel = canSpin && (!hasSpun || spinning);
  const isFirst = tier === "FIRST";

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-[#EDE4D7] p-4 ${
        isFirst ? "bg-[#FDF2CC]/40" : "bg-[#EAF3EC]/50"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p
            className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] ${
              isFirst ? "text-[#7A5200]" : "text-[#004D2E]"
            }`}
          >
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
            Ruleta {isFirst ? firstWheelLabel(thresholdLabel) : "final"}
          </p>
          <h2 className="mt-1 font-display text-[18px] font-bold tracking-tight text-[#2A1B2C]">
            {title}
          </h2>
          <p className="mt-0.5 text-[12px] text-[#7A6A75]">{subtitle}</p>
        </div>
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white">
          <Gift
            className={`h-5 w-5 ${isFirst ? "text-[#7A5200]" : "text-[#004D2E]"}`}
            aria-hidden="true"
          />
        </div>
      </div>

      {showWheel ? (
        <div className="mt-4 flex flex-col items-center">
          <div className={isFirst ? "relative h-52 w-52" : "relative h-64 w-64"}>
            <div className="absolute -top-2 left-1/2 z-20 -translate-x-1/2" aria-hidden="true">
              <div className="h-0 w-0 border-x-[10px] border-t-[18px] border-x-transparent border-t-[#C84B09]" />
            </div>
            <div
              className="absolute inset-0 rounded-full border-[6px] border-white transition-transform duration-[4000ms] ease-[cubic-bezier(0.15,0.9,0.2,1)]"
              style={{
                background: gradient,
                transform: `rotate(${rotation}deg)`,
              }}
            >
              {prizes.map((prize, index) => {
                const angle = index * segment + segment / 2;
                return (
                  <div
                    key={prize.id}
                    className="absolute left-1/2 top-1/2"
                    style={{
                      transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-${
                        isFirst ? 74 : 92
                      }px) rotate(${-angle}deg)`,
                    }}
                  >
                    <span
                      title={prize.title}
                      className={`flex items-center justify-center rounded-full bg-white ${
                        isFirst ? "h-8 w-8 text-base" : "h-9 w-9 text-lg"
                      }`}
                    >
                      {prize.emoji}
                    </span>
                  </div>
                );
              })}
              <div
                className={`absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-4 border-white bg-[#402B42] text-[11px] font-bold uppercase tracking-wide text-white ${
                  isFirst ? "h-14 w-14" : "h-16 w-16"
                }`}
              >
                TropiGO
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSpin}
            disabled={spinning}
            className={`mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-[13px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70 ${
              isFirst
                ? "bg-[#F5C22B] text-[#402B42] hover:bg-[#F0B914]"
                : "bg-[#004D2E] text-white hover:bg-[#003B23]"
            }`}
          >
            {spinning ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Girando la ruleta...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Girar ruleta {isFirst ? firstWheelLabel(thresholdLabel) : "final"}
              </>
            )}
          </button>
          <p className="mt-2 text-center text-[12px] leading-snug text-[#7A6A75]">
            {isFirst
              ? "Un giro por tarjeta. No reinicia tus sellos: sigues avanzando a la ruleta final."
              : "Un giro por tarjeta completa. Al girar, la tarjeta vuelve a cero."}
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {result && (
            <div
              role="status"
              className="rounded-xl border border-[#F3E2A8] bg-white p-4 text-center"
            >
              <p className="text-4xl" aria-hidden="true">
                {result.emoji}
              </p>
              <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A5200]">
                ¡Ganaste!
              </p>
              <p className="mt-1 font-display text-[17px] font-bold text-[#2A1B2C]">
                {result.title}
              </p>
              <p className="mt-1 text-[12.5px] text-[#7A6A75]">
                {result.description}
              </p>
              <div className="mt-3 rounded-xl border border-dashed border-[#E8D69A] bg-[#FDF2CC] px-3 py-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A5200]">
                  Código del premio
                </p>
                <p className="font-mono text-[15px] font-bold tracking-wider text-[#402B42]">
                  {result.claimCode}
                </p>
              </div>
            </div>
          )}

          {!result && claimed && (
            <div className="rounded-xl border border-[#CBE3D4] bg-[#EAF3EC] px-4 py-3 text-center">
              <p className="text-[14px] font-bold text-[#004D2E]">
                Ya giraste esta ruleta
              </p>
              <p className="mt-1 text-[12px] leading-snug text-[#3B5B4B]">
                Tu premio quedó guardado. Sigue sumando sellos para la ruleta
                final.
              </p>
            </div>
          )}

          {!result && lockedByFirst && (
            <div className="rounded-xl border border-[#F3E2A8] bg-[#FDF2CC] px-4 py-4 text-center">
              <p className="text-[14px] font-bold text-[#7A5200]">
                Primero gira tu primera ruleta
              </p>
              <p className="mt-1 text-[12px] leading-snug text-[#7A5200]">
                Tu tarjeta ya está completa. Gira la primera ruleta de arriba
                para no perder ese premio; después se activa la ruleta final.
              </p>
            </div>
          )}

          {!result && !claimed && !lockedByFirst && (
            <div className="rounded-xl border border-[#CBE3D4] bg-[#EAF3EC] px-4 py-4 text-center">
              <p className="text-[14px] font-bold text-[#004D2E]">
                {hasSpun ? "¡Premio guardado!" : `Te faltan ${missing} sello(s)`}
              </p>
              <p className="mt-1 text-[12px] leading-snug text-[#3B5B4B]">
                {hasSpun
                  ? "Revisa tus premios pendientes aquí abajo."
                  : `Cuando llegues al servicio ${thresholdLabel}, esta ruleta se activa.`}
              </p>
              {!hasSpun && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                  {Array.from({ length: stampsNeeded }).map((_, index) => (
                    <span
                      key={index}
                      className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-bold ${
                        index < stamps
                          ? "border-[#004D2E] bg-[#004D2E] text-white"
                          : "border-dashed border-[#D8CEC4] bg-white text-[#7A6A75]"
                      }`}
                    >
                      {index < stamps ? (
                        <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        index + 1
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="mt-4 border-t border-[#EDE4D7] pt-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A6A75]">
          Premios de esta ruleta
        </p>
        <ul className="mt-2 grid gap-1.5">
          {prizes.map((prize) => (
            <li
              key={prize.id}
              className="flex items-start gap-2 rounded-xl border border-[#EDE4D7] bg-white px-2.5 py-2"
            >
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm"
                style={{ backgroundColor: `${prize.color}1A` }}
                aria-hidden="true"
              >
                {prize.emoji}
              </span>
              <div className="min-w-0">
                <p className="text-[12.5px] font-bold leading-tight text-[#2A1B2C]">
                  {prize.title}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#7A6A75]">
                  {prize.description}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-[#F3C9BF] bg-[#FDF0EC] px-3 py-2 text-[12px] font-semibold text-[#A22A1A]"
        >
          {error}
        </p>
      )}
    </div>
  );
}

function firstWheelLabel(thresholdLabel: string): string {
  return thresholdLabel;
}

export default function LoyaltyWheel({
  code,
  stamps,
  firstPrizeAt,
  firstStampsNeeded,
  fullPrizeAt,
  fullStampsNeeded,
  firstCanSpin,
  fullCanSpin,
  firstWheelClaimed,
  firstMissing,
  fullMissing,
  firstPrizes,
  fullPrizes,
  initialClaims,
}: Props) {
  const router = useRouter();
  const [claims, setClaims] = useState<ClaimView[]>(initialClaims);
  const [firstClaimedNow, setFirstClaimedNow] =
    useState<boolean>(firstWheelClaimed);

  function addClaim(claim: ClaimView) {
    setClaims((current) =>
      current.some((item) => item.id === claim.id) ? current : [...current, claim]
    );
  }

  const fullUnlocked = firstClaimedNow && stamps >= fullStampsNeeded;

  return (
    <div className="space-y-4">
      <WheelPanel
        code={code}
        tier="FIRST"
        title="Tu primera ruleta"
        subtitle={`Se activa en el servicio ${firstPrizeAt} · no reinicia tus sellos`}
        thresholdLabel={String(firstPrizeAt)}
        canSpin={firstCanSpin}
        claimed={firstClaimedNow}
        missing={firstMissing}
        stamps={stamps}
        stampsNeeded={firstStampsNeeded}
        prizes={firstPrizes}
        onClaim={(claim) => {
          setFirstClaimedNow(true);
          addClaim(claim);
        }}
      />

      <WheelPanel
        code={code}
        tier="FULL"
        title="La ruleta final"
        subtitle={`Se activa en el servicio ${fullPrizeAt} · reinicia la tarjeta`}
        thresholdLabel={String(fullPrizeAt)}
        canSpin={fullCanSpin || fullUnlocked}
        lockedByFirst={!firstClaimedNow && stamps >= fullStampsNeeded}
        missing={fullMissing}
        stamps={stamps}
        stampsNeeded={fullStampsNeeded}
        prizes={fullPrizes}
        onClaim={(claim) => {
          addClaim(claim);
          // La ruleta final reinicia la tarjeta: refrescamos el grid de sellos.
          router.refresh();
        }}
      />

      {claims.length > 0 && (
        <div className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A6A75]">
            <Ticket className="h-3.5 w-3.5 text-[#004D2E]" aria-hidden="true" />
            Premios pendientes
          </p>
          <div className="mt-3 space-y-2">
            {claims.map((claim) => (
              <div
                key={claim.id}
                className="flex items-start gap-3 rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] p-3"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-xl">
                  {claim.emoji}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-bold text-[#2A1B2C]">{claim.title}</p>
                  <p className="mt-0.5 text-[12px] leading-snug text-[#7A6A75]">
                    {claim.description}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#EAF3EC] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#004D2E]">
                      {claim.claimCode}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-[#7A6A75]">
                      <CalendarClock className="h-3 w-3" aria-hidden="true" />
                      Vence {new Date(claim.expiresAt).toLocaleDateString("es-BO")}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11.5px] leading-relaxed text-[#7A6A75]">
            Los premios de pedido se aplican automáticamente en tu próximo
            pedido compatible. Los de carrera, en tu próxima mototaxi. También
            puedes mostrar el código en caja.
          </p>
        </div>
      )}
    </div>
  );
}
