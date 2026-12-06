/**
 * Carga idempotente del Mercado TropiGO con los productos de abarrotes más
 * vendidos en Bolivia, con fotos limpias de producto (fondo blanco, producto
 * centrado) optimizadas para la web y WhatsApp.
 *
 * Las fotos se guardan en `public/products/mercado` y se referencian con rutas
 * locales (`/products/mercado/...`), así no dependemos de servidores externos.
 *
 * No borra datos: crea o actualiza el comercio y sus productos por `order`.
 *
 * Uso:
 *   npx tsx scripts/seed-market-products.ts
 */
import { prisma } from "../src/lib/prisma";
import fs from "fs";
import path from "path";

interface MarketProduct {
  order: number;
  name: string;
  description: string;
  price: number;
  category: string;
  imageUrl: string;
}

/**
 * Lee la foto packshot de `public/products/mercado` y la devuelve como data URL.
 * Se guarda en `ProductImage` para que `/api/public/product-image/[id]` la
 * sirva al instante en producción y en WhatsApp, sin depender de un redeploy
 * de los archivos estáticos.
 */
function readImageDataUrl(publicPath: string): string | null {
  const filePath = path.join(process.cwd(), "public", publicPath.replace(/^\/+/, ""));
  if (!fs.existsSync(filePath)) return null;
  const buffer = fs.readFileSync(filePath);
  return `data:image/jpeg;base64,${buffer.toString("base64")}`;
}

const MARKET_PRODUCTS: MarketProduct[] = [
  {
    order: 1,
    name: "Leche Pil Natural 946 ml",
    description: "Leche entera UHT larga vida, bolsa de 946 ml con vitaminas A y D.",
    price: 10.5,
    category: "Lácteos",
    imageUrl: "/products/mercado/leche-pil-natural-946ml.jpg",
  },
  {
    order: 2,
    name: "Arroz Caisy Grano de Oro 1 kg",
    description: "Arroz blanco de grano largo, rendidor y de cocción pareja.",
    price: 9,
    category: "Abarrotes",
    imageUrl: "/products/mercado/arroz-caisy-grano-de-oro-1kg.jpg",
  },
  {
    order: 3,
    name: "Aceite Fino Clásico 900 ml",
    description: "Aceite vegetal comestible de soya y girasol, botella de 900 ml.",
    price: 15,
    category: "Abarrotes",
    imageUrl: "/products/mercado/aceite-fino-900ml.jpg",
  },
  {
    order: 4,
    name: "Azúcar Guabirá Extra Fina 1 kg",
    description: "Azúcar blanca extra fina de caña, bolsa de 1 kilogramo.",
    price: 6,
    category: "Abarrotes",
    imageUrl: "/products/mercado/azucar-guabira-1kg.jpg",
  },
  {
    order: 5,
    name: "Fideos La Suprema Surtidos 400 g",
    description: "Fideos de trigo surtidos para sopas, guisos y pastas.",
    price: 6,
    category: "Abarrotes",
    imageUrl: "/products/mercado/fideos-la-suprema-400g.jpg",
  },
  {
    order: 6,
    name: "Harina de Trigo Princesa 1 kg",
    description: "Harina de trigo fortificada todo uso para pan, tortas y frituras.",
    price: 9,
    category: "Abarrotes",
    imageUrl: "/products/mercado/harina-princesa-1kg.jpg",
  },
  {
    order: 7,
    name: "Atún Real Lomitos en Aceite 354 g",
    description: "Lomitos de atún en aceite de girasol, lata de 354 gramos.",
    price: 24,
    category: "Enlatados",
    imageUrl: "/products/mercado/atun-real-354g.jpg",
  },
  {
    order: 8,
    name: "Café Copacabana Premium Molido 250 g",
    description: "Café tostado y molido de altura, paquete de 250 gramos.",
    price: 22,
    category: "Bebidas",
    imageUrl: "/products/mercado/cafe-copacabana-premium-250g.jpg",
  },
  {
    order: 9,
    name: "Galletas San Gabriel Cream Cracker 220 g",
    description: "Galletas de soda crujientes, paquete de 220 gramos.",
    price: 6,
    category: "Snacks",
    imageUrl: "/products/mercado/galletas-san-gabriel-cream-cracker-220g.jpg",
  },
  {
    order: 10,
    name: "Detergente Surf Floral 700 g",
    description: "Detergente en polvo con aroma a flores blancas, bolsa de 700 gramos.",
    price: 15,
    category: "Limpieza",
    imageUrl: "/products/mercado/detergente-surf-700g.jpg",
  },
  {
    order: 11,
    name: "Papel Higiénico Perlita 6 Rollos",
    description: "Pack de 6 rollos doble hoja, suave y resistente.",
    price: 14,
    category: "Limpieza",
    imageUrl: "/products/mercado/papel-higienico-perlita-6u.jpg",
  },
  {
    order: 12,
    name: "Coca-Cola 2 L",
    description: "Gaseosa Coca-Cola de 2 litros, bien fría.",
    price: 12,
    category: "Bebidas",
    imageUrl: "/products/mercado/coca-cola-2l.jpg",
  },
  {
    order: 13,
    name: "Agua Vital Sin Gas 3 L",
    description: "Agua mineral sin gas de 3 litros.",
    price: 8,
    category: "Bebidas",
    imageUrl: "/products/mercado/agua-vital-3l.jpg",
  },
  {
    order: 14,
    name: "Sal Yodada Copisal 1 kg",
    description: "Sal yodada fluorada para cocina, bolsa de 1 kilogramo.",
    price: 4,
    category: "Abarrotes",
    imageUrl: "/products/mercado/sal-yodada-copisal-1kg.jpg",
  },
  {
    order: 15,
    name: "Avena La Suprema Instantánea 500 g",
    description: "Avena integral instantánea sin cáscara, bolsa de 500 gramos.",
    price: 12,
    category: "Abarrotes",
    imageUrl: "/products/mercado/avena-la-suprema-500g.jpg",
  },
];

async function main() {
  const city = await prisma.city.findFirst({
    where: { name: { contains: "Ivirgarzama", mode: "insensitive" } },
    select: { id: true, name: true },
  });

  const commercialCategory = await prisma.commercialCategory.findFirst({
    where: { name: { contains: "Abarrotes", mode: "insensitive" } },
    select: { id: true, name: true },
  });

  const merchant = await prisma.merchant.upsert({
    where: { slug: "mercado-tropigo" },
    update: {
      name: "Mercado TropiGO",
      category: "Mercado y Abarrotes",
      description:
        "Abarrotes, bebidas, limpieza y productos de primera necesidad con entrega a domicilio en Ivirgarzama.",
      address: "Mercado Central, Ivirgarzama",
      phone: "+591 57770679",
      cityId: city?.id || null,
      categoryId: commercialCategory?.id || null,
      isOpen: true,
      rating: 4.9,
      imageUrl:
        "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80",
      bannerUrl:
        "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1200&q=80",
    },
    create: {
      name: "Mercado TropiGO",
      slug: "mercado-tropigo",
      category: "Mercado y Abarrotes",
      description:
        "Abarrotes, bebidas, limpieza y productos de primera necesidad con entrega a domicilio en Ivirgarzama.",
      address: "Mercado Central, Ivirgarzama",
      phone: "+591 57770679",
      cityId: city?.id || null,
      categoryId: commercialCategory?.id || null,
      isOpen: true,
      rating: 4.9,
      commissionRate: 0.1,
      imageUrl:
        "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80",
      bannerUrl:
        "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1200&q=80",
    },
  });

  let productCategory = await prisma.productCategory.findFirst({
    where: { merchantId: merchant.id, name: "Abarrotes y Despensa" },
  });

  if (!productCategory) {
    productCategory = await prisma.productCategory.create({
      data: {
        merchantId: merchant.id,
        name: "Abarrotes y Despensa",
        order: 1,
      },
    });
  }

  let created = 0;
  let updated = 0;

  for (const item of MARKET_PRODUCTS) {
    // Se empareja por `order` para renombrar/reemplazar sin duplicar productos
    // cuando cambia el nombre comercial (por ejemplo, de una marca a otra).
    const existing = await prisma.product.findFirst({
      where: { merchantId: merchant.id, order: item.order },
      select: { id: true },
    });

    const data = {
      merchantId: merchant.id,
      productCategoryId: productCategory.id,
      category: item.category,
      name: item.name,
      description: item.description,
      price: item.price,
      isAvailable: true,
      imageUrl: item.imageUrl,
      preparationMinutes: 15,
      order: item.order,
    };

    const saved = existing
      ? await prisma.product.update({ where: { id: existing.id }, data })
      : await prisma.product.create({ data });

    // Foto lista para producción y WhatsApp: `/api/public/product-image/[id]`
    // sirve la imagen guardada como data URL, sin depender de que el redeploy
    // de Vercel incluya los archivos estáticos.
    const imageDataUrl = readImageDataUrl(item.imageUrl);
    await prisma.product.update({
      where: { id: saved.id },
      data: {
        imageUrl: `/api/public/product-image/${saved.id}`,
        images: imageDataUrl
          ? {
              deleteMany: {},
              create: [{ imageUrl: imageDataUrl, order: 0 }],
            }
          : undefined,
      },
    });

    if (existing) {
      updated += 1;
    } else {
      created += 1;
    }
  }

  // Limpia duplicados antiguos con el mismo `order` fuera de la lista.
  const validOrders = MARKET_PRODUCTS.map((item) => item.order);
  const orphanCount = await prisma.product.count({
    where: {
      merchantId: merchant.id,
      order: { notIn: validOrders },
    },
  });

  console.log(
    `Mercado TropiGO listo: ${created} productos creados, ${updated} actualizados. ` +
      `Comercio: ${merchant.name} (${merchant.id}) en ${city?.name || "sin ciudad"}.` +
      (orphanCount > 0 ? ` Aviso: ${orphanCount} productos con otro orden.` : "")
  );
}

main()
  .catch((error) => {
    console.error("Error al cargar el Mercado TropiGO:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
