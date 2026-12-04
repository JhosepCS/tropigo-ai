"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Gift,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  Save,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import type {
  LoyaltyPrize,
  LoyaltyPrizeKind,
  LoyaltyPrizeTier,
} from "@/lib/loyalty/prizes";

const KIND_LABELS: Record<LoyaltyPrizeKind, string> = {
  ORDER_PERCENT: "% Descuento en pedido",
  ORDER_FIXED: "Bs. Descuento en pedido",
  DELIVERY_FREE: "Envío gratis",
  RIDE_PERCENT: "% Descuento en carrera",
  RIDE_FIXED: "Bs. Descuento en carrera",
  RIDE_PRIORITY: "Carrera rápida prioritaria",
};

const EMPTY_FORM: LoyaltyPrize = {
  id: "",
  title: "",
  description: "",
  kind: "ORDER_PERCENT",
  value: 10,
  minAmount: 20,
  weight: 15,
  emoji: "🎁",
  color: "#10b981",
  tiers: ["FULL"],
};

export function PrizesManager({
  initialPrizes,
}: {
  initialPrizes: LoyaltyPrize[];
}) {
  const router = useRouter();
  const [prizes, setPrizes] = useState<LoyaltyPrize[]>(initialPrizes);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [form, setForm] = useState<LoyaltyPrize>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const persistPrizes = async (
    nextPrizes: LoyaltyPrize[],
    successMsg: string
  ) => {
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch("/api/loyalty/prizes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prizes: nextPrizes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo guardar los premios.");
      }
      setPrizes(data.prizes || nextPrizes);
      setStatus({ type: "ok", text: successMsg });
      router.refresh();
      return true;
    } catch (err: any) {
      setStatus({
        type: "error",
        text: err?.message || "Error al guardar premios.",
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const openAdd = () => {
    setIsAdding(true);
    setEditingIndex(null);
    setForm({
      ...EMPTY_FORM,
      id: `premio_${Date.now()}`,
    });
    setStatus(null);
  };

  const openEdit = (index: number) => {
    setIsAdding(false);
    setEditingIndex(index);
    setForm({ ...prizes[index], tiers: [...prizes[index].tiers] });
    setStatus(null);
  };

  const closeForm = () => {
    setIsAdding(false);
    setEditingIndex(null);
  };

  const toggleTier = (tier: LoyaltyPrizeTier) => {
    setForm((prev) => {
      const exists = prev.tiers.includes(tier);
      const next = exists
        ? prev.tiers.filter((t) => t !== tier)
        : [...prev.tiers, tier];
      return { ...prev, tiers: next.length > 0 ? next : [tier] };
    });
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setStatus({ type: "error", text: "El título del premio es obligatorio." });
      return;
    }

    const cleaned: LoyaltyPrize = {
      ...form,
      id: form.id.trim() || `premio_${Date.now()}`,
      title: form.title.trim(),
      description: form.description.trim() || form.title.trim(),
      value:
        form.kind === "DELIVERY_FREE" || form.kind === "RIDE_PRIORITY"
          ? 0
          : Math.max(0, Number(form.value) || 0),
      minAmount:
        form.kind === "ORDER_PERCENT" || form.kind === "ORDER_FIXED"
          ? Math.max(0, Number(form.minAmount) || 0) || undefined
          : undefined,
      weight: Math.max(1, Math.round(Number(form.weight) || 10)),
      emoji: form.emoji.trim() || "🎁",
      tiers: form.tiers.length > 0 ? form.tiers : ["FULL"],
    };

    const nextList = isAdding
      ? [...prizes, cleaned]
      : prizes.map((p, idx) => (idx === editingIndex ? cleaned : p));

    const ok = await persistPrizes(
      nextList,
      isAdding ? "Premio añadido a la ruleta." : "Premio actualizado."
    );
    if (ok) closeForm();
  };

  const handleDelete = async (index: number) => {
    if (prizes.length <= 1) {
      setStatus({
        type: "error",
        text: "Debe quedar al menos 1 premio en la ruleta.",
      });
      return;
    }
    const target = prizes[index];
    const nextList = prizes.filter((_, i) => i !== index);
    await persistPrizes(nextList, `Premio "${target.title}" eliminado.`);
  };

  const handleReset = async () => {
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch("/api/loyalty/prizes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reset: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Error al restaurar.");
      setPrizes(data.prizes || []);
      closeForm();
      setStatus({ type: "ok", text: "Premios restaurados a los valores predeterminados." });
      router.refresh();
    } catch (err: any) {
      setStatus({ type: "error", text: err?.message || "No se pudo restaurar." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-[#E6D9C8] p-5 shadow-2xs space-y-4 no-print">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-sm font-black text-[#1E1620] flex items-center gap-2">
            <Gift className="w-4 h-4 text-amber-500" />
            Premios de la Ruleta ({prizes.length})
          </h2>
          <p className="text-[11px] text-[#52434E] mt-0.5">
            Añade, edita o elimina los premios disponibles en la primera ruleta y la ruleta final.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6D9C8] bg-white px-3 py-2 text-[11px] font-bold text-slate-600 hover:bg-[#FDF6EC] disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar
          </button>
          <button
            type="button"
            onClick={openAdd}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Añadir premio
          </button>
        </div>
      </div>

      {status && (
        <div
          className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] ${
            status.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {status.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{status.text}</span>
        </div>
      )}

      {(isAdding || editingIndex !== null) && (
        <form
          onSubmit={handleSaveForm}
          className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-[#1E1620]">
              {isAdding ? "Nuevo premio" : "Editar premio"}
            </span>
            <button
              type="button"
              onClick={closeForm}
              className="text-[#786673] hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-[#52434E] mb-1">
                Título del premio
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ej: 10% en tu próximo pedido"
                className="w-full rounded-xl border border-[#E6D9C8] bg-white px-3 py-2 text-xs text-[#1E1620] outline-none focus:border-emerald-500"
                required
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#52434E] mb-1">
                Tipo de premio
              </label>
              <select
                value={form.kind}
                onChange={(e) =>
                  setForm({ ...form, kind: e.target.value as LoyaltyPrizeKind })
                }
                className="w-full rounded-xl border border-[#E6D9C8] bg-white px-3 py-2 text-xs text-[#1E1620] outline-none focus:border-emerald-500"
              >
                {Object.entries(KIND_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#52434E] mb-1">
                Valor (% o Bs.)
              </label>
              <input
                type="number"
                min={0}
                step="1"
                disabled={
                  form.kind === "DELIVERY_FREE" || form.kind === "RIDE_PRIORITY"
                }
                value={form.value}
                onChange={(e) =>
                  setForm({ ...form, value: Number(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-[#E6D9C8] bg-white px-3 py-2 text-xs text-[#1E1620] outline-none focus:border-emerald-500 disabled:bg-[#E6D9C8]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-[#52434E] mb-1">
                Descripción corta
              </label>
              <input
                type="text"
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Detalle que verá el cliente al ganar"
                className="w-full rounded-xl border border-[#E6D9C8] bg-white px-3 py-2 text-xs text-[#1E1620] outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#52434E] mb-1">
                Consumo mín. (Bs.)
              </label>
              <input
                type="number"
                min={0}
                disabled={
                  form.kind !== "ORDER_PERCENT" && form.kind !== "ORDER_FIXED"
                }
                value={form.minAmount ?? 0}
                onChange={(e) =>
                  setForm({ ...form, minAmount: Number(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-[#E6D9C8] bg-white px-3 py-2 text-xs text-[#1E1620] outline-none focus:border-emerald-500 disabled:bg-[#E6D9C8]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#52434E] mb-1">
                  Peso
                </label>
                <input
                  type="number"
                  min={1}
                  value={form.weight}
                  onChange={(e) =>
                    setForm({ ...form, weight: Number(e.target.value) || 1 })
                  }
                  className="w-full rounded-xl border border-[#E6D9C8] bg-white px-2 py-2 text-xs text-[#1E1620] outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#52434E] mb-1">
                  Emoji
                </label>
                <input
                  type="text"
                  value={form.emoji}
                  onChange={(e) => setForm({ ...form, emoji: e.target.value })}
                  className="w-full rounded-xl border border-[#E6D9C8] bg-white px-2 py-2 text-xs text-center outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#52434E] mb-1">
                  Color
                </label>
                <input
                  type="color"
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  className="w-full h-[34px] rounded-xl border border-[#E6D9C8] bg-white p-0.5 cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[10px] font-bold uppercase text-[#52434E]">
                Disponible en:
              </span>
              <button
                type="button"
                onClick={() => toggleTier("FIRST")}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                  form.tiers.includes("FIRST")
                    ? "bg-orange-500 text-white border-orange-500"
                    : "bg-white text-slate-600 border-[#E6D9C8]"
                }`}
              >
                1ra Ruleta
              </button>
              <button
                type="button"
                onClick={() => toggleTier("FULL")}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                  form.tiers.includes("FULL")
                    ? "bg-amber-500 text-white border-amber-500"
                    : "bg-white text-slate-600 border-[#E6D9C8]"
                }`}
              >
                Ruleta Final
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeForm}
                className="rounded-xl border border-[#E6D9C8] bg-white px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-[#FDF6EC]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Guardar premio
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
        {prizes.map((prize, index) => (
          <div
            key={`${prize.id}-${index}`}
            className="flex items-start justify-between gap-2 rounded-2xl border border-[#E6D9C8] bg-[#FDF6EC]/70 p-3"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs text-white"
                  style={{ backgroundColor: prize.color }}
                >
                  {prize.emoji}
                </span>
                <p className="truncate text-xs font-bold text-[#1E1620]">
                  {prize.title}
                </p>
              </div>
              <p className="text-[11px] text-[#52434E] line-clamp-2">
                {prize.description}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px]">
                <span className="rounded-md bg-white border border-[#E6D9C8] px-1.5 py-0.5 font-semibold text-slate-600">
                  {KIND_LABELS[prize.kind]}
                  {prize.value > 0 ? ` (${prize.value})` : ""}
                </span>
                <span className="rounded-md bg-white border border-[#E6D9C8] px-1.5 py-0.5 font-semibold text-slate-600">
                  Peso: {prize.weight}
                </span>
                {prize.tiers.includes("FIRST") && (
                  <span className="rounded-md bg-orange-100 px-1.5 py-0.5 font-bold text-orange-700">
                    1ra Ruleta
                  </span>
                )}
                {prize.tiers.includes("FULL") && (
                  <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-bold text-amber-700">
                    Final
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => openEdit(index)}
                title="Editar premio"
                className="rounded-lg p-1.5 text-[#52434E] hover:bg-white hover:text-emerald-600"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleDelete(index)}
                disabled={saving || prizes.length <= 1}
                title="Eliminar premio"
                className="rounded-lg p-1.5 text-[#52434E] hover:bg-white hover:text-red-600 disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
