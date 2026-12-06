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
  {
    order: 16,
    name: "Leche Pil Chocolate 800 ml",
    description: "Leche chocolatada UHT larga vida, bolsa de 800 mililitros.",
    price: 12,
    category: "Lácteos",
    imageUrl: "/products/mercado/leche-pil-chocolate-800ml.jpg",
  },
  {
    order: 17,
    name: "Leche Pil en Polvo 370 g",
    description: "Leche entera en polvo instantánea, sobre de 370 gramos.",
    price: 45,
    category: "Lácteos",
    imageUrl: "/products/mercado/leche-pil-en-polvo-370g.jpg",
  },
  {
    order: 18,
    name: "Yogurt Griego Natural Pil 160 g",
    description: "Yogurt griego natural cremoso, vaso de 160 gramos.",
    price: 10,
    category: "Lácteos",
    imageUrl: "/products/mercado/yogurt-griego-natural-pil-160g.jpg",
  },
  {
    order: 19,
    name: "Yogurt Griego Frutilla Pil 160 g",
    description: "Yogurt griego con frutilla, vaso de 160 gramos.",
    price: 10,
    category: "Lácteos",
    imageUrl: "/products/mercado/yogurt-griego-frutilla-pil-160g.jpg",
  },
  {
    order: 20,
    name: "Mantequilla Pil con Sal 200 g",
    description: "Mantequilla de leche con sal, pan de 200 gramos.",
    price: 24,
    category: "Lácteos",
    imageUrl: "/products/mercado/mantequilla-pil-con-sal-200g.jpg",
  },
  {
    order: 21,
    name: "Queso Criollo Guapurú 480 g",
    description: "Queso criollo boliviano fresco, pieza de 480 gramos.",
    price: 48,
    category: "Lácteos",
    imageUrl: "/products/mercado/queso-criollo-guapuru-480g.jpg",
  },
  {
    order: 22,
    name: "Crema de Leche Pil 1 L",
    description: "Crema de leche espesa para postres y comidas, 1 litro.",
    price: 55,
    category: "Lácteos",
    imageUrl: "/products/mercado/crema-de-leche-pil-1l.jpg",
  },
  {
    order: 23,
    name: "Avena Instantánea Princesa 450 g",
    description: "Avena instantánea fortificada, bolsa de 450 gramos.",
    price: 17,
    category: "Abarrotes",
    imageUrl: "/products/mercado/avena-instantanea-princesa-450g.jpg",
  },
  {
    order: 24,
    name: "Avena Instantánea Irupana 500 g",
    description: "Avena instantánea orgánica Irupana, bolsa de 500 gramos.",
    price: 25,
    category: "Abarrotes",
    imageUrl: "/products/mercado/avena-instantanea-irupana-500g.jpg",
  },
  {
    order: 25,
    name: "Café Irupana Tostado 250 g",
    description: "Café de altura 100% puro tostado y molido, 250 gramos.",
    price: 42,
    category: "Bebidas",
    imageUrl: "/products/mercado/cafe-irupana-tostado-250g.jpg",
  },
  {
    order: 26,
    name: "Mate de Manzanilla Windsor 20 u",
    description: "Caja de 20 saquitos de mate de manzanilla Windsor.",
    price: 10,
    category: "Bebidas",
    imageUrl: "/products/mercado/mate-manzanilla-windsor-20u.jpg",
  },
  {
    order: 27,
    name: "Arroz Integral Grano de Oro 1 kg",
    description: "Arroz integral de grano largo, bolsa de 1 kilogramo.",
    price: 16,
    category: "Abarrotes",
    imageUrl: "/products/mercado/arroz-integral-grano-de-oro-1kg.jpg",
  },
  {
    order: 28,
    name: "Harina de Trigo La Suprema 1 kg",
    description: "Harina de trigo fortificada todo uso, bolsa de 1 kilogramo.",
    price: 11,
    category: "Abarrotes",
    imageUrl: "/products/mercado/harina-la-suprema-1kg.jpg",
  },
  {
    order: 29,
    name: "Lenteja Sabor Andino 400 g",
    description: "Lenteja seleccionada lista para cocinar, bolsa de 400 gramos.",
    price: 12,
    category: "Abarrotes",
    imageUrl: "/products/mercado/lenteja-sabor-andino-400g.jpg",
  },
  {
    order: 30,
    name: "Frejol Rojo Sabor Andino 450 g",
    description: "Frejol rojo seleccionado, bolsa de 450 gramos.",
    price: 14,
    category: "Abarrotes",
    imageUrl: "/products/mercado/frejol-rojo-sabor-andino-450g.jpg",
  },
  {
    order: 31,
    name: "Frejol Negro Sabor Andino 450 g",
    description: "Frejol negro seleccionado, bolsa de 450 gramos.",
    price: 11,
    category: "Abarrotes",
    imageUrl: "/products/mercado/frejol-negro-sabor-andino-450g.jpg",
  },
  {
    order: 32,
    name: "Quinua Real Blanca Sabor Andino 500 g",
    description: "Quinua real orgánica del altiplano boliviano, 500 gramos.",
    price: 28,
    category: "Abarrotes",
    imageUrl: "/products/mercado/quinua-real-blanca-500g.jpg",
  },
  {
    order: 33,
    name: "Azúcar Morena Guabirá 1 kg",
    description: "Azúcar morena de caña Guabirá, bolsa de 1 kilogramo.",
    price: 6,
    category: "Abarrotes",
    imageUrl: "/products/mercado/azucar-morena-guabira-1kg.jpg",
  },
  {
    order: 34,
    name: "Fideos La Suprema 1 kg",
    description: "Fideos de trigo surtidos La Suprema, bolsa de 1 kilogramo.",
    price: 14,
    category: "Abarrotes",
    imageUrl: "/products/mercado/fideos-la-suprema-1kg.jpg",
  },
  {
    order: 35,
    name: "Fideos Nido La Suprema 400 g",
    description: "Fideos en forma de nido para sopas y guisos, 400 gramos.",
    price: 7,
    category: "Abarrotes",
    imageUrl: "/products/mercado/fideos-nido-la-suprema-400g.jpg",
  },
  {
    order: 36,
    name: "Spaghetti Stella d'Oro 400 g",
    description: "Spaghetti de sémola de trigo duro, paquete de 400 gramos.",
    price: 7,
    category: "Abarrotes",
    imageUrl: "/products/mercado/spaghetti-stella-doro-400g.jpg",
  },
  {
    order: 37,
    name: "Mayonesa Kris 485 ml",
    description: "Mayonesa cremosa Kris en doypack de 485 mililitros.",
    price: 22,
    category: "Abarrotes",
    imageUrl: "/products/mercado/mayonesa-kris-485ml.jpg",
  },
  {
    order: 38,
    name: "Kétchup Kris 400 g",
    description: "Kétchup de tomate Kris, pomo de 400 gramos.",
    price: 16,
    category: "Abarrotes",
    imageUrl: "/products/mercado/ketchup-kris-400g.jpg",
  },
  {
    order: 39,
    name: "Salsa Picante Kris 400 g",
    description: "Salsa picante Kris para carnes y comidas, pomo de 400 gramos.",
    price: 18,
    category: "Abarrotes",
    imageUrl: "/products/mercado/salsa-picante-kris-400g.jpg",
  },
  {
    order: 40,
    name: "Salsa Barbacoa Kris 430 g",
    description: "Salsa barbacoa ahumada Kris, pomo de 430 gramos.",
    price: 22,
    category: "Abarrotes",
    imageUrl: "/products/mercado/salsa-barbacoa-kris-430g.jpg",
  },
  {
    order: 41,
    name: "Vinagre de Manzana San Lorenzo 600 ml",
    description: "Vinagre de manzana San Lorenzo, botella de 600 mililitros.",
    price: 11,
    category: "Abarrotes",
    imageUrl: "/products/mercado/vinagre-manzana-san-lorenzo-600ml.jpg",
  },
  {
    order: 42,
    name: "Galletas Alexander Surtidas 327 g",
    description: "Caja con 20 galletas Alexander surtidas, 327 gramos.",
    price: 42,
    category: "Snacks",
    imageUrl: "/products/mercado/galletas-alexander-surtidas-327g.jpg",
  },
  {
    order: 43,
    name: "Galletas Rosquitas San Gabriel 300 g",
    description: "Rosquitas tradicionales San Gabriel, bandeja de 300 gramos.",
    price: 12,
    category: "Snacks",
    imageUrl: "/products/mercado/galletas-rosquitas-san-gabriel-300g.jpg",
  },
  {
    order: 44,
    name: "Galletas Herradura San Gabriel 400 g",
    description: "Galletas Herradura San Gabriel, bandeja de 400 gramos.",
    price: 12,
    category: "Snacks",
    imageUrl: "/products/mercado/galletas-herradura-san-gabriel-400g.jpg",
  },
  {
    order: 45,
    name: "Chocolate Breick Cabernet 100 g",
    description: "Chocolate con leche y pasas de uva Breick, tableta de 100 gramos.",
    price: 28,
    category: "Snacks",
    imageUrl: "/products/mercado/chocolate-breick-cabernet-100g.jpg",
  },
  {
    order: 46,
    name: "Chocolate El Ceibo con Leche 100 g",
    description: "Chocolate boliviano El Ceibo con leche, barra de 100 gramos.",
    price: 24,
    category: "Snacks",
    imageUrl: "/products/mercado/chocolate-el-ceibo-con-leche-100g.jpg",
  },
  {
    order: 47,
    name: "Panetón Alexander 800 g",
    description: "Panetón clásico Alexander con frutas, 800 gramos.",
    price: 78,
    category: "Snacks",
    imageUrl: "/products/mercado/paneton-alexander-800g.jpg",
  },
  {
    order: 48,
    name: "Jugo Del Valle Fresh 3 L",
    description: "Néctar Del Valle Fresh surtido, botella de 3 litros.",
    price: 18,
    category: "Bebidas",
    imageUrl: "/products/mercado/jugo-del-valle-fresh-3l.jpg",
  },
  {
    order: 49,
    name: "Jugo Del Valle Manzana 300 ml",
    description: "Jugo de manzana Del Valle, botella de 300 mililitros.",
    price: 3.5,
    category: "Bebidas",
    imageUrl: "/products/mercado/jugo-del-valle-manzana-300ml.jpg",
  },
  {
    order: 50,
    name: "Malta Real 350 ml",
    description: "Malta Real refrescante, lata de 350 mililitros.",
    price: 7,
    category: "Bebidas",
    imageUrl: "/products/mercado/malta-real-350ml.jpg",
  },
  {
    order: 51,
    name: "Maltín 440 ml",
    description: "Bebida de malta Maltín, lata de 440 mililitros.",
    price: 8,
    category: "Bebidas",
    imageUrl: "/products/mercado/maltin-440ml.jpg",
  },
  {
    order: 52,
    name: "Sprite 2 L",
    description: "Gaseosa Sprite sabor lima limón, botella de 2 litros.",
    price: 13,
    category: "Bebidas",
    imageUrl: "/products/mercado/sprite-2l.jpg",
  },
  {
    order: 53,
    name: "Fanta Mandarina 500 ml",
    description: "Gaseosa Fanta mandarina, botella de 500 mililitros.",
    price: 6,
    category: "Bebidas",
    imageUrl: "/products/mercado/fanta-mandarina-500ml.jpg",
  },
  {
    order: 54,
    name: "Agua Vital con Gas 600 ml",
    description: "Agua mineral Vital con gas, botella de 600 mililitros.",
    price: 5,
    category: "Bebidas",
    imageUrl: "/products/mercado/agua-vital-con-gas-600ml.jpg",
  },
  {
    order: 55,
    name: "Activade Frambuesa 600 ml",
    description: "Bebida hidratante Activade sabor frambuesa, 600 mililitros.",
    price: 7,
    category: "Bebidas",
    imageUrl: "/products/mercado/activade-frambuesa-600ml.jpg",
  },
  {
    order: 56,
    name: "Lavavajillas Limón Pulpín 1050 ml",
    description: "Lavavajillas líquido Pulpín con aroma a limón, 1.05 litros.",
    price: 14,
    category: "Limpieza",
    imageUrl: "/products/mercado/lavavajillas-limon-pulpin-1050ml.jpg",
  },
  {
    order: 57,
    name: "Suavizante Ola Suavecito Original 1.7 L",
    description: "Suavizante de ropa Ola Suavecito original, 1.7 litros.",
    price: 52,
    category: "Limpieza",
    imageUrl: "/products/mercado/suavizante-ola-suavecito-1-7l.jpg",
  },
  {
    order: 58,
    name: "Limpiador Ola Aromatic Flores 1800 ml",
    description: "Limpiador desinfectante multiuso Ola Aromatic, 1.8 litros.",
    price: 36,
    category: "Limpieza",
    imageUrl: "/products/mercado/limpiador-ola-aromatic-flores-1800ml.jpg",
  },
  {
    order: 59,
    name: "Servilletas Perlita 300 u",
    description: "Servilletas de papel Perlita clásicas, paquete de 300 unidades.",
    price: 10,
    category: "Limpieza",
    imageUrl: "/products/mercado/servilletas-perlita-300u.jpg",
  },
  {
    order: 60,
    name: "Bolsas de Basura Ola 50 L",
    description: "Bolsas de basura resistentes Ola, 50 litros, 10 unidades.",
    price: 14,
    category: "Limpieza",
    imageUrl: "/products/mercado/bolsas-basura-ola-50l.jpg",
  },
  {
    order: 61,
    name: "Toalla de Cocina Hogar 2 rollos",
    description: "Toalla de cocina absorbente Hogar, pack de 2 rollos.",
    price: 16,
    category: "Limpieza",
    imageUrl: "/products/mercado/toalla-cocina-hogar-2u.jpg",
  },
  {
    order: 62,
    name: "Detergente Omo Fácil Enjuague 700 g",
    description: "Detergente en polvo Omo fácil enjuague, bolsa de 700 gramos.",
    price: 20,
    category: "Limpieza",
    imageUrl: "/products/mercado/detergente-omo-700g.jpg",
  },
  {
    order: 63,
    name: "Jabón Protex Avena 110 g",
    description: "Jabón de tocador Protex con avena, barra de 110 gramos.",
    price: 11,
    category: "Cuidado Personal",
    imageUrl: "/products/mercado/jabon-protex-avena-110g.jpg",
  },
  {
    order: 64,
    name: "Shampoo Carissa Manzanilla 900 ml",
    description: "Shampoo Carissa con manzanilla, botella de 900 mililitros.",
    price: 22,
    category: "Cuidado Personal",
    imageUrl: "/products/mercado/shampoo-carissa-manzanilla-900ml.jpg",
  },
  {
    order: 65,
    name: "Desodorante Axe Aqua Citrus 150 ml",
    description: "Desodorante corporal Axe Aqua Citrus, aerosol de 150 ml.",
    price: 29,
    category: "Cuidado Personal",
    imageUrl: "/products/mercado/desodorante-axe-aqua-citrus-150ml.jpg",
  },
  {
    order: 66,
    name: "Toallas Nosotras Rapisec 10 u",
    description: "Toallas higiénicas Nosotras Invisible Rapisec, 10 unidades.",
    price: 15,
    category: "Cuidado Personal",
    imageUrl: "/products/mercado/toallas-nosotras-rapisec-10u.jpg",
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
