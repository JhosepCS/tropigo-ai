import { prisma } from "../../prisma";
import { IAssistantTool } from "./types";

export const catalogTool: IAssistantTool = {
  name: "consultar_catalogo",
  description:
    "Consulta el catálogo oficial de productos y platos disponibles en los comercios de Ivirgarzama con precios en Bolivianos (Bs.).",
  parameters: {
    type: "object",
    properties: {
      comercio: {
        type: "string",
        description: "Nombre del comercio o restaurante a consultar (ej: 'El Pahuichi', 'Doña Julia', 'Farmacia Bolivia').",
      },
      categoria: {
        type: "string",
        description: "Categoría de producto (ej: 'Platos Broaster', 'Almuerzos y Platos Típicos', 'Bebidas').",
      },
      buscar: {
        type: "string",
        description: "Término de búsqueda de producto (ej: 'pollo', 'pique', 'majadito', 'paracetamol').",
      },
      soloDisponibles: {
        type: "boolean",
        description: "Si es true, solo retorna platos con disponibilidad activa en cocina. Por defecto true.",
      },
    },
  },
  async execute(args: {
    comercio?: string;
    categoria?: string;
    buscar?: string;
    soloDisponibles?: boolean;
  }) {
    try {
      const whereClause: any = {};

      if (args.soloDisponibles !== false) {
        whereClause.isAvailable = true;
      }

      const andFilters: any[] = [];

      if (args.comercio && args.comercio.trim()) {
        const comTerm = args.comercio.trim();
        andFilters.push({
          merchant: { name: { contains: comTerm, mode: "insensitive" } },
        });
      }

      if (args.categoria && args.categoria.trim()) {
        const catTerm = args.categoria.trim();
        andFilters.push({
          OR: [
            { category: { contains: catTerm, mode: "insensitive" } },
            { productCategory: { name: { contains: catTerm, mode: "insensitive" } } },
          ],
        });
      }

      if (args.buscar && args.buscar.trim()) {
        const search = args.buscar.trim();
        const normalized = search
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase();

        // "Insumos" no es el nombre de un producto: es una intención de compra.
        // Se traduce a abarrotes, limpieza, cuidado personal y frescos.
        const isSupplies = /insumo|abarrote|mercado|despensa|super|compra/.test(
          normalized
        );

        andFilters.push(
          isSupplies
            ? {
                OR: [
                  { category: { contains: "abarrote", mode: "insensitive" } },
                  { category: { contains: "limpieza", mode: "insensitive" } },
                  { category: { contains: "cuidado", mode: "insensitive" } },
                  { category: { contains: "fresco", mode: "insensitive" } },
                  { category: { contains: "bebida", mode: "insensitive" } },
                  { category: { contains: "snack", mode: "insensitive" } },
                  { category: { contains: "enlatado", mode: "insensitive" } },
                  { category: { contains: "panader", mode: "insensitive" } },
                  { category: { contains: "bebé", mode: "insensitive" } },
                  { category: { contains: "bebe", mode: "insensitive" } },
                  { category: { contains: "mascota", mode: "insensitive" } },
                  { merchant: { name: { contains: "mercado", mode: "insensitive" } } },
                  { merchant: { category: { contains: "abarrote", mode: "insensitive" } } },
                  { productCategory: { name: { contains: "abarrote", mode: "insensitive" } } },
                  { productCategory: { name: { contains: "limpieza", mode: "insensitive" } } },
                  { name: { contains: search, mode: "insensitive" } },
                  { description: { contains: search, mode: "insensitive" } },
                ],
              }
            : {
                OR: [
                  { name: { contains: search, mode: "insensitive" } },
                  { description: { contains: search, mode: "insensitive" } },
                ],
              }
        );
      }

      if (andFilters.length > 0) {
        whereClause.AND = andFilters;
      }

      const products = await prisma.product.findMany({
        where: whereClause,
        include: {
          merchant: true,
          productCategory: true,
          variants: { where: { isAvailable: true } },
          optionGroups: { include: { items: true } },
        },
        orderBy: [{ price: "asc" }],
        take: 60,
      });

      // Mercado TropiGO primero: es el catálogo de abarrotes e insumos.
      const isMarket = (m: { name: string; category?: string | null }) =>
        /mercado|market|super|despensa|minimarket|abarrote/i.test(
          `${m.name} ${m.category ?? ""}`
        );
      const prioritized = products
        .sort((a, b) => {
          const marketA = isMarket(a.merchant) ? 0 : 1;
          const marketB = isMarket(b.merchant) ? 0 : 1;
          if (marketA !== marketB) return marketA - marketB;
          return a.price - b.price;
        })
        .slice(0, 15);

      if (prioritized.length === 0) {
        return {
          total: 0,
          mensaje:
            "No se encontraron platos o productos disponibles que coincidan con la búsqueda en los comercios de Ivirgarzama.",
          productos: [],
        };
      }

      const formatted = prioritized.map((p) => {
        const cleanProductName = p.name.replace(/^\[DEMO\]\s*/i, "");
        const cleanMerchantName = p.merchant.name.replace(/^\[DEMO\]\s*/i, "");

        return {
          id: p.id,
          nombre: cleanProductName,
          comercio: cleanMerchantName,
          comercioId: p.merchantId,
          comercioAbierto: p.merchant.isOpen,
          categoria: p.productCategory?.name || p.category || "General",
          precioBs: p.price,
          precioTexto: `${p.price.toFixed(2)} Bs.`,
          disponible: p.isAvailable,
          tiempoPreparacionMinutos: p.preparationMinutes || 15,
          descripcion: p.description,
          variantes: p.variants.map((v) => ({
            nombre: v.name,
            precioBs: v.finalPrice,
          })),
          opciones: p.optionGroups.map((og) => ({
            grupo: og.name,
            opciones: og.items.map((it) => ({
              nombre: it.name,
              precioAdicionalBs: it.additionalPrice,
            })),
          })),
        };
      });

      return {
        total: formatted.length,
        mensaje: `Se encontraron ${formatted.length} productos en el catálogo oficial de TropiGO:`,
        productos: formatted,
      };
    } catch (err: any) {
      console.error("[Tool: consultar_catalogo] Error:", err);
      return {
        error: `Error al consultar catálogo de productos: ${err.message}`,
        productos: [],
      };
    }
  },
};
