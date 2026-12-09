"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Bike, KeyRound, MessageCircle, Store } from "lucide-react";

function extractToken(value: string): string {
  const raw = value.trim();
  if (!raw) return "";

  // Acepta el enlace completo que llega por WhatsApp o solo el token.
  const match = raw.match(/\/acceso\/([^/?#\s]+)/i);
  if (match?.[1]) return decodeURIComponent(match[1]);

  try {
    const url = new URL(raw);
    const parts = url.pathname.split("/").filter(Boolean);
    const last = parts[parts.length - 1];
    if (last) return decodeURIComponent(last);
  } catch {
    // No es una URL: se usa tal cual como token.
  }

  return raw.replace(/\s+/g, "");
}

function AccessForm({
  kind,
}: {
  kind: "repartidor" | "comercio";
}) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isRider = kind === "repartidor";

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const token = extractToken(value);
    if (!token) {
      setError(
        isRider
          ? "Pega el enlace o código que te envió TropiGO por WhatsApp."
          : "Pega el enlace o código de acceso de tu comercio."
      );
      return;
    }
    setError(null);
    setLoading(true);
    router.push(
      isRider
        ? `/repartidor/acceso/${encodeURIComponent(token)}`
        : `/comercio/acceso/${encodeURIComponent(token)}`
    );
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#786673]">
        <KeyRound className="h-3.5 w-3.5" />
        {isRider ? "Enlace o código de repartidor" : "Enlace o código de comercio"}
      </label>
      <div className="flex items-center gap-2">
        <input
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          placeholder={
            isRider
              ? "https://tropigo-ai.vercel.app/repartidor/acceso/..."
              : "https://tropigo-ai.vercel.app/comercio/acceso/..."
          }
          className="h-11 min-w-0 flex-1 rounded-xl border border-[#E6D9C8] bg-white px-3 text-xs text-[#1E1620] outline-none placeholder:text-[#B9A8B5] focus:border-[#402B42] focus:ring-2 focus:ring-[#402B42]/10"
        />
        <button
          type="submit"
          disabled={loading}
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[#402B42] px-4 text-xs font-black text-white transition-colors hover:bg-[#2A1B2C] disabled:opacity-60"
        >
          {loading ? "Abriendo..." : "Entrar"}
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
      {error && (
        <p className="flex items-start gap-1.5 text-[11px] font-semibold text-rose-600">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
      <p className="text-[10px] text-[#A08F9C]">
        Pega el enlace completo pegado desde WhatsApp; también sirve solo el código.
      </p>
    </form>
  );
}

export function WorkerAccessClient() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {/* Repartidor */}
      <section className="flex flex-col gap-4 rounded-3xl border border-[#E6D9C8] bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0FBF4] text-[#004D2E]">
            <Bike className="h-6 w-6" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-[#1E1620]">
              Repartidor
            </h2>
            <p className="text-[11px] text-[#786673]">Moto, torito o auto</p>
          </div>
        </div>

        <ul className="space-y-1.5 text-[11px] text-[#52434E]">
          <li>1. Regístrate una sola vez con tu nombre, vehículo y WhatsApp.</li>
          <li>2. TropiGO revisa y aprueba tu cuenta.</li>
          <li>3. Recibes tu enlace de acceso por WhatsApp.</li>
        </ul>

        <a
          href="/registro/repartidor"
          className="flex items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 py-3 text-xs font-black text-white transition-colors hover:bg-[#0A5A37]"
        >
          Registrarme como repartidor
          <ArrowRight className="h-4 w-4" />
        </a>

        <div className="border-t border-[#EDE3D5] pt-3">
          <AccessForm kind="repartidor" />
        </div>
      </section>

      {/* Comercio */}
      <section className="flex flex-col gap-4 rounded-3xl border border-[#E6D9C8] bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF3E8] text-[#C84B09]">
            <Store className="h-6 w-6" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-[#1E1620]">
              Comercio
            </h2>
            <p className="text-[11px] text-[#786673]">Tienda, restaurante o farmacia</p>
          </div>
        </div>

        <ul className="space-y-1.5 text-[11px] text-[#52434E]">
          <li>1. Registra tu comercio con tus datos y WhatsApp.</li>
          <li>2. TropiGO verifica y carga tu catálogo, precios y horarios.</li>
          <li>3. Recibes tu enlace de acceso por WhatsApp y tomas pedidos.</li>
        </ul>

        <a
          href="/registro/comercio"
          className="flex items-center justify-center gap-2 rounded-xl bg-[#C84B09] px-4 py-3 text-xs font-black text-white transition-colors hover:bg-[#A83D05]"
        >
          Registrar mi comercio
          <ArrowRight className="h-4 w-4" />
        </a>

        <a
          href="https://wa.me/59157770679?text=Hola%20TropiGO%2C%20quiero%20activar%20el%20panel%20de%20mi%20comercio"
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-2 rounded-xl border border-[#E6D9C8] px-4 py-2.5 text-[11px] font-bold text-[#52434E]"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          Hablar con TropiGO
        </a>

        <div className="border-t border-[#EDE3D5] pt-3">
          <AccessForm kind="comercio" />
        </div>
      </section>
    </div>
  );
}
