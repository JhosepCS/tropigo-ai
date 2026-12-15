"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Send } from "lucide-react";

const CATEGORIES = [
  "Restaurante",
  "Farmacia",
  "Súper",
  "Bebidas",
  "Café & Postres",
  "Tienda",
  "Mascotas",
  "Helados",
  "Pollería",
  "Pizzería",
  "Mercado",
];

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-3 py-2.5 text-[13px] text-[#2A1B2C] outline-none placeholder:text-[#9A8C95] focus:border-[#004D2E] focus:ring-2 focus:ring-[#004D2E]/25";

export function RegistroComercioClient() {
  const [form, setForm] = useState({
    name: "",
    ownerName: "",
    ownerCi: "",
    phone: "",
    category: "Restaurante",
    address: "",
    nit: "",
    description: "",
    website: "",
  });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const set = (key: keyof typeof form) => (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (form.name.trim().length < 3) {
      setError("Escribe el nombre del comercio.");
      return;
    }
    if (form.ownerName.trim().length < 3) {
      setError("Escribe el nombre del responsable.");
      return;
    }
    if (!form.phone.trim()) {
      setError("Escribe el WhatsApp del comercio.");
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/public/registro/comercio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setError(data?.error || "No se pudo enviar el registro.");
        return;
      }
      setDone(true);
    } catch {
      setError("No hay conexión. Intenta de nuevo.");
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <div className="rounded-2xl border border-[#EDE4D7] bg-white p-6 text-center sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF3EC] text-[#004D2E]">
          <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
        </div>
        <h2 className="mt-4 font-display text-[22px] font-bold leading-tight text-[#2A1B2C]">
          Solicitud recibida
        </h2>
        <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-[#7A6A75]">
          TropiGO revisará los datos de <strong className="font-bold text-[#2A1B2C]">{form.name}</strong> y te enviará
          el enlace de tu panel por WhatsApp al número {form.phone} cuando esté
          aprobado. Mientras tanto, puedes escribirnos si necesitas cargar tu
          catálogo más rápido.
        </p>
        <a
          href="https://wa.me/59157770679?text=Hola%20TropiGO%2C%20acabo%20de%20registrar%20mi%20comercio"
          target="_blank"
          rel="noreferrer"
          className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-5 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          Escribir a TropiGO
        </a>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-4 rounded-2xl border border-[#EDE4D7] bg-white p-5 sm:p-6"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="text-[11.5px] font-semibold text-[#2A1B2C]">Nombre del comercio *</span>
          <input
            value={form.name}
            onChange={set("name")}
            placeholder="Ej: Pollería El Pahuichi"
            className={fieldClass}
            maxLength={80}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11.5px] font-semibold text-[#2A1B2C]">Categoría *</span>
          <select value={form.category} onChange={set("category")} className={fieldClass}>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-[11.5px] font-semibold text-[#2A1B2C]">Responsable *</span>
          <input
            value={form.ownerName}
            onChange={set("ownerName")}
            placeholder="Nombre y apellido"
            className={fieldClass}
            maxLength={80}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11.5px] font-semibold text-[#2A1B2C]">Cédula del responsable</span>
          <input
            value={form.ownerCi}
            onChange={set("ownerCi")}
            placeholder="Ej: 1234567"
            className={fieldClass}
            maxLength={20}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11.5px] font-semibold text-[#2A1B2C]">WhatsApp del comercio *</span>
          <input
            value={form.phone}
            onChange={set("phone")}
            placeholder="Ej: 71234567"
            inputMode="tel"
            className={fieldClass}
            maxLength={20}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11.5px] font-semibold text-[#2A1B2C]">NIT (opcional)</span>
          <input
            value={form.nit}
            onChange={set("nit")}
            placeholder="Ej: 123456789012"
            className={fieldClass}
            maxLength={30}
          />
        </label>

        <label className="block space-y-1 sm:col-span-2">
          <span className="text-[11.5px] font-semibold text-[#2A1B2C]">Dirección *</span>
          <input
            value={form.address}
            onChange={set("address")}
            placeholder="Calle, avenida, referencia en Ivirgarzama"
            className={fieldClass}
            maxLength={160}
          />
        </label>

        <label className="block space-y-1 sm:col-span-2">
          <span className="text-[11.5px] font-semibold text-[#2A1B2C]">
            ¿Qué vendes y en qué horario?
          </span>
          <textarea
            value={form.description}
            onChange={set("description")}
            placeholder="Ej: almuerzos y pollos a la broaster, de 11:00 a 23:00"
            rows={3}
            className={fieldClass}
            maxLength={400}
          />
        </label>
      </div>

      {/* Honeypot anti-bots */}
      <input
        value={form.website}
        onChange={set("website")}
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden="true"
      />

      {error && (
        <p
          role="alert"
          className="flex items-start gap-1.5 rounded-xl border border-[#F3C9BF] bg-[#FDF0EC] px-3 py-2.5 text-[12.5px] font-semibold text-[#A22A1A]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={sending}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F5C22B] px-4 text-[13px] font-bold text-[#402B42] transition-colors hover:bg-[#F0B914] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#402B42] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
      >
        {sending ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Send className="h-4 w-4" aria-hidden="true" />
        )}
        {sending ? "Enviando solicitud..." : "Enviar solicitud"}
      </button>

      <p className="text-center text-[11px] leading-relaxed text-[#7A6A75]">
        Al enviar aceptas que TropiGO revise tus datos para activar tu comercio.
        No se publica nada hasta que lo aprobemos.
      </p>
    </form>
  );
}
