"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  Bike,
  CheckCircle2,
  ChevronDown,
  Loader2,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";

const VEHICLES = [
  { id: "MOTO", label: "Moto", emoji: "🏍️" },
  { id: "TORITO_TRIMOVIL", label: "Torito / Trimóvil", emoji: "🛺" },
  { id: "BICICLETA", label: "Bicicleta", emoji: "🚲" },
];

const QR_TYPES = [
  { id: "WALLET", label: "Billetera móvil (Tigo Money, Yape, ZAS, Altoke)" },
  { id: "QR", label: "QR Simple / QR bancario" },
  { id: "BANK", label: "Cuenta bancaria" },
];

const MAX_QR_BYTES = 900_000;

const fieldClass =
  "mt-1 min-h-11 w-full rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-3 py-2.5 text-[13px] text-[#2A1B2C] outline-none placeholder:text-[#9A8C95] focus:border-[#004D2E] focus:ring-2 focus:ring-[#004D2E]/25";

const labelClass =
  "text-[11.5px] font-semibold uppercase tracking-wide text-[#2A1B2C]";

export function RegistroRepartidorClient({
  supportUrl,
  cityName,
}: {
  supportUrl: string;
  cityName: string;
}) {
  const [form, setForm] = useState({
    name: "",
    phone: "",
    vehicleType: "MOTO",
    plateNumber: "",
    vehicleModel: "",
    vehicleColor: "",
    ciNumber: "",
    licenseNumber: "",
  });
  const [showQr, setShowQr] = useState(false);
  const [qr, setQr] = useState({
    label: "",
    type: "WALLET",
    accountName: "",
    accountNumber: "",
    qrImage: "",
    instructions: "",
  });
  const [terms, setTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    name: string;
    accessUrl?: string;
    message: string;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const setField = (key: keyof typeof form, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleQrFile = (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("El QR debe ser una imagen PNG, JPG o WEBP.");
      return;
    }
    if (file.size > MAX_QR_BYTES) {
      setError("La imagen del QR es muy pesada. Usa una foto menor a 900 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      if (!result.startsWith("data:image/")) {
        setError("No se pudo leer la imagen del QR.");
        return;
      }
      setQr((prev) => ({ ...prev, qrImage: result }));
      setError(null);
    };
    reader.readAsDataURL(file);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (form.name.trim().length < 3) {
      setError("Escribe tu nombre completo.");
      return;
    }
    if (form.phone.replace(/\D/g, "").length < 7) {
      setError("Escribe tu número de WhatsApp, por ejemplo 71234567.");
      return;
    }
    if (!terms) {
      setError("Confirma que los datos son tuyos para continuar.");
      return;
    }

    setSubmitting(true);
    try {
      const hasQrData =
        Boolean(qr.qrImage) ||
        Boolean(qr.accountName.trim()) ||
        Boolean(qr.accountNumber.trim());
      const res = await fetch("/api/public/registro/repartidor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          paymentQr: hasQrData ? { ...qr, label: qr.label || "Cobro personal" } : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "No se pudo enviar tu registro. Intenta de nuevo.");
        return;
      }
      setSuccess({
        name: data?.rider?.name || form.name,
        accessUrl: data?.accessUrl,
        message:
          data?.message ||
          "Tu solicitud fue enviada. Te avisaremos por WhatsApp cuando sea aprobada.",
      });
    } catch {
      setError("Error de conexión. Revisa tu internet e intenta otra vez.");
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="rounded-2xl border border-[#EDE4D7] bg-white p-6 text-center sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF3EC] text-[#004D2E]">
          <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
        </div>
        <h2 className="mt-4 font-display text-[24px] font-bold leading-tight text-[#2A1B2C]">
          ¡Registro enviado, {success.name.split(" ")[0]}!
        </h2>
        <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-[#7A6A75]">
          {success.message}
        </p>
        <div className="mx-auto mt-5 max-w-md rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2] p-4 text-left text-[12.5px] leading-relaxed text-[#7A6A75]">
          <p className="font-bold text-[#2A1B2C]">¿Qué pasa ahora?</p>
          <ol className="mt-2 list-decimal space-y-1 pl-4">
            <li>Un operador de TropiGO revisa tu nombre, vehículo y QR de cobro.</li>
            <li>Te llega la aprobación a tu WhatsApp con tu enlace personal.</li>
            <li>Abres el enlace y ves tus carreras con botones grandes.</li>
          </ol>
        </div>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <a
            href={supportUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-5 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            Escribir a TropiGO
          </a>
          <Link
            href="/"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#EDE4D7] bg-white px-5 text-[13px] font-bold text-[#2A1B2C] transition-colors hover:bg-[#FAF7F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2"
          >
            Volver al inicio
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-5 rounded-2xl border border-[#EDE4D7] bg-white p-5 sm:p-8"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FDF2CC] text-[#7A5200]">
          <Bike className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="font-display text-[17px] font-bold leading-tight text-[#2A1B2C]">
            Datos del conductor
          </h2>
          <p className="text-[12px] text-[#7A6A75]">
            Operamos en {cityName}. Solo mayores de 18 años.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className={labelClass}>Nombre completo *</span>
          <input
            value={form.name}
            onChange={(e) => setField("name", e.target.value)}
            placeholder="Ej: Juan Pérez Mamani"
            autoComplete="name"
            className={fieldClass}
          />
        </label>

        <label className="block">
          <span className={labelClass}>WhatsApp *</span>
          <div className="mt-1 flex min-h-11 items-center overflow-hidden rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] focus-within:border-[#004D2E] focus-within:ring-2 focus-within:ring-[#004D2E]/25">
            <span className="self-stretch border-r border-[#EDE4D7] bg-white px-3 py-2.5 text-[13px] font-bold text-[#7A6A75]">
              +591
            </span>
            <input
              value={form.phone}
              onChange={(e) => setField("phone", e.target.value.replace(/[^\d\s]/g, ""))}
              placeholder="71234567"
              inputMode="tel"
              autoComplete="tel-national"
              className="min-h-11 w-full bg-transparent px-3 py-2.5 text-[13px] text-[#2A1B2C] outline-none placeholder:text-[#9A8C95]"
            />
          </div>
        </label>

        <label className="block">
          <span className={labelClass}>Placa del vehículo</span>
          <input
            value={form.plateNumber}
            onChange={(e) => setField("plateNumber", e.target.value.toUpperCase())}
            placeholder="Ej: 1234-ABC"
            className={fieldClass}
          />
        </label>

        <label className="block">
          <span className={labelClass}>Cédula de identidad</span>
          <input
            value={form.ciNumber}
            onChange={(e) => setField("ciNumber", e.target.value)}
            placeholder="Ej: 1234567"
            inputMode="numeric"
            className={fieldClass}
          />
        </label>

        <label className="block">
          <span className={labelClass}>Licencia de conducir</span>
          <input
            value={form.licenseNumber}
            onChange={(e) => setField("licenseNumber", e.target.value.toUpperCase())}
            placeholder="Opcional"
            className={fieldClass}
          />
        </label>
      </div>

      <div>
        <span className={labelClass}>Tipo de vehículo *</span>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {VEHICLES.map((vehicle) => {
            const active = form.vehicleType === vehicle.id;
            return (
              <button
                key={vehicle.id}
                type="button"
                onClick={() => setField("vehicleType", vehicle.id)}
                aria-pressed={active}
                className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 py-3 text-left text-[13px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2 ${
                  active
                    ? "border-[#004D2E] bg-[#EAF3EC] text-[#004D2E]"
                    : "border-[#EDE4D7] bg-white text-[#2A1B2C] hover:bg-[#FAF7F2]"
                }`}
              >
                <span className="text-lg" aria-hidden="true">
                  {vehicle.emoji}
                </span>
                {vehicle.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>Modelo</span>
          <input
            value={form.vehicleModel}
            onChange={(e) => setField("vehicleModel", e.target.value)}
            placeholder="Ej: Honda 150"
            className={fieldClass}
          />
        </label>
        <label className="block">
          <span className={labelClass}>Color</span>
          <input
            value={form.vehicleColor}
            onChange={(e) => setField("vehicleColor", e.target.value)}
            placeholder="Ej: Rojo"
            className={fieldClass}
          />
        </label>
      </div>

      <div className="rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2] p-4">
        <button
          type="button"
          onClick={() => setShowQr((prev) => !prev)}
          aria-expanded={showQr}
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2"
        >
          <span className="flex items-center gap-2">
            <QrCode className="h-4 w-4 shrink-0 text-[#004D2E]" aria-hidden="true" />
            <span>
              <span className="block text-[13px] font-bold text-[#2A1B2C]">
                QR personal de cobro (opcional)
              </span>
              <span className="block text-[11.5px] leading-snug text-[#7A6A75]">
                Para que el cliente te pague directo por Tigo Money, Yape o QR.
              </span>
            </span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[#7A6A75] transition-transform ${showQr ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>

        {showQr && (
          <div className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[11.5px] font-semibold text-[#2A1B2C]">
                  Nombre del método
                </span>
                <input
                  value={qr.label}
                  onChange={(e) => setQr((p) => ({ ...p, label: e.target.value }))}
                  placeholder="Ej: Tigo Money de Juan"
                  className={fieldClass}
                />
              </label>
              <label className="block">
                <span className="text-[11.5px] font-semibold text-[#2A1B2C]">
                  Tipo de cuenta
                </span>
                <select
                  value={qr.type}
                  onChange={(e) => setQr((p) => ({ ...p, type: e.target.value }))}
                  className={fieldClass}
                >
                  {QR_TYPES.map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[11.5px] font-semibold text-[#2A1B2C]">Titular</span>
                <input
                  value={qr.accountName}
                  onChange={(e) => setQr((p) => ({ ...p, accountName: e.target.value }))}
                  placeholder="Nombre en la cuenta"
                  className={fieldClass}
                />
              </label>
              <label className="block">
                <span className="text-[11.5px] font-semibold text-[#2A1B2C]">
                  Número o cuenta
                </span>
                <input
                  value={qr.accountNumber}
                  onChange={(e) => setQr((p) => ({ ...p, accountNumber: e.target.value }))}
                  placeholder="Ej: 71234567"
                  className={fieldClass}
                />
              </label>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#EDE4D7] bg-white px-4 text-[12.5px] font-bold text-[#2A1B2C] transition-colors hover:bg-[#F4ECF5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Subir foto del QR
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleQrFile(e.target.files?.[0])}
              />
              {qr.qrImage && (
                <span className="inline-flex items-center gap-2 text-[11.5px] font-semibold text-[#004D2E]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  QR cargado
                  <button
                    type="button"
                    onClick={() => setQr((p) => ({ ...p, qrImage: "" }))}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[#A22A1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2"
                    aria-label="Quitar QR"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </span>
              )}
            </div>
            <p className="text-[11.5px] leading-relaxed text-[#7A6A75]">
              Puedes enviarlo después por WhatsApp. TropiGO nunca pide tu clave
              bancaria: solo el QR o el número de cuenta para cobrar.
            </p>
          </div>
        )}
      </div>

      <label className="flex items-start gap-2.5 text-[12px] leading-relaxed text-[#7A6A75]">
        <input
          type="checkbox"
          checked={terms}
          onChange={(e) => setTerms(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#D8CEC4] accent-[#004D2E]"
        />
        <span>
          Confirmo que mis datos son reales, que mi vehículo está en condiciones y
          acepto el trato de repartidor de TropiGO: trato amable al cliente,
          entrega en el tiempo acordado y cobro transparente.
        </span>
      </label>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#F3C9BF] bg-[#FDF0EC] px-3 py-2.5 text-[12.5px] font-semibold text-[#A22A1A]"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F5C22B] px-5 text-[13px] font-bold text-[#402B42] transition-colors hover:bg-[#F0B914] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#402B42] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Enviando registro...
          </>
        ) : (
          <>
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Enviar mi registro
          </>
        )}
      </button>

      <p className="text-center text-[11px] leading-relaxed text-[#7A6A75]">
        Al registrarte no pagas nada. La aprobación se avisa por WhatsApp.
      </p>
    </form>
  );
}
