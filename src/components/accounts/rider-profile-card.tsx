"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Loader2, Pencil, Save, ShieldAlert } from "lucide-react";
import { PhoneVerification } from "./phone-verification";

type RiderProfile = {
  id: string;
  name: string;
  phone: string;
  vehicleType: string;
  plateNumber: string;
  vehicleModel: string | null;
  vehicleColor: string | null;
  ciNumber: string | null;
  licenseNumber: string | null;
  status: string;
  phoneVerifiedAt: string | null;
};

const VEHICLE_LABEL: Record<string, string> = {
  MOTO: "Moto",
  TORITO_TRIMOVIL: "Torito / trimóvil",
  BICICLETA: "Bicicleta",
};

const fieldClass =
  "min-h-10 w-full rounded-xl border border-[#EDE4D7] bg-white px-3 py-2 text-[13px] text-[#2A1B2C] outline-none transition focus:border-[#004D2E] focus:ring-2 focus:ring-[#004D2E]/15";

export function RiderProfileCard({
  token,
  initial,
}: {
  token: string;
  initial: {
    name: string;
    phone: string;
    vehicleType: string;
    plateNumber: string;
    status?: string;
  };
}) {
  const [profile, setProfile] = useState<RiderProfile | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    name: initial.name,
    phone: initial.phone,
    ciNumber: "",
    licenseNumber: "",
    vehicleType: initial.vehicleType,
    plateNumber: initial.plateNumber,
    vehicleModel: "",
    vehicleColor: "",
  });

  const load = async () => {
    try {
      const res = await fetch(`/api/repartidor/acceso/${token}/profile`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (!data?.rider) return;
      const rider = data.rider as RiderProfile;
      setProfile(rider);
      setDraft({
        name: rider.name || "",
        phone: rider.phone || "",
        ciNumber: rider.ciNumber || "",
        licenseNumber: rider.licenseNumber || "",
        vehicleType: rider.vehicleType || "MOTO",
        plateNumber: rider.plateNumber || "",
        vehicleModel: rider.vehicleModel || "",
        vehicleColor: rider.vehicleColor || "",
      });
    } catch {
      // Sin conexión: se conservan los datos iniciales.
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const saved = async () => {
    setSaving(true);
    setError(null);
    setFlash(null);
    try {
      const res = await fetch(`/api/repartidor/acceso/${token}/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setError(data?.error || "No se pudieron guardar tus datos.");
        return;
      }
      setFlash(data.message || "Datos guardados.");
      setOpen(false);
      await load();
    } catch {
      setError("No hay conexión. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const status = profile?.status || initial.status || "ACTIVO";
  const phoneVerified = Boolean(profile?.phoneVerifiedAt);
  const active = status === "ACTIVO";
  const pending = status === "PENDIENTE_APROBACION";

  return (
    <section className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C84B09]">
            Tu cuenta
          </p>
          <h2 className="mt-0.5 font-display text-[17px] font-bold leading-tight text-[#2A1B2C]">
            Datos y verificación
          </h2>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            active
              ? "bg-[#EAF3EC] text-[#004D2E]"
              : pending
              ? "bg-[#FDF2CC] text-[#7A5200]"
              : "bg-[#FDF0EC] text-[#A22A1A]"
          }`}
        >
          {active ? (
            <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {active
            ? "Repartidor aprobado"
            : pending
            ? "Aprobación pendiente"
            : status === "RECHAZADO"
            ? "Rechazado"
            : "En pausa"}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-[12.5px] text-[#2A1B2C]">
        <p>
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
            Vehículo
          </span>
          {VEHICLE_LABEL[profile?.vehicleType || initial.vehicleType] || "Moto"}
        </p>
        <p>
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
            Placa
          </span>
          {profile?.plateNumber || initial.plateNumber || "Sin placa"}
        </p>
        <p>
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
            Cédula
          </span>
          {profile?.ciNumber || "Sin registrar"}
        </p>
        <p>
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
            Licencia
          </span>
          {profile?.licenseNumber || "Sin registrar"}
        </p>
      </div>

      <div className="mt-3">
        <PhoneVerification
          phone={draft.phone}
          purpose="RIDER"
          verified={phoneVerified}
          onVerified={() => {
            void load();
            setFlash("WhatsApp del repartidor verificado.");
          }}
        />
      </div>

      {flash && (
        <p
          role="status"
          className="mt-2 rounded-lg bg-[#EAF3EC] px-2.5 py-2 text-[12px] font-semibold text-[#004D2E]"
        >
          {flash}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mt-2 rounded-lg bg-[#FDF0EC] px-2.5 py-2 text-[12px] font-semibold text-[#A22A1A]"
        >
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#EDE4D7] px-3 text-[12px] font-bold text-[#004D2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E]"
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        {open ? "Cerrar edición" : "Editar mis datos"}
      </button>

      {open && (
        <div className="mt-3 space-y-2">
          <label className="block space-y-1">
            <span className="text-[12px] font-semibold text-[#7A6A75]">Nombre completo</span>
            <input
              value={draft.name}
              onChange={(event) => setDraft((c) => ({ ...c, name: event.target.value }))}
              className={fieldClass}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[12px] font-semibold text-[#7A6A75]">WhatsApp</span>
            <input
              value={draft.phone}
              onChange={(event) => setDraft((c) => ({ ...c, phone: event.target.value }))}
              className={fieldClass}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[12px] font-semibold text-[#7A6A75]">Cédula</span>
              <input
                value={draft.ciNumber}
                onChange={(event) => setDraft((c) => ({ ...c, ciNumber: event.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-semibold text-[#7A6A75]">Licencia</span>
              <input
                value={draft.licenseNumber}
                onChange={(event) => setDraft((c) => ({ ...c, licenseNumber: event.target.value }))}
                className={fieldClass}
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-[12px] font-semibold text-[#7A6A75]">Vehículo</span>
            <select
              value={draft.vehicleType}
              onChange={(event) => setDraft((c) => ({ ...c, vehicleType: event.target.value }))}
              className={fieldClass}
            >
              <option value="MOTO">Moto</option>
              <option value="TORITO_TRIMOVIL">Torito / trimóvil</option>
              <option value="BICICLETA">Bicicleta</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[12px] font-semibold text-[#7A6A75]">Placa</span>
              <input
                value={draft.plateNumber}
                onChange={(event) => setDraft((c) => ({ ...c, plateNumber: event.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] font-semibold text-[#7A6A75]">Color</span>
              <input
                value={draft.vehicleColor}
                onChange={(event) => setDraft((c) => ({ ...c, vehicleColor: event.target.value }))}
                className={fieldClass}
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-[12px] font-semibold text-[#7A6A75]">Modelo</span>
            <input
              value={draft.vehicleModel}
              onChange={(event) => setDraft((c) => ({ ...c, vehicleModel: event.target.value }))}
              className={fieldClass}
            />
          </label>
          <button
            type="button"
            onClick={() => void saved()}
            disabled={saving}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-3 text-[12.5px] font-bold text-white transition-colors hover:bg-[#003B23] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Guardar datos
          </button>
          <p className="text-[11.5px] leading-snug text-[#7A6A75]">
            Si cambias el WhatsApp, deberás verificar el número nuevo con un código.
          </p>
        </div>
      )}
    </section>
  );
}
