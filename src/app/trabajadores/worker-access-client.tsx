"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Bike,
  KeyRound,
  MessageCircle,
  Store,
} from "lucide-react";

const ring =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]";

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

function AccessForm({ kind }: { kind: "repartidor" | "comercio" }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isRider = kind === "repartidor";
  const inputId = `acceso-${kind}`;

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
      <label
        htmlFor={inputId}
        className="flex min-h-6 items-center gap-1.5 text-[12px] font-semibold text-[#7A6A75]"
      >
        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
        {isRider
          ? "Enlace o código de repartidor"
          : "Enlace o código de comercio"}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          id={inputId}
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
          autoComplete="off"
          spellCheck={false}
          className="h-11 min-w-0 flex-1 rounded-xl border border-[#EDE4D7] bg-white px-3 text-[13px] text-[#2A1B2C] outline-none placeholder:text-[#A99AA4] focus:border-[#004D2E] focus:ring-2 focus:ring-[#004D2E]/15"
        />
        <button
          type="submit"
          disabled={loading}
          className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] disabled:opacity-60 ${ring}`}
        >
          {loading ? "Abriendo..." : "Entrar"}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      {error && (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-[12px] font-semibold leading-snug text-[#A22A1A]"
        >
          <AlertCircle
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          {error}
        </p>
      )}
      <p className="text-[12px] leading-snug text-[#7A6A75]">
        Pega el enlace completo que copiaste de WhatsApp; también sirve solo el
        código.
      </p>
    </form>
  );
}

export function WorkerAccessClient() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {/* Repartidor */}
      <section className="flex flex-col gap-4 rounded-2xl border border-[#EDE4D7] bg-white p-5">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#EAF3EC] text-[#004D2E]">
            <Bike className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-[18px] font-bold leading-tight text-[#2A1B2C]">
              Repartidor
            </h2>
            <p className="text-[12px] text-[#7A6A75]">Moto, torito o auto</p>
          </div>
        </div>

        <ol className="space-y-1.5 text-[12.5px] leading-snug text-[#2A1B2C]">
          <li>1. Regístrate una sola vez con tu nombre, vehículo y WhatsApp.</li>
          <li>2. TropiGO revisa y aprueba tu cuenta.</li>
          <li>3. Recibes tu enlace de acceso por WhatsApp.</li>
        </ol>

        <a
          href="/registro/repartidor"
          className={`flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] ${ring}`}
        >
          Registrarme como repartidor
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>

        <div className="border-t border-[#EDE4D7] pt-3">
          <AccessForm kind="repartidor" />
        </div>
      </section>

      {/* Comercio */}
      <section className="flex flex-col gap-4 rounded-2xl border border-[#EDE4D7] bg-white p-5">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#FBEADF] text-[#C84B09]">
            <Store className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-[18px] font-bold leading-tight text-[#2A1B2C]">
              Comercio
            </h2>
            <p className="text-[12px] text-[#7A6A75]">
              Tienda, restaurante o farmacia
            </p>
          </div>
        </div>

        <ol className="space-y-1.5 text-[12.5px] leading-snug text-[#2A1B2C]">
          <li>1. Registra tu comercio con tus datos y WhatsApp.</li>
          <li>2. TropiGO verifica y carga tu catálogo, precios y horarios.</li>
          <li>3. Recibes tu enlace de acceso por WhatsApp y tomas pedidos.</li>
        </ol>

        <a
          href="/registro/comercio"
          className={`flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#F5C22B] px-4 text-[13px] font-bold text-[#402B42] transition-colors hover:bg-[#F0B914] ${ring}`}
        >
          Registrar mi comercio
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>

        <a
          href="https://wa.me/59157770679?text=Hola%20TropiGO%2C%20quiero%20activar%20el%20panel%20de%20mi%20comercio"
          target="_blank"
          rel="noreferrer"
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#EDE4D7] px-4 text-[12.5px] font-bold text-[#2A1B2C] transition-colors hover:bg-[#FAF7F2] ${ring}`}
        >
          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          Hablar con TropiGO
        </a>

        <div className="border-t border-[#EDE4D7] pt-3">
          <AccessForm kind="comercio" />
        </div>
      </section>
    </div>
  );
}
