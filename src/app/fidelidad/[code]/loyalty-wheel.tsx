"use client";

import { useMemo, useState } from "react";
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
  canSpin: boolean;
  stamps: number;
  stampsNeeded: number;
  missingForReward: number;
  prizes: PrizeOption[];
  initialClaims: ClaimView[];
};

const SEGMENT_DEGREES = 360;

export default function LoyaltyWheel({
  code,
  canSpin,
  stamps,
  stampsNeeded,
  missingForReward,
  prizes,
  initialClaims,
}: Props) {
  const [claims, setClaims] = useState<ClaimView[]>(initialClaims);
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
        body: JSON.stringify({ code }),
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
        setClaims((current) => [...current, claim]);
        setSpinning(false);
      }, 4200);
    } catch {
      setError("No pudimos conectar con la ruleta. Revisa tu internet e intenta de nuevo.");
      setSpinning(false);
    }
  }

  const canShowWheel = canSpin && (!hasSpun || spinning);
  const pendingClaims = claims;

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-3xl border border-amber-200/70 bg-gradient-to-br from-amber-50 via-white to-emerald-50 p-4 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-amber-700">
              <Trophy className="h-3.5 w-3.5" />
              Ruleta de premios
            </p>
            <h2 className="mt-1 text-lg font-black tracking-tight text-slate-900">
              {canShowWheel ? "¡Gira y gana!" : "Tus premios"}
            </h2>
          </div>
          <div className="rounded-2xl bg-white p-2 shadow-sm">
            <Gift className="h-6 w-6 text-amber-500" />
          </div>
        </div>

        {canShowWheel ? (
          <div className="mt-4 flex flex-col items-center">
            <div className="relative h-64 w-64">
              <div className="absolute -top-2 left-1/2 z-20 -translate-x-1/2">
                <div className="h-0 w-0 border-x-[11px] border-t-[20px] border-x-transparent border-t-rose-600 drop-shadow" />
              </div>
              <div
                className="absolute inset-0 rounded-full border-[6px] border-white shadow-[0_18px_45px_rgba(6,78,59,0.25)] transition-transform duration-[4000ms] ease-[cubic-bezier(0.15,0.9,0.2,1)]"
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
                        transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-92px) rotate(${-angle}deg)`,
                      }}
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-lg shadow-md">
                        {prize.emoji}
                      </span>
                    </div>
                  );
                })}
                <div className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-4 border-white bg-emerald-950 text-[10px] font-black uppercase tracking-wider text-white shadow-lg">
                  TropiGO
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSpin}
              disabled={spinning}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-3 text-sm font-black text-white shadow-lg shadow-emerald-600/25 transition hover:from-emerald-700 hover:to-teal-700 disabled:cursor-wait disabled:opacity-80"
            >
              {spinning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Girando la ruleta...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Girar la ruleta
                </>
              )}
            </button>
            <p className="mt-2 text-center text-[10px] text-slate-500">
              Un giro por tarjeta completa. Tu premio queda guardado en esta
              página.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {result && (
              <div className="rounded-2xl border-2 border-amber-300 bg-white p-4 text-center shadow-md">
                <p className="text-4xl">{result.emoji}</p>
                <p className="mt-1 text-[10px] font-black uppercase tracking-[0.18em] text-amber-600">
                  ¡Ganaste!
                </p>
                <p className="mt-1 text-base font-black text-slate-900">
                  {result.title}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {result.description}
                </p>
                <div className="mt-3 rounded-xl border border-dashed border-amber-300 bg-amber-50 px-3 py-2">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-amber-700">
                    Código del premio
                  </p>
                  <p className="font-mono text-sm font-black tracking-wider text-amber-900">
                    {result.claimCode}
                  </p>
                </div>
              </div>
            )}

            {!result && pendingClaims.length === 0 && (
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/80 px-4 py-4 text-center">
                <p className="text-sm font-black text-emerald-900">
                  {hasSpun ? "¡Premio guardado!" : `Te faltan ${missingForReward} sello(s)`}
                </p>
                <p className="mt-1 text-[11px] text-emerald-700">
                  {hasSpun
                    ? "Revisa tus premios pendientes aquí abajo."
                    : "Cuando completes tu tarjeta podrás girar la ruleta y ganar un premio."}
                </p>
                {!hasSpun && (
                  <div className="mt-3 flex items-center justify-center gap-1.5">
                    {Array.from({ length: stampsNeeded }).map((_, index) => (
                      <span
                        key={index}
                        className={`flex h-6 w-6 items-center justify-center rounded-full border text-[9px] font-black ${
                          index < stamps
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-dashed border-emerald-300 bg-white text-emerald-300"
                        }`}
                      >
                        {index < stamps ? (
                          <BadgeCheck className="h-3 w-3" />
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

        {error && (
          <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
            {error}
          </p>
        )}
      </div>

      {pendingClaims.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">
            <Ticket className="h-3.5 w-3.5 text-emerald-600" />
            Premios pendientes
          </p>
          <div className="mt-3 space-y-2">
            {pendingClaims.map((claim) => (
              <div
                key={claim.id}
                className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-xl shadow-sm">
                  {claim.emoji}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-black text-slate-800">{claim.title}</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    {claim.description}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 font-mono text-[9px] font-black text-emerald-800">
                      {claim.claimCode}
                    </span>
                    <span className="flex items-center gap-1 text-[9px] text-slate-400">
                      <CalendarClock className="h-2.5 w-2.5" />
                      Vence {new Date(claim.expiresAt).toLocaleDateString("es-BO")}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-slate-500">
            Los premios de pedido se aplican automáticamente en tu próximo
            pedido compatible. Los de carrera, en tu próxima mototaxi. También
            puedes mostrar el código en caja.
          </p>
        </div>
      )}
    </div>
  );
}
