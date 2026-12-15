"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Loader2, Pencil, Save, ShieldAlert } from "lucide-react";
import { PhoneVerification } from "./phone-verification";

type MerchantProfile = {
  id: string;
  name: string;
  category: string;
  legalName: string | null;
  nit: string | null;
  ownerName: string | null;
  ownerCi: string | null;
  phone: string | null;
  address: string | null;
  description: string | null;
  verificationStatus: string;
  phoneVerifiedAt: string | null;
  verifiedAt: string | null;
};

const fieldClass =
  "min-h-10 w-full rounded-xl border border-[#EDE4D7] bg-white px-3 py-2 text-[13px] text-[#2A1B2C] outline-none transition focus:border-[#004D2E] focus:ring-2 focus:ring-[#004D2E]/15";

export function MerchantProfileCard({
  token,
  initial,
}: {
  token: string;
  initial: Partial<MerchantProfile> & { name: string };
}) {
  const [profile, setProfile] = useState<MerchantProfile | null>(
    initial.verificationStatus
      ? ({ ...initial } as MerchantProfile)
      : null
  );
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    name: initial.name,
    ownerName: initial.ownerName || "",
    ownerCi: initial.ownerCi || "",
    legalName: initial.legalName || "",
    nit: initial.nit || "",
    phone: initial.phone || "",
    address: initial.address || "",
    description: initial.description || "",
  });

  const load = async () => {
    try {
      const res = await fetch(`/api/comercio/acceso/${token}/profile`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (!data?.merchant) return;
      const merchant = data.merchant as MerchantProfile;
      setProfile(merchant);
      setDraft({
        name: merchant.name || "",
        ownerName: merchant.ownerName || "",
        ownerCi: merchant.ownerCi || "",
        legalName: merchant.legalName || "",
        nit: merchant.nit || "",
        phone: merchant.phone || "",
        address: merchant.address || "",
        description: merchant.description || "",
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
      const res = await fetch(`/api/comercio/acceso/${token}/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setError(data?.error || "No se pudieron guardar los datos.");
        return;
      }
      setProfile(data.merchant);
      setFlash(data.message || "Datos guardados.");
      setOpen(false);
    } catch {
      setError("No hay conexión. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const status = profile?.verificationStatus || "PENDIENTE";
  const verified = Boolean(profile?.phoneVerifiedAt);
  const approved = status === "VERIFICADO";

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
            approved
              ? "bg-[#EAF3EC] text-[#004D2E]"
              : status === "RECHAZADO"
              ? "bg-[#FDF0EC] text-[#A22A1A]"
              : "bg-[#FDF2CC] text-[#7A5200]"
          }`}
        >
          {approved ? (
            <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {approved ? "Comercio verificado" : status === "RECHAZADO" ? "Rechazado" : "Verificación pendiente"}
        </span>
      </div>

      <div className="mt-3 space-y-1 text-[12.5px] leading-snug text-[#2A1B2C]">
        <p>
          <span className="font-semibold text-[#7A6A75]">Responsable:</span>{" "}
          {profile?.ownerName || "Sin registrar"}
        </p>
        <p>
          <span className="font-semibold text-[#7A6A75]">WhatsApp:</span>{" "}
          {profile?.phone || "Sin registrar"}
        </p>
        <p>
          <span className="font-semibold text-[#7A6A75]">Dirección:</span>{" "}
          {profile?.address || "Sin registrar"}
        </p>
      </div>

      <div className="mt-3">
        <PhoneVerification
          phone={draft.phone}
          purpose="MERCHANT"
          verified={verified}
          onVerified={() => {
            void load();
            setFlash("WhatsApp del comercio verificado.");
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
        className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#EDE4D7] px-3 text-[12px] font-bold text-[#402B42] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E]"
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        {open ? "Cerrar edición" : "Editar datos del comercio"}
      </button>

      {open && (
        <div className="mt-3 space-y-2">
          {[
            ["name", "Nombre comercial"],
            ["ownerName", "Nombre del responsable"],
            ["ownerCi", "Cédula del responsable"],
            ["legalName", "Razón social"],
            ["nit", "NIT"],
            ["phone", "WhatsApp"],
            ["address", "Dirección"],
            ["description", "Descripción"],
          ].map(([key, label]) => (
            <label key={key} className="block space-y-1">
              <span className="text-[12px] font-semibold text-[#7A6A75]">{label}</span>
              <input
                value={(draft as Record<string, string>)[key] || ""}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, [key]: event.target.value }))
                }
                className={fieldClass}
              />
            </label>
          ))}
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
