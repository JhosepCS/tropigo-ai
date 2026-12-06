import { prisma } from "../../prisma";
import { IAssistantTool } from "./types";

/**
 * Devuelve las fotos reales del catálogo. El canal las envía como imágenes de
 * WhatsApp y las guarda en el CRM.
 *
 * `merchantNameOrId` es opcional: si el cliente solo dice "muéstrame fotos" o
 * "el menú", se devuelve una selección de los platos con foto de todos los
 * comercios abiertos.
 */
export const catalogVisualTool: IAssistantTool = {
  name: "mostrar_catalogo_visual",
  description:
    "Consulta y devuelve fotos y precios reales del menú de Ivirgarzama. " +
    "Úsala cuando el cliente pida 'ver fotos de la comida', 'el menú con fotos', 'muéstrame el catálogo' o quiera ver la presentación de un plato. " +
    "Puedes llamarla sin comercio para mostrar los platos destacados con foto.",
  parameters: {
    type: "object",
    properties: {
      merchantNameOrId: {
        type: "string",
        description:
          "Nombre o ID opcional del restaurante (ej: 'Pollos Don Mario', 'Pizzería Venecia'). Si se omite, muestra los platos destacados de todos los comercios abiertos.",
      },
      categoria: {
        type: "string",
        description:
          "Categoría opcional (ej: 'pollos', 'pizzas', 'bebidas', 'hamburguesas').",
      },
    },
    required: [],
  },
  execute: async (args: {
    merchantNameOrId?: string;
    categoria?: string;
  }) => {
    try {
      const term = (args.merchantNameOrId || "").trim();
      const category = (args.categoria || "").trim();

      let merchant: {
        id: string;
        name: string;
        description: string | null;
        address: string | null;
      } | null = null;

      if (term && !/^(todos|todo|cat[aá]logo|men[uú])$/i.test(term)) {
        merchant = await prisma.merchant.findFirst({
          where: {
            isOpen: true,
            OR: [
              { id: term },
              { name: { contains: term, mode: "insensitive" } },
            ],
          },
          select: {
            id: true,
            name: true,
            description: true,
            address: true,
          },
        });
      }

      const products = await prisma.product.findMany({
        where: {
          isAvailable: true,
          merchant: {
            isOpen: true,
            ...(merchant ? { id: merchant.id } : {}),
          },
          ...(category
            ? {
                OR: [
                  { category: { contains: category, mode: "insensitive" } },
                  {
                    productCategory: {
                      name: { contains: category, mode: "insensitive" },
                    },
                  },
                ],
              }
            : {}),
        },
        include: {
          merchant: { select: { name: true } },
          images: {
            select: { imageUrl: true },
            take: 1,
          },
        },
        orderBy: [{ order: "asc" }, { price: "asc" }],
        take: 40,
      });

      // Las fotos son lo más importante para este catálogo: los productos con
      // imagen van primero y los que no tienen foto quedan al final.
      products.sort((a, b) => {
        const aHas = Boolean(a.images[0]?.imageUrl || a.imageUrl);
        const bHas = Boolean(b.images[0]?.imageUrl || b.imageUrl);
        if (aHas !== bHas) return aHas ? -1 : 1;
        return a.order - b.order || a.price - b.price;
      });

      if (products.length === 0) {
        return {
          encontrado: false,
          comercio: merchant?.name || "TropiGO",
          productos: [],
          mensaje: merchant
            ? `El restaurante ${merchant.name} no tiene platos disponibles con esos filtros en este momento.`
            : "No hay platos disponibles con foto en este momento. Consulta el catálogo completo.",
          instruccionParaIA:
            "No inventes platos ni fotos. Ofrece consultar el catálogo por nombre o por categoría, sin enviar enlaces.",
        };
      }

      // Se muestran hasta 10 opciones, siempre priorizando las que tienen foto.
      const items = products.slice(0, 10).map((p) => {
        const rawImage = p.images[0]?.imageUrl || p.imageUrl || null;
        // El CRM guarda las fotos como data URL. Para que WhatsApp (Meta y el
        // worker) pueda descargarlas se expone una URL pública por producto.
        const fotoUrl =
          rawImage && rawImage.startsWith("data:")
            ? `/api/public/product-image/${p.id}`
            : rawImage;
        return {
          id: p.id,
          nombre: p.name.replace(/^\[DEMO\]\s*/i, ""),
          precio: `${p.price.toFixed(2)} Bs.`,
          descripcion: p.description || "",
          comercio: p.merchant.name.replace(/^\[DEMO\]\s*/i, ""),
          fotoUrl,
          tieneFoto: Boolean(fotoUrl),
        };
      });

      const comercioNombre = merchant
        ? merchant.name.replace(/^\[DEMO\]\s*/i, "")
        : "TropiGO";

      const cantidadConFoto = items.filter((i) => i.tieneFoto).length;

      return {
        encontrado: true,
        comercio: comercioNombre,
        cantidadProductos: items.length,
        productosConFoto: cantidadConFoto,
        menu: items,
        productos: items,
        instruccionParaIA:
          `Presenta ${items.length} opciones de ${comercioNombre} con precios en Bs. ` +
          (cantidadConFoto > 0
            ? `El sistema enviará ${cantidadConFoto} foto(s) disponible(s). `
            : `No hay fotos individuales cargadas: el sistema enviará una tarjeta con el catálogo y precios. `) +
          `Pide al cliente que elija una por su nombre. No repitas todos los precios si ya se enviaron las fotos.`,
      };
    } catch (error: any) {
      console.error("[Tool: mostrar_catalogo_visual] Error:", error);
      return { error: `No se pudo consultar el catálogo visual: ${error.message}` };
    }
  },
};
