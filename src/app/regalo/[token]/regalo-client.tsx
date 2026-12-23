"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  Gift,
  Loader2,
  MessageCircleHeart,
  Store,
  XCircle,
} from "lucide-react";
import type { GiftRecipientView } from "@/lib/orders/gift-links";

export function RegaloClient({
  token,
  initialGift,
}: {
  token: string;
  initialGift: GiftRecipientView;
}) {
  const [gift, setGift] = useState<GiftRecipientView>(initialGift);
  const [busy, setBusy] = useState<"confirm" | "decline" | null>(null);
  const [showDecline, setShowDecline] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const alreadyConfirmed = Boolean(gift.confirmedAt);
  const alreadyDeclined = Boolean(gift.declinedAt);
  const cancelled = gift.status === "CANCELADO";
  const canRespond = !alreadyConfirmed && !alreadyDeclined && !cancelled;

  const respond = async (action: "confirm" | "decline") => {
    setError(null);
    setBusy(action);
    try {
      const res = await fetch(`/api/public/regalo/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(action === "decline" ? { reason: reason.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.gift) {
        throw new Error(data?.error || "No se pudo registrar tu respuesta.");
      }
      setGift(data.gift as GiftRecipientView);
      setShowDecline(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo registrar tu respuesta."
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="min-h-screen bg-[#FAF7F2] px-4 py-8 text-[#2A1B2C]">
      <div className="mx-auto max-w-md space-y-4">
        <div className="flex items-center justify-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5C22B] text-[13px] font-bold text-[#402B42]">
            TG
          </span>
          <span className="font-display text-base font-bold">TropiGO</span>
        </div>

        <div className="rounded-2xl border border-[#EDE4D7] bg-white p-6">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F4ECF5] text-[#402B42]">
            <Gift className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-center font-display text-xl font-bold leading-tight">
            {gift.recipientName
              ? `${gift.recipientName}, tienes un regalo`
              : "Tienes un regalo"}
          </h1>
          <p className="mt-1 text-center text-xs leading-relaxed text-[#786673]">
            <span className="font-semibold text-[#402B42]">{gift.senderName}</span>{" "}
            te envió un pedido por TropiGO.
          </p>

          {gift.giftMessage && (
            <div className="mt-4 rounded-xl bg-[#FDF6EC] px-4 py-3">
              <MessageCircleHeart
                className="h-4 w-4 text-[#7A5200]"
                aria-hidden="true"
              />
              <p className="mt-1.5 text-sm italic leading-relaxed text-[#402B42]">
                “{gift.giftMessage}”
              </p>
            </div>
          )}

          <div className="mt-4 space-y-2 rounded-xl border border-[#F0E7DA] px-3 py-3 text-xs text-[#402B42]">
            <p className="flex items-center gap-2">
              <Store className="h-4 w-4 text-[#7A6A75]" aria-hidden="true" />
              <span className="font-semibold">{gift.merchantName}</span>
            </p>
            {gift.scheduledLabel && (
              <p className="flex items-center gap-2">
                <CalendarClock
                  className="h-4 w-4 text-[#7A6A75]"
                  aria-hidden="true"
                />
                Programado para {gift.scheduledLabel}
              </p>
            )}
            <ul className="space-y-1 border-t border-[#F0E7DA] pt-2">
              {gift.items.map((item, index) => (
                <li
                  key={`${item.name}-${index}`}
                  className="flex items-center justify-between gap-2"
                >
                  <span>{item.name}</span>
                  <span className="font-semibold">x{item.quantity}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-3 text-center text-[11px] font-semibold text-[#786673]">
            Estado del pedido: {gift.statusLabel} · Código {gift.code}
          </p>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-xl border border-[#F2C8C2] bg-[#FBEBE8] px-3 py-2.5 text-xs font-semibold text-[#A22A1A]"
            >
              {error}
            </p>
          )}

          {alreadyConfirmed && (
            <div className="mt-5 rounded-xl border border-[#CBE3D4] bg-[#EAF3EC] px-4 py-3 text-center">
              <CheckCircle2
                className="mx-auto h-5 w-5 text-[#004D2E]"
                aria-hidden="true"
              />
              <p className="mt-1 text-xs font-bold text-[#004D2E]">
                Confirmaste que recibirás el regalo
              </p>
              <p className="mt-1 text-[11px] leading-snug text-[#2F5F45]">
                Quien te lo envió y el equipo de TropiGO ya lo saben. Mantén tu
                ubicación y teléfono a mano para la entrega.
              </p>
            </div>
          )}

          {alreadyDeclined && (
            <div className="mt-5 rounded-xl border border-[#F2C8C2] bg-[#FBEBE8] px-4 py-3 text-center">
              <XCircle
                className="mx-auto h-5 w-5 text-[#A22A1A]"
                aria-hidden="true"
              />
              <p className="mt-1 text-xs font-bold text-[#A22A1A]">
                Indicaste que no puedes recibirlo
              </p>
              <p className="mt-1 text-[11px] leading-snug text-[#8A3A2E]">
                El pedido no se cancela solo: el equipo de TropiGO revisará el
                caso con quien te lo envió
                {gift.declineReason ? ` (motivo: ${gift.declineReason})` : ""}.
              </p>
            </div>
          )}

          {cancelled && !alreadyConfirmed && !alreadyDeclined && (
            <div className="mt-5 rounded-xl bg-[#FAF7F2] px-4 py-3 text-center text-xs text-[#786673]">
              Este pedido fue cancelado. Escribe a TropiGO si tienes dudas.
            </div>
          )}

          {canRespond && !showDecline && (
            <div className="mt-5 space-y-2">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => respond("confirm")}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 text-sm font-bold text-white hover:bg-[#003d24] disabled:opacity-60"
              >
                {busy === "confirm" ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                Sí, lo espero y lo recibo
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => setShowDecline(true)}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#E6D9C8] bg-white px-4 text-sm font-bold text-[#402B42] hover:bg-[#FAF7F2] disabled:opacity-60"
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                No puedo recibirlo
              </button>
            </div>
          )}

          {canRespond && showDecline && (
            <div className="mt-5 space-y-2">
              <label
                htmlFor="gift-decline-reason"
                className="block text-xs font-semibold text-[#402B42]"
              >
                ¿Quieres contarnos por qué? (opcional)
              </label>
              <textarea
                id="gift-decline-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={200}
                rows={2}
                placeholder="Ej: no estaré en casa a esa hora"
                className="w-full rounded-xl border border-[#E6D9C8] bg-white px-3 py-2.5 text-xs text-[#1E1620] focus:outline-none focus:ring-2 focus:ring-[#402B42]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setShowDecline(false)}
                  className="min-h-11 flex-1 rounded-xl border border-[#E6D9C8] bg-white px-3 text-xs font-bold text-[#402B42]"
                >
                  Volver
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => respond("decline")}
                  className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#A22A1A] px-3 text-xs font-bold text-white disabled:opacity-60"
                >
                  {busy === "decline" && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  Confirmar que no puedo
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] leading-relaxed text-[#786673]">
          Este enlace es privado: no lo reenvíes a personas que no conozcas.{" "}
          <Link href="/pedir" className="font-semibold underline">
            Conocer TropiGO
          </Link>
        </p>
      </div>
    </main>
  );
}
