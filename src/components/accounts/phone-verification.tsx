"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck, ShieldQuestion } from "lucide-react";

type Purpose = "CUSTOMER" | "MERCHANT" | "RIDER";

interface PhoneVerificationProps {
  phone: string;
  purpose: Purpose;
  verified: boolean;
  onVerified: () => void;
  dark?: boolean;
}

/**
 * Verificación del WhatsApp con un código de 6 dígitos.
 * Funciona para cliente, comercio y repartidor.
 */
export function PhoneVerification({
  phone,
  purpose,
  verified,
  onVerified,
  dark = false,
}: PhoneVerificationProps) {
  const [stage, setStage] = useState<"idle" | "code">("idle");
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const muted = dark ? "text-white/60" : "text-[#7A6A75]";
  const strong = dark ? "text-white" : "text-[#2A1B2C]";

  const start = async () => {
    if (!phone.trim()) {
      setError("Primero escribe tu número de WhatsApp.");
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/public/account/verify/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, purpose }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(data?.error || "No se pudo enviar el código.");
        return;
      }
      setStage("code");
      setDevCode(data?.devCode || null);
      setNotice(
        data?.sent
          ? `Enviamos un código de 6 dígitos a ${data.phone}. Revisa tu WhatsApp.`
          : "El código se generó, pero el bot de WhatsApp está reconectando. Reintenta en unos minutos."
      );
    } catch {
      setError("No hay conexión. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  const confirm = async () => {
    if (code.replace(/\D/g, "").length !== 6) {
      setError("Escribe los 6 dígitos del código.");
      return;
    }
    setConfirming(true);
    setError(null);
    try {
      const res = await fetch("/api/public/account/verify/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, purpose, code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Código incorrecto.");
        return;
      }
      setStage("idle");
      setCode("");
      setNotice(null);
      onVerified();
    } catch {
      setError("No hay conexión. Intenta de nuevo.");
    } finally {
      setConfirming(false);
    }
  };

  if (verified) {
    return (
      <div
        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[12px] font-bold ${
          dark
            ? "border-emerald-300/40 bg-emerald-400/15 text-emerald-100"
            : "border-[#CBE3D4] bg-[#EAF3EC] text-[#004D2E]"
        }`}
      >
        <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
        WhatsApp verificado
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div
        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[12px] font-bold ${
          dark
            ? "border-amber-300/40 bg-amber-400/15 text-amber-100"
            : "border-[#F3E2A8] bg-[#FDF2CC] text-[#7A5200]"
        }`}
      >
        <ShieldQuestion className="h-4 w-4 shrink-0" aria-hidden="true" />
        {phone.trim() ? "WhatsApp sin verificar" : "Agrega tu WhatsApp para verificar"}
      </div>

      {stage === "idle" ? (
        <button
          type="button"
          onClick={() => void start()}
          disabled={loading || !phone.trim()}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-3 text-[12.5px] font-bold text-white transition-colors hover:bg-[#003B23] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2 disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
          {loading ? "Enviando código..." : "Verificar mi WhatsApp"}
        </button>
      ) : (
        <div className="space-y-2 rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] p-3">
          <p className={`text-[12px] leading-snug ${muted}`}>{notice}</p>
          <div className="flex items-center gap-2">
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              aria-label="Código de 6 dígitos"
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="123456"
              className="h-11 w-full rounded-lg border border-[#EDE4D7] bg-white px-3 text-center font-mono text-base font-bold tracking-[0.35em] text-[#2A1B2C] outline-none focus:border-[#004D2E] focus:ring-2 focus:ring-[#004D2E]/15"
            />
            <button
              type="button"
              onClick={() => void confirm()}
              disabled={confirming || code.length !== 6}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-[#004D2E] px-3 text-[12px] font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2 disabled:opacity-50"
            >
              {confirming ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
              Confirmar
            </button>
          </div>
          {devCode && (
            <p className="text-[11.5px] font-semibold text-[#C84B09]">
              Modo local · código de prueba: {devCode}
            </p>
          )}
          <button
            type="button"
            onClick={() => void start()}
            disabled={loading}
            className={`min-h-9 rounded-lg px-1 text-[11.5px] font-semibold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] ${muted}`}
          >
            Reenviar código
          </button>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-[12px] font-semibold leading-snug text-[#A22A1A]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
      {!verified && (
        <p className={`text-[11.5px] leading-snug ${muted}`}>
          El código llega desde el WhatsApp de TropiGO. Tu número no se comparte con terceros.
        </p>
      )}
    </div>
  );
}
