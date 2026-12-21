import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  Bike,
  Boxes,
  Car,
  CarTaxiFront,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Gift,
  LogIn,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  Pill,
  QrCode,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Star,
  Store,
  Truck,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth/session";
import { LandingHeader } from "@/components/landing/landing-header";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "TropiGO | Delivery, mandados y mototaxi en Ivirgarzama",
  description:
    "Pide comida, farmacia y mandados en Ivirgarzama. Mototaxi, torito y próximamente autos, camionetas y furgones. Tarifa justa en bolivianos y seguimiento en vivo.",
};

const CATEGORY_TILES = [
  { label: "Pollo broaster", emoji: "🍗", query: "Pollo", tone: "bg-[#FDF2CC]" },
  { label: "Majadito", emoji: "🍲", query: "Majadito", tone: "bg-[#FBEADF]" },
  { label: "Hamburguesas", emoji: "🍔", query: "Hamburguesa", tone: "bg-[#FDF2CC]" },
  { label: "Salteñas", emoji: "🥟", query: "Salteña", tone: "bg-[#FBEADF]" },
  { label: "Farmacia", emoji: "💊", query: "Farmacia", tone: "bg-[#F4ECF5]" },
  { label: "Mercado", emoji: "🛒", query: "Mercado", tone: "bg-[#EAF3EC]" },
  { label: "Bebidas", emoji: "🥤", query: "Bebida", tone: "bg-[#F4ECF5]" },
  { label: "Postres", emoji: "🍰", query: "Postre", tone: "bg-[#FBEADF]" },
];

const SERVICES = [
  {
    title: "Delivery de comida",
    description: "Pollerías, restaurantes y cafés de Ivirgarzama en un solo lugar.",
    icon: UtensilsCrossed,
    href: "/pedir",
    tag: "Disponible",
    available: true,
  },
  {
    title: "Mandados y compras",
    description: "Compramos en el mercado, pagamos servicios o recogemos tu paquete.",
    icon: ShoppingBasket,
    href: "/pedir?cat=Mandados",
    tag: "Disponible",
    available: true,
  },
  {
    title: "Farmacia y salud",
    description: "Medicamentos y cuidado personal con entrega a domicilio.",
    icon: Pill,
    href: "/pedir?cat=Farmacia",
    tag: "Disponible",
    available: true,
  },
  {
    title: "Mototaxi y transporte",
    description: "Viaja o manda algo con moto, torito y nuevos vehículos en camino.",
    icon: Navigation,
    href: "/pedir?tab=mototaxi",
    tag: "Disponible",
    available: true,
  },
  {
    title: "Envíos de paquetes",
    description: "Mensajería express entre barrios y localidades del Trópico.",
    icon: Package,
    href: "/#transporte",
    tag: "Próximamente",
    available: false,
  },
];

export default async function HomePage() {
  const [merchants, zones, business, deliveredOrders, customersCount, session] =
    await Promise.all([
      prisma.merchant.findMany({
        where: { isOpen: true },
        include: {
          products: {
            where: { isAvailable: true },
            orderBy: { createdAt: "asc" },
            take: 3,
          },
          _count: { select: { products: true } },
        },
        orderBy: [{ rating: "desc" }, { name: "asc" }],
        take: 6,
      }),
      prisma.deliveryZone.findMany({
        where: { isActive: true },
        orderBy: { baseDeliveryCost: "asc" },
      }),
      prisma.businessProfile.findFirst(),
      prisma.order.count({ where: { status: "ENTREGADO" } }).catch(() => 0),
      prisma.customer.count().catch(() => 0),
      getSession(),
    ]);

  const phone = business?.phone || "+59157770679";
  const whatsapp = `https://wa.me/${phone.replace(/[^0-9]/g, "")}`;
  const currency = business?.currencySymbol || "Bs.";
  const deliveryFee = business?.baseDeliveryFee ?? 5;
  const minZoneFee = zones[0]?.baseDeliveryCost ?? deliveryFee;
  const minEta = zones[0]?.estimatedMinutes ?? 20;
  const rideMinFare = business?.rideMinFare ?? 10;
  const toritoSurcharge = business?.rideToritoSurcharge ?? 1;
  const loyaltyEnabled = business?.loyaltyEnabled ?? true;
  const stampsRequired = business?.loyaltyStampsRequired ?? 11;
  const firstPrizeAt = business?.loyaltyFirstPrizeAt ?? 7;
  const centerName = business?.deliveryCenterName || "Plaza Principal de Ivirgarzama";
  const includedKm = business?.deliveryIncludedKm ?? 2;
  const perKmFee = business?.deliveryPerKmFee ?? 2;
  const isLoggedIn = Boolean(session);

  const vehicleTypes = [
    {
      id: "MOTO",
      name: "Moto / Mototaxi",
      capacity: "1 pasajero",
      description: "Viajes rápidos por el centro, barrios y sindicatos.",
      price: `Desde ${currency} ${rideMinFare.toFixed(0)}`,
      icon: Bike,
      status: "Disponible",
      href: "/pedir?tab=mototaxi&vehiculo=MOTO",
    },
    {
      id: "TORITO",
      name: "Torito / Trimóvil",
      capacity: "Hasta 3 pasajeros o carga",
      description: "Ideal para compras del mercado, bolsas o días de lluvia.",
      price: `Desde ${currency} ${(rideMinFare + toritoSurcharge).toFixed(0)}`,
      icon: CarTaxiFront,
      status: "Disponible",
      href: "/pedir?tab=mototaxi&vehiculo=TORITO",
    },
    {
      id: "AUTO",
      name: "Auto / Taxi",
      capacity: "Hasta 4 pasajeros",
      description: "Viajes con equipaje, compras grandes o varias personas.",
      price: "Tarifa por definir",
      icon: Car,
      status: "Próximamente",
      href: "",
    },
    {
      id: "CAMIONETA",
      name: "Camioneta 4x4",
      capacity: "Hasta 5 pasajeros",
      description: "Caminos rurales y zonas alejadas del Trópico de Cochabamba.",
      price: "Tarifa por definir",
      icon: Truck,
      status: "Próximamente",
      href: "",
    },
    {
      id: "FURGON",
      name: "Furgón de carga",
      capacity: "Mudanzas y paquetes",
      description: "Mudanzas pequeñas, insumos y delivery mayorista.",
      price: "Cotización",
      icon: Boxes,
      status: "Próximamente",
      href: "",
    },
    {
      id: "BICI",
      name: "Bicicleta / Eco",
      capacity: "Entregas cortas",
      description: "Entregas ecológicas dentro del casco central de Ivirgarzama.",
      price: "Tarifa por definir",
      icon: Bike,
      status: "Próximamente",
      href: "",
    },
  ];

  const eyebrowClass =
    "text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A6A75]";
  const sectionTitleClass =
    "mt-1 font-display text-[24px] font-bold tracking-tight text-[#2A1B2C] sm:text-[28px]";
  const focusClass =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004D2E] focus-visible:ring-offset-2";

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#2A1B2C]">
      <LandingHeader
        phone={phone}
        isLoggedIn={isLoggedIn}
        deliveryFee={deliveryFee}
      />

      <main>
        {/* HERO */}
        <section className="border-b border-[#EDE4D7] bg-[#FAF7F2] pb-14 pt-8 sm:pb-20 sm:pt-12">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#F4ECF5] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#402B42]">
                  Delivery · Mandados · Mototaxi
                </span>
                <span className="flex items-center gap-1.5 rounded-full bg-[#EAF3EC] px-2.5 py-1 text-[11px] font-semibold text-[#004D2E]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#004D2E]" aria-hidden="true" />
                  Operando en Ivirgarzama
                </span>
              </div>

              <h1 className="max-w-xl font-display text-[32px] font-bold leading-[1.08] tracking-tight text-[#2A1B2C] sm:text-[40px] lg:text-[46px]">
                Todo Ivirgarzama,
                <br />
                <span className="text-[#C84B09]">a un mensaje de distancia.</span>
              </h1>

              <p className="max-w-lg text-[14px] leading-relaxed text-[#7A6A75]">
                Comida, farmacia, mandados y mototaxi con tarifa justa en
                bolivianos. Pide por WhatsApp o desde la web y sigue tu entrega en
                vivo, sin llamadas ni vueltas.
              </p>

              {/* Buscador */}
              <form
                action="/pedir"
                method="get"
                className="flex flex-col gap-2 rounded-2xl border border-[#EDE4D7] bg-white p-2 lg:flex-row lg:items-center"
              >
                <div className="flex min-h-11 flex-1 items-center gap-2 px-2">
                  <MapPin className="h-4 w-4 shrink-0 text-[#004D2E]" aria-hidden="true" />
                  <input
                    type="text"
                    name="dir"
                    placeholder="Tu dirección o barrio"
                    aria-label="Dirección de entrega"
                    className="w-full bg-transparent py-2.5 text-[13px] font-medium text-[#2A1B2C] placeholder:text-[#9A8C95] focus:outline-none"
                  />
                </div>
                <div className="hidden h-8 w-px shrink-0 bg-[#EDE4D7] lg:block" />
                <div className="flex min-h-11 flex-1 items-center gap-2 px-2">
                  <Search className="h-4 w-4 shrink-0 text-[#004D2E]" aria-hidden="true" />
                  <input
                    type="search"
                    name="q"
                    placeholder="Busca pollo, farmacia…"
                    aria-label="Buscar comercios, platos o servicios"
                    className="w-full bg-transparent py-2.5 text-[13px] font-medium text-[#2A1B2C] placeholder:text-[#9A8C95] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className={`inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#F5C22B] px-5 text-[13px] font-bold text-[#402B42] transition-colors hover:bg-[#F0B914] ${focusClass}`}
                >
                  Buscar
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  Popular:
                </span>
                {["Pollo broaster", "Majadito", "Farmacia", "Mototaxi"].map(
                  (item) => (
                    <Link
                      key={item}
                      href={
                        item === "Mototaxi"
                          ? "/pedir?tab=mototaxi"
                          : `/pedir?q=${encodeURIComponent(item.split(" ")[0])}`
                      }
                      className="rounded-full border border-[#EDE4D7] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#2A1B2C] transition-colors hover:border-[#D8CEC4] hover:text-[#402B42]"
                    >
                      {item}
                    </Link>
                  )
                )}
              </div>

              <div className="grid max-w-lg grid-cols-1 gap-2 border-t border-[#EDE4D7] pt-4 min-[420px]:grid-cols-3">
                {[
                  { icon: Wallet, label: "Efectivo o QR" },
                  { icon: Navigation, label: "Seguimiento en vivo" },
                  { icon: MessageCircle, label: "Atención por WhatsApp" },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.label} className="flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-[#004D2E]" aria-hidden="true" />
                      <span className="text-[11.5px] font-semibold leading-tight text-[#7A6A75]">
                        {item.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Mockup de conversación */}
            <div className="relative mx-auto w-full max-w-sm lg:mx-0 lg:justify-self-end">
              <div className="rounded-2xl border border-[#EDE4D7] bg-white p-2.5">
                <div className="rounded-xl bg-[#FAF7F2] p-3 text-[#2A1B2C]">
                  <div className="flex items-center gap-2 border-b border-[#EDE4D7] pb-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#402B42] text-[11px] font-bold text-white">
                      TG
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12px] font-bold leading-tight">TropiBot</p>
                      <p className="flex items-center gap-1 text-[11px] font-medium text-[#004D2E]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#004D2E]" aria-hidden="true" />
                        En línea · responde al instante
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 space-y-2">
                    <div className="ml-8 rounded-xl rounded-tr-sm bg-[#F4ECF5] px-2.5 py-2 text-[11.5px] leading-relaxed">
                      Hola, quiero 1 pollo broaster a la calle Bolívar 🙏
                    </div>
                    <div className="mr-6 rounded-xl rounded-tl-sm border border-[#EDE4D7] bg-white px-2.5 py-2 text-[11.5px] leading-relaxed">
                      ¡Listo! 🍗 1 pollo broaster + papas ={" "}
                      <strong>25 {currency}</strong>. Envío a Barrio Magisterio{" "}
                      <strong>5 {currency}</strong>. Total{" "}
                      <strong>30 {currency}</strong>. ¿Confirmas?
                    </div>
                    <div className="ml-8 rounded-xl rounded-tr-sm bg-[#F4ECF5] px-2.5 py-2 text-[11.5px] leading-relaxed">
                      Sí, pago con QR 📲
                    </div>
                    <div className="mr-6 rounded-xl rounded-tl-sm border border-[#EDE4D7] bg-white px-2.5 py-2 text-[11.5px] leading-relaxed">
                      Pedido <strong>TRP-1042</strong> confirmado ✅ El restaurante
                      ya está preparando tu comida.
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-[#EDE4D7] bg-white px-2.5 py-2">
                    <span className="text-[11px] text-[#7A6A75]">
                      Escribe tu pedido…
                    </span>
                    <span className="ml-auto flex h-5 w-5 items-center justify-center rounded-full bg-[#402B42] text-white">
                      <ArrowRight className="h-2.5 w-2.5" aria-hidden="true" />
                    </span>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between rounded-xl border border-[#CBE3D4] bg-[#EAF3EC] px-3 py-2 text-[11.5px] font-semibold text-[#004D2E]">
                  <span className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#004D2E]" aria-hidden="true" />
                    Pedido TRP-1042 en camino
                  </span>
                  <span className="font-bold">12 min</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ESTADÍSTICAS */}
        <div className="mx-auto max-w-7xl px-4 pt-6">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[#EDE4D7] bg-[#EDE4D7] md:grid-cols-4">
            {[
              { value: merchants.length, label: "Comercios activos" },
              { value: zones.length, label: "Zonas de cobertura" },
              { value: customersCount, label: "Clientes registrados" },
              deliveredOrders > 0
                ? { value: deliveredOrders, label: "Pedidos entregados" }
                : { value: "8–23", label: "Horario de atención" },
            ].map((stat) => (
              <div key={stat.label} className="bg-white px-4 py-3.5 text-center">
                <p className="font-display text-[22px] font-bold tabular-nums tracking-tight text-[#402B42]">
                  {typeof stat.value === "number"
                    ? stat.value.toLocaleString("es-BO")
                    : stat.value}
                </p>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* SERVICIOS */}
        <section id="servicios" className="mx-auto max-w-7xl px-4 py-12 sm:py-14">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <p className={eyebrowClass}>¿Qué necesitas hoy?</p>
              <h2 className={sectionTitleClass}>
                Un solo lugar para todo lo que se mueve
              </h2>
              <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-[#7A6A75]">
                Delivery, mandados, farmacia y transporte. Cada servicio se atiende
                por WhatsApp con TropiBot o desde el portal web.
              </p>
            </div>
            <Link
              href="/pedir"
              className={`inline-flex min-h-11 items-center gap-1 text-[12.5px] font-bold text-[#004D2E] transition-colors hover:text-[#003B23] ${focusClass} rounded-lg`}
            >
              Ver el portal completo
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {SERVICES.map((service) => {
              const Icon = service.icon;
              return (
                <Link
                  key={service.title}
                  href={service.href}
                  className={`group relative flex flex-col rounded-2xl border border-[#EDE4D7] bg-white p-4 transition-colors hover:border-[#D8CEC4] ${focusClass}`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F4ECF5] text-[#402B42]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                        service.available
                          ? "bg-[#EAF3EC] text-[#004D2E]"
                          : "bg-[#F4ECF5] text-[#573B59]"
                      }`}
                    >
                      {service.tag}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-[15px] font-bold text-[#2A1B2C]">
                    {service.title}
                  </h3>
                  <p className="mt-1 flex-1 text-[12px] leading-relaxed text-[#7A6A75]">
                    {service.description}
                  </p>
                  <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold text-[#004D2E] group-hover:text-[#003B23]">
                    {service.available ? "Pedir ahora" : "Ver avance"}
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* CATEGORÍAS */}
        <section className="border-y border-[#EDE4D7] bg-white">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:py-12">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
              <div>
                <p className={eyebrowClass}>Antojos y necesidades</p>
                <h2 className={sectionTitleClass}>¿Qué se te antoja?</h2>
              </div>
              <p className="text-[12px] font-medium text-[#7A6A75]">
                Toca una categoría y la IA busca por ti
              </p>
            </div>

            <div className="mt-5 grid grid-cols-4 gap-2.5 sm:gap-3 lg:grid-cols-8">
              {CATEGORY_TILES.map((category) => (
                <Link
                  key={category.label}
                  href={`/pedir?q=${encodeURIComponent(category.query)}`}
                  className={`group flex flex-col items-center gap-2 rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2] p-3 text-center transition-colors hover:border-[#D8CEC4] hover:bg-white ${focusClass}`}
                >
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-xl text-2xl ${category.tone}`}
                    aria-hidden="true"
                  >
                    {category.emoji}
                  </span>
                  <span className="text-[11.5px] font-semibold leading-tight text-[#2A1B2C] group-hover:text-[#402B42]">
                    {category.label}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* COMERCIOS DESTACADOS */}
        <section id="comercios" className="mx-auto max-w-7xl px-4 py-12 sm:py-14">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <p className={eyebrowClass}>Los más pedidos</p>
              <h2 className={sectionTitleClass}>
                Comercios abiertos en Ivirgarzama
              </h2>
              <p className="mt-1.5 text-[13px] text-[#7A6A75]">
                Envío desde {currency} {minZoneFee.toFixed(0)} · entrega estimada{" "}
                {minEta}–{minEta + 15} min
              </p>
            </div>
            <Link
              href="/pedir"
              className={`inline-flex min-h-11 items-center gap-1 rounded-lg text-[12.5px] font-bold text-[#004D2E] transition-colors hover:text-[#003B23] ${focusClass}`}
            >
              Ver todos los comercios
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {merchants.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-[#D8CEC4] bg-white p-10 text-center">
              <Store className="mx-auto h-8 w-8 text-[#7A6A75]" aria-hidden="true" />
              <p className="mt-2 text-[15px] font-bold text-[#2A1B2C]">
                Estamos sumando comercios
              </p>
              <p className="mx-auto mt-1 max-w-md text-[13px] leading-relaxed text-[#7A6A75]">
                Escríbenos por WhatsApp y con gusto tomamos tu pedido de comida,
                farmacia o mandado mientras abrimos más tiendas.
              </p>
              <a
                href={whatsapp}
                target="_blank"
                rel="noreferrer"
                className={`mt-4 inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] ${focusClass}`}
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Pedir por WhatsApp
              </a>
            </div>
          ) : (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {merchants.map((merchant) => (
                <Link
                  key={merchant.id}
                  href={`/pedir?cat=${encodeURIComponent(merchant.category)}`}
                  className={`group overflow-hidden rounded-2xl border border-[#EDE4D7] bg-white transition-colors hover:border-[#D8CEC4] ${focusClass}`}
                >
                  <div className="relative flex h-32 items-center justify-center overflow-hidden bg-[#402B42]">
                    <MerchantVisual category={merchant.category} />
                    <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#402B42]">
                      <Star className="h-3 w-3 fill-[#F5C22B] text-[#F5C22B]" aria-hidden="true" />
                      {merchant.rating.toFixed(1)}
                    </span>
                    <span className="absolute right-3 top-3 rounded-full bg-[#004D2E] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">
                      Abierto
                    </span>
                    <span className="absolute bottom-3 left-3 rounded-full bg-black/30 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">
                      {merchant.category}
                    </span>
                  </div>

                  <div className="p-4">
                    <h3 className="font-display text-[15px] font-bold leading-tight text-[#2A1B2C]">
                      {merchant.name}
                    </h3>
                    <p className="mt-0.5 line-clamp-1 text-[12px] text-[#7A6A75]">
                      {merchant.description || "Disponible para delivery en Ivirgarzama"}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-[#7A6A75]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-[#004D2E]" aria-hidden="true" />
                        {minEta}–{minEta + 15} min
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Bike className="h-3 w-3 text-[#004D2E]" aria-hidden="true" />
                        Envío {currency} {minZoneFee.toFixed(0)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ShoppingBag className="h-3 w-3 text-[#004D2E]" aria-hidden="true" />
                        {merchant._count.products}{" "}
                        {merchant._count.products === 1 ? "producto" : "productos"}
                      </span>
                    </div>

                    {merchant.products.length > 0 && (
                      <div className="mt-2 rounded-lg bg-[#FAF7F2] px-2 py-1.5">
                        <p className="line-clamp-1 text-[11px] text-[#7A6A75]">
                          {merchant.products.map((product) => product.name).join(" · ")}
                        </p>
                      </div>
                    )}

                    <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold text-[#004D2E]">
                      Ver menú
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* TRANSPORTE Y VEHÍCULOS */}
        <section id="transporte" className="bg-[#402B42] py-14 text-white">
          <div className="mx-auto max-w-7xl px-4">
            <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
              <div className="max-w-2xl">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#F5C22B]">
                  Transporte y envíos
                </p>
                <h2 className="mt-1 font-display text-[24px] font-bold tracking-tight sm:text-[28px]">
                  Elige el vehículo según lo que necesitas mover
                </h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-white/70">
                  Hoy operamos con moto y torito. Autos, camionetas, furgones y
                  bicicletas se irán habilitando con tarifas propias por tipo de
                  vehículo, capacidad y zona.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-white/80">
                <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1">
                  Tarifa mínima {currency} {rideMinFare.toFixed(0)}
                </span>
                <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1">
                  Torito +{currency} {toritoSurcharge.toFixed(0)}
                </span>
                <span className="rounded-full bg-[#EAF3EC] px-2.5 py-1 text-[#004D2E]">
                  Conductores verificados
                </span>
              </div>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {vehicleTypes.map((vehicle) => {
                const Icon = vehicle.icon;
                const available = vehicle.status === "Disponible";
                return (
                  <div
                    key={vehicle.id}
                    className={`flex flex-col rounded-2xl border p-4 transition-colors ${
                      available
                        ? "border-white/20 bg-white/[0.07]"
                        : "border-white/10 bg-white/[0.03]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                          available
                            ? "bg-[#F5C22B] text-[#402B42]"
                            : "bg-white/10 text-[#F4ECF5]"
                        }`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                          available
                            ? "bg-[#EAF3EC] text-[#004D2E]"
                            : "bg-white/10 text-white/70"
                        }`}
                      >
                        {vehicle.status}
                      </span>
                    </div>

                    <h3 className="mt-3 font-display text-[16px] font-bold">
                      {vehicle.name}
                    </h3>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#F5C22B]">
                      {vehicle.capacity}
                    </p>
                    <p className="mt-1 flex-1 text-[12.5px] leading-relaxed text-white/70">
                      {vehicle.description}
                    </p>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                      <span className="text-[12.5px] font-bold text-white">
                        {vehicle.price}
                      </span>
                      {available ? (
                        <Link
                          href={vehicle.href}
                          className={`inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#F5C22B] px-3 text-[12px] font-bold text-[#402B42] transition-colors hover:bg-[#F0B914] ${focusClass}`}
                        >
                          Solicitar
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      ) : (
                        <a
                          href={`${whatsapp}?text=${encodeURIComponent(
                            `Hola TropiGO, quiero saber cuándo estará disponible ${vehicle.name} en Ivirgarzama.`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className={`inline-flex min-h-11 items-center gap-1 rounded-xl border border-white/20 px-3 text-[12px] font-bold text-white/85 transition-colors hover:bg-white/10 hover:text-white ${focusClass}`}
                        >
                          Avísame
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex flex-col items-start justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.05] p-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#F5C22B]" aria-hidden="true" />
                <p className="text-[12px] leading-relaxed text-white/75">
                  Cada tipo de vehículo tendrá su propia tarifa base, recargo por
                  distancia y capacidad de carga. Los conductores se validan antes
                  de recibir viajes.
                </p>
              </div>
              <Link
                href="/crm/login"
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 text-[12px] font-bold text-white transition-colors hover:bg-white/15 ${focusClass}`}
              >
                Quiero conducir
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* CÓMO FUNCIONA + FIDELIDAD */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:py-14">
          <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr]">
            <div>
              <p className={eyebrowClass}>Así de simple</p>
              <h2 className={sectionTitleClass}>
                De tu mensaje a la puerta de tu casa
              </h2>

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                {[
                  {
                    step: "01",
                    title: "Pide",
                    text: "Escríbenos por WhatsApp o usa el portal web. Aceptamos texto, audio, fotos y ubicación.",
                    icon: MessageCircle,
                  },
                  {
                    step: "02",
                    title: "TropiBot cotiza",
                    text: "Consulta catálogo, zonas y tarifas reales, confirma el pago y registra tu pedido.",
                    icon: Sparkles,
                  },
                  {
                    step: "03",
                    title: "Sigue y recibe",
                    text: "Mira el estado en vivo, coordina con el repartidor y recibe tu pedido en casa.",
                    icon: Navigation,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.step}
                      className="relative rounded-2xl border border-[#EDE4D7] bg-white p-4"
                    >
                      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A6A75]">
                        Paso {item.step}
                      </span>
                      <div className="mt-2 flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4ECF5] text-[#402B42]">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <h3 className="mt-2 font-display text-[15px] font-bold text-[#2A1B2C]">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-[12px] leading-relaxed text-[#7A6A75]">
                        {item.text}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Fidelidad */}
            <div className="rounded-2xl border border-[#EDE4D7] bg-white p-5">
              <div className="flex items-center gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDF2CC] text-[#7A5200]">
                  <Gift className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="rounded-full bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  TropiGO Club
                </span>
              </div>

              <h3 className="mt-3 font-display text-[20px] font-bold leading-tight text-[#2A1B2C]">
                {loyaltyEnabled
                  ? "Dos ruletas de premios."
                  : "Tarjeta de fidelidad TropiGO"}
              </h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#7A6A75]">
                {loyaltyEnabled
                  ? `Cada pedido entregado suma un sello. En el servicio ${firstPrizeAt} giras tu primera ruleta sin perder sellos y en el ${stampsRequired} la ruleta final. También suman las carreras de mototaxi.`
                  : "Cada pedido y carrera suma sellos para tu próximo beneficio."}
              </p>

              <div className="mt-4 flex items-center gap-2">
                {Array.from({ length: Math.min(stampsRequired, 9) }).map(
                  (_, index) => (
                    <span
                      key={index}
                      className={`flex h-7 w-7 items-center justify-center rounded-full border text-[11px] font-bold ${
                        index < 4
                          ? "border-[#004D2E] bg-[#004D2E] text-white"
                          : "border-dashed border-[#D8CEC4] bg-white text-[#7A6A75]"
                      }`}
                    >
                      {index < 4 ? "✓" : index + 1}
                    </span>
                  )
                )}
                <QrCode className="ml-auto h-8 w-8 text-[#004D2E]" aria-hidden="true" />
              </div>

              <a
                href={`${whatsapp}?text=${encodeURIComponent(
                  "Hola TropiGO, quiero mi tarjeta de fidelidad con QR."
                )}`}
                target="_blank"
                rel="noreferrer"
                className={`mt-4 inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] ${focusClass}`}
              >
                <Gift className="h-4 w-4" aria-hidden="true" />
                Pedir mi tarjeta
              </a>
            </div>
          </div>
        </section>

        {/* COBERTURA */}
        <section id="cobertura" className="border-y border-[#EDE4D7] bg-white">
          <div className="mx-auto grid max-w-7xl gap-6 px-4 py-12 sm:py-14 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
            <div>
              <p className={eyebrowClass}>Cobertura y tarifas</p>
              <h2 className={sectionTitleClass}>
                Llegamos a tu barrio, con precio claro
              </h2>
              <p className="mt-1.5 max-w-lg text-[13px] leading-relaxed text-[#7A6A75]">
                El delivery se calcula tomando como referencia {centerName}:
                incluye {includedKm} km y luego {currency} {perKmFee.toFixed(0)} por
                km adicional. La tarifa de la zona se suma al recargo por distancia.
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {zones.slice(0, 10).map((zone) => (
                  <span
                    key={zone.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#EDE4D7] bg-[#FAF7F2] px-2.5 py-1 text-[11.5px] font-semibold text-[#2A1B2C]"
                  >
                    <MapPin className="h-3 w-3 text-[#004D2E]" aria-hidden="true" />
                    {zone.name}
                    <span className="font-bold text-[#004D2E]">
                      {currency} {zone.baseDeliveryCost.toFixed(0)}
                    </span>
                  </span>
                ))}
                {zones.length > 10 && (
                  <span className="inline-flex items-center rounded-full bg-[#F4ECF5] px-2.5 py-1 text-[11.5px] font-bold text-[#573B59]">
                    +{zones.length - 10} zonas
                  </span>
                )}
                {zones.length === 0 && (
                  <span className="text-[12px] text-[#7A6A75]">
                    Consulta tu zona por WhatsApp.
                  </span>
                )}
              </div>

              <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                {[
                  {
                    icon: Clock,
                    title: `${minEta}–${minEta + 15} min`,
                    text: "Entrega estimada en el casco urbano",
                  },
                  {
                    icon: Wallet,
                    title: "Efectivo o QR",
                    text: "Paga al recibir o con QR Simple",
                  },
                  {
                    icon: ShieldCheck,
                    title: "Repartidores validados",
                    text: "Seguimiento y soporte por WhatsApp",
                  },
                  {
                    icon: Compass,
                    title: "Cálculo desde la Plaza",
                    text: centerName,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-2.5 rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] p-3"
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#004D2E]" aria-hidden="true" />
                      <div>
                        <p className="text-[12.5px] font-bold text-[#2A1B2C]">
                          {item.title}
                        </p>
                        <p className="text-[11.5px] leading-relaxed text-[#7A6A75]">
                          {item.text}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2]">
              <div className="flex items-center justify-between gap-2 border-b border-[#EDE4D7] bg-white px-4 py-3">
                <span className="flex items-center gap-1.5 text-[12px] font-bold text-[#2A1B2C]">
                  <MapPin className="h-3.5 w-3.5 text-[#004D2E]" aria-hidden="true" />
                  {centerName}
                </span>
                <span className="rounded-full bg-[#EAF3EC] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#004D2E]">
                  Centro de cálculo
                </span>
              </div>
              <CoverageMap centerName={centerName} />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EDE4D7] bg-white px-4 py-3 text-[11.5px] font-semibold text-[#7A6A75]">
                <span>{includedKm} km incluidos</span>
                <span>{currency} {perKmFee.toFixed(0)} / km adicional</span>
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-[#004D2E] hover:text-[#003B23]"
                >
                  Consultar mi zona
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* SOCIOS */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:py-14">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-2xl border border-[#EDE4D7] bg-white p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDF2CC] text-[#7A5200]">
                <Store className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-3 font-display text-[19px] font-bold text-[#2A1B2C]">
                Suma tu comercio
              </h3>
              <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-[#7A6A75]">
                Publica tu menú, recibe pedidos por WhatsApp y controla tu cocina
                desde el panel de comercios. Sin comisiones ocultas.
              </p>
              <Link
                href="/crm/login"
                className={`mt-4 inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] ${focusClass}`}
              >
                Quiero vender
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="rounded-2xl border border-[#EDE4D7] bg-white p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF3EC] text-[#004D2E]">
                <Bike className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-3 font-display text-[19px] font-bold text-[#2A1B2C]">
                Sé repartidor o conductor
              </h3>
              <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-[#7A6A75]">
                Recibe pedidos y carreras cerca de ti. Moto, torito y próximamente
                autos, camionetas y furgones. Tú eliges cuándo conectarte.
              </p>
              <Link
                href="/registro/repartidor"
                className={`mt-4 inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] ${focusClass}`}
              >
                Registrarme como repartidor
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* PREGUNTAS FRECUENTES */}
        <section id="preguntas" className="border-y border-[#EDE4D7] bg-white">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:py-14">
            <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
              <div>
                <p className={eyebrowClass}>Ayuda</p>
                <h2 className={sectionTitleClass}>Preguntas frecuentes</h2>
                <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-[#7A6A75]">
                  Si no encuentras tu respuesta, escríbenos por WhatsApp. TropiBot
                  atiende pedidos, tarifas y consultas de fidelidad.
                </p>
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noreferrer"
                  className={`mt-4 inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#003B23] ${focusClass}`}
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Escribir por WhatsApp
                </a>
              </div>

              <div className="space-y-2">
                {[
                  {
                    q: "¿Cómo hago un pedido?",
                    a: "Escríbenos al WhatsApp oficial o entra al portal y elige tu comercio. TropiBot te ayuda a armar el pedido, calcular el envío y confirmar el pago.",
                  },
                  {
                    q: "¿Cuánto cuesta el delivery?",
                    a: `Depende de tu zona. La tarifa base empieza en ${currency} ${minZoneFee.toFixed(0)} y se calcula desde ${centerName}, con ${includedKm} km incluidos y ${currency} ${perKmFee.toFixed(0)} por km adicional.`,
                  },
                  {
                    q: "¿Qué formas de pago aceptan?",
                    a: "Efectivo contra entrega, QR Simple, Tigo Money, transferencia y otras billeteras habilitadas. También puedes reportar tu comprobante desde la página de pago del pedido.",
                  },
                  {
                    q: "¿Cómo funciona la tarjeta de fidelidad?",
                    a: `Cada pedido entregado suma un sello y las carreras también suman. En el servicio ${firstPrizeAt} giras tu primera ruleta (no pierdes sellos) y en el ${stampsRequired} la ruleta final. Tu tarjeta tiene un QR personal para consultarla.`,
                  },
                  {
                    q: "¿Qué vehículos puedo pedir?",
                    a: "Hoy moto y torito. Estamos habilitando autos, camionetas 4x4, furgones de carga y bicicletas de reparto, cada uno con su tarifa y capacidad.",
                  },
                  {
                    q: "¿Atienden fuera de Ivirgarzama?",
                    a: "La operación principal está en Ivirgarzama. La expansión prevista incluye Shinahota, Chimoré, Puerto Villarroel y Villa Tunari.",
                  },
                ].map((faq) => (
                  <details
                    key={faq.q}
                    className="group rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-4 open:bg-white"
                  >
                    <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 text-[13px] font-bold text-[#2A1B2C]">
                      {faq.q}
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-[#7A6A75] transition-transform group-open:rotate-90"
                        aria-hidden="true"
                      />
                    </summary>
                    <p className="border-t border-[#EDE4D7] pb-3 pt-2.5 text-[12.5px] leading-relaxed text-[#7A6A75]">
                      {faq.a}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* CTA FINAL */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:py-14">
          <div className="rounded-2xl bg-[#402B42] p-6 text-white sm:p-8">
            <div className="flex flex-col items-start justify-between gap-5 lg:flex-row lg:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#F4ECF5]">
                    TropiGO AI
                  </span>
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#CBE3D4]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#CBE3D4]" aria-hidden="true" />
                    TropiBot en línea
                  </span>
                </div>
                <h2 className="mt-2 max-w-xl font-display text-[24px] font-bold leading-tight tracking-tight sm:text-[28px]">
                  Pide ahora y deja que TropiBot haga el resto.
                </h2>
                <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-white/75">
                  Comida, mandados, farmacia o un viaje en mototaxi. Un mensaje y
                  listo.
                </p>
              </div>

              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-[13px] font-bold text-[#2A1B2C] transition-colors hover:bg-[#FAF7F2] ${focusClass}`}
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Pedir por WhatsApp
                </a>
                <Link
                  href="/pedir"
                  className={`inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-[#F5C22B] px-4 text-[13px] font-bold text-[#402B42] transition-colors hover:bg-[#F0B914] ${focusClass}`}
                >
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  Pedir en la web
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-[#EDE4D7] bg-white pb-24 sm:pb-0">
        <div className="mx-auto max-w-7xl px-4 py-10">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F5C22B] font-display text-[13px] font-bold text-[#402B42]">
                  TG
                </div>
                <div>
                  <p className="font-display text-[15px] font-bold text-[#2A1B2C]">
                    TropiGO AI
                  </p>
                  <p className="text-[11px] font-semibold text-[#7A6A75]">
                    Movemos el Trópico
                  </p>
                </div>
              </div>
              <p className="mt-3 text-[12px] leading-relaxed text-[#7A6A75]">
                Delivery, mandados y mototaxi en Ivirgarzama. Atención por WhatsApp
                con inteligencia artificial y operadores reales.
              </p>
              <p className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-[#7A6A75]">
                <MapPin className="h-3 w-3 text-[#004D2E]" aria-hidden="true" />
                {business?.cityZone || "Ivirgarzama, Trópico de Cochabamba"}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#7A6A75]">
                <Phone className="h-3 w-3 text-[#004D2E]" aria-hidden="true" />
                {phone}
              </p>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A6A75]">
                Servicios
              </p>
              <ul className="mt-3 space-y-1 text-[12.5px] font-medium text-[#2A1B2C]">
                <li>
                  <Link href="/pedir" className="inline-flex min-h-9 items-center hover:text-[#004D2E]">
                    Delivery de comida
                  </Link>
                </li>
                <li>
                  <Link href="/pedir?cat=Mandados" className="inline-flex min-h-9 items-center hover:text-[#004D2E]">
                    Mandados y compras
                  </Link>
                </li>
                <li>
                  <Link href="/pedir?cat=Farmacia" className="inline-flex min-h-9 items-center hover:text-[#004D2E]">
                    Farmacia a domicilio
                  </Link>
                </li>
                <li>
                  <Link href="/pedir?tab=mototaxi" className="inline-flex min-h-9 items-center hover:text-[#004D2E]">
                    Mototaxi y torito
                  </Link>
                </li>
                <li>
                  <Link href="/#transporte" className="inline-flex min-h-9 items-center hover:text-[#004D2E]">
                    Envíos y otros vehículos
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A6A75]">
                TropiGO
              </p>
              <ul className="mt-3 space-y-1 text-[12.5px] font-medium text-[#2A1B2C]">
                <li>
                  <Link href="/pedir" className="inline-flex min-h-9 items-center hover:text-[#004D2E]">
                    Portal de pedidos
                  </Link>
                </li>
                <li>
                  <Link href="/crm/login" className="inline-flex min-h-9 items-center hover:text-[#004D2E]">
                    Panel de operaciones
                  </Link>
                </li>
                <li>
                  <Link href="/crm/login" className="inline-flex min-h-9 items-center hover:text-[#004D2E]">
                    Fidelidad y sellos
                  </Link>
                </li>
                <li>
                  <Link href="/crm/login" className="inline-flex min-h-9 items-center hover:text-[#004D2E]">
                    Guía del CRM
                  </Link>
                </li>
                <li>
                  <Link href="/registro/repartidor" className="inline-flex min-h-9 items-center hover:text-[#004D2E]">
                    Trabaja con nosotros
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A6A75]">
                Pagos y soporte
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {["Efectivo", "QR Simple", "Tigo Money", "Transferencia"].map(
                  (method) => (
                    <span
                      key={method}
                      className="rounded-lg border border-[#EDE4D7] bg-[#FAF7F2] px-2 py-1 text-[11px] font-semibold text-[#2A1B2C]"
                    >
                      {method}
                    </span>
                  )
                )}
              </div>
              <a
                href={whatsapp}
                target="_blank"
                rel="noreferrer"
                className={`mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#004D2E] px-3 text-[12px] font-bold text-white transition-colors hover:bg-[#003B23] ${focusClass}`}
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Atención por WhatsApp
              </a>
              <p className="mt-3 text-[11px] leading-relaxed text-[#7A6A75]">
                Lunes a domingo · 08:00 a 23:00
                <br />
                Ivirgarzama, Cochabamba, Bolivia
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-[#EDE4D7] pt-5 text-[11px] text-[#7A6A75] sm:flex-row">
            <p>
              © {new Date().getFullYear()} TropiGO AI · Hecho en Ivirgarzama con 🍃
            </p>
            <div className="flex items-center gap-3 font-semibold">
              <span>Bolivianos (Bs.)</span>
              <span className="h-1 w-1 rounded-full bg-[#D8CEC4]" />
              <Link href="/login" className="hover:text-[#2A1B2C]">
                Ingresar
              </Link>
              <span className="h-1 w-1 rounded-full bg-[#D8CEC4]" />
              <Link href="/cuenta" className="hover:text-[#2A1B2C]">
                Mi cuenta
              </Link>
              <span className="h-1 w-1 rounded-full bg-[#D8CEC4]" />
              <Link href="/forgot-password" className="hover:text-[#2A1B2C]">
                Recuperar contraseña
              </Link>
              <span className="h-1 w-1 rounded-full bg-[#D8CEC4]" />
              <Link
                href="/privacidad"
                className="transition-colors hover:text-[#2A1B2C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#402B42] focus-visible:ring-offset-2 rounded"
              >
                Términos y privacidad
              </Link>
            </div>
          </div>
        </div>
      </footer>

      {/* WhatsApp flotante */}
      <a
        href={whatsapp}
        target="_blank"
        rel="noreferrer"
        aria-label="Escribir a TropiGO por WhatsApp"
        className={`fixed bottom-5 right-5 z-40 hidden h-12 w-12 items-center justify-center rounded-full bg-[#004D2E] text-white transition-colors hover:bg-[#003B23] sm:flex ${focusClass}`}
      >
        <MessageCircle className="h-5 w-5" aria-hidden="true" />
      </a>

      {/* Barra inferior móvil */}
      <nav
        aria-label="Navegación rápida"
        className="fixed bottom-0 left-0 right-0 z-40 flex items-stretch justify-around border-t border-[#EDE4D7] bg-white px-2 sm:hidden"
      >
        <Link
          href="/"
          aria-current="page"
          className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[#402B42]"
        >
          <Store className="h-4 w-4" aria-hidden="true" />
          <span className="text-[11px] font-bold">Inicio</span>
        </Link>
        <Link
          href="/pedir"
          className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[#7A6A75]"
        >
          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          <span className="text-[11px] font-semibold">Pedir</span>
        </Link>
        <Link
          href="/pedir?tab=mototaxi"
          className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[#7A6A75]"
        >
          <Navigation className="h-4 w-4" aria-hidden="true" />
          <span className="text-[11px] font-semibold">Mototaxi</span>
        </Link>
        <a
          href={whatsapp}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[#004D2E]"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          <span className="text-[11px] font-semibold">WhatsApp</span>
        </a>
        <Link
          href={isLoggedIn ? "/dashboard" : "/login"}
          className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[#7A6A75]"
        >
          {isLoggedIn ? (
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <LogIn className="h-4 w-4" aria-hidden="true" />
          )}
          <span className="text-[11px] font-semibold">
            {isLoggedIn ? "Panel" : "Ingresar"}
          </span>
        </Link>
      </nav>
    </div>
  );
}

function MerchantVisual({ category }: { category: string }) {
  const normalized = category.toLowerCase();
  const Icon = normalized.includes("farmacia")
    ? Pill
    : normalized.includes("mandado") || normalized.includes("mercado")
      ? ShoppingBasket
      : normalized.includes("restaurante") || normalized.includes("pollo")
        ? UtensilsCrossed
        : Store;

  return (
    <div className="relative flex flex-col items-center gap-1.5 text-white/90">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
    </div>
  );
}

function CoverageMap({ centerName }: { centerName: string }) {
  const points = [
    { label: "Centro", top: "18%", left: "22%" },
    { label: "Mercado Central", top: "36%", left: "68%" },
    { label: "Terminal", top: "66%", left: "18%" },
    { label: "Barrio Magisterio", top: "74%", left: "60%" },
    { label: "Sindicatos", top: "48%", left: "40%" },
  ];

  return (
    <div className="relative h-[320px] overflow-hidden bg-[#F4ECF5] sm:h-[360px]">
      {/* Cuadrícula tipo mapa */}
      <div
        className="absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            "linear-gradient(#E5D5E7 1px, transparent 1px), linear-gradient(90deg, #E5D5E7 1px, transparent 1px)",
          backgroundSize: "34px 34px",
        }}
      />

      {/* Avenidas principales */}
      <div className="absolute left-[-10%] top-[46%] h-6 w-[120%] -rotate-6 rounded-full border-y border-white/80 bg-white/60" />
      <div className="absolute left-[38%] top-[-10%] h-[130%] w-5 rotate-12 rounded-full border-x border-white/80 bg-white/60" />
      <div className="absolute left-[-5%] top-[76%] h-3 w-[115%] rotate-3 rounded-full bg-white/45" />

      {/* Puntos de referencia */}
      {points.map((point) => (
        <div
          key={point.label}
          className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1"
          style={{ top: point.top, left: point.left }}
        >
          <span className="flex h-2 w-2 shrink-0 rounded-full bg-[#402B42] ring-2 ring-white/70" />
          <span className="whitespace-nowrap rounded-md border border-[#EDE4D7] bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[#2A1B2C]">
            {point.label}
          </span>
        </div>
      ))}

      {/* Centro de cálculo */}
      <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
        <span className="relative flex h-10 w-10 items-center justify-center rounded-full border-4 border-white bg-[#402B42] text-[#F5C22B]">
          <MapPin className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="relative mt-1 max-w-[200px] rounded-lg bg-[#402B42] px-2 py-1 text-center text-[11px] font-semibold leading-tight text-white">
          {centerName}
        </span>
      </div>

      <div className="absolute bottom-2 right-2 rounded-md border border-[#EDE4D7] bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[#7A6A75]">
        Cobertura referencial
      </div>
    </div>
  );
}
