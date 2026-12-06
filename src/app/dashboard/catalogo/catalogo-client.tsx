"use client";

import { useState } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ImageUploader } from "@/components/ui/image-uploader";
import {
  Store,
  UtensilsCrossed,
  Search,
  MapPin,
  Phone,
  CheckCircle2,
  XCircle,
  DollarSign,
  Tag,
  Plus,
  Image as ImageIcon,
  Clock,
  ExternalLink,
  Power,
  Sparkles,
  Percent,
  Calendar,
  ArrowLeft,
  Pencil,
} from "lucide-react";

export function CatalogoClient({
  merchants,
  products: initialProducts,
  initialPromotions = [],
}: {
  merchants: any[];
  products: any[];
  initialPromotions?: any[];
}) {
  const [activeTab, setActiveTab] = useState<"comercios" | "productos" | "promociones">("comercios");
  const [viewingMerchantId, setViewingMerchantId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [products, setProducts] = useState<any[]>(initialProducts);
  const [promotions, setPromotions] = useState<any[]>(initialPromotions);

  // Modal nuevo producto
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [togglingProductId, setTogglingProductId] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const [selectedMerchantId, setSelectedMerchantId] = useState(merchants[0]?.id || "");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("Platos Fuertes");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [preparationMinutes, setPreparationMinutes] = useState("15");
  const [isAvailable, setIsAvailable] = useState(true);

  // Modal nueva promoción
  const [isPromoModalOpen, setIsPromoModalOpen] = useState(false);
  const [isSubmittingPromo, setIsSubmittingPromo] = useState(false);
  const [promoTitle, setPromoTitle] = useState("");
  const [promoDescription, setPromoDescription] = useState("");
  const [promoDiscount, setPromoDiscount] = useState("10");
  const [promoMerchantId, setPromoMerchantId] = useState("");
  const [promoStart, setPromoStart] = useState("11:00");
  const [promoEnd, setPromoEnd] = useState("23:00");
  const [promoAnnounce, setPromoAnnounce] = useState(true);
  const [promoMessage, setPromoMessage] = useState("");

  const filteredMerchants = merchants.filter(
    (m) =>
      m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (m.category && m.category.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.merchant?.name && p.merchant.name.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.category && p.category.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const handleSaveProductEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setIsSavingEdit(true);
    try {
      const res = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingProduct.id,
          name: editingProduct.name,
          price: Number(editingProduct.price),
          category: editingProduct.category,
          description: editingProduct.description,
          imageUrl: editingProduct.imageUrl,
          isAvailable: editingProduct.isAvailable,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Error al actualizar producto.");
      setProducts((prev) =>
        prev.map((p) => (p.id === editingProduct.id ? { ...p, ...data.product } : p))
      );
      setEditingProduct(null);
    } catch (err: any) {
      alert(err?.message || "No se pudo actualizar el producto.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleToggleProductAvailability = async (productId: string, current: boolean) => {
    setTogglingProductId(productId);
    const nextVal = !current;

    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, isAvailable: nextVal } : p))
    );

    try {
      const res = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: productId, isAvailable: nextVal }),
      });
      if (!res.ok) {
        setProducts((prev) =>
          prev.map((p) => (p.id === productId ? { ...p, isAvailable: current } : p))
        );
        alert("Error al actualizar disponibilidad.");
      }
    } catch {
      setProducts((prev) =>
        prev.map((p) => (p.id === productId ? { ...p, isAvailable: current } : p))
      );
    } finally {
      setTogglingProductId(null);
    }
  };

  const handleTogglePromo = async (promoId: string, current: boolean) => {
    const nextVal = !current;
    setPromotions((prev) =>
      prev.map((p) => (p.id === promoId ? { ...p, isActive: nextVal } : p))
    );

    try {
      await fetch("/api/admin/promotions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: promoId, isActive: nextVal }),
      });
    } catch {
      setPromotions((prev) =>
        prev.map((p) => (p.id === promoId ? { ...p, isActive: current } : p))
      );
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          merchantId: selectedMerchantId,
          name,
          price: Number(price),
          category,
          description,
          imageUrl: imageUrl.trim() || null,
          preparationMinutes: Number(preparationMinutes) || 15,
          isAvailable,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al crear producto");

      setProducts((prev) => [data.product, ...prev]);
      setIsModalOpen(false);
      setName("");
      setPrice("");
      setDescription("");
      setImageUrl("");
      setActiveTab("productos");
    } catch (err: any) {
      alert(err.message || "Error al registrar producto");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingPromo(true);

    try {
      const res = await fetch("/api/admin/promotions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: promoTitle,
          description: promoDescription,
          discountPercent: Number(promoDiscount) || 0,
          merchantId: promoMerchantId || null,
          scheduleStart: promoStart,
          scheduleEnd: promoEnd,
          autoAnnounce: promoAnnounce,
          announceMessage: promoMessage || `¡Hoy tenemos ${promoTitle}!`,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al crear promoción");

      setPromotions((prev) => [data.promotion, ...prev]);
      setIsPromoModalOpen(false);
      setPromoTitle("");
      setPromoDescription("");
      setPromoMessage("");
      setActiveTab("promociones");
    } catch (err: any) {
      alert(err.message || "Error al registrar promoción");
    } finally {
      setIsSubmittingPromo(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Barra superior estilo PedidosYa con paleta TropiGO */}
      <div className="rounded-3xl bg-gradient-to-r from-emerald-600 to-emerald-500 p-5 sm:p-6 text-white shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-100">
                Catálogo TropiGO · Ivirgarzama
              </span>
              <h2 className="text-lg sm:text-xl font-black tracking-tight">
                Restaurantes, Menús y Promociones
              </h2>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 md:max-w-xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#786673] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar locales, platos o promos..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-full bg-white text-[#1E1620] placeholder:text-[#786673] pl-10 pr-4 py-2.5 text-xs font-medium shadow-xs outline-none focus:ring-2 focus:ring-emerald-200"
              />
            </div>
            {activeTab === "promociones" ? (
              <Button
                variant="secondary"
                size="md"
                leftIcon={<Sparkles className="w-4 h-4" />}
                onClick={() => setIsPromoModalOpen(true)}
                className="rounded-full bg-white text-emerald-700 hover:bg-emerald-50 font-bold shadow-xs shrink-0"
              >
                Nueva Promo
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="md"
                leftIcon={<Plus className="w-4 h-4" />}
                onClick={() => setIsModalOpen(true)}
                className="rounded-full bg-white text-emerald-700 hover:bg-emerald-50 font-bold shadow-xs shrink-0"
              >
                Añadir Plato
              </Button>
            )}
          </div>
        </div>

        {/* Pills de navegación estilo PedidosYa */}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            onClick={() => {
              setActiveTab("comercios");
              setViewingMerchantId(null);
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all ${
              activeTab === "comercios"
                ? "bg-white text-emerald-700 shadow-xs"
                : "bg-white/15 text-white hover:bg-white/25"
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            <span>Restaurantes ({merchants.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("productos")}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all ${
              activeTab === "productos"
                ? "bg-white text-emerald-700 shadow-xs"
                : "bg-white/15 text-white hover:bg-white/25"
            }`}
          >
            <UtensilsCrossed className="w-3.5 h-3.5" />
            <span>Todos los Platos ({products.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("promociones")}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all ${
              activeTab === "promociones"
                ? "bg-white text-emerald-700 shadow-xs"
                : "bg-white/15 text-white hover:bg-white/25"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Todas las Promociones ({promotions.length})</span>
          </button>
        </div>
      </div>

      {/* Vista de Comercios (Lista o Detalle Individual) */}
      {activeTab === "comercios" && !viewingMerchantId && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredMerchants.map((m) => {
            const mPromos = promotions.filter((p) => p.merchantId === m.id && p.isActive).length;
            const mProds = products.filter((p) => p.merchantId === m.id).length;
            return (
              <Card
                key={m.id}
                onClick={() => setViewingMerchantId(m.id)}
                className="cursor-pointer hover:border-emerald-400 dark:hover:border-emerald-600 transition-all flex flex-col justify-between"
              >
                {m.imageUrl && (
                  <div className="h-32 w-full overflow-hidden bg-[#E6D9C8] dark:bg-slate-800">
                    <img src={m.imageUrl} alt={m.name} className="w-full h-full object-cover" />
                  </div>
                )}
                <CardHeader className="bg-[#FDF6EC]/70 dark:bg-slate-800/40 pb-3 flex flex-row items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-[#786673] dark:text-[#52434E] uppercase">
                      {m.category}
                    </span>
                    <CardTitle className="text-base text-[#1E1620] dark:text-white">{m.name}</CardTitle>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      m.isOpen
                        ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                        : "bg-[#E6D9C8] dark:bg-slate-800 text-slate-600 dark:text-[#786673]"
                    }`}
                  >
                    {m.isOpen ? "Abierto" : "Cerrado"}
                  </span>
                </CardHeader>

                <CardContent className="p-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <p className="flex items-center gap-1.5 truncate">
                    <MapPin className="w-3.5 h-3.5 text-[#786673] shrink-0" />
                    <span>{m.address || "Ivirgarzama Centro"}</span>
                  </p>
                  {m.phone && (
                    <p className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-[#786673]" />
                      <span>{m.phone}</span>
                    </p>
                  )}
                  <div className="pt-2 border-t border-[#E6D9C8] dark:border-slate-800 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#52434E] dark:text-[#786673]">
                      {mProds} platos · {mPromos} promos
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                      Ver menú →
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Vista Individual de Restaurante: Catálogo, Menú y Promociones */}
      {activeTab === "comercios" && viewingMerchantId && (() => {
        const merchant = merchants.find((m) => m.id === viewingMerchantId);
        if (!merchant) return null;
        const mProducts = products.filter((p) => p.merchantId === merchant.id);
        const mPromos = promotions.filter((p) => p.merchantId === merchant.id);

        return (
          <div className="space-y-5">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E6D9C8] dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setViewingMerchantId(null)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:text-emerald-700"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Volver a todos los restaurantes
                </button>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-black text-[#1E1620] dark:text-white">{merchant.name}</h2>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#E6D9C8] dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {merchant.category}
                  </span>
                </div>
                <p className="text-xs text-[#52434E] flex items-center gap-3">
                  <span>{merchant.address || "Ivirgarzama Centro"}</span>
                  {merchant.phone && <span>· Tel: {merchant.phone}</span>}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  onClick={() => {
                    setSelectedMerchantId(merchant.id);
                    setIsModalOpen(true);
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" /> Añadir plato
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setPromoMerchantId(merchant.id);
                    setIsPromoModalOpen(true);
                  }}
                  className="bg-amber-500 hover:bg-amber-600 text-white text-xs"
                >
                  <Percent className="w-3.5 h-3.5 mr-1" /> Añadir promo
                </Button>
              </div>
            </div>

            {/* Promociones del restaurante */}
            <div className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#52434E] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Promociones de {merchant.name} ({mPromos.length})
              </h3>
              {mPromos.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#E6D9C8] dark:border-slate-800 p-4 text-xs text-[#52434E]">
                  Este restaurante no tiene promociones registradas aún.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {mPromos.map((pr) => (
                    <div
                      key={pr.id}
                      className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 p-3 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-xs font-bold text-[#1E1620] dark:text-white">{pr.title}</p>
                        {pr.description && <p className="text-[11px] text-[#52434E]">{pr.description}</p>}
                      </div>
                      <span className="text-xs font-black text-amber-600 shrink-0">
                        -{pr.discountPercent}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Menú / Catálogo del restaurante */}
            <div className="space-y-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#52434E] flex items-center gap-1.5">
                <UtensilsCrossed className="w-3.5 h-3.5 text-emerald-600" />
                Menú y Catálogo ({mProducts.length})
              </h3>
              {mProducts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#E6D9C8] dark:border-slate-800 p-6 text-center text-xs text-[#52434E]">
                  No hay platos registrados en este restaurante todavía.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {mProducts.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl border border-[#E6D9C8] dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {p.imageUrl ? (
                          <img src={p.imageUrl} alt={p.name} className="w-12 h-12 rounded-lg object-cover shrink-0" />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-[#E6D9C8] dark:bg-slate-800 flex items-center justify-center shrink-0">
                            <UtensilsCrossed className="w-4 h-4 text-[#786673]" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#1E1620] dark:text-white truncate">{p.name}</p>
                          <p className="text-[10px] text-[#52434E]">{p.category}</p>
                          <p className="text-xs font-black text-emerald-600 mt-0.5">
                            {Number(p.price).toFixed(2)} Bs.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditingProduct({ ...p })}
                          title="Editar precio y detalles"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={togglingProductId === p.id}
                          onClick={() => handleToggleProductAvailability(p.id, p.isAvailable)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 ${
                            p.isAvailable
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-[#E6D9C8] text-[#52434E]"
                          }`}
                        >
                          {p.isAvailable ? "Disponible" : "Agotado"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Vista de Productos */}
      {activeTab === "productos" && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E6D9C8]/80 dark:border-slate-800 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
              <thead className="bg-[#FDF6EC] dark:bg-slate-800/60 text-[10px] uppercase font-bold text-[#786673] dark:text-[#786673] border-b border-[#E6D9C8] dark:border-slate-800">
                <tr>
                  <th className="p-3.5">Foto</th>
                  <th className="p-3.5">Plato / Producto</th>
                  <th className="p-3.5">Comercio</th>
                  <th className="p-3.5">Categoría</th>
                  <th className="p-3.5">Precio (Bs.)</th>
                  <th className="p-3.5 text-right">Estado / Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredProducts.map((p) => {
                  const isToggling = togglingProductId === p.id;

                  return (
                    <tr key={p.id} className="hover:bg-[#FDF6EC]/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="p-3.5">
                        {p.imageUrl ? (
                          <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#E6D9C8] dark:border-slate-700 bg-[#E6D9C8] dark:bg-slate-800 shrink-0">
                            <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-[#FDF6EC] dark:bg-slate-800/50 flex items-center justify-center text-[#786673]">
                            <UtensilsCrossed className="w-5 h-5" />
                          </div>
                        )}
                      </td>
                      <td className="p-3.5 font-bold text-[#1E1620] dark:text-white">
                        <div>
                          <p>{p.name}</p>
                          {p.description && (
                            <p className="text-[11px] font-normal text-[#786673] dark:text-[#52434E] truncate max-w-xs">
                              {p.description}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5 text-[#52434E] dark:text-slate-300 font-medium">
                        {p.merchant?.name || "Sin comercio"}
                      </td>
                      <td className="p-3.5 text-[#52434E] dark:text-[#786673]">
                        <span className="px-2 py-0.5 rounded-md bg-[#E6D9C8] dark:bg-slate-800 text-[11px] font-semibold">
                          {p.category || "General"}
                        </span>
                      </td>
                      <td className="p-3.5 font-black text-[#1E1620] dark:text-white text-sm">
                        {Number(p.price || 0).toFixed(2)} Bs.
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingProduct({ ...p })}
                            className="text-[10px] font-bold px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3" />
                            Editar
                          </button>
                          <button
                            onClick={() => handleToggleProductAvailability(p.id, p.isAvailable)}
                            disabled={isToggling}
                            className={`text-[10px] font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1 transition-all ${
                              p.isAvailable
                                ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200"
                              : "bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300 hover:bg-red-200"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              p.isAvailable ? "bg-emerald-500" : "bg-red-500"
                            }`}
                          />
                          <span>{p.isAvailable ? "Disponible" : "Agotado"}</span>
                        </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Vista de Promociones (Mejora A5) */}
      {activeTab === "promociones" && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/60 text-xs text-emerald-900 dark:text-emerald-300 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Las promociones activas se anuncian automáticamente a los clientes por WhatsApp y se inyectan en el cerebro de TropiBot en tiempo real.
              </span>
            </div>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setIsPromoModalOpen(true)}
            >
              Nueva Promo
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {promotions.map((promo) => (
              <Card key={promo.id} className="hover:border-emerald-300 dark:hover:border-emerald-700 transition-all flex flex-col justify-between">
                <CardHeader className="bg-[#FDF6EC]/70 dark:bg-slate-800/40 pb-3 flex flex-row items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider block">
                      {promo.discountPercent ? `${promo.discountPercent}% OFF` : "Especial"}
                    </span>
                    <CardTitle className="text-base text-[#1E1620] dark:text-white">{promo.title}</CardTitle>
                    <p className="text-[11px] text-[#52434E] dark:text-[#786673]">
                      {promo.merchant?.name || "Aplica a todos los comercios"}
                    </p>
                  </div>
                  <button
                    onClick={() => handleTogglePromo(promo.id, promo.isActive)}
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      promo.isActive
                        ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                        : "bg-[#E6D9C8] dark:bg-slate-800 text-slate-600 dark:text-[#786673] border-[#E6D9C8] dark:border-slate-700"
                    }`}
                  >
                    {promo.isActive ? "Activa" : "Pausada"}
                  </button>
                </CardHeader>

                <CardContent className="p-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  {promo.description && (
                    <p className="text-slate-600 dark:text-slate-300">{promo.description}</p>
                  )}
                  <div className="space-y-1 text-[11px] border-t border-[#E6D9C8] dark:border-slate-800 pt-2 text-[#52434E] dark:text-[#786673]">
                    <p className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#786673]" />
                      <span>Horario: {promo.scheduleStart || "11:00"} a {promo.scheduleEnd || "23:00"}</span>
                    </p>
                    {promo.announceMessage && (
                      <p className="text-emerald-700 dark:text-emerald-400 italic">
                        &quot;{promo.announceMessage}&quot;
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Modal para Añadir Producto */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Añadir Producto o Plato al Menú"
        description="Ingresa los datos del plato, precio oficial en Bs. y foto para que la IA lo recomiende a los clientes."
        maxWidth="lg"
      >
        <form onSubmit={handleCreateProduct} className="space-y-4 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-[#52434E] dark:text-slate-200">Comercio Afiliado *</label>
            <select
              value={selectedMerchantId}
              onChange={(e) => setSelectedMerchantId(e.target.value)}
              required
              className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 text-[#1E1620] dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
            >
              {merchants.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.category})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-[#52434E] dark:text-slate-200">Nombre del Plato / Producto *</label>
              <input
                type="text"
                required
                placeholder="Ej: Cuarto de Pollo a la Broaster"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 text-[#1E1620] dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-[#52434E] dark:text-slate-200">Precio Oficial (Bs.) *</label>
              <input
                type="number"
                step="0.5"
                min="1"
                required
                placeholder="Ej: 25.00"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 text-[#1E1620] dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-[#52434E] dark:text-slate-200">Categoría del Plato</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 text-[#1E1620] dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="Platos Fuertes">Platos Fuertes</option>
                <option value="Pollos & Broaster">Pollos & Broaster</option>
                <option value="Parrilladas & Carnes">Parrilladas & Carnes</option>
                <option value="Pizzas & Pastas">Pizzas & Pastas</option>
                <option value="Hamburguesas & Snacks">Hamburguesas & Snacks</option>
                <option value="Bebidas & Refrescos">Bebidas & Refrescos</option>
                <option value="Postres & Helados">Postres & Helados</option>
                <option value="General">General</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-[#52434E] dark:text-slate-200">Tiempo de Preparación (min)</label>
              <input
                type="number"
                min="1"
                max="120"
                value={preparationMinutes}
                onChange={(e) => setPreparationMinutes(e.target.value)}
                className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 text-[#1E1620] dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Subida de Foto del Producto con File Uploader */}
          <ImageUploader
            value={imageUrl}
            onChange={setImageUrl}
            label="Foto del Producto o Plato"
            helperText="Sube la foto del plato desde tu dispositivo (JPG/PNG) o pega un enlace. La IA la enviará a los clientes por WhatsApp."
          />

          <div className="space-y-1">
            <label className="font-semibold text-[#52434E] dark:text-slate-200">Descripción o Guarnición</label>
            <textarea
              rows={2}
              placeholder="Ej: Acompañado de papas fritas, arroz, ensalada fresca y salsas tropicales..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 text-[#1E1620] dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="isAvailableCheckbox"
              checked={isAvailable}
              onChange={(e) => setIsAvailable(e.target.checked)}
              className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
            />
            <label htmlFor="isAvailableCheckbox" className="font-semibold text-[#52434E] dark:text-slate-200 select-none">
              Marcar como disponible para pedidos inmediatos
            </label>
          </div>

          <div className="pt-3 border-t border-[#E6D9C8] dark:border-slate-800 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
            >
              Guardar en Catálogo
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal para Crear Promoción (Mejora A5) */}
      <Modal
        isOpen={isPromoModalOpen}
        onClose={() => setIsPromoModalOpen(false)}
        title="Crear Promoción u Oferta Especial"
        description="Configura una promoción por día/hora. TropiBot la anunciará activamente por WhatsApp."
        maxWidth="lg"
      >
        <form onSubmit={handleCreatePromo} className="space-y-4 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-[#52434E] dark:text-slate-200">Título de la Promoción *</label>
            <input
              type="text"
              required
              placeholder="Ej: Miércoles de Alitas 2x1, Combo Familiar"
              value={promoTitle}
              onChange={(e) => setPromoTitle(e.target.value)}
              className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 text-[#1E1620] dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-[#52434E] dark:text-slate-200">Descuento (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                placeholder="10"
                value={promoDiscount}
                onChange={(e) => setPromoDiscount(e.target.value)}
                className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 text-[#1E1620] dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-[#52434E] dark:text-slate-200">Comercio Específico (Opcional)</label>
              <select
                value={promoMerchantId}
                onChange={(e) => setPromoMerchantId(e.target.value)}
                className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 text-[#1E1620] dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">Aplica a todos los comercios</option>
                {merchants.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-[#52434E] dark:text-slate-200">Hora Inicio</label>
              <input
                type="time"
                value={promoStart}
                onChange={(e) => setPromoStart(e.target.value)}
                className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 text-[#1E1620] dark:text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-[#52434E] dark:text-slate-200">Hora Fin</label>
              <input
                type="time"
                value={promoEnd}
                onChange={(e) => setPromoEnd(e.target.value)}
                className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 text-[#1E1620] dark:text-white"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-[#52434E] dark:text-slate-200">Mensaje para WhatsApp</label>
            <textarea
              rows={2}
              placeholder="Ej: 🔥 ¡Hoy tenemos 2x1 en alitas en Pollos El Pahuichi! Pide ahora y acumula sellos en tu tarjeta."
              value={promoMessage}
              onChange={(e) => setPromoMessage(e.target.value)}
              className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 text-[#1E1620] dark:text-white"
            />
          </div>

          <div className="pt-3 border-t border-[#E6D9C8] dark:border-slate-800 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsPromoModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmittingPromo}
            >
              Crear Promoción
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Editar Producto / Precio */}
      <Modal
        isOpen={Boolean(editingProduct)}
        onClose={() => setEditingProduct(null)}
        title="Editar Producto y Precio"
      >
        {editingProduct && (
          <form onSubmit={handleSaveProductEdit} className="space-y-4 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-[#52434E] dark:text-slate-200">Nombre *</label>
              <input
                type="text"
                required
                value={editingProduct.name}
                onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 text-[#1E1620] dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-[#52434E] dark:text-slate-200">Precio (Bs.) *</label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  required
                  value={editingProduct.price}
                  onChange={(e) => setEditingProduct({ ...editingProduct, price: e.target.value })}
                  className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 font-black text-emerald-700 dark:text-emerald-400"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-[#52434E] dark:text-slate-200">Categoría</label>
                <input
                  type="text"
                  value={editingProduct.category || ""}
                  onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                  className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 text-[#1E1620] dark:text-white"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-[#52434E] dark:text-slate-200">Descripción</label>
              <textarea
                rows={2}
                value={editingProduct.description || ""}
                onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                className="w-full bg-[#FDF6EC] dark:bg-slate-800 border border-[#E6D9C8] dark:border-slate-700 rounded-xl px-3 py-2 text-[#1E1620] dark:text-white"
              />
            </div>

            <div className="pt-3 border-t border-[#E6D9C8] dark:border-slate-800 flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditingProduct(null)}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" size="sm" isLoading={isSavingEdit}>
                Guardar Cambios
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
