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
  "w-full rounded-xl border border-[#E6D9C8] bg-white px-3 py-2 text-xs text-[#1E1620] outline-none focus:border-[#004D2E] focus:ring-2 focus:ring-[#004D2E]/10";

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
    <section className="rounded-3xl border border-[#D9E8DC] bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#C84B09]">
            Tu cuenta
          </p>
          <h2 className="text-sm font-black text-[#004D2E]">Datos y verificación</h2>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-black ${
            active
              ? "bg-emerald-50 text-emerald-700"
              : pending
              ? "bg-amber-50 text-amber-700"
              : "bg-rose-50 text-rose-700"
          }`}
        >
          {active ? <BadgeCheck className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
          {active
            ? "Repartidor aprobado"
            : pending
            ? "Aprobación pendiente"
            : status === "RECHAZADO"
            ? "Rechazado"
            : "En pausa"}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-[#52434E]">
        <p>
          <span className="block text-[9px] font-black uppercase text-[#8C9A8F]">Vehículo</span>
          {VEHICLE_LABEL[profile?.vehicleType || initial.vehicleType] || "Moto"}
        </p>
        <p>
          <span className="block text-[9px] font-black uppercase text-[#8C9A8F]">Placa</span>
          {profile?.plateNumber || initial.plateNumber || "Sin placa"}
        </p>
        <p>
          <span className="block text-[9px] font-black uppercase text-[#8C9A8F]">Cédula</span>
          {profile?.ciNumber || "Sin registrar"}
        </p>
        <p>
          <span className="block text-[9px] font-black uppercase text-[#8C9A8F]">Licencia</span>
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
        <p className="mt-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold text-emerald-700">
          {flash}
        </p>
      )}
      {error && (
        <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[10px] font-bold text-rose-700">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[#D9E8DC] px-3 py-2 text-[11px] font-black text-[#004D2E]"
      >
        <Pencil className="h-3.5 w-3.5" />
        {open ? "Cerrar edición" : "Editar mis datos"}
      </button>

      {open && (
        <div className="mt-3 space-y-2">
          <label className="block space-y-1">
            <span className="text-[10px] font-bold text-[#786673]">Nombre completo</span>
            <input
              value={draft.name}
              onChange={(event) => setDraft((c) => ({ ...c, name: event.target.value }))}
              className={fieldClass}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] font-bold text-[#786673]">WhatsApp</span>
            <input
              value={draft.phone}
              onChange={(event) => setDraft((c) => ({ ...c, phone: event.target.value }))}
              className={fieldClass}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-[#786673]">Cédula</span>
              <input
                value={draft.ciNumber}
                onChange={(event) => setDraft((c) => ({ ...c, ciNumber: event.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-[#786673]">Licencia</span>
              <input
                value={draft.licenseNumber}
                onChange={(event) => setDraft((c) => ({ ...c, licenseNumber: event.target.value }))}
                className={fieldClass}
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-[10px] font-bold text-[#786673]">Vehículo</span>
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
              <span className="text-[10px] font-bold text-[#786673]">Placa</span>
              <input
                value={draft.plateNumber}
                onChange={(event) => setDraft((c) => ({ ...c, plateNumber: event.target.value }))}
                className={fieldClass}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-[#786673]">Color</span>
              <input
                value={draft.vehicleColor}
                onChange={(event) => setDraft((c) => ({ ...c, vehicleColor: event.target.value }))}
                className={fieldClass}
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-[10px] font-bold text-[#786673]">Modelo</span>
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
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-3 py-2.5 text-[11px] font-black text-white disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Guardar datos
          </button>
          <p className="text-[10px] text-[#A08F9C]">
            Si cambias el WhatsApp, deberás verificar el número nuevo con un código.
          </p>
        </div>
      )}
    </section>
  );
}
