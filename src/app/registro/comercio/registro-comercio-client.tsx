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
  "w-full rounded-xl border border-[#E6D9C8] bg-white px-3 py-2.5 text-sm text-[#1E1620] outline-none placeholder:text-[#B9A8B5] focus:border-[#402B42] focus:ring-2 focus:ring-[#402B42]/10";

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
      <div className="rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
        <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
        <h2 className="mt-3 text-xl font-black text-[#1E1620]">Solicitud recibida</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#52434E]">
          TropiGO revisará los datos de <strong>{form.name}</strong> y te enviará
          el enlace de tu panel por WhatsApp al número {form.phone} cuando esté
          aprobado. Mientras tanto, puedes escribirnos si necesitas cargar tu
          catálogo más rápido.
        </p>
        <a
          href="https://wa.me/59157770679?text=Hola%20TropiGO%2C%20acabo%20de%20registrar%20mi%20comercio"
          target="_blank"
          rel="noreferrer"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#004D2E] px-5 py-3 text-sm font-black text-white"
        >
          <Send className="h-4 w-4" />
          Escribir a TropiGO
        </a>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-4 rounded-3xl border border-[#E6D9C8] bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="text-[11px] font-black text-[#52434E]">Nombre del comercio *</span>
          <input
            value={form.name}
            onChange={set("name")}
            placeholder="Ej: Pollería El Pahuichi"
            className={fieldClass}
            maxLength={80}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-black text-[#52434E]">Categoría *</span>
          <select value={form.category} onChange={set("category")} className={fieldClass}>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-black text-[#52434E]">Responsable *</span>
          <input
            value={form.ownerName}
            onChange={set("ownerName")}
            placeholder="Nombre y apellido"
            className={fieldClass}
            maxLength={80}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-black text-[#52434E]">Cédula del responsable</span>
          <input
            value={form.ownerCi}
            onChange={set("ownerCi")}
            placeholder="Ej: 1234567"
            className={fieldClass}
            maxLength={20}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-black text-[#52434E]">WhatsApp del comercio *</span>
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
          <span className="text-[11px] font-black text-[#52434E]">NIT (opcional)</span>
          <input
            value={form.nit}
            onChange={set("nit")}
            placeholder="Ej: 123456789012"
            className={fieldClass}
            maxLength={30}
          />
        </label>

        <label className="block space-y-1 sm:col-span-2">
          <span className="text-[11px] font-black text-[#52434E]">Dirección *</span>
          <input
            value={form.address}
            onChange={set("address")}
            placeholder="Calle, avenida, referencia en Ivirgarzama"
            className={fieldClass}
            maxLength={160}
          />
        </label>

        <label className="block space-y-1 sm:col-span-2">
          <span className="text-[11px] font-black text-[#52434E]">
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
        <p className="flex items-start gap-1.5 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={sending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#C84B09] px-4 py-3 text-sm font-black text-white transition-colors hover:bg-[#A83D05] disabled:opacity-60"
      >
        {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        {sending ? "Enviando solicitud..." : "Enviar solicitud"}
      </button>

      <p className="text-center text-[10px] text-[#A08F9C]">
        Al enviar aceptas que TropiGO revise tus datos para activar tu comercio.
        No se publica nada hasta que lo aprobemos.
      </p>
    </form>
  );
}
