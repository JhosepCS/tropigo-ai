"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  UtensilsCrossed,
  Bike,
  Navigation,
  MapPin,
  ShoppingBag,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  Clock,
  ArrowRight,
  Search,
  MessageCircle,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  Sparkles,
  Bell,
  Store,
  Tag,
  Percent,
  Receipt,
  RotateCcw,
  CreditCard,
  HelpCircle,
  Check,
  X,
  User,
  Pencil,
  Copy,
  QrCode,
  Gift,
  Package,
  Car,
  Home,
  Compass,
  ArrowLeft,
  Star,
  Wallet,
  Timer,
  Flame,
  Award,
  Truck,
  LocateFixed,
  Route,
  Ticket,
  Phone,
  Heart,
  TrendingUp,
  BadgePercent,
  PartyPopper,
  Store as StoreIcon,
} from "lucide-react";
import {
  IvirgarzamaInteractiveMap,
  IVIRGARZAMA_CENTER,
  haversineKm,
  classifyRideDistance,
  type MapCoord,
  type MapZonePoint,
} from "@/components/map/ivirgarzama-map";
import { PhoneVerification } from "@/components/accounts/phone-verification";

interface Product {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string | null;
  merchantId: string;
  imageUrl?: string | null;
}

interface Merchant {
  id: string;
  name: string;
  category: string;
  description: string | null;
  phone: string | null;
  address: string | null;
  rating: number;
  imageUrl?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  products: Product[];
}

interface Zone {
  id: string;
  name: string;
  baseDeliveryCost: number;
  baseRideCost: number;
  estimatedMinutes: number;
  polygonGeoJson?: string | null;
}

interface CartItem {
  product: Product;
  quantity: number;
  merchantName: string;
  notes?: string;
}

interface Promotion {
  id: string;
  code: string;
  title: string;
  discountType: string;
  discountValue: number;
  minOrderAmount: number;
  expiresAt: string;
  merchantName: string | null;
}

interface SavedOrderItem {
  id: string;
  name: string;
  price: number;
  image: string | null;
  merchantName: string;
  quantity: number;
  notes?: string;
}

interface SavedOrder {
  code: string;
  createdAt: string;
  items: SavedOrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  zoneName: string | null;
  status: "ENVIADO" | "RECIBIDO" | "EN_PREPARACION" | "LISTO_RECOJO" | "ASIGNADO" | "EN_CAMINO" | "ENTREGADO" | "CANCELADO";
  /** Pedido registrado directamente en la base por la app (sin WhatsApp). */
  direct?: boolean;
  trackingUrl?: string;
  orderNumber?: string;
  /** ID interno del pedido para consultar el estado en vivo. */
  orderId?: string;
}

interface TrackingStep {
  status: string;
  comment: string | null;
  at: string;
}

interface TrackingResult {
  id?: string;
  type: string;
  code: string;
  status: string;
  statusLabel: string;
  destinationAddress?: string;
  destinationLat?: number | null;
  destinationLng?: number | null;
  originAddress?: string | null;
  originLat?: number | null;
  originLng?: number | null;
  distanceKm?: number | null;
  rider: {
    name: string;
    plateNumber: string;
    vehicleType: string;
    latitude?: number | null;
    longitude?: number | null;
    locationUpdatedAt?: string | null;
  } | null;
  etaMinutes?: number | null;
  updatedAt?: string;
  steps?: TrackingStep[];
}

const ORDER_FLOW: Array<{ key: string; label: string; short: string }> = [
  { key: "RECIBIDO", label: "Recibido", short: "Recibido" },
  { key: "EN_PREPARACION", label: "En preparación", short: "Cocina" },
  { key: "LISTO_RECOJO", label: "Listo para recojo", short: "Listo" },
  { key: "ASIGNADO", label: "Repartidor asignado", short: "Asignado" },
  { key: "EN_CAMINO", label: "En camino", short: "En camino" },
  { key: "ENTREGADO", label: "Entregado", short: "Entregado" },
];

const FINAL_TRACKING_STATUSES = new Set(["ENTREGADO", "FINALIZADO", "CANCELADO"]);

function extractOrderId(trackingUrl?: string): string | null {
  if (!trackingUrl) return null;
  const match = trackingUrl.match(/\/seguimiento\/([^/?#]+)/i);
  return match?.[1] ?? null;
}

function orderStatusLabel(status: string): string {
  return (
    ORDER_FLOW.find((step) => step.key === status)?.label ??
    (status === "CANCELADO"
      ? "Cancelado"
      : status === "ENVIADO"
      ? "Enviado por WhatsApp"
      : status === "FINALIZADO"
      ? "Finalizado"
      : status)
  );
}

function orderFlowIndex(status: string): number {
  return ORDER_FLOW.findIndex((step) => step.key === status);
}

const CUSTOMER_STORAGE_KEY = "tropigo.customer";
const ORDERS_STORAGE_KEY = "tropigo.orders";
const MAX_SAVED_ORDERS = 20;

function formatBs(value: number): string {
  return `${value.toFixed(2)} Bs.`;
}

function formatOrderDate(value: string): string {
  try {
    return new Date(value).toLocaleString("es-BO", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/La_Paz",
    });
  } catch {
    return value;
  }
}

function statusTone(status: string): string {
  if (status === "ENTREGADO" || status === "FINALIZADO") {
    return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
  if (status === "CANCELADO") {
    return "bg-red-100 text-red-800 border-red-200";
  }
  if (status === "EN_CAMINO" || status === "EN_CURSO") {
    return "bg-amber-100 text-amber-800 border-amber-200";
  }
  return "bg-sky-100 text-sky-800 border-sky-200";
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function categoryEmoji(value: string): string {
  const key = normalizeText(value);
  if (key.includes("bebida") || key.includes("gaseosa") || key.includes("jugo")) return "🥤";
  if (key.includes("carne") || key.includes("pollo") || key.includes("embutido")) return "🍖";
  if (key.includes("fruta") || key.includes("verdura")) return "🥬";
  if (key.includes("lácteo") || key.includes("lacteo") || key.includes("leche")) return "🥛";
  if (key.includes("limpieza") || key.includes("aseo")) return "🧼";
  if (key.includes("cuidado") || key.includes("higiene") || key.includes("personal")) return "🧴";
  if (key.includes("medic") || key.includes("farmacia") || key.includes("salud")) return "💊";
  if (key.includes("snack") || key.includes("galleta") || key.includes("dulce")) return "🍪";
  if (key.includes("abarrote") || key.includes("despensa")) return "🛒";
  if (key.includes("pan") || key.includes("panaderia")) return "🥖";
  if (key.includes("bebe") || key.includes("bebé")) return "🍼";
  if (key.includes("mascota") || key.includes("gato") || key.includes("perro")) return "🐾";
  if (key.includes("fresco") || key.includes("huevo") || key.includes("verdura")) return "🥚";
  if (key.includes("enlatado") || key.includes("conserva")) return "🥫";
  return "📦";
}

function merchantEmoji(merchant: Merchant): string {
  const value = `${merchant.category} ${merchant.name}`.toLowerCase();
  if (value.includes("farmacia") || value.includes("salud")) return "💊";
  if (value.includes("pollo") || value.includes("broaster")) return "🍗";
  if (value.includes("burger") || value.includes("hamburg")) return "🍔";
  if (value.includes("helado") || value.includes("postre")) return "🍦";
  if (value.includes("mercado") || value.includes("market") || value.includes("super")) return "🛒";
  if (value.includes("mandado") || value.includes("envío") || value.includes("envio")) return "📦";
  return "🍲";
}

type PortalTab =
  | "inicio"
  | "buscar"
  | "menu"
  | "carrito"
  | "pedidos"
  | "perfil"
  | "delivery"
  | "mercados"
  | "promos"
  | "rastreo"
  | "viajes"
  | "envios"
  | "premios";

// Logo Oficial TropiGO (imagen exacta subida por el usuario)
function TropiGOLogo({
  size = 38,
  className = "",
}: {
  size?: number;
  bg?: string;
  className?: string;
}) {
  return (
    <div
      style={{ width: size, height: size }}
      className={`rounded-[22%] bg-[#54801A] flex items-center justify-center shadow-sm select-none shrink-0 overflow-hidden ${className}`}
    >
      <img
        src="/images/tropigo-logo.png"
        alt="TropiGO"
        className="w-full h-full object-cover"
      />
    </div>
  );
}

function TropiGOWordmark({ dark = false }: { dark?: boolean }) {
  return (
    <span className="font-display italic font-extrabold tracking-tight leading-none select-none">
      <span className={dark ? "text-[#280119]" : "text-white"}>Tropi</span>
      <span className={dark ? "text-[#54801A]" : "text-[#9BC53D]"}>GO</span>
    </span>
  );
}

// Imágenes reales de comida de alta calidad
function getProductPhoto(product: Product): string {
  if (
    product.imageUrl &&
    /^(https?:|data:|\/api\/|\/products\/)/i.test(product.imageUrl.trim())
  ) {
    return product.imageUrl;
  }
  const name = product.name.toLowerCase();
  if (name.includes("pollo") || name.includes("broaster") || name.includes("alitas") || name.includes("pechuga")) {
    return "https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?auto=format&fit=crop&w=500&q=80";
  }
  if (name.includes("hamburguesa") || name.includes("burger") || name.includes("lomito")) {
    return "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=500&q=80";
  }
  if (name.includes("carne") || name.includes("bife") || name.includes("asado") || name.includes("parrilla") || name.includes("churrasco")) {
    return "https://images.unsplash.com/photo-1603048588665-791ca8aea617?auto=format&fit=crop&w=500&q=80";
  }
  if (name.includes("majadito") || name.includes("pique") || name.includes("silpancho") || name.includes("arroz")) {
    return "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=500&q=80";
  }
  if (name.includes("salteña") || name.includes("empanada") || name.includes("tucumana")) {
    return "https://images.unsplash.com/photo-1628840042765-356cda07504e?auto=format&fit=crop&w=500&q=80";
  }
  if (name.includes("helado") || name.includes("postre") || name.includes("torta") || name.includes("dulce")) {
    return "https://images.unsplash.com/photo-1570197788417-0e82375c9371?auto=format&fit=crop&w=500&q=80";
  }
  if (name.includes("pizza")) {
    return "https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=500&q=80";
  }
  if (name.includes("coca") || name.includes("cola") || name.includes("soda") || name.includes("gaseosa")) {
    return "https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&w=500&q=80";
  }
  if (name.includes("jugo") || name.includes("bebida") || name.includes("mocochinchi")) {
    return "https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=500&q=80";
  }
  return "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=500&q=80";
}

function getMerchantCover(merchant: Merchant): string {
  if (
    merchant.bannerUrl &&
    /^(https?:|data:|\/api\/|\/products\/)/i.test(merchant.bannerUrl.trim())
  ) {
    return merchant.bannerUrl;
  }
  if (
    merchant.imageUrl &&
    /^(https?:|data:|\/api\/|\/products\/)/i.test(merchant.imageUrl.trim())
  ) {
    return merchant.imageUrl;
  }
  const cat = merchant.category?.toLowerCase() || "";
  const name = merchant.name.toLowerCase();
  if (name.includes("pollo") || name.includes("broaster")) {
    return "https://images.unsplash.com/photo-1587593810167-a84920ea0781?auto=format&fit=crop&w=800&q=80";
  }
  if (cat.includes("farmacia") || name.includes("farmacia")) {
    return "https://images.unsplash.com/photo-1586015555751-63bb77f4322a?auto=format&fit=crop&w=800&q=80";
  }
  if (cat.includes("mandado") || name.includes("mercado")) {
    return "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80";
  }
  return "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80";
}

export function PedirClient({
  merchants,
  zones,
  business,
  initialSearch = "",
  initialCategory = "TODOS",
  initialTab = "inicio",
  initialVehicle = "MOTO",
  initialAddress = "",
  initialTrackingCode = "",
  promotions = [],
  rideFares,
}: {
  merchants: Merchant[];
  zones: Zone[];
  business: any;
  initialSearch?: string;
  initialCategory?: string;
  initialTab?: any;
  initialVehicle?: "MOTO" | "TORITO";
  initialAddress?: string;
  initialTrackingCode?: string;
  promotions?: Promotion[];
  rideFares?: { MOTO: number; TORITO: number; currency: string };
}) {
  const motoFare = rideFares?.MOTO ?? 10;
  const toritoFare = rideFares?.TORITO ?? 11;
  const fareCurrency = rideFares?.currency || "Bs.";
  const defaultDeliveryFee = Number(business?.baseDeliveryFee ?? 5);

  // Estado del Portal
  const [activeTab, setActiveTab] = useState<PortalTab>(
    initialTab &&
      [
        "inicio",
        "buscar",
        "menu",
        "carrito",
        "mercados",
        "promos",
        "pedidos",
        "perfil",
        "delivery",
        "viajes",
        "envios",
        "premios",
        "rastreo",
      ].includes(initialTab)
      ? initialTab
      : "inicio"
  );
  const [selectedMerchantId, setSelectedMerchantId] = useState<string | null>(null);
  const [menuCategory, setMenuCategory] = useState("DESTACADOS");
  const [loyaltyCode, setLoyaltyCode] = useState("");
  const [shipSize, setShipSize] = useState<"SOBRE" | "CAJA" | "REGALO" | "CARGA">("SOBRE");
  const [shipOrigin, setShipOrigin] = useState("Plaza Principal de Ivirgarzama");
  const [shipDestination, setShipDestination] = useState("");
  const [shipOriginCoord, setShipOriginCoord] = useState<MapCoord>({
    lat: IVIRGARZAMA_CENTER.lat,
    lng: IVIRGARZAMA_CENTER.lng,
    label: "Plaza Principal de Ivirgarzama",
  });
  const [shipDestCoord, setShipDestCoord] = useState<MapCoord | null>(null);
  const [deliveryCoord, setDeliveryCoord] = useState<MapCoord | null>(null);
  const [shipRecipient, setShipRecipient] = useState("");
  const [shipRecipientPhone, setShipRecipientPhone] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [marketSearch, setMarketSearch] = useState("");
  const [marketCategory, setMarketCategory] = useState("TODOS");
  const [marketSort, setMarketSort] = useState<"default" | "price-asc" | "price-desc">("default");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderSubmitError, setOrderSubmitError] = useState<string | null>(null);
  const orderAttemptRef = useRef<{ key: string; id: string } | null>(null);
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [ordersFilter, setOrdersFilter] = useState<"ENVIADOS" | "CANCELADOS">("ENVIADOS");
  const [selectedZoneId, setSelectedZoneId] = useState("");

  // Formulario Checkout & Sesión de Usuario estilo PedidosYa
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authDraftName, setAuthDraftName] = useState("");
  const [authDraftPhone, setAuthDraftPhone] = useState("");

  const [hasConfirmedLocation, setHasConfirmedLocation] = useState(Boolean(initialAddress));
  const [locationPopoverDismissed, setLocationPopoverDismissed] = useState(false);

  const [deliveryAddress, setDeliveryAddress] = useState(initialAddress);
  const [referencePoint, setReferencePoint] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"EFECTIVO" | "QR_BANCO">("EFECTIVO");

  // Historial local de pedidos enviados por WhatsApp
  const [savedOrders, setSavedOrders] = useState<SavedOrder[]>([]);
  const [lastSentOrder, setLastSentOrder] = useState<SavedOrder | null>(null);
  const [isOrderSentOpen, setIsOrderSentOpen] = useState(false);
  // Estado en vivo de los pedidos directos (APK), refrescado desde el servidor.
  const [liveTracking, setLiveTracking] = useState<Record<string, TrackingResult>>({});
  const [ordersSyncing, setOrdersSyncing] = useState(false);
  const [ordersLastSync, setOrdersLastSync] = useState<Date | null>(null);

  // Perfil editable
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [profileDraftName, setProfileDraftName] = useState("");
  const [profileDraftPhone, setProfileDraftPhone] = useState("");
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Modal de Detalle de Producto estilo PedidosYa
  const [selectedProductForModal, setSelectedProductForModal] = useState<{
    product: Product;
    merchantName: string;
  } | null>(null);
  const [modalQuantity, setModalQuantity] = useState(1);
  const [modalNotes, setModalNotes] = useState("");

  // Puntos Frecuentes de Ivirgarzama (POIs estilo Yango)
  const ivirgarzamaPOIs = [
    "Plaza Principal de Ivirgarzama",
    "Hospital de Segundo Nivel Ivirgarzama",
    "Mercado Central de Ivirgarzama",
    "Mercado Campesino Ivirgarzama",
    "Terminal de Buses Ivirgarzama",
    "Cruce Mariposas, Trópico",
    "Av. Mortensen",
    "Sindicato San Salvador",
    "Av. Blanco Galindo, Cochabamba",
  ];

  // Formulario Viajes & Auxilio TropiGO (multifunción)
  const [rideOrigin, setRideOrigin] = useState("Plaza Principal de Ivirgarzama");
  const [rideDestination, setRideDestination] = useState("Terminal de Ivirgarzama");
  const [rideOriginCoord, setRideOriginCoord] = useState<MapCoord>({
    lat: IVIRGARZAMA_CENTER.lat,
    lng: IVIRGARZAMA_CENTER.lng,
    label: "Plaza Principal de Ivirgarzama",
  });
  const [rideDestCoord, setRideDestCoord] = useState<MapCoord | null>({
    lat: -17.0464902,
    lng: -64.8596039,
    label: "Terminal de Ivirgarzama",
  });
  const [rideVehicle, setRideVehicle] = useState<
    "MOTO" | "TORITO" | "AUTO_TAXI" | "CARGA_LIVIANA" | "GRUA_PLANCHA"
  >(initialVehicle);

  const mapZones: MapZonePoint[] = useMemo(() => {
    const out: MapZonePoint[] = [];
    for (const z of zones) {
      if (!z.polygonGeoJson) continue;
      try {
        const g = JSON.parse(z.polygonGeoJson);
        if (typeof g?.latitude === "number" && typeof g?.longitude === "number") {
          out.push({
            id: z.id,
            name: z.name,
            lat: g.latitude,
            lng: g.longitude,
            category: g.category,
            streets: g.streets,
            baseDeliveryCost: Math.max(10, Number(z.baseDeliveryCost) || 10),
            baseRideCost: Math.max(10, Number(z.baseRideCost) || 10),
          });
        }
      } catch {}
    }
    return out;
  }, [zones]);

  const rideRouteCalc = useMemo(() => {
    if (!rideOriginCoord || !rideDestCoord) {
      return {
        roadKm: 1.2,
        type: "CORTA" as const,
        label: "Carrera Corta",
        etaMinutes: 8,
        motoFare: Math.max(10, motoFare),
      };
    }
    const straight = haversineKm(rideOriginCoord, rideDestCoord);
    const roadKm = Math.round(straight * 1.25 * 100) / 100;
    return {
      roadKm,
      ...classifyRideDistance(roadKm),
    };
  }, [rideOriginCoord, rideDestCoord, motoFare]);

  const estimatedRideFare = useMemo(() => {
    const baseMoto = Math.max(10, rideRouteCalc.motoFare);
    if (rideVehicle === "TORITO") return Math.max(12, Math.round(baseMoto + Math.max(2, toritoFare - motoFare)));
    if (rideVehicle === "AUTO_TAXI") return Math.max(15, baseMoto + 5);
    if (rideVehicle === "CARGA_LIVIANA") return Math.max(30, baseMoto + 20);
    if (rideVehicle === "GRUA_PLANCHA") return Math.max(80, baseMoto + 70);
    return baseMoto;
  }, [rideVehicle, rideRouteCalc.motoFare, motoFare, toritoFare]);

  const shipEstimatedFare = useMemo(() => {
    const baseSize =
      shipSize === "SOBRE" ? 10 : shipSize === "CAJA" ? 12 : shipSize === "REGALO" ? 15 : 30;
    if (!shipOriginCoord || !shipDestCoord) return baseSize;
    const roadKm = Math.round(haversineKm(shipOriginCoord, shipDestCoord) * 1.25 * 100) / 100;
    const extraKm = Math.max(0, roadKm - 1.4);
    return Math.max(10, Math.round(baseSize + extraKm * 2.2));
  }, [shipSize, shipOriginCoord, shipDestCoord]);
  const [ridePassengerName, setRidePassengerName] = useState("");
  const [ridePassengerPhone, setRidePassengerPhone] = useState("");
  const [isSubmittingRide, setIsSubmittingRide] = useState(false);
  const [createdRideCode, setCreatedRideCode] = useState<string | null>(null);
  const [createdRideUrl, setCreatedRideUrl] = useState<string | null>(null);
  const [createdRideFare, setCreatedRideFare] = useState<number | null>(null);
  const [createdRideTracking, setCreatedRideTracking] =
    useState<TrackingResult | null>(null);
  const createdRideId = useMemo(
    () => extractOrderId(createdRideUrl ?? undefined),
    [createdRideUrl]
  );

  // Rastrear Pedido
  const [trackingCode, setTrackingCode] = useState(initialTrackingCode);
  const [trackingResult, setTrackingResult] = useState<TrackingResult | null>(null);
  const [isTrackingLoading, setIsTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const trackingIsRide = Boolean(
    trackingResult && trackingResult.type.toLowerCase().startsWith("mototaxi")
  );

  // Perfil real del cliente: nombre, dirección y estado de verificación.
  const loadAccountProfile = async (rawPhone: string) => {
    const digits = String(rawPhone || "").replace(/\D/g, "");
    const national = digits.startsWith("591") ? digits.slice(3) : digits;
    if (!/^\d{7,8}$/.test(national)) return;

    try {
      const res = await fetch(
        `/api/public/account/profile?phone=${encodeURIComponent(rawPhone)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      const profile = data?.customer;
      if (!profile) return;
      setPhoneVerified(Boolean(profile.verified));
      if (profile.name) setCustomerName((current) => current || profile.name);
      if (profile.address) setDeliveryAddress((current) => current || profile.address);
      if (profile.reference) setReferencePoint((current) => current || profile.reference);
    } catch {
      // Sin conexión: se conserva lo guardado en el dispositivo.
    }
  };

  // Hidratar datos guardados en el navegador (nombre, teléfono, dirección e historial)
  useEffect(() => {
    try {
      const rawCustomer = window.localStorage.getItem(CUSTOMER_STORAGE_KEY);
      if (rawCustomer) {
        const saved = JSON.parse(rawCustomer) as {
          name?: string;
          phone?: string;
          address?: string;
          reference?: string;
          confirmedLocation?: boolean;
          coord?: MapCoord;
        };
        if (saved.name) {
          setCustomerName(saved.name);
          setRidePassengerName((current) => current || saved.name!);
        }
        if (saved.phone) {
          setCustomerPhone(saved.phone);
          setRidePassengerPhone((current) => current || saved.phone!);
          void loadAccountProfile(saved.phone);
        }
        if (saved.address) setDeliveryAddress(saved.address);
        if (saved.reference) setReferencePoint(saved.reference);
        if (saved.coord) setDeliveryCoord(saved.coord);
        if (saved.confirmedLocation) setHasConfirmedLocation(true);
      } else {
        // Sin datos guardados: no se bloquea la app con un modal de registro.
        // Los datos se piden solo al confirmar el primer pedido o al abrir Perfil.
      }

      const rawOrders = window.localStorage.getItem(ORDERS_STORAGE_KEY);
      if (rawOrders) {
        const parsed = JSON.parse(rawOrders);
        if (Array.isArray(parsed)) {
          setSavedOrders(parsed.slice(0, MAX_SAVED_ORDERS) as SavedOrder[]);
        }
      }
    } catch {
      // localStorage puede estar bloqueado; el portal sigue funcionando.
    }
  }, []);

  // Si llega un código por la URL (/pedir?codigo=TRP-XXXX), buscarlo al abrir.
  useEffect(() => {
    const code = initialTrackingCode.trim();
    if (!code) return;
    void searchTracking(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTrackingCode]);

  const persistCustomer = (data: {
    name: string;
    phone: string;
    address: string;
    reference: string;
  }) => {
    try {
      window.localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Sin persistencia: no es crítico.
    }
  };

  const persistOrders = (orders: SavedOrder[]) => {
    try {
      window.localStorage.setItem(
        ORDERS_STORAGE_KEY,
        JSON.stringify(orders.slice(0, MAX_SAVED_ORDERS))
      );
    } catch {
      // Sin persistencia: no es crítico.
    }
  };

  // Pedidos directos que se pueden refrescar desde el servidor (tienen ID).
  const liveOrderIds = useMemo(() => {
    const ids: string[] = [];
    for (const order of savedOrders) {
      if (!order.direct) continue;
      if (order.status === "ENTREGADO" || order.status === "CANCELADO") continue;
      const id = order.orderId || extractOrderId(order.trackingUrl);
      if (id && !ids.includes(id)) ids.push(id);
    }
    return ids;
  }, [savedOrders]);
  const liveOrderIdsKey = liveOrderIds.join("|");

  const refreshOrdersStatus = async (quiet = false) => {
    const ids = liveOrderIdsKey ? liveOrderIdsKey.split("|") : [];
    if (ids.length === 0) return;
    if (!quiet) setOrdersSyncing(true);
    try {
      const results = await Promise.all(
        ids.slice(0, 10).map(async (id) => {
          try {
            const res = await fetch(`/api/public/tracking/${id}`, {
              cache: "no-store",
            });
            if (!res.ok) return null;
            return (await res.json()) as TrackingResult;
          } catch {
            return null;
          }
        })
      );

      const next: Record<string, TrackingResult> = {};
      for (const result of results) {
        if (result?.id) next[result.id] = result;
      }
      if (Object.keys(next).length === 0) return;

      setLiveTracking((prev) => ({ ...prev, ...next }));
      setOrdersLastSync(new Date());

      // Reflejar el estado en el historial local (por si no hay red luego).
      setSavedOrders((prev) => {
        let dirty = false;
        const updated = prev.map((order) => {
          const id = order.orderId || extractOrderId(order.trackingUrl);
          const live = id ? next[id] : undefined;
          if (!live) return order;
          const status = live.status as SavedOrder["status"];
          if (order.status === status && order.orderId === id) return order;
          dirty = true;
          return { ...order, status, orderId: order.orderId || id || undefined };
        });
        if (dirty) persistOrders(updated);
        return dirty ? updated : prev;
      });
    } finally {
      if (!quiet) setOrdersSyncing(false);
    }
  };

  // Refresco automático mientras el cliente mira "Mis pedidos".
  useEffect(() => {
    if (activeTab !== "pedidos" || !liveOrderIdsKey) return;
    let cancelled = false;
    const load = async () => {
      if (cancelled) return;
      await refreshOrdersStatus(true);
    };
    void load();
    const interval = window.setInterval(load, 12_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, liveOrderIdsKey]);

  // Mantiene la moto y el ETA del rastreo por código actualizados cada 10 s.
  useEffect(() => {
    if (!trackingResult?.id) return;
    if (FINAL_TRACKING_STATUSES.has(trackingResult.status)) return;

    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/public/tracking/${trackingResult.id}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const next = (await res.json()) as TrackingResult;
        if (!cancelled) setTrackingResult(next);
      } catch {
        // Se reintenta en el siguiente ciclo.
      }
    };

    const interval = window.setInterval(load, 10_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [trackingResult?.id, trackingResult?.status]);

  // Tras pedir una carrera, muestra al conductor en el mismo mapa de la app.
  useEffect(() => {
    if (!createdRideId) {
      setCreatedRideTracking(null);
      return;
    }
    if (
      createdRideTracking &&
      FINAL_TRACKING_STATUSES.has(createdRideTracking.status)
    ) {
      return;
    }

    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/public/tracking/${createdRideId}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const next = (await res.json()) as TrackingResult;
        if (!cancelled) setCreatedRideTracking(next);
      } catch {
        // Se reintenta en el siguiente ciclo.
      }
    };

    void load();
    const interval = window.setInterval(load, 10_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [createdRideId, createdRideTracking?.status]);

  // 14 Categorías estilo PedidosYa con imágenes/ilustraciones reales (sin emojis)
  const quickCategories: Array<{
    label: string;
    image: string;
    cat?: string;
    query?: string;
    tab?: PortalTab;
  }> = [
    { label: "Restaurantes", image: "/images/categories/restaurantes.jpg", cat: "Restaurante" },
    { label: "Súper", image: "/images/categories/super.jpg", tab: "mercados" },
    { label: "Farmacias", image: "/images/categories/farmacias.jpg", cat: "Farmacia" },
    { label: "Bebidas", image: "/images/categories/bebidas.svg", query: "bebida" },
    { label: "Café & Postres", image: "/images/categories/cafe.jpg", query: "café" },
    { label: "Tiendas", image: "/images/categories/tiendas.jpg", cat: "Mandados" },
    { label: "Mascotas", image: "/images/categories/mascotas.svg", query: "mascota" },
    { label: "Helados", image: "/images/categories/helados.svg", query: "helado" },
    { label: "Pollos", image: "/images/categories/pollos.svg", query: "pollo" },
    { label: "Pizzas", image: "/images/categories/pizza.svg", query: "pizza" },
    { label: "Viajes", image: "/images/categories/viajes.jpg", tab: "viajes" },
    { label: "Envíos", image: "/images/categories/envios.svg", tab: "envios" },
    { label: "Grúa & Carga", image: "/images/categories/grua.svg", tab: "viajes" },
  ];

  // Locales reales cargados desde la base de datos
  const partnerBrands = useMemo(
    () =>
      merchants.slice(0, 6).map((merchant) => ({
        id: merchant.id,
        name: merchant.name.replace(/^\[DEMO\]\s*/i, ""),
        time: merchant.category?.toLowerCase().includes("farmacia")
          ? "15-25 min"
          : "25-35 min",
        rating: merchant.rating.toFixed(1),
        logo: merchantEmoji(merchant),
        category: merchant.category,
      })),
    [merchants]
  );

  // Categorías reales disponibles en el catálogo
  const categoryOptions = useMemo(() => {
    const values = new Set<string>();
    merchants.forEach((merchant) => {
      if (merchant.category) values.add(merchant.category);
    });
    return ["TODOS", ...Array.from(values).sort((a, b) => a.localeCompare(b))];
  }, [merchants]);

  // Catálogo real del Market: primero comercios tipo mercado/supermercado/despensa
  const marketCatalog = useMemo(() => {
    const preferred = merchants.filter((merchant) =>
      /mercado|market|super|despensa|minimarket|abarrotes/i.test(
        `${merchant.category} ${merchant.name}`
      )
    );
    const source = preferred.length > 0 ? preferred : merchants;
    return source.flatMap((merchant) =>
      merchant.products.map((product) => ({
        product,
        merchantName: merchant.name.replace(/^\[DEMO\]\s*/i, ""),
      }))
    );
  }, [merchants]);

  const filteredMarketCatalog = useMemo(() => {
    const query = normalizeText(marketSearch);
    const category = normalizeText(marketCategory);
    return marketCatalog.filter(({ product, merchantName }) => {
      const haystack = normalizeText(
        `${product.category ?? ""} ${product.name} ${product.description ?? ""} ${merchantName}`
      );
      if (marketCategory !== "TODOS" && !haystack.includes(category)) {
        return false;
      }
      if (!query) return true;
      const words = query.split(/\s+/).filter(Boolean);
      return words.every((word) => haystack.includes(word));
    });
  }, [marketCatalog, marketCategory, marketSearch]);

  const visibleMarketCatalog = useMemo(() => {
    if (marketSort === "default") return filteredMarketCatalog;
    const copy = [...filteredMarketCatalog];
    copy.sort((a, b) =>
      marketSort === "price-asc"
        ? a.product.price - b.product.price
        : b.product.price - a.product.price
    );
    return copy;
  }, [filteredMarketCatalog, marketSort]);

  // Categorías reales disponibles dentro del catálogo de mercado
  const marketCategories = useMemo(() => {
    const counts = new Map<string, number>();
    marketCatalog.forEach(({ product }) => {
      const key = product.category?.trim();
      if (!key) return;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, count]) => ({ label, count, emoji: categoryEmoji(label) }));
  }, [marketCatalog]);

  // Productos reales destacados para la vista de promociones
  const featuredProducts = useMemo(
    () =>
      merchants
        .flatMap((merchant) =>
          merchant.products.map((product) => ({
            product,
            merchantName: merchant.name.replace(/^\[DEMO\]\s*/i, ""),
          }))
        )
        .slice(0, 6),
    [merchants]
  );

  // Carrusel de Promociones estilo PedidosYa
  const promoBanners = [
    {
      title: "¡De antojo, Pollo Broaster!",
      desc: "Crujiente, con papas fritas y harta llajwa a tu puerta.",
      btnText: "Pedir comida",
      action: () => {
        setActiveTab("delivery");
        setSelectedCategory("Restaurante");
      },
      img: "https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?auto=format&fit=crop&w=600&q=80",
      tag: "🔥 Más pedido",
    },
    {
      title: "TropiTaxi: Moto Flash en 3 min",
      desc: "Viaja seguro por Ivirgarzama con tarifa fija desde 10 Bs.",
      btnText: "Pedir Moto",
      action: () => setActiveTab("viajes"),
      img: "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=600&q=80",
      tag: "🛵 Tarifa plana",
    },
    {
      title: "¿Lluvia o compras pesadas? Torito",
      desc: "Viaja techado con espacio para hasta 3 personas o bultos.",
      btnText: "Pedir Torito",
      action: () => {
        setRideVehicle("TORITO");
        setActiveTab("viajes");
      },
      img: "https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?auto=format&fit=crop&w=600&q=80",
      tag: "☔ Techo para lluvia",
    },
  ];

  // Filtrado de comercios y productos
  const filteredMerchants = merchants.filter((m) => {
    if (selectedCategory !== "TODOS" && m.category !== selectedCategory) return false;
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    const matchMerchant = m.name.toLowerCase().includes(query);
    const matchCategory = m.category.toLowerCase().includes(query);
    const matchProduct = m.products.some((p) => p.name.toLowerCase().includes(query));
    return matchMerchant || matchCategory || matchProduct;
  });

  // Comercio abierto en la vista "Menú del local"
  const selectedMerchant =
    merchants.find((merchant) => merchant.id === selectedMerchantId) ?? null;

  const openMerchantMenu = (merchantId: string) => {
    setSelectedMerchantId(merchantId);
    setMenuCategory("DESTACADOS");
    setActiveTab("menu");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goTab = (tab: PortalTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Manejo de Carrito y Modal estilo PedidosYa
  const openProductModal = (product: Product, merchantName: string) => {
    setSelectedProductForModal({ product, merchantName });
    const existing = cart.find((item) => item.product.id === product.id);
    setModalQuantity(existing ? existing.quantity : 1);
    setModalNotes(existing?.notes || "");
  };

  const handleAddFromModal = () => {
    if (!selectedProductForModal) return;
    const { product, merchantName } = selectedProductForModal;
    setCart((prev) => {
      const filtered = prev.filter((item) => item.product.id !== product.id);
      return [
        ...filtered,
        {
          product,
          quantity: modalQuantity,
          merchantName,
          notes: modalNotes.trim() || undefined,
        },
      ];
    });
    setSelectedProductForModal(null);
    setIsCartOpen(true);
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id === productId) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  // Agregar rápido al carrito desde TropiGO Market, Promos o un pedido repetido
  const addToCartQuick = (product: Product, merchantName: string, quantity = 1) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + quantity }
            : item
        );
      }
      return [
        ...prev,
        {
          product,
          quantity,
          merchantName,
        },
      ];
    });
  };

  // Repetir un pedido anterior: vuelve a llenar el carrito con los mismos ítems
  const handleRepeatOrder = (order: SavedOrder) => {
    if (!order.items.length) return;
    order.items.forEach((item) => {
      addToCartQuick(
        {
          id: item.id,
          name: item.name,
          price: item.price,
          description: null,
          category: "Repetido",
          merchantId: "repeat",
          imageUrl: item.image,
        },
        item.merchantName,
        item.quantity
      );
    });
    setIsCartOpen(true);
  };

  const subtotal = cart.reduce((acc, item) => acc + item.product.price * item.quantity, 0);
  const selectedZone = zones.find((zone) => zone.id === selectedZoneId) ?? null;
  const deliveryFee = useMemo(() => {
    if (deliveryCoord) {
      const roadKm = Math.round(haversineKm(IVIRGARZAMA_CENTER, deliveryCoord) * 1.25 * 100) / 100;
      const extraKm = Math.max(0, roadKm - 1.2);
      return Math.max(10, Math.round(10 + extraKm * 2.2));
    }
    return Math.max(10, selectedZone ? selectedZone.baseDeliveryCost : defaultDeliveryFee);
  }, [deliveryCoord, selectedZone, defaultDeliveryFee]);
  const grandTotal = subtotal + deliveryFee;
  const totalItemsCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  // Registrar el pedido: primero en la app (directo a la base y a cocina).
  // Si la red o el servidor fallan, cae al flujo de WhatsApp como respaldo.
  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingOrder) return;
    if (!customerName.trim() || !customerPhone.trim() || !deliveryAddress.trim()) {
      alert("Por favor completa tu nombre, teléfono y dirección de entrega.");
      return;
    }
    if (zones.length > 0 && !selectedZoneId) {
      alert("Selecciona tu zona de entrega para calcular el costo de envío.");
      return;
    }
    if (cart.length === 0) {
      alert("Tu carrito está vacío.");
      return;
    }

    const merchantIds = Array.from(
      new Set(cart.map((item) => item.product.merchantId).filter(Boolean))
    );

    // Pedido directo desde la app: un solo comercio, precio validado en el
    // servidor e idempotencia para que un reintento nunca duplique el pedido.
    if (merchantIds.length === 1 && merchantIds[0]) {
      const attemptKey = JSON.stringify({
        merchant: merchantIds[0],
        items: cart
          .map((item) => [item.product.id, item.quantity, item.notes || ""])
          .sort(),
        phone: customerPhone.replace(/\D/g, ""),
        address: deliveryAddress.trim().toLowerCase(),
        zone: selectedZoneId,
      });

      if (!orderAttemptRef.current || orderAttemptRef.current.key !== attemptKey) {
        const requestId =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        orderAttemptRef.current = { key: attemptKey, id: requestId };
      }
      const clientRequestId = orderAttemptRef.current.id;

      setSubmittingOrder(true);
      setOrderSubmitError(null);
      try {
        const payload = {
          merchantId: merchantIds[0],
          items: cart.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
            notes: item.notes || undefined,
          })),
          customer: { name: customerName.trim(), phone: customerPhone.trim() },
          delivery: {
            address: deliveryAddress.trim(),
            reference: referencePoint.trim() || undefined,
            latitude: deliveryCoord?.lat,
            longitude: deliveryCoord?.lng,
            zoneId: selectedZoneId || undefined,
          },
          paymentMethod,
          notes: cart.map((item) => item.notes).filter(Boolean).join(" · ") || undefined,
          clientRequestId,
        };

        let res = await fetch("/api/app/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        let data = await res.json().catch(() => ({}));

        // Un corte de red justo después de enviar puede dejar la respuesta
        // perdida. Reintentamos una vez con la misma clave: es idempotente.
        if (!res.ok && (res.status >= 500 || res.status === 0)) {
          await new Promise((resolve) => window.setTimeout(resolve, 900));
          res = await fetch("/api/app/orders", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          data = await res.json().catch(() => ({}));
        }

        if (!res.ok || !data?.success) {
          const code = data?.code as string | undefined;
          const canFixInApp =
            res.status < 500 && code && code !== "SERVER_ERROR";
          if (canFixInApp) {
            setOrderSubmitError(
              data?.error || "No se pudo registrar el pedido. Revisa los datos."
            );
            return;
          }
          throw new Error(data?.error || "No hubo conexión con el servidor.");
        }

        const apiOrder = data.order;
        const orderItems: SavedOrderItem[] = cart.map((item) => ({
          id: item.product.id,
          name: item.product.name,
          price: item.product.price,
          image: item.product.imageUrl ?? null,
          merchantName: item.merchantName,
          quantity: item.quantity,
          notes: item.notes,
        }));

        const savedOrder: SavedOrder = {
          code: apiOrder.orderNumber,
          orderNumber: apiOrder.orderNumber,
          orderId: apiOrder.id,
          createdAt: apiOrder.createdAt || new Date().toISOString(),
          items: orderItems,
          subtotal: apiOrder.subtotal,
          deliveryFee: apiOrder.deliveryFee,
          total: apiOrder.totalAmount,
          zoneName: selectedZone?.name ?? null,
          status: "RECIBIDO",
          direct: true,
          trackingUrl: apiOrder.trackingUrl,
        };

        persistCustomer({
          name: customerName.trim(),
          phone: customerPhone.trim(),
          address: deliveryAddress.trim(),
          reference: referencePoint.trim(),
        });

        const nextOrders = [savedOrder, ...savedOrders].slice(0, MAX_SAVED_ORDERS);
        setSavedOrders(nextOrders);
        persistOrders(nextOrders);
        setLastSentOrder(savedOrder);
        setIsOrderSentOpen(true);
        setIsCartOpen(false);
        setIsCheckoutOpen(false);
        setCart([]);
        orderAttemptRef.current = null;
        return;
      } catch {
        // Sin respuesta del servidor: el respaldo por WhatsApp sigue disponible.
      } finally {
        setSubmittingOrder(false);
      }
    }

    const code = `WEB-${Date.now().toString(36).slice(-5).toUpperCase()}`;
    const itemsDetail = cart
      .map(
        (item) =>
          `• ${item.quantity}x ${item.product.name} (${formatBs(
            item.product.price * item.quantity
          )})${item.notes ? `\n   ↳ _Nota: ${item.notes}_` : ""}`
      )
      .join("\n");

    const zoneLabel = selectedZone?.name ?? "A confirmar por TropiBot";
    const mapsPinLine = deliveryCoord
      ? `🛰️ *Ubicación GPS:* https://maps.google.com/?q=${deliveryCoord.lat},${deliveryCoord.lng}\n`
      : "";
    const message =
      `🌴 *NUEVO PEDIDO DESDE TROPIGO (APP / WEB)*\n\n` +
      `🧾 *Código web:* ${code}\n` +
      `👤 *Cliente:* ${customerName.trim()}\n` +
      `📱 *WhatsApp:* ${customerPhone.trim()}\n` +
      `📍 *Dirección de entrega:* ${deliveryAddress.trim()}\n` +
      mapsPinLine +
      (referencePoint.trim() ? `🏠 *Referencia:* ${referencePoint.trim()}\n` : "") +
      `🗺️ *Zona:* ${zoneLabel}\n` +
      `💳 *Forma de pago:* ${
        paymentMethod === "EFECTIVO" ? "💵 Efectivo al recibir" : "📲 QR Simple Bancario"
      }\n\n` +
      `📋 *DETALLE DEL PEDIDO:*\n${itemsDetail}\n\n` +
      `💰 *Subtotal productos:* ${formatBs(subtotal)}\n` +
      `🛵 *Envío estimado:* ${formatBs(deliveryFee)}\n` +
      `🧮 *Total estimado:* *${formatBs(grandTotal)}*\n\n` +
      `¡Hola TropiBot! Confirma mi pedido, valida el envío y asígname un repartidor.`;

    const waUrl = `https://wa.me/59157770679?text=${encodeURIComponent(message)}`;
    const opened = window.open(waUrl, "_blank");

    const orderItems: SavedOrderItem[] = cart.map((item) => ({
      id: item.product.id,
      name: item.product.name,
      price: item.product.price,
      image: item.product.imageUrl ?? null,
      merchantName: item.merchantName,
      quantity: item.quantity,
      notes: item.notes,
    }));

    const savedOrder: SavedOrder = {
      code,
      createdAt: new Date().toISOString(),
      items: orderItems,
      subtotal,
      deliveryFee,
      total: grandTotal,
      zoneName: selectedZone?.name ?? null,
      status: "ENVIADO",
    };

    persistCustomer({
      name: customerName.trim(),
      phone: customerPhone.trim(),
      address: deliveryAddress.trim(),
      reference: referencePoint.trim(),
    });

    const nextOrders = [savedOrder, ...savedOrders].slice(0, MAX_SAVED_ORDERS);
    setSavedOrders(nextOrders);
    persistOrders(nextOrders);

    setLastSentOrder(savedOrder);
    setIsOrderSentOpen(true);
    setIsCartOpen(false);
    setIsCheckoutOpen(false);
    setCart([]);

    if (!opened) {
      // Algunos navegadores bloquean window.open. El modal muestra el enlace directo.
      console.warn("El navegador bloqueó la apertura automática de WhatsApp.");
    }
  };

  // Enviar Carrera de Mototaxi (requiere ubicación confirmada)
  const handleRequestRide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasConfirmedLocation && !rideDestCoord) {
      setIsAddressModalOpen(true);
      return;
    }
    if (!ridePassengerName || !ridePassengerPhone || !rideOrigin || !rideDestination) return;

    setIsSubmittingRide(true);
    try {
      const res = await fetch("/api/public/rides/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          passengerName: ridePassengerName,
          passengerPhone: ridePassengerPhone,
          originAddress: rideOrigin,
          destinationAddress: rideDestination,
          vehicleType: rideVehicle,
          originLat: rideOriginCoord?.lat,
          originLng: rideOriginCoord?.lng,
          destLat: rideDestCoord?.lat,
          destLng: rideDestCoord?.lng,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setCreatedRideCode(data.tripNumber);
        setCreatedRideUrl(data.urlSeguimiento ?? null);
        setCreatedRideFare(typeof data.fareAmount === "number" ? data.fareAmount : null);
        setCreatedRideTracking(null);
      } else {
        const data = await res.json().catch(() => null);
        alert(data?.error || "Error al solicitar conductor.");
      }
    } catch (err) {
      console.error(err);
      alert("Error de conexión al pedir mototaxi.");
    } finally {
      setIsSubmittingRide(false);
    }
  };

  // Buscar un pedido o carrera por su código TRP-XXXX / VIAJE-XXXX
  async function searchTracking(code: string) {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return;

    setTrackingCode(cleanCode);
    setIsTrackingLoading(true);
    setTrackingError(null);
    setTrackingResult(null);

    try {
      const res = await fetch(
        `/api/public/tracking?code=${encodeURIComponent(cleanCode)}`
      );
      if (!res.ok) {
        setTrackingError("No encontramos ningún pedido o carrera con ese código.");
        return;
      }

      const data = (await res.json()) as TrackingResult;

      // Si el pedido se hizo desde esta app, ya guardamos su ID privado.
      // Con el ID se puede mostrar la ruta completa y la moto en vivo sin
      // exponer datos sensibles en la búsqueda pública por código.
      let saved = savedOrders.find(
        (order) => order.code.toUpperCase() === cleanCode
      );
      if (!saved) {
        // Al abrir /pedir?codigo=... la hidratación del historial puede ir un
        // instante atrás; se consulta también el almacenamiento del equipo.
        try {
          const stored = JSON.parse(
            window.localStorage.getItem(ORDERS_STORAGE_KEY) || "[]"
          ) as SavedOrder[];
          saved = stored.find(
            (order) => order.code.toUpperCase() === cleanCode
          );
        } catch {
          // Sin historial local: se usa el estado público.
        }
      }
      const privateId = saved?.orderId || extractOrderId(saved?.trackingUrl);
      if (privateId) {
        try {
          const liveRes = await fetch(`/api/public/tracking/${privateId}`, {
            cache: "no-store",
          });
          if (liveRes.ok) {
            setTrackingResult((await liveRes.json()) as TrackingResult);
            return;
          }
        } catch {
          // Se queda con el estado público si falla la consulta privada.
        }
      }

      setTrackingResult(data);
    } catch {
      setTrackingError("Error al consultar el rastreo. Revisa tu conexión.");
    } finally {
      setIsTrackingLoading(false);
    }
  }

  const handleSearchTracking = async (e: React.FormEvent) => {
    e.preventDefault();
    await searchTracking(trackingCode);
  };

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    const name = profileDraftName.trim();
    const phone = profileDraftPhone.trim();
    const phoneChanged =
      phone.replace(/\D/g, "") !== customerPhone.replace(/\D/g, "");
    if (phoneChanged) setPhoneVerified(false);
    setCustomerName(name);
    setCustomerPhone(phone);
    setRidePassengerName((current) => current || name);
    setRidePassengerPhone((current) => current || phone);
    persistCustomer({
      name,
      phone,
      address: deliveryAddress.trim(),
      reference: referencePoint.trim(),
    });

    // Guarda el perfil también en el servidor para que la IA y la app
    // compartan los mismos datos.
    void fetch("/api/public/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone,
        name,
        address: deliveryAddress.trim(),
        reference: referencePoint.trim(),
        ...(deliveryCoord
          ? { latitude: deliveryCoord.lat, longitude: deliveryCoord.lng }
          : {}),
      }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (data?.customer?.verified) setPhoneVerified(true);
      })
      .catch(() => {});

    setIsProfileModalOpen(false);
  };

  const copyPromoCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Si el navegador bloquea el portapapeles, igual mostramos el código.
    }
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(null), 1800);
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#F6F2E7] pb-28 font-sans text-[#280119] sm:pb-12">
      {/* ============================================================== */}
      {/* 1. HEADER OFICIAL TROPIGO (PALETA MORADO / AGUACATE / MANGO) */}
      {/* ============================================================== */}
      <header className="relative overflow-hidden rounded-b-[1.75rem] bg-[#280119] px-4 pb-5 pt-[max(0.9rem,env(safe-area-inset-top))] text-white shadow-xl sm:px-6">
        <div className="pointer-events-none absolute -right-16 -top-16 h-60 w-60 rounded-full bg-[#54801A]/25 blur-3xl" />
        <div className="pointer-events-none absolute -left-20 top-20 h-60 w-60 rounded-full bg-[#FFCB3D]/15 blur-3xl" />

        <div className="relative z-10 mx-auto max-w-6xl space-y-3">
          {/* Navegación de escritorio */}
          <div className="hidden items-center justify-between gap-4 lg:flex">
            <button onClick={() => goTab("inicio")} className="flex items-center gap-2.5">
              <TropiGOLogo size={40} />
              <div className="text-left">
                <p className="text-xl leading-none">
                  <TropiGOWordmark />
                </p>
                <p className="mt-0.5 text-[10px] font-semibold tracking-wide text-[#FFCB3D]">
                  Tu delivery tropical, rápido y fresco
                </p>
              </div>
            </button>

            <nav className="flex items-center gap-1 rounded-full border border-white/10 bg-white/5 p-1 backdrop-blur">
              {[
                { id: "inicio" as PortalTab, label: "Inicio", icon: Home },
                { id: "buscar" as PortalTab, label: "Buscar", icon: Search },
                { id: "viajes" as PortalTab, label: "Viajes", icon: Car },
                { id: "envios" as PortalTab, label: "Envíos", icon: Package },
                { id: "premios" as PortalTab, label: "Premios", icon: Gift },
                { id: "pedidos" as PortalTab, label: "Pedidos", icon: Receipt },
              ].map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => goTab(item.id)}
                    className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-all ${
                      isActive
                        ? "bg-[#FFCB3D] text-[#280119] shadow-md"
                        : "text-white/80 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsAddressModalOpen(true)}
                className="flex max-w-[210px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white/95 hover:bg-white/10"
              >
                <MapPin className="h-3.5 w-3.5 text-[#FFCB3D]" />
                <span className="truncate">{deliveryAddress.trim() || "Elegir ubicación"}</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
              </button>
              <button
                onClick={() => goTab("carrito")}
                className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                title="Ver carrito"
              >
                <ShoppingCart className="h-5 w-5" />
                {totalItemsCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#FFCB3D] text-[10px] font-black text-[#280119]">
                    {totalItemsCount}
                  </span>
                )}
              </button>
              <button
                onClick={() => goTab("perfil")}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#54801A] hover:bg-[#9BC53D] hover:text-[#280119]"
                title="Mi perfil"
              >
                <User className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Fila superior móvil / APK */}
          <div className="flex items-center justify-between gap-2.5 lg:hidden">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <button onClick={() => goTab("inicio")} className="shrink-0" aria-label="Inicio TropiGO">
                <TropiGOLogo size={36} />
              </button>
              <button
                onClick={() => setIsAddressModalOpen(true)}
                className="flex min-w-0 flex-1 flex-col text-left"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#9BC53D]">
                  Enviar a · Ivirgarzama
                </span>
                <span className="flex items-center gap-1 truncate text-xs font-extrabold text-white">
                  <span className="truncate">{deliveryAddress.trim() || "Elegir ubicación"}</span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#FFCB3D]" />
                </span>
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                onClick={() => goTab("pedidos")}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white active:scale-95"
                title="Mis pedidos"
              >
                <Receipt className="h-4 w-4" />
              </button>
              <button
                onClick={() => goTab("carrito")}
                className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[#54801A] text-white shadow-md active:scale-95"
                title="Ver carrito"
              >
                <ShoppingCart className="h-4 w-4" />
                {totalItemsCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#FFCB3D] text-[10px] font-black text-[#280119]">
                    {totalItemsCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Pills de servicios principales sin emojis */}
          <div className="scrollbar-none -mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-0.5">
            {[
              { id: "delivery" as PortalTab, label: "Delivery", Icon: UtensilsCrossed },
              { id: "viajes" as PortalTab, label: "Viajes", Icon: Bike },
              { id: "envios" as PortalTab, label: "Envíos", Icon: Package },
              { id: "mercados" as PortalTab, label: "Súper", Icon: ShoppingBag },
              { id: "premios" as PortalTab, label: "Premios", Icon: Gift },
              { id: "promos" as PortalTab, label: "Promos", Icon: Percent },
            ].map((item) => {
              const Icon = item.Icon;
              return (
                <button
                  key={item.id}
                  onClick={() => goTab(item.id)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition-all ${
                    activeTab === item.id
                      ? "border-[#FFCB3D] bg-[#FFCB3D] text-[#280119] shadow-sm"
                      : "border-white/15 bg-white/8 text-white/85 hover:bg-white/15"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Buscador tipo píldora */}
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#786673]" />
            <input
              id="searchAppInput"
              name="searchAppInput"
              type="text"
              placeholder="Buscar locales, platos o envíos"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => {
                if (activeTab === "inicio") goTab("buscar");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") goTab("buscar");
              }}
              className="w-full rounded-full bg-white py-3 pl-10 pr-24 text-xs font-semibold text-[#280119] placeholder-[#786673] shadow-lg focus:outline-none focus:ring-2 focus:ring-[#FFCB3D] sm:text-sm"
            />
            <button
              onClick={() => goTab("buscar")}
              className="absolute right-1.5 flex h-8 items-center gap-1 rounded-full bg-[#54801A] px-3.5 text-[11px] font-black text-white shadow-sm hover:bg-[#466B15]"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Buscar</span>
            </button>
          </div>

          {/* Carrusel deslizable de banners estilo PedidosYa */}
          {activeTab === "inicio" && (
            <div className="pt-1">
              <div className="scrollbar-none -mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-1">
                {[
                  {
                    badge: "Ivirgarzama · Delivery",
                    tag: "Desde 10 Bs.",
                    title: "Tu delivery tropical, rápido y fresco.",
                    cta: "Pedir ahora",
                    tab: "delivery" as PortalTab,
                    img: "/images/categories/restaurantes.jpg",
                    bg: "from-[#54801A]/90 to-[#280119]/90",
                  },
                  {
                    badge: "Viajes & Auxilio",
                    tag: "Corta / Larga",
                    title: "Mototaxi, Torito, Taxi y Grúas en vivo.",
                    cta: "Pedir viaje",
                    tab: "viajes" as PortalTab,
                    img: "/images/categories/viajes.jpg",
                    bg: "from-[#280119] to-[#54801A]/85",
                  },
                  {
                    badge: "Súper & Premios",
                    tag: "Ruleta TropiGO",
                    title: "Compra en mercados, farmacias y gana premios.",
                    cta: "Ver Súper",
                    tab: "mercados" as PortalTab,
                    img: "/images/categories/super.jpg",
                    bg: "from-[#C84B09]/90 to-[#280119]",
                  },
                ].map((slide) => (
                  <div
                    key={slide.title}
                    className={`flex w-[88%] shrink-0 snap-center items-center justify-between gap-3 rounded-2xl border border-white/15 bg-gradient-to-r ${slide.bg} p-4 shadow-lg sm:w-[420px]`}
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[#FFCB3D] px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#280119]">
                          {slide.badge}
                        </span>
                        <span className="text-[10px] font-bold text-[#9BC53D]">{slide.tag}</span>
                      </div>
                      <h2 className="font-display text-sm font-extrabold leading-snug text-white sm:text-base">
                        {slide.title}
                      </h2>
                      <button
                        onClick={() => goTab(slide.tab)}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-[11px] font-black text-[#280119] shadow-xs active:scale-95"
                      >
                        {slide.cta}
                        <ArrowRight className="h-3.5 w-3.5 text-[#54801A]" />
                      </button>
                    </div>
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-white/20 bg-white sm:h-24 sm:w-24">
                      <img src={slide.img} alt={slide.title} className="h-full w-full object-cover" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* ============================================================== */}
      {/* CUADRO FLOTANTE "CONFIRMAR UBICACIÓN" ESTILO PEDIDOSYA */}
      {/* ============================================================== */}
      {!hasConfirmedLocation && !locationPopoverDismissed && !isAuthModalOpen && (
        <div className="relative z-30 mx-auto w-full max-w-2xl px-4 lg:max-w-6xl lg:px-6">
          <div className="relative -mt-2 max-w-[290px] rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xl">
            <div className="absolute -top-2 left-6 h-4 w-4 rotate-45 border-l border-t border-[#E6D9C8] bg-white" />
            <h4 className="text-sm font-black leading-snug text-[#280119]">
              Completa los detalles de tu ubicación
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-[#52434E]">
              Descubre locales cerca de ti, tarifas exactas y promociones en Ivirgarzama.
            </p>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddressModalOpen(true)}
                className="rounded-full bg-[#54801A] px-3.5 py-1.5 text-[11px] font-black text-white shadow-xs hover:bg-[#466B15]"
              >
                Elegir en mapa
              </button>
              <button
                type="button"
                onClick={() => setLocationPopoverDismissed(true)}
                className="rounded-full px-3 py-1.5 text-[11px] font-black text-[#280119] hover:bg-[#F6F2E7]"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 2. CUERPO PRINCIPAL */}
      {/* ============================================================== */}
      <main className="relative z-20 mx-auto w-full max-w-2xl space-y-6 px-4 lg:max-w-6xl lg:px-6">
        {/* ========================================================== */}
        {/* VISTA: BUSCAR (EXPLORAR) */}
        {/* ========================================================== */}
        {activeTab === "buscar" && (
          <div className="space-y-5">
            <div className="flex items-end justify-between gap-3 pt-1">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#C84B09]">
                  Explorar
                </p>
                <h2 className="font-display text-2xl font-bold text-[#1E1620]">
                  ¿Qué se te antoja hoy?
                </h2>
              </div>
              <span className="shrink-0 rounded-full bg-[#F4ECF5] px-3 py-1 text-[10px] font-bold text-[#402B42]">
                {merchants.length} locales
              </span>
            </div>

            <div className="scrollbar-none -mx-1 flex items-center gap-2 overflow-x-auto px-1">
              {[
                { label: "Envío desde 10 Bs.", Icon: Bike },
                { label: "Menos de 30 min", Icon: Clock },
                { label: "Mejor valorados", Icon: Star },
                { label: "Promos", Icon: Percent },
              ].map((chip) => {
                const ChipIcon = chip.Icon;
                return (
                <span
                  key={chip.label}
                  className="flex shrink-0 items-center gap-1.5 rounded-full border border-[#E6D9C8] bg-white px-3.5 py-2 text-[11px] font-bold text-[#280119] shadow-sm"
                >
                  <ChipIcon className="h-3.5 w-3.5 text-[#54801A]" />
                  {chip.label}
                </span>
                );
              })}
            </div>

            {!searchQuery.trim() && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-[#1E1620]">Búsquedas recientes</h3>
                  <span className="text-[10px] font-bold text-[#786673]">Toca para buscar</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {["Pizza artesanal", "Pollo a la brasa", "Helados", "Salteñas", "Farmacia"].map(
                    (term) => (
                      <button
                        key={term}
                        onClick={() => setSearchQuery(term)}
                        className="rounded-full bg-[#F7EBD9] px-3.5 py-2 text-[11px] font-semibold text-[#573B59] transition-colors hover:bg-[#EFE0CB]"
                      >
                        {term}
                      </button>
                    )
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-6 lg:grid-cols-8">
              {quickCategories.map((item) => (
                <button
                  key={item.label}
                  onClick={() => {
                    if (item.tab) {
                      goTab(item.tab);
                    } else {
                      setSelectedCategory(item.cat ?? "TODOS");
                      setSearchQuery(item.query ?? "");
                    }
                  }}
                  className="group flex flex-col items-center gap-1.5 text-center"
                >
                  <div className="aspect-square w-full overflow-hidden rounded-2xl bg-[#F4F4F5] p-1.5 shadow-xs transition-all group-hover:-translate-y-0.5 group-hover:ring-2 group-hover:ring-[#54801A] group-active:scale-95">
                    <img
                      src={item.image}
                      alt={item.label}
                      className="h-full w-full rounded-xl object-cover"
                    />
                  </div>
                  <span className="text-[11px] font-bold leading-tight text-[#280119]">
                    {item.label}
                  </span>
                </button>
              ))}
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-[#1E1620]">
                  {searchQuery.trim() ? `Resultados para “${searchQuery.trim()}”` : "Los mejores de tu zona"}
                </h3>
                {searchQuery.trim() && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="text-[11px] font-bold text-[#C84B09] underline"
                  >
                    Limpiar
                  </button>
                )}
              </div>

              {filteredMerchants.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-[#E6D9C8] bg-white p-10 text-center">
                  <Search className="mx-auto h-8 w-8 text-[#C9B9A5]" />
                  <p className="mt-2 text-sm font-bold text-[#52434E]">Sin resultados</p>
                  <p className="text-xs text-[#786673]">Prueba con otro plato, local o categoría.</p>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredMerchants.map((merchant) => (
                    <button
                      key={merchant.id}
                      onClick={() => openMerchantMenu(merchant.id)}
                      className="group overflow-hidden rounded-3xl border border-[#E6D9C8] bg-white text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg"
                    >
                      <div className="relative h-32 w-full overflow-hidden">
                        <img
                          src={getMerchantCover(merchant)}
                          alt={merchant.name}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                        <span className="absolute left-3 top-3 rounded-full bg-[#F5C22B] px-2 py-0.5 text-[10px] font-black text-[#1E1620]">
                          ★ {merchant.rating.toFixed(1)}
                        </span>
                        <span className="absolute bottom-2 right-3 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#402B42]">
                          {merchant.products.length} productos
                        </span>
                      </div>
                      <div className="space-y-1 p-3.5">
                        <h4 className="truncate text-sm font-black text-[#1E1620]">{merchant.name}</h4>
                        <p className="truncate text-[11px] text-[#786673]">
                          {merchant.category} · {merchant.description || "Sabor de Ivirgarzama"}
                        </p>
                        <div className="flex items-center justify-between pt-1 text-[10px] font-bold text-[#52434E]">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3 text-[#004D2E]" /> 25-35 min
                          </span>
                          <span className="flex items-center gap-1 text-[#004D2E]">
                            <Truck className="h-3 w-3" /> Envío {formatBs(defaultDeliveryFee)}
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================== */}
        {/* VISTA: MENÚ DEL LOCAL */}
        {/* ========================================================== */}
        {activeTab === "menu" && (
          <div className="space-y-4">
            <button
              onClick={() => goTab("buscar")}
              className="flex items-center gap-1.5 text-xs font-bold text-[#52434E] hover:text-[#C84B09]"
            >
              <ArrowLeft className="h-4 w-4" /> Volver a buscar
            </button>

            {!selectedMerchant ? (
              <div className="rounded-3xl border border-dashed border-[#E6D9C8] bg-white p-10 text-center">
                <StoreIcon className="mx-auto h-9 w-9 text-[#C9B9A5]" />
                <p className="mt-2 text-sm font-bold text-[#52434E]">Elige un local para ver su menú</p>
                <button
                  onClick={() => goTab("buscar")}
                  className="mt-3 rounded-full bg-[#C84B09] px-4 py-2 text-xs font-black text-white"
                >
                  Explorar locales
                </button>
              </div>
            ) : (
              <>
                <div className="overflow-hidden rounded-[1.75rem] border border-[#E6D9C8] bg-white shadow-sm">
                  <div className="relative h-44 w-full sm:h-56">
                    <img
                      src={getMerchantCover(selectedMerchant)}
                      alt={selectedMerchant.name}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#1E1620]/85 via-[#1E1620]/20 to-transparent" />
                    <div className="absolute left-4 top-4 flex gap-2">
                      <button
                        onClick={() => goTab("buscar")}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#402B42] shadow"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="absolute bottom-4 left-4 right-4 text-white">
                      <span className="rounded-full bg-[#F5C22B] px-2 py-0.5 text-[10px] font-black text-[#1E1620]">
                        ★ {selectedMerchant.rating.toFixed(1)}
                      </span>
                      <h2 className="mt-1.5 font-display text-2xl font-bold leading-tight">
                        {selectedMerchant.name}
                      </h2>
                      <p className="line-clamp-1 text-xs text-white/80">
                        {selectedMerchant.description || "El sabor auténtico de Ivirgarzama"}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-[#E6D9C8] bg-[#FFFDF9] text-center">
                    <div className="p-3">
                      <p className="text-[9px] font-bold uppercase tracking-wider text-[#786673]">Entrega</p>
                      <p className="text-xs font-black text-[#402B42]">25-35 min</p>
                    </div>
                    <div className="p-3">
                      <p className="text-[9px] font-bold uppercase tracking-wider text-[#786673]">Envío</p>
                      <p className="text-xs font-black text-[#004D2E]">{formatBs(defaultDeliveryFee)}</p>
                    </div>
                    <div className="p-3">
                      <p className="text-[9px] font-bold uppercase tracking-wider text-[#786673]">Mínimo</p>
                      <p className="text-xs font-black text-[#402B42]">Bs. 15</p>
                    </div>
                  </div>
                </div>

                <div className="scrollbar-none flex items-center gap-2 overflow-x-auto pb-1">
                  {["DESTACADOS", ...Array.from(new Set(selectedMerchant.products.map((p) => p.category).filter(Boolean) as string[]))].map(
                    (cat) => (
                      <button
                        key={cat}
                        onClick={() => setMenuCategory(cat)}
                        className={`shrink-0 rounded-full px-4 py-2 text-[11px] font-black transition-all ${
                          menuCategory === cat
                            ? "bg-[#402B42] text-white shadow-sm"
                            : "border border-[#E6D9C8] bg-white text-[#52434E]"
                        }`}
                      >
                        {cat === "DESTACADOS" ? "Destacados" : cat}
                      </button>
                    )
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {selectedMerchant.products
                    .filter((p) => menuCategory === "DESTACADOS" || p.category === menuCategory)
                    .map((product) => {
                      const inCart = cart.find((it) => it.product.id === product.id);
                      return (
                        <div
                          key={product.id}
                          onClick={() => openProductModal(product, selectedMerchant.name)}
                          className="flex cursor-pointer gap-3 rounded-2xl border border-[#E6D9C8] bg-white p-3 shadow-sm transition-all hover:border-[#C84B09] hover:shadow-md"
                        >
                          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-white">
                            <img
                              src={getProductPhoto(product)}
                              alt={product.name}
                              className="h-full w-full object-contain p-1"
                            />
                          </div>
                          <div className="flex min-w-0 flex-1 flex-col justify-between">
                            <div>
                              <h4 className="truncate text-xs font-black text-[#1E1620]">{product.name}</h4>
                              <p className="line-clamp-2 text-[10px] text-[#786673]">
                                {product.description || "Preparado al momento en Ivirgarzama"}
                              </p>
                            </div>
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-xs font-black text-[#C84B09]">
                                {formatBs(product.price)}
                              </span>
                              {inCart ? (
                                <span className="rounded-lg border border-[#004D2E] bg-[#F0FBF4] px-2 py-0.5 text-[10px] font-black text-[#004D2E]">
                                  {inCart.quantity} en carrito
                                </span>
                              ) : (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openProductModal(product, selectedMerchant.name);
                                  }}
                                  className="flex items-center gap-1 rounded-full bg-[#004D2E] px-2.5 py-1 text-[10px] font-black text-white"
                                >
                                  <Plus className="h-3 w-3" /> Agregar
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>

                {cart.length > 0 && (
                  <button
                    onClick={() => goTab("carrito")}
                    className="sticky bottom-20 z-30 flex w-full items-center justify-between rounded-2xl bg-[#402B42] px-4 py-3.5 text-white shadow-2xl lg:bottom-4"
                  >
                    <span className="flex items-center gap-2 text-xs font-black">
                      <ShoppingBag className="h-4 w-4" /> {totalItemsCount} productos · Ver carrito
                    </span>
                    <span className="text-sm font-black text-[#F5C22B]">{formatBs(subtotal)}</span>
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* ========================================================== */}
        {/* VISTA: CARRITO Y PAGO */}
        {/* ========================================================== */}
        {activeTab === "carrito" && (
          <div className="space-y-4">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#C84B09]">
                  Tu pedido
                </p>
                <h2 className="font-display text-2xl font-bold text-[#1E1620]">Carrito y pago</h2>
              </div>
              <button
                onClick={() => goTab("buscar")}
                className="text-[11px] font-bold text-[#402B42] underline"
              >
                Seguir comprando
              </button>
            </div>

            <button
              onClick={() => setIsAddressModalOpen(true)}
              className="flex w-full items-center gap-3 rounded-2xl border border-[#E6D9C8] bg-white p-4 text-left shadow-sm"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F4ECF5] text-[#402B42]">
                <MapPin className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#786673]">
                  Entregar en
                </span>
                <span className="block truncate text-xs font-black text-[#1E1620]">
                  {deliveryAddress.trim() || "Elige tu dirección de entrega"}
                </span>
                <span className="block truncate text-[10px] text-[#786673]">
                  {referencePoint.trim() || "Agrega una referencia para el repartidor"}
                </span>
              </span>
              <Pencil className="h-4 w-4 text-[#C84B09]" />
            </button>

            {cart.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#E6D9C8] bg-white p-10 text-center">
                <ShoppingBag className="mx-auto h-10 w-10 text-[#C9B9A5]" />
                <p className="mt-2 text-sm font-bold text-[#52434E]">Tu carrito está vacío</p>
                <p className="text-xs text-[#786673]">Agrega platos o productos para comenzar.</p>
                <button
                  onClick={() => goTab("delivery")}
                  className="mt-3 rounded-full bg-[#C84B09] px-5 py-2.5 text-xs font-black text-white"
                >
                  Ver locales
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  {cart.map((item) => (
                    <div
                      key={item.product.id}
                      className="flex items-center gap-3 rounded-2xl border border-[#E6D9C8] bg-white p-3 shadow-sm"
                    >
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#F7EBD9]">
                        <img
                          src={getProductPhoto(item.product)}
                          alt={item.product.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-black text-[#1E1620]">{item.product.name}</p>
                        <p className="truncate text-[10px] text-[#786673]">{item.merchantName}</p>
                        {item.notes && (
                          <p className="truncate text-[10px] italic text-[#9A5B00]">Nota: {item.notes}</p>
                        )}
                        <p className="text-xs font-black text-[#C84B09]">
                          {formatBs(item.product.price * item.quantity)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 rounded-lg border border-[#E6D9C8] bg-[#FFFDF9] px-2 py-1">
                        <button onClick={() => updateQuantity(item.product.id, -1)} className="text-[#52434E]">
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-4 text-center text-xs font-black">{item.quantity}</span>
                        <button onClick={() => updateQuantity(item.product.id, 1)} className="text-[#52434E]">
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <button onClick={() => removeFromCart(item.product.id)} className="p-1 text-[#A91D48]">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>

                {promotions.length > 0 && (
                  <div className="rounded-2xl border border-dashed border-[#C84B09]/40 bg-[#FFF3E8] p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-black text-[#9A3A06]">
                      <Ticket className="h-3.5 w-3.5" /> Cupón disponible
                    </p>
                    <p className="text-[10px] text-[#786673]">
                      {promotions[0].title} · Código{" "}
                      <strong className="font-mono text-[#C84B09]">{promotions[0].code}</strong>
                    </p>
                  </div>
                )}

                <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-sm">
                  <div className="space-y-1.5 text-xs text-[#52434E]">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>{formatBs(subtotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Envío {selectedZone ? `· ${selectedZone.name}` : ""}</span>
                      <span>{formatBs(deliveryFee)}</span>
                    </div>
                    <div className="flex justify-between border-t border-[#E6D9C8] pt-2 text-sm font-black text-[#1E1620]">
                      <span>Total estimado</span>
                      <span className="text-[#C84B09]">{formatBs(grandTotal)}</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setPaymentMethod("EFECTIVO")}
                    className={`rounded-2xl border p-3 text-left transition-all ${
                      paymentMethod === "EFECTIVO"
                        ? "border-[#004D2E] bg-[#F0FBF4]"
                        : "border-[#E6D9C8] bg-white"
                    }`}
                  >
                    <Wallet className="h-4 w-4 text-[#004D2E]" />
                    <p className="mt-1 text-xs font-black text-[#1E1620]">Efectivo</p>
                    <p className="text-[10px] text-[#786673]">Al recibir</p>
                  </button>
                  <button
                    onClick={() => setPaymentMethod("QR_BANCO")}
                    className={`rounded-2xl border p-3 text-left transition-all ${
                      paymentMethod === "QR_BANCO"
                        ? "border-[#004D2E] bg-[#F0FBF4]"
                        : "border-[#E6D9C8] bg-white"
                    }`}
                  >
                    <QrCode className="h-4 w-4 text-[#004D2E]" />
                    <p className="mt-1 text-xs font-black text-[#1E1620]">QR Simple</p>
                    <p className="text-[10px] text-[#786673]">Pago digital</p>
                  </button>
                </div>

                <button
                  onClick={() => {
                    if (!hasConfirmedLocation && !deliveryCoord) {
                      setIsAddressModalOpen(true);
                      return;
                    }
                    setIsCheckoutOpen(true);
                    setOrderSubmitError(null);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#54801A] py-4 text-sm font-black text-white shadow-lg transition-transform active:scale-[0.99]"
                >
                  {hasConfirmedLocation || deliveryCoord
                    ? `Confirmar pedido · ${formatBs(grandTotal)}`
                    : "Confirmar ubicación para pedir"}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <p className="text-center text-[10px] text-[#786673]">
                  TropiBot valida precios, envío y disponibilidad antes de confirmar.
                </p>
              </>
            )}
          </div>
        )}

        {/* ========================================================== */}
        {/* VISTA: ENVÍOS EXPRESS */}
        {/* ========================================================== */}
        {activeTab === "envios" && (
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#C84B09] via-[#B84308] to-[#9A3A06] p-5 text-white shadow-xl">
              <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-[#F5C22B]/30 blur-2xl" />
              <span className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider">
                TropiGO Envíos
              </span>
              <h2 className="mt-2 font-display text-2xl font-bold leading-tight">
                Envía paquetes hoy
              </h2>
              <p className="mt-1 max-w-xs text-xs text-white/80">
                Entregas punto a punto en todo Ivirgarzama en minutos.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-black text-[#280119]">Tipo y tamaño del envío</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: "SOBRE" as const, label: "Sobre / Docs", price: 10, image: "/images/categories/envios.svg" },
                  { id: "CAJA" as const, label: "Paquete / Caja", price: 12, image: "/images/categories/envios.svg" },
                  { id: "REGALO" as const, label: "Regalo", price: 15, image: "/images/categories/tiendas.jpg" },
                  { id: "CARGA" as const, label: "Carga", price: 30, image: "/images/vehicles/carga.svg" },
                ].map((size) => (
                  <button
                    key={size.id}
                    type="button"
                    onClick={() => setShipSize(size.id)}
                    className={`rounded-2xl border p-2.5 text-center transition-all ${
                      shipSize === size.id
                        ? "border-[#54801A] bg-[#54801A]/8 ring-2 ring-[#54801A]/25"
                        : "border-[#E6D9C8] bg-white"
                    }`}
                  >
                    <div className="mx-auto h-11 w-11 overflow-hidden rounded-xl bg-[#F4F4F5] p-1">
                      <img src={size.image} alt={size.label} className="h-full w-full rounded-lg object-cover" />
                    </div>
                    <p className="mt-1.5 text-xs font-black text-[#280119]">{size.label}</p>
                    <p className="text-[10px] font-bold text-[#54801A]">Desde Bs. {size.price}</p>
                  </button>
                ))}
              </div>
            </div>

            <IvirgarzamaInteractiveMap
              mode="route"
              heightClass="h-52 sm:h-60"
              zones={mapZones}
              origin={shipOriginCoord}
              destination={shipDestCoord}
              onSelectOrigin={(coord) => {
                setShipOriginCoord(coord);
                if (coord.label) setShipOrigin(coord.label);
              }}
              onSelectDestination={(coord) => {
                setShipDestCoord(coord);
                if (coord.label) setShipDestination(coord.label);
              }}
            />

            <div className="space-y-3 rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <span className="mt-1 flex h-7 w-7 items-center justify-center rounded-full bg-[#F0FBF4] text-[#004D2E]">
                  <LocateFixed className="h-3.5 w-3.5" />
                </span>
                <div className="flex-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#786673]">
                    Recoger en
                  </label>
                  <input
                    value={shipOrigin}
                    onChange={(e) => setShipOrigin(e.target.value)}
                    className="w-full border-0 border-b border-[#E6D9C8] bg-transparent px-0 py-1 text-xs font-semibold text-[#1E1620] focus:border-[#C84B09] focus:outline-none"
                    placeholder="Dirección de recojo"
                  />
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-1 flex h-7 w-7 items-center justify-center rounded-full bg-[#FFF3E8] text-[#C84B09]">
                  <MapPin className="h-3.5 w-3.5" />
                </span>
                <div className="flex-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#786673]">
                    Entregar en
                  </label>
                  <input
                    value={shipDestination}
                    onChange={(e) => setShipDestination(e.target.value)}
                    className="w-full border-0 border-b border-[#E6D9C8] bg-transparent px-0 py-1 text-xs font-semibold text-[#1E1620] focus:border-[#C84B09] focus:outline-none"
                    placeholder="Mercado Campesino, Puesto 14"
                  />
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  value={shipRecipient}
                  onChange={(e) => setShipRecipient(e.target.value)}
                  className="rounded-xl border border-[#E6D9C8] bg-[#FFFDF9] px-3 py-2 text-xs font-semibold text-[#1E1620] focus:border-[#C84B09] focus:outline-none"
                  placeholder="Nombre del destinatario"
                />
                <input
                  value={shipRecipientPhone}
                  onChange={(e) => setShipRecipientPhone(e.target.value)}
                  className="rounded-xl border border-[#E6D9C8] bg-[#FFFDF9] px-3 py-2 text-xs font-semibold text-[#1E1620] focus:border-[#C84B09] focus:outline-none"
                  placeholder="WhatsApp del destinatario"
                />
              </div>
            </div>

            <a
              href={`https://wa.me/59157770679?text=${encodeURIComponent(
                `📦 *NUEVO ENVÍO EXPRESS TROPIGO*\n\n📐 Tipo: ${shipSize}\n📍 Recoger en: ${shipOrigin}${shipOriginCoord ? ` (https://maps.google.com/?q=${shipOriginCoord.lat},${shipOriginCoord.lng})` : ""}\n🎯 Entregar en: ${shipDestination || "A confirmar"}${shipDestCoord ? ` (https://maps.google.com/?q=${shipDestCoord.lat},${shipDestCoord.lng})` : ""}\n💰 Tarifa estimada: Bs. ${shipEstimatedFare}\n👤 Destinatario: ${shipRecipient || "A confirmar"}\n📱 WhatsApp: ${shipRecipientPhone || "A confirmar"}\n\n¡Hola TropiBot! Confirma el envío y asígname un repartidor.`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#004D2E] py-4 text-sm font-black text-white shadow-lg"
            >
              <Package className="h-4 w-4" />
              Solicitar envío · Bs. {shipEstimatedFare.toFixed(2)}
            </a>
          </div>
        )}

        {/* ========================================================== */}
        {/* VISTA: PREMIOS Y RULETAS */}
        {/* ========================================================== */}
        {activeTab === "premios" && (
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#402B42] via-[#573B59] to-[#2A1B2C] p-5 text-white shadow-xl">
              <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-[#F5C22B]/25 blur-2xl" />
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5C22B] text-[#1E1620]">
                  <Gift className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#F5C22B]">
                    Club TropiGO
                  </p>
                  <h2 className="font-display text-xl font-bold leading-tight">Premios y Ruletas</h2>
                </div>
              </div>
              <p className="mt-2 max-w-sm text-xs text-white/75">
                Junta sellos con cada pedido o viaje. Gira en el servicio 7 y en el 11 para ganar
                premios reales en Ivirgarzama.
              </p>
            </div>

            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-sm">
              <label className="text-[10px] font-bold uppercase tracking-wider text-[#786673]">
                Abre tu tarjeta con tu código
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  value={loyaltyCode}
                  onChange={(e) => setLoyaltyCode(e.target.value.toUpperCase())}
                  placeholder="TGO-XXXXXXXX"
                  className="min-w-0 flex-1 rounded-xl border border-[#E6D9C8] bg-[#FFFDF9] px-3 py-2.5 font-mono text-xs font-bold uppercase text-[#1E1620] focus:border-[#C84B09] focus:outline-none"
                />
                <Link
                  href={loyaltyCode.trim() ? `/fidelidad/${loyaltyCode.trim()}` : "#"}
                  className="flex items-center gap-1.5 rounded-xl bg-[#C84B09] px-4 py-2.5 text-xs font-black text-white"
                >
                  Abrir <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <p className="mt-1.5 text-[10px] text-[#786673]">
                También puedes pedir tu tarjeta y QR por WhatsApp.
              </p>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              {[
                {
                  tier: "Primera ruleta",
                  at: 7,
                  color: "#C84B09",
                  prizes: [
                    { emoji: "🥤", title: "Bebida gratis", desc: "En tu próximo pedido" },
                    { emoji: "🍟", title: "Porción de papas", desc: "Para acompañar" },
                    { emoji: "🎟️", title: "Bs. 10 de descuento", desc: "En delivery" },
                    { emoji: "🍦", title: "Helado sorpresa", desc: "Sabor del trópico" },
                  ],
                },
                {
                  tier: "Ruleta final",
                  at: 11,
                  color: "#004D2E",
                  prizes: [
                    { emoji: "🛵", title: "Viaje en moto gratis", desc: "Hasta 10 Bs." },
                    { emoji: "🍗", title: "Pollo broaster", desc: "Combo personal" },
                    { emoji: "🛒", title: "Compra gratis", desc: "Hasta Bs. 40" },
                    { emoji: "💸", title: "Bs. 50 en TropiGO", desc: "Saldo para pedir" },
                  ],
                },
              ].map((wheel) => (
                <div key={wheel.tier} className="rounded-3xl border border-[#E6D9C8] bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-wider" style={{ color: wheel.color }}>
                        {wheel.tier}
                      </p>
                      <h3 className="text-sm font-black text-[#1E1620]">Se activa en el servicio {wheel.at}</h3>
                    </div>
                    <span className="rounded-full bg-[#F7EBD9] px-2.5 py-1 text-[10px] font-black text-[#573B59]">
                      {wheel.at} sellos
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-4">
                    <div
                      className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full shadow-inner"
                      style={{
                        background: `conic-gradient(${wheel.color} 0deg 90deg, #F5C22B 90deg 180deg, #573B59 180deg 270deg, #004D2E 270deg 360deg)`,
                      }}
                    >
                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-center text-[9px] font-black text-[#402B42] shadow">
                        GIRA
                      </div>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      {wheel.prizes.map((prize) => (
                        <div key={prize.title} className="flex items-center gap-2">
                          <span className="text-base">{prize.emoji}</span>
                          <div className="min-w-0">
                            <p className="truncate text-[11px] font-black text-[#1E1620]">{prize.title}</p>
                            <p className="truncate text-[9px] text-[#786673]">{prize.desc}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <a
              href="https://wa.me/59157770679?text=Hola%20TropiBot%2C%20quiero%20ver%20mi%20tarjeta%20de%20fidelidad%20y%20mis%20premios"
              target="_blank"
              rel="noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#402B42] py-3.5 text-sm font-black text-white shadow-lg"
            >
              <PartyPopper className="h-4 w-4 text-[#F5C22B]" />
              Ver mis premios por WhatsApp
            </a>
          </div>
        )}

        {/* ========================================================== */}
        {/* VISTA 1: INICIO (HOME SUPER-APP PREMIUM) */}
        {/* ========================================================== */}
        {activeTab === "inicio" && (
          <div className="space-y-6">
            {/* Saludo y acceso a premios */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#C84B09]">
                  Bienvenido a TropiGO
                </p>
                <h2 className="font-display text-xl font-bold leading-tight text-[#1E1620] sm:text-2xl">
                  ¿Qué necesitas hoy en Ivirgarzama?
                </h2>
              </div>
              <button
                onClick={() => goTab("premios")}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F5C22B] text-[#402B42] shadow-md transition-transform active:scale-95"
                title="Premios y ruletas"
              >
                <Gift className="h-5 w-5" />
              </button>
            </div>

            {/* Servicios principales */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <button
                onClick={() => goTab("delivery")}
                className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#005A36] via-[#004D2E] to-[#402B42] p-4 text-left text-white shadow-lg transition-transform hover:-translate-y-0.5"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15">
                  <UtensilsCrossed className="h-5 w-5 text-[#C8FDDE]" />
                </span>
                <h3 className="mt-3 text-sm font-black">Delivery</h3>
                <p className="text-[10px] text-white/70">Comida y farmacia</p>
                <ArrowRight className="absolute bottom-4 right-4 h-4 w-4 text-[#C8FDDE] transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                onClick={() => goTab("viajes")}
                className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#573B59] via-[#402B42] to-[#2A1B2C] p-4 text-left text-white shadow-lg transition-transform hover:-translate-y-0.5"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F5C22B]/20">
                  <Bike className="h-5 w-5 text-[#F5C22B]" />
                </span>
                <h3 className="mt-3 text-sm font-black">Viajes</h3>
                <p className="text-[10px] text-white/70">Moto y torito</p>
                <ArrowRight className="absolute bottom-4 right-4 h-4 w-4 text-[#F5C22B] transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                onClick={() => goTab("envios")}
                className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#C84B09] via-[#B84308] to-[#9A3A06] p-4 text-left text-white shadow-lg transition-transform hover:-translate-y-0.5"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15">
                  <Package className="h-5 w-5 text-[#FFEAD8]" />
                </span>
                <h3 className="mt-3 text-sm font-black">Envíos</h3>
                <p className="text-[10px] text-white/75">Paquetes express</p>
                <ArrowRight className="absolute bottom-4 right-4 h-4 w-4 text-[#FFEAD8] transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                onClick={() => goTab("premios")}
                className="group relative overflow-hidden rounded-3xl border border-[#E6D9C8] bg-[#FFFDF9] p-4 text-left shadow-lg transition-transform hover:-translate-y-0.5"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F5C22B] text-[#402B42]">
                  <PartyPopper className="h-5 w-5" />
                </span>
                <h3 className="mt-3 text-sm font-black text-[#402B42]">Premios</h3>
                <p className="text-[10px] text-[#786673]">Ruletas y sellos</p>
                <ArrowRight className="absolute bottom-4 right-4 h-4 w-4 text-[#C84B09] transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>

            {/* Categorías estilo PedidosYa con imágenes reales (sin emojis) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-[#280119]">Explora por categoría</h3>
                <button
                  onClick={() => goTab("buscar")}
                  className="text-[11px] font-bold text-[#54801A] hover:underline"
                >
                  Ver todo
                </button>
              </div>
              <div className="scrollbar-none -mx-4 flex items-start gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">
                {quickCategories.map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      if (item.tab) {
                        goTab(item.tab);
                      } else {
                        setSelectedCategory(item.cat ?? "TODOS");
                        setSearchQuery(item.query ?? "");
                        goTab("buscar");
                      }
                    }}
                    className="group flex w-[76px] shrink-0 flex-col items-center gap-1.5 text-center"
                  >
                    <div className="h-[72px] w-[72px] overflow-hidden rounded-2xl bg-[#F4F4F5] p-1 shadow-xs transition-all group-hover:-translate-y-0.5 group-hover:ring-2 group-hover:ring-[#54801A] group-active:scale-95">
                      <img
                        src={item.image}
                        alt={item.label}
                        className="h-full w-full rounded-xl object-cover"
                      />
                    </div>
                    <span className="line-clamp-2 text-[11px] font-bold leading-tight text-[#280119] group-hover:text-[#54801A]">
                      {item.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Banner TropiGO Plus / Viajes */}
            <button
              onClick={() => goTab("viajes")}
              className="group relative flex w-full items-center justify-between gap-4 overflow-hidden rounded-3xl bg-[#402B42] p-4 text-left text-white shadow-lg transition-transform hover:scale-[1.01]"
            >
              <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-[#F5C22B]/20 blur-2xl" />
              <div className="relative z-10 space-y-1">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5C22B] px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-[#1E1620]">
                  <Bike className="h-3 w-3" /> TropiGO Viajes
                </span>
                <h3 className="text-base font-black">Moto Flash & Torito en 3 min</h3>
                <p className="text-[11px] text-white/65">
                  Tarifa fija desde 10 Bs. · Conductores de Ivirgarzama
                </p>
              </div>
              <span className="relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-[#F5C22B]">
                <Navigation className="h-6 w-6" />
              </span>
            </button>

            {/* Locales populares */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-[#1E1620]">Los mejores de tu zona</h3>
                <button
                  onClick={() => goTab("buscar")}
                  className="text-[11px] font-bold text-[#C84B09] hover:underline"
                >
                  Ver todos
                </button>
              </div>
              <div className="scrollbar-none -mx-4 flex items-center gap-2.5 overflow-x-auto px-4 pb-2 lg:mx-0 lg:px-0">
                {partnerBrands.map((brand) => (
                  <button
                    key={brand.id}
                    onClick={() => openMerchantMenu(brand.id)}
                    className="flex shrink-0 items-center gap-2.5 rounded-2xl border border-[#E6D9C8] bg-white p-2.5 shadow-sm transition-all hover:border-[#C84B09]"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F4ECF5] text-lg">
                      {brand.logo}
                    </span>
                    <span className="text-left">
                      <span className="block text-xs font-black leading-tight text-[#1E1620]">
                        {brand.name}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[#786673]">
                        <span className="font-bold text-[#9A5B00]">★ {brand.rating}</span>
                        <span>•</span>
                        <span>{brand.time}</span>
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Platos destacados */}
            <div className="space-y-3">
              <div className="flex items-end justify-between">
                <div>
                  <h3 className="text-sm font-black text-[#1E1620]">Platos destacados hoy</h3>
                  <p className="text-[10px] text-[#786673]">Toca un plato para personalizarlo</p>
                </div>
                <button
                  onClick={() => goTab("delivery")}
                  className="text-[11px] font-bold text-[#C84B09] hover:underline"
                >
                  Ver menú
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {featuredProducts.slice(0, 6).map(({ product, merchantName }) => (
                  <button
                    key={`${product.merchantId}-${product.id}`}
                    onClick={() => openProductModal(product, merchantName)}
                    className="group flex gap-3 rounded-2xl border border-[#E6D9C8] bg-white p-3 text-left shadow-sm transition-all hover:border-[#C84B09] hover:shadow-md"
                  >
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-white">
                      <img
                        src={getProductPhoto(product)}
                        alt={product.name}
                        className="h-full w-full object-contain p-1 transition-transform group-hover:scale-105"
                      />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <span className="text-[9px] font-black uppercase tracking-wider text-[#C84B09]">
                          {merchantName}
                        </span>
                        <h4 className="truncate text-xs font-black text-[#1E1620]">{product.name}</h4>
                        <p className="line-clamp-1 text-[10px] text-[#786673]">
                          {product.description || "Sabor del trópico"}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-xs font-black text-[#402B42]">
                          {formatBs(product.price)}
                        </span>
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#004D2E] text-white">
                          <Plus className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Promos */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-[#1E1620]">Promos para ti</h3>
                <button
                  onClick={() => goTab("promos")}
                  className="text-[11px] font-bold text-[#C84B09] hover:underline"
                >
                  Ver promos
                </button>
              </div>
              <div className="scrollbar-none -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:px-0">
                {promoBanners.map((promo) => (
                  <button
                    key={promo.title}
                    onClick={promo.action}
                    className="relative h-40 w-64 shrink-0 overflow-hidden rounded-3xl text-left shadow-md"
                  >
                    <img src={promo.img} alt={promo.title} className="h-full w-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#1E1620]/90 via-[#1E1620]/30 to-transparent" />
                    <div className="absolute inset-x-3 bottom-3 text-white">
                      <span className="rounded-full bg-[#F5C22B] px-2 py-0.5 text-[9px] font-black text-[#1E1620]">
                        {promo.tag}
                      </span>
                      <h4 className="mt-1 text-sm font-black leading-tight">{promo.title}</h4>
                      <p className="line-clamp-1 text-[10px] text-white/75">{promo.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* VISTA 2: DELIVERY (CATÁLOGO COMPLETO DE RESTAURANTES) */}
        {/* ========================================================== */}
        {activeTab === "delivery" && (
          <div className="space-y-5">
            {/* Filtros de Categorías horizontales */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none -mx-4 px-4">
              {categoryOptions.map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setSelectedCategory(cat);
                    setSearchQuery("");
                  }}
                  className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                    selectedCategory === cat && !searchQuery
                      ? "bg-[#402B42] text-white shadow-sm"
                      : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {cat === "TODOS" ? "Todos los Comercios" : cat}
                </button>
              ))}
            </div>

            {/* Listado de Restaurantes y sus Productos */}
            {filteredMerchants.length === 0 ? (
              <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-2">
                <UtensilsCrossed className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="font-bold text-sm text-slate-700">No encontramos resultados</p>
                <p className="text-xs text-slate-500">Prueba con otra palabra o categoría.</p>
                <button
                  onClick={() => {
                    setSelectedCategory("TODOS");
                    setSearchQuery("");
                  }}
                  className="mt-2 text-xs font-bold text-[#004D2E] underline"
                >
                  Ver todos los comercios
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {filteredMerchants.map((merchant) => (
                  <div
                    key={merchant.id}
                    className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden"
                  >
                    {/* Portada amplia del Comercio estilo PedidosYa */}
                    <div className="relative h-32 sm:h-40 w-full overflow-hidden bg-slate-100">
                      <img
                        src={getMerchantCover(merchant)}
                        alt={merchant.name}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                      
                      {/* Badges superiores */}
                      <div className="absolute top-3 right-3 flex items-center gap-1.5">
                        <span className="bg-[#004D2E] text-white font-black text-[10px] px-2.5 py-1 rounded-full shadow-sm">
                          🛵 Envío {(business?.baseDeliveryFee ?? 5).toFixed(0)} Bs.
                        </span>
                      </div>

                      {/* Info inferior sobre la foto */}
                      <div className="absolute bottom-3 left-4 right-4 text-white">
                        <div className="flex items-center gap-2">
                          <h3 className="font-black text-base sm:text-lg drop-shadow-sm">
                            {merchant.name}
                          </h3>
                          <span className="bg-amber-400 text-slate-950 font-black text-[10px] px-2 py-0.5 rounded-full flex items-center gap-0.5">
                            ★ {merchant.rating.toFixed(1)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-200 drop-shadow-sm line-clamp-1 mt-0.5">
                          {merchant.description || "El sabor auténtico de Ivirgarzama"}
                        </p>
                      </div>
                    </div>

                    {/* Meta info del restaurante */}
                    <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        25-35 min aprox.
                      </span>
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#004D2E]" />
                        {merchant.address || "Ivirgarzama"}
                      </span>
                    </div>

                    {/* Grilla de Productos del Restaurante */}
                    <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {merchant.products.map((product) => {
                        const inCart = cart.find((it) => it.product.id === product.id);

                        return (
                          <div
                            key={product.id}
                            onClick={() => openProductModal(product, merchant.name)}
                            className="cursor-pointer bg-slate-50/80 hover:bg-white rounded-2xl border border-slate-200/70 hover:border-[#004D2E] p-3 flex gap-3 transition-all duration-150"
                          >
                            <div className="w-20 h-20 rounded-xl overflow-hidden bg-white shrink-0">
                              <img
                                src={getProductPhoto(product)}
                                alt={product.name}
                                className="w-full h-full object-contain p-1"
                              />
                            </div>

                            <div className="flex-1 flex flex-col justify-between min-w-0">
                              <div>
                                <h4 className="font-bold text-xs text-slate-900 truncate">
                                  {product.name}
                                </h4>
                                {product.description && (
                                  <p className="text-[10px] text-slate-500 line-clamp-2 mt-0.5">
                                    {product.description}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center justify-between pt-1">
                                <span className="font-black text-xs text-[#004D2E]">
                                  {product.price.toFixed(2)} Bs.
                                </span>

                                {inCart ? (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="flex items-center gap-1.5 bg-white border border-[#004D2E] px-2 py-0.5 rounded-lg shadow-2xs"
                                  >
                                    <button
                                      onClick={() => updateQuantity(product.id, -1)}
                                      className="text-slate-600 hover:text-slate-900"
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                    <span className="font-bold text-xs text-[#004D2E]">
                                      {inCart.quantity}
                                    </span>
                                    <button
                                      onClick={() => updateQuantity(product.id, 1)}
                                      className="text-slate-600 hover:text-slate-900"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openProductModal(product, merchant.name);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-[#004D2E] text-white font-bold text-[10px] flex items-center gap-1 hover:bg-[#004D2E] shadow-xs"
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>Pedir</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================== */}
        {/* VISTA: VIAJES TROPIGO (ESTILO UBER) */}
        {/* ========================================================== */}
        {activeTab === "viajes" && (
          <div className="space-y-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#C84B09]">
                  Movilidad
                </p>
                <h2 className="font-display text-2xl font-bold text-[#1E1620]">Viajes TropiGO</h2>
              </div>
              <span className="rounded-full bg-[#004D2E] px-3 py-1 text-[10px] font-black text-white">
                Ivirgarzama
              </span>
            </div>

            {/* Mapa interactivo real de Ivirgarzama (Google Maps / Satélite) */}
            <IvirgarzamaInteractiveMap
              mode="route"
              heightClass="h-56 sm:h-64"
              zones={mapZones}
              origin={rideOriginCoord}
              destination={rideDestCoord}
              onSelectOrigin={(coord) => {
                setRideOriginCoord(coord);
                if (coord.label) setRideOrigin(coord.label);
              }}
              onSelectDestination={(coord) => {
                setRideDestCoord(coord);
                if (coord.label) setRideDestination(coord.label);
              }}
            />

            <div className="flex items-center justify-between rounded-2xl bg-[#C84B09] px-4 py-3 text-white shadow-sm">
              <span className="flex items-center gap-2 text-xs font-black">
                <BadgePercent className="h-4 w-4 text-[#F5C22B]" />
                Ahorra 25% con TropiGO Plus
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-black text-[#1E1620]">
                Activo
              </span>
            </div>

            {createdRideCode ? (
              <div className="rounded-3xl border border-[#004D2E]/20 bg-[#F0FBF4] p-6 text-center shadow-sm">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#004D2E] text-white">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <h3 className="mt-3 text-base font-black text-[#1E1620]">¡Conductor solicitado!</h3>
                <p className="mt-1 text-xs text-[#52434E]">
                  Código de viaje:{" "}
                  <strong className="font-mono text-sm text-[#004D2E]">{createdRideCode}</strong>
                </p>
                {createdRideFare != null && (
                  <p className="text-xs text-[#52434E]">
                    Tarifa calculada:{" "}
                    <strong className="text-[#C84B09]">{formatBs(createdRideFare)}</strong>
                  </p>
                )}

                <div className="mt-4 overflow-hidden rounded-2xl border border-[#004D2E]/15 bg-white text-left">
                  <IvirgarzamaInteractiveMap
                    mode="tracking"
                    heightClass="h-44 sm:h-52"
                    origin={
                      createdRideTracking?.originLat != null &&
                      createdRideTracking?.originLng != null
                        ? {
                            lat: createdRideTracking.originLat,
                            lng: createdRideTracking.originLng,
                            label: createdRideTracking.originAddress || rideOrigin,
                          }
                        : rideOriginCoord
                    }
                    destination={
                      createdRideTracking?.destinationLat != null &&
                      createdRideTracking?.destinationLng != null
                        ? {
                            lat: createdRideTracking.destinationLat,
                            lng: createdRideTracking.destinationLng,
                            label:
                              createdRideTracking.destinationAddress ||
                              rideDestination,
                          }
                        : rideDestCoord
                    }
                    riderLocation={
                      createdRideTracking?.rider?.latitude != null &&
                      createdRideTracking?.rider?.longitude != null
                        ? {
                            lat: createdRideTracking.rider.latitude,
                            lng: createdRideTracking.rider.longitude,
                            label: `${createdRideTracking.rider.name} · ${createdRideTracking.rider.vehicleType}`,
                          }
                        : null
                    }
                    riderVehicleType={
                      createdRideTracking?.rider?.vehicleType ?? rideVehicle
                    }
                  />
                  <div className="flex items-center justify-between gap-2 px-3 py-2 text-[10px] font-semibold text-[#52434E]">
                    <span>
                      {createdRideTracking?.rider
                        ? FINAL_TRACKING_STATUSES.has(createdRideTracking.status)
                          ? `${createdRideTracking.rider.name} · ${createdRideTracking.statusLabel}`
                          : createdRideTracking.rider.latitude != null
                          ? `${createdRideTracking.rider.name} ${
                              createdRideTracking.status === "EN_CURSO"
                                ? "en viaje al destino"
                                : "va en camino"
                            } · ${createdRideTracking.rider.plateNumber}`
                          : `${createdRideTracking.rider.name} asignado · GPS pendiente`
                        : createdRideTracking
                        ? "Buscando un conductor cerca de ti"
                        : "Conectando con el mapa…"}
                    </span>
                    {typeof createdRideTracking?.etaMinutes === "number" &&
                      createdRideTracking.etaMinutes >= 0 &&
                      !FINAL_TRACKING_STATUSES.has(createdRideTracking.status) && (
                        <span className="shrink-0 font-black text-[#C84B09]">
                          ~{createdRideTracking.etaMinutes} min
                        </span>
                      )}
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
                  {createdRideUrl && (
                    <Link
                      href={createdRideUrl}
                      className="flex items-center justify-center gap-2 rounded-xl bg-[#402B42] px-4 py-2.5 text-xs font-black text-white"
                    >
                      <Navigation className="h-4 w-4" /> Ver seguimiento
                    </Link>
                  )}
                  <Link
                    href={`https://wa.me/59157770679?text=Hola,%20acabo%20de%20pedir%20el%20viaje%20${createdRideCode}%20en%20TropiGO`}
                    target="_blank"
                    className="flex items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 py-2.5 text-xs font-black text-white"
                  >
                    <MessageCircle className="h-4 w-4" /> Estado por WhatsApp
                  </Link>
                  <button
                    onClick={() => {
                      setCreatedRideCode(null);
                      setCreatedRideUrl(null);
                      setCreatedRideFare(null);
                      setCreatedRideTracking(null);
                    }}
                    className="rounded-xl border border-[#E6D9C8] bg-white px-4 py-2.5 text-xs font-bold text-[#52434E]"
                  >
                    Pedir otro viaje
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRequestRide} className="space-y-4">
                {/* Origen y destino */}
                <div className="space-y-2 rounded-2xl border border-[#E6D9C8] bg-white p-3.5 shadow-sm">
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F0FBF4] text-[#004D2E]">
                      <LocateFixed className="h-3.5 w-3.5" />
                    </span>
                    <div className="flex-1">
                      <label className="text-[9px] font-bold uppercase tracking-wider text-[#786673]">
                        Recoger en
                      </label>
                      <input
                        id="rideOrigin"
                        name="rideOrigin"
                        value={rideOrigin}
                        onChange={(e) => setRideOrigin(e.target.value)}
                        required
                        className="w-full border-0 border-b border-[#E6D9C8] bg-transparent px-0 py-1 text-xs font-semibold text-[#1E1620] focus:border-[#C84B09] focus:outline-none"
                        placeholder="Tu punto de partida"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FFF3E8] text-[#C84B09]">
                      <MapPin className="h-3.5 w-3.5" />
                    </span>
                    <div className="flex-1">
                      <label className="text-[9px] font-bold uppercase tracking-wider text-[#786673]">
                        Destino
                      </label>
                      <input
                        id="rideDestination"
                        name="rideDestination"
                        value={rideDestination}
                        onChange={(e) => setRideDestination(e.target.value)}
                        required
                        className="w-full border-0 border-b border-[#E6D9C8] bg-transparent px-0 py-1 text-xs font-semibold text-[#1E1620] focus:border-[#C84B09] focus:outline-none"
                        placeholder="¿A dónde vamos?"
                      />
                    </div>
                  </div>
                </div>

                {/* Destinos frecuentes sin emojis */}
                <div className="flex flex-wrap gap-1.5">
                  {ivirgarzamaPOIs.slice(0, 6).map((poi) => (
                    <button
                      key={poi}
                      type="button"
                      onClick={() => setRideDestination(poi)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                        rideDestination === poi
                          ? "border-[#280119] bg-[#280119] text-white"
                          : "border-[#E6D9C8] bg-white text-[#280119] hover:bg-[#F6F2E7]"
                      }`}
                    >
                      <MapPin className="h-3 w-3 text-[#54801A]" />
                      {poi}
                    </button>
                  ))}
                </div>

                {/* Vehículos y servicios multifunción con íconos limpios */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-black text-[#280119]">Elige tu movilidad o auxilio</p>
                    <span className="rounded-full bg-[#280119] px-2.5 py-0.5 text-[10px] font-black text-[#FFCB3D]">
                      {rideRouteCalc.label} · {rideRouteCalc.roadKm.toFixed(1)} km
                    </span>
                  </div>
                  {[
                    {
                      id: "MOTO" as const,
                      image: "/images/categories/viajes.jpg",
                      name: "TropiMoto",
                      detail: "Llega en 2 min · 1 pasajero",
                      price: Math.max(10, rideRouteCalc.motoFare),
                    },
                    {
                      id: "TORITO" as const,
                      image: "/images/vehicles/torito.svg",
                      name: "TropiTorito",
                      detail: "Llega en 4 min · Hasta 3 personas",
                      price: Math.max(12, Math.round(rideRouteCalc.motoFare + Math.max(2, toritoFare - motoFare))),
                    },
                    {
                      id: "AUTO_TAXI" as const,
                      image: "/images/vehicles/auto.svg",
                      name: "TropiAuto / Taxi",
                      detail: "Comodidad · Hasta 4 personas",
                      price: Math.max(15, rideRouteCalc.motoFare + 5),
                    },
                    {
                      id: "CARGA_LIVIANA" as const,
                      image: "/images/vehicles/carga.svg",
                      name: "Carga y Mudanza (300–1000kg)",
                      detail: "Camioneta / Flete urbano",
                      price: Math.max(30, rideRouteCalc.motoFare + 20),
                    },
                    {
                      id: "GRUA_PLANCHA" as const,
                      image: "/images/categories/grua.svg",
                      name: "Grúa y Auxilio Vial",
                      detail: "Plancha / Pluma en ruta o pueblo",
                      price: Math.max(80, rideRouteCalc.motoFare + 70),
                    },
                  ].map((vehicle) => (
                    <button
                      key={vehicle.id}
                      type="button"
                      onClick={() => setRideVehicle(vehicle.id)}
                      className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-all ${
                        rideVehicle === vehicle.id
                          ? "border-[#54801A] bg-[#54801A]/8 ring-2 ring-[#54801A]/25"
                          : "border-[#E6D9C8] bg-white hover:bg-[#F6F2E7]"
                      }`}
                    >
                      <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#F4F4F5] p-1 shadow-xs">
                        <img
                          src={vehicle.image}
                          alt={vehicle.name}
                          className="h-full w-full rounded-lg object-cover"
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-sm font-black text-[#280119]">
                          {vehicle.name}
                          {rideVehicle === vehicle.id && (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#54801A]" />
                          )}
                        </span>
                        <span className="block text-[10px] text-[#786673]">{vehicle.detail}</span>
                      </span>
                      <span className="text-sm font-black text-[#54801A]">
                        Bs. {vehicle.price.toFixed(2)}
                      </span>
                    </button>
                  ))}
                </div>

                {/* Pasajero */}
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    id="ridePassengerName"
                    name="ridePassengerName"
                    value={ridePassengerName}
                    onChange={(e) => setRidePassengerName(e.target.value)}
                    required
                    placeholder="Tu nombre"
                    className="rounded-xl border border-[#E6D9C8] bg-white px-3 py-2.5 text-xs font-semibold text-[#1E1620] focus:border-[#C84B09] focus:outline-none"
                  />
                  <input
                    id="ridePassengerPhone"
                    name="ridePassengerPhone"
                    type="tel"
                    value={ridePassengerPhone}
                    onChange={(e) => setRidePassengerPhone(e.target.value)}
                    required
                    placeholder="Tu WhatsApp"
                    className="rounded-xl border border-[#E6D9C8] bg-white px-3 py-2.5 text-xs font-semibold text-[#1E1620] focus:border-[#C84B09] focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-between rounded-2xl bg-[#F4ECF5] px-4 py-3">
                  <span className="text-xs font-semibold text-[#573B59]">Tarifa estimada</span>
                  <span className="text-base font-black text-[#C84B09]">
                    {estimatedRideFare.toFixed(2)} {fareCurrency}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingRide}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#402B42] py-4 text-sm font-black text-white shadow-lg transition-transform active:scale-[0.99] disabled:opacity-60"
                >
                  <Navigation className="h-4 w-4 text-[#F5C22B]" />
                  {isSubmittingRide
                    ? "Buscando unidad..."
                    : `Solicitar servicio · ${estimatedRideFare.toFixed(2)} ${fareCurrency}`}
                </button>
                <p className="text-center text-[10px] text-[#786673]">
                  La tarifa final la calcula TropiGO según la ruta real.
                </p>
              </form>
            )}
          </div>
        )}

        {/* VISTA 4: RASTREO DE PEDIDOS Y CARRERAS */}
        {/* ========================================================== */}
        {activeTab === "rastreo" && (
          <div className="space-y-4">
            <div className="bg-white rounded-3xl border border-slate-100 p-5 sm:p-6 shadow-sm space-y-4">
              <div className="text-center space-y-1">
                <div className="w-12 h-12 rounded-2xl bg-[#F4ECF5] text-[#004D2E] flex items-center justify-center mx-auto mb-2">
                  <MapPin className="w-6 h-6" />
                </div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900">
                  Rastrea tu pedido o carrera
                </h2>
                <p className="text-xs text-slate-500">
                  Ingresa el código que te envió TropiBot por WhatsApp (ej: TRP-1045 o VIAJE-2001).
                </p>
              </div>

              <form onSubmit={handleSearchTracking} className="flex gap-2">
                <input
                  id="trackingCode"
                  name="trackingCode"
                  type="text"
                  placeholder="TRP-1045 o VIAJE-2001"
                  value={trackingCode}
                  onChange={(e) => setTrackingCode(e.target.value.toUpperCase())}
                  className="flex-1 px-4 py-3 text-xs sm:text-sm font-mono uppercase bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#004D2E] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isTrackingLoading || !trackingCode.trim()}
                  className="bg-[#004D2E] hover:bg-[#402B42] disabled:opacity-50 text-white font-bold text-xs px-4 py-3 rounded-xl transition-colors flex items-center gap-2"
                >
                  <Search className="w-4 h-4" />
                  <span>{isTrackingLoading ? "Buscando..." : "Buscar"}</span>
                </button>
              </form>

              {trackingError && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-xs font-semibold">
                  {trackingError}
                </div>
              )}

              {trackingResult && (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {trackingResult.type === "MOTOTAXI"
                          ? "Mototaxi"
                          : trackingResult.type === "DELIVERY"
                          ? "Delivery"
                          : trackingResult.type}
                      </p>
                      <h3 className="font-mono text-base font-black text-slate-900">
                        {trackingResult.code}
                      </h3>
                    </div>
                    <span
                      className={`text-[11px] font-black px-3 py-1 rounded-full border ${statusTone(
                        trackingResult.status
                      )}`}
                    >
                      {trackingResult.statusLabel}
                    </span>
                  </div>

                  <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 space-y-2">
                    <div className="flex items-center gap-2 text-xs text-slate-700">
                      <ShieldCheck className="w-4 h-4 text-[#004D2E]" />
                      <span className="font-semibold">Estado actualizado por TropiGO</span>
                    </div>
                    <IvirgarzamaInteractiveMap
                      mode="tracking"
                      heightClass="h-44 sm:h-52"
                      origin={
                        trackingResult.originLat != null &&
                        trackingResult.originLng != null
                          ? {
                              lat: trackingResult.originLat,
                              lng: trackingResult.originLng,
                              label:
                                trackingResult.originAddress ||
                                "Punto de salida / Comercio",
                            }
                          : null
                      }
                      destination={
                        trackingResult.destinationLat != null &&
                        trackingResult.destinationLng != null
                          ? {
                              lat: trackingResult.destinationLat,
                              lng: trackingResult.destinationLng,
                              label:
                                trackingResult.destinationAddress ||
                                deliveryAddress ||
                                "Destino de tu pedido",
                            }
                          : trackingIsRide
                          ? null
                          : deliveryCoord ||
                            {
                              lat: IVIRGARZAMA_CENTER.lat - 0.004,
                              lng: IVIRGARZAMA_CENTER.lng - 0.002,
                              label: deliveryAddress || "Destino del cliente",
                            }
                      }
                      riderLocation={
                        trackingResult.rider?.latitude != null &&
                        trackingResult.rider?.longitude != null
                          ? {
                              lat: trackingResult.rider.latitude,
                              lng: trackingResult.rider.longitude,
                              label: `${trackingResult.rider.name} · ${trackingResult.rider.vehicleType}`,
                            }
                          : null
                      }
                      riderVehicleType={trackingResult.rider?.vehicleType ?? null}
                    />
                    {trackingResult.rider &&
                      (trackingResult.rider.latitude == null ||
                        trackingResult.rider.longitude == null) && (
                        <p className="rounded-xl bg-amber-50 px-3 py-2 text-[10px] font-semibold text-amber-800">
                          {trackingIsRide ? "El vehículo" : "La moto"} de{" "}
                          {trackingResult.rider.name} aparecerá en el mapa cuando
                          active su GPS en el panel de{" "}
                          {trackingIsRide ? "conductor" : "repartidor"}.
                        </p>
                      )}
                    {trackingResult.rider ? (
                      <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-200">
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            {trackingResult.rider.name}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {trackingResult.rider.vehicleType} • Placa{" "}
                            {trackingResult.rider.plateNumber}
                          </p>
                        </div>
                        <a
                          href={`https://wa.me/59157770679?text=${encodeURIComponent(
                            `Hola TropiBot, quiero consultar el estado de ${trackingResult.code}`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="w-9 h-9 rounded-full bg-[#004D2E] text-white flex items-center justify-center"
                          title="Consultar por WhatsApp"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        Aún no hay un {trackingIsRide ? "conductor" : "repartidor"}{" "}
                        asignado. Te avisaremos por WhatsApp en cuanto uno acepte.
                      </p>
                    )}
                  </div>

                  <a
                    href={`https://wa.me/59157770679?text=${encodeURIComponent(
                      `Hola TropiBot, necesito ayuda con mi ${trackingResult.type.toLowerCase()} ${trackingResult.code}`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full bg-[#004D2E] hover:bg-[#004D2E] text-white font-black text-xs sm:text-sm py-3 rounded-2xl flex items-center justify-center gap-2 shadow-md"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Consultar detalles por WhatsApp</span>
                  </a>
                </div>
              )}

              {!trackingResult && !trackingError && !isTrackingLoading && (
                <div className="bg-[#FFFDF9] border border-dashed border-slate-200 rounded-2xl p-4 text-center space-y-1">
                  <Clock className="w-6 h-6 text-slate-300 mx-auto" />
                  <p className="text-xs font-bold text-slate-600">
                    El mapa en vivo llega por WhatsApp
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Al confirmar tu pedido, TropiBot te envía un enlace privado con el mapa y el ETA.
                  </p>
                </div>
              )}
            </div>

            {savedOrders.length > 0 && (
              <button
                onClick={() => setActiveTab("pedidos")}
                className="w-full bg-white border border-slate-200 hover:border-[#004D2E] rounded-2xl p-3 text-xs font-bold text-slate-700 flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                <Receipt className="w-4 h-4 text-[#004D2E]" />
                <span>Ver mis {savedOrders.length} pedidos web enviados</span>
              </button>
            )}
          </div>
        )}

        {/* ========================================================== */}
        {/* VISTA 5: TROPIGO MARKET / MERCADOS (ESTILO PDF PÁGINA 4) */}
        {/* ========================================================== */}
        {activeTab === "mercados" && (
          <div className="space-y-5">
            {/* Buscador de mercado estilo PDF Pág 4 */}
            <div className="relative">
              <input
                id="marketSearch"
                name="marketSearch"
                type="search"
                placeholder="¿Qué estás buscando?"
                value={marketSearch}
                onChange={(e) => setMarketSearch(e.target.value)}
                className="w-full bg-white text-slate-800 placeholder-slate-400 text-xs sm:text-sm font-semibold py-3.5 pl-11 pr-4 rounded-full shadow-md border border-slate-200/80 focus:outline-none focus:ring-2 focus:ring-[#004D2E]"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            </div>

            {/* Búsquedas rápidas para descubrir el catálogo */}
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              {["Leche", "Arroz", "Coca-Cola", "Pañal", "Detergente", "Snacks", "Mascotas"].map(
                (term) => (
                  <button
                    key={term}
                    onClick={() => {
                      setMarketSearch(term);
                      setMarketCategory("TODOS");
                    }}
                    className={`shrink-0 text-[11px] font-bold px-3 py-1.5 rounded-full border transition-colors ${
                      normalizeText(marketSearch) === normalizeText(term)
                        ? "bg-[#004D2E] text-white border-[#004D2E]"
                        : "bg-white text-slate-600 border-slate-200 hover:border-[#004D2E]"
                    }`}
                  >
                    {term}
                  </button>
                )
              )}
            </div>

            {/* Categorías reales del catálogo estilo PDF Pág 4 */}
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
              <button
                onClick={() => setMarketCategory("TODOS")}
                className="flex flex-col items-center gap-1.5 group text-center"
              >
                <div
                  className={`w-full aspect-square rounded-2xl overflow-hidden p-1.5 border shadow-xs transition-all group-active:scale-95 flex items-center justify-center text-3xl ${
                    marketCategory === "TODOS"
                      ? "bg-emerald-50 border-[#004D2E]"
                      : "bg-[#F4ECF5] border-slate-200/70 group-hover:border-[#004D2E]"
                  }`}
                >
                  ✨
                </div>
                <span className="text-[10px] sm:text-[11px] font-extrabold text-slate-800 leading-tight">
                  Todos
                </span>
              </button>

              {marketCategories.map((item) => (
                <button
                  key={item.label}
                  onClick={() => setMarketCategory(item.label)}
                  className="flex flex-col items-center gap-1.5 group text-center"
                >
                  <div
                    className={`w-full aspect-square rounded-2xl overflow-hidden p-1.5 border shadow-xs transition-all group-active:scale-95 flex items-center justify-center text-3xl ${
                      marketCategory === item.label
                        ? "bg-emerald-50 border-[#004D2E]"
                        : "bg-[#F4ECF5] border-slate-200/70 group-hover:border-[#004D2E]"
                    }`}
                  >
                    {item.emoji}
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-extrabold text-slate-800 leading-tight line-clamp-2">
                    {item.label}
                  </span>
                </button>
              ))}
            </div>

            {/* Chip de % Promociones */}
            <div className="flex items-center gap-2">
              <span className="bg-[#F4ECF5] text-[#1E1620] font-extrabold text-xs px-3.5 py-1.5 rounded-full shadow-xs flex items-center gap-1">
                <Percent className="w-3.5 h-3.5 text-[#004D2E]" />
                <span>Promociones</span>
              </span>
            </div>

            {/* Banner Amarillo Envíos Gratis estilo PDF Pág 4 */}
            <div className="bg-[#F5C22B] text-slate-950 rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-md">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-slate-900 shrink-0" />
                <p className="text-xs sm:text-sm font-black leading-snug">
                  Tienes 4 envíos sin costo, ¡aprovecha y pide!
                </p>
              </div>
              <button
                onClick={(e) => {
                  const target = e.currentTarget.parentElement;
                  if (target) target.style.display = "none";
                }}
                className="w-6 h-6 rounded-full hover:bg-black/10 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4 text-slate-900" />
              </button>
            </div>

            {/* Contenedor Verde Pastel TropiGO Market estilo PDF Pág 4 */}
            <div className="bg-[#F7EBD9] rounded-3xl p-4 sm:p-5 border border-emerald-200/80 shadow-sm space-y-4">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <span className="text-[11px] font-black text-[#004D2E] uppercase tracking-wider">
                    TropiGO Market
                  </span>
                  <h3 className="text-base sm:text-lg font-black text-[#1E1620] leading-tight">
                    {marketCategory === "TODOS" && !marketSearch
                      ? `${marketCatalog.length} productos de Bolivia y el mundo`
                      : `${filteredMarketCatalog.length} resultados`}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <select
                    value={marketSort}
                    onChange={(e) =>
                      setMarketSort(e.target.value as "default" | "price-asc" | "price-desc")
                    }
                    className="text-[10px] font-bold text-slate-700 bg-white/80 border border-emerald-200 rounded-full px-2 py-1 focus:outline-none"
                  >
                    <option value="default">Sugeridos</option>
                    <option value="price-asc">Menor precio</option>
                    <option value="price-desc">Mayor precio</option>
                  </select>
                  {(marketCategory !== "TODOS" || marketSearch) && (
                    <button
                      onClick={() => {
                        setMarketCategory("TODOS");
                        setMarketSearch("");
                      }}
                      className="text-[10px] font-bold text-[#004D2E] bg-white/80 border border-emerald-200 rounded-full px-2.5 py-1 hover:bg-white"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
              </div>

              {/* Grid de productos reales del catálogo con botón "+" */}
              {filteredMarketCatalog.length === 0 ? (
                <div className="bg-white/70 border border-dashed border-emerald-300 rounded-2xl p-6 text-center space-y-1">
                  <p className="text-xs font-bold text-slate-700">
                    No encontramos productos con ese filtro.
                  </p>
                  <button
                    onClick={() => {
                      setMarketCategory("TODOS");
                      setMarketSearch("");
                    }}
                    className="text-[11px] font-bold text-[#004D2E] underline"
                  >
                    Ver todo el catálogo
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {visibleMarketCatalog.map(({ product, merchantName }) => (
                    <div
                      key={`${product.merchantId}-${product.id}`}
                      className="bg-white rounded-2xl p-3 border border-emerald-100 shadow-xs flex flex-col justify-between group hover:shadow-md transition-shadow relative"
                    >
                      <div>
                        <div className="relative aspect-square rounded-xl overflow-hidden bg-white mb-2.5">
                          <img
                            src={getProductPhoto(product)}
                            alt={product.name}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-contain p-2 group-hover:scale-105 transition-transform duration-300"
                          />
                          {product.category && (
                            <span className="absolute top-1.5 left-1.5 bg-white/90 text-slate-700 font-bold text-[9px] px-1.5 py-0.5 rounded-md shadow-xs max-w-[85%] truncate">
                              {product.category}
                            </span>
                          )}
                        </div>

                        <h4 className="font-extrabold text-xs text-slate-900 line-clamp-2">
                          {product.name}
                        </h4>
                        <p className="text-[10px] text-slate-500 font-medium truncate">
                          {merchantName}
                        </p>
                      </div>

                      <div className="pt-2 flex items-center justify-between">
                        <div className="font-black text-xs sm:text-sm text-slate-900">
                          {formatBs(product.price)}
                        </div>

                        <button
                          onClick={() => addToCartQuick(product, merchantName)}
                          className="w-8 h-8 rounded-full bg-[#004D2E] hover:bg-[#402B42] text-white flex items-center justify-center shadow-md transition-transform active:scale-90"
                          title="Agregar al carrito"
                        >
                          <Plus className="w-4 h-4 stroke-[3]" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================== */}
        {/* VISTA 6: PROMOCIONES (ESTILO PDF PÁGINA 5) */}
        {/* ========================================================== */}
        {activeTab === "promos" && (
          <div className="space-y-5">
            {/* Banner Amarillo Envíos Gratis estilo PDF Pág 5 */}
            <div className="bg-[#F5C22B] text-slate-950 rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-md">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-slate-900 shrink-0" />
                <p className="text-xs sm:text-sm font-black leading-snug">
                  Tienes 4 envíos sin costo, ¡aprovecha y pide!
                </p>
              </div>
              <button
                onClick={(e) => {
                  const target = e.currentTarget.parentElement;
                  if (target) target.style.display = "none";
                }}
                className="w-6 h-6 rounded-full hover:bg-black/10 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4 text-slate-900" />
              </button>
            </div>

            {/* Cupones reales activos cargados desde la base de datos */}
            {promotions.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-lg sm:text-xl font-black text-[#1E1620]">
                  Cupones activos
                </h2>
                <div className="space-y-2.5">
                  {promotions.map((promotion) => (
                    <div
                      key={promotion.id}
                      className="bg-white rounded-2xl border border-dashed border-[#004D2E]/40 p-3.5 flex items-center justify-between gap-3 shadow-sm"
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] font-black text-[#004D2E] uppercase tracking-wider">
                          {promotion.merchantName ?? "TropiGO"}
                        </span>
                        <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 leading-tight">
                          {promotion.title}
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          {promotion.discountType === "PERCENTAGE"
                            ? `${promotion.discountValue}% de descuento`
                            : `${formatBs(promotion.discountValue)} de descuento`}
                          {promotion.minOrderAmount > 0
                            ? ` • mínimo ${formatBs(promotion.minOrderAmount)}`
                            : ""}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          Vence {formatOrderDate(promotion.expiresAt)}
                        </p>
                      </div>
                      <button
                        onClick={() => copyPromoCode(promotion.code)}
                        className="shrink-0 bg-[#F4ECF5] hover:bg-[#e9dfe6] text-[#1E1620] font-black text-[11px] px-3 py-2 rounded-xl flex items-center gap-1.5"
                        title="Copiar código"
                      >
                        <Copy className="w-3.5 h-3.5 text-[#004D2E]" />
                        <span>{copiedCode === promotion.code ? "¡Copiado!" : promotion.code}</span>
                      </button>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">
                  Envía el código por WhatsApp al confirmar tu pedido para aplicarlo.
                </p>
              </div>
            )}

            {/* Sección Productos Destacados estilo PDF Pág 5 */}
            <div className="space-y-3">
              <h2 className="text-lg sm:text-xl font-black text-[#1E1620]">
                Productos destacados
              </h2>

              {featuredProducts.length === 0 ? (
                <div className="bg-white rounded-3xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  Aún no hay productos publicados por los locales de Ivirgarzama.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {featuredProducts.map(({ product, merchantName }) => (
                    <div
                      key={`${product.merchantId}-${product.id}`}
                      className="bg-white rounded-3xl border border-slate-100 p-3.5 shadow-sm hover:shadow-md transition-shadow flex gap-3.5 items-center justify-between"
                    >
                      <div className="flex gap-3 items-center min-w-0">
                        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-white shrink-0 relative">
                          <img
                            src={getProductPhoto(product)}
                            alt={product.name}
                            className="w-full h-full object-contain p-1"
                          />
                        </div>

                        <div className="min-w-0 space-y-0.5">
                          <span className="text-[10px] font-bold text-[#004D2E] uppercase truncate block">
                            {merchantName}
                          </span>
                          <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 line-clamp-2">
                            {product.name}
                          </h4>
                          <div className="flex items-center gap-2 pt-0.5">
                            <span className="font-black text-xs sm:text-sm text-slate-900">
                              {formatBs(product.price)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => addToCartQuick(product, merchantName)}
                        className="w-9 h-9 rounded-full bg-[#004D2E] hover:bg-[#402B42] text-white flex items-center justify-center shrink-0 shadow-md transition-transform active:scale-95"
                        title="Agregar al carrito"
                      >
                        <Plus className="w-4 h-4 stroke-[3]" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sección Descubre las promos más buscadas estilo PDF Pág 5 */}
            <div className="space-y-3 pt-2">
              <h2 className="text-lg sm:text-xl font-black text-[#1E1620]">
                Descubre las promos más buscadas
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div
                  onClick={() => {
                    setActiveTab("delivery");
                    setSelectedCategory("Restaurante");
                  }}
                  className="cursor-pointer bg-gradient-to-tr from-[#1E1620] to-[#3a1b35] text-white rounded-3xl p-4 shadow-md flex flex-col justify-between h-36"
                >
                  <span className="bg-[#F5C22B] text-slate-950 font-black text-[9px] px-2 py-0.5 rounded-full w-fit">
                    Almuerzos
                  </span>
                  <div>
                    <h3 className="font-black text-sm">Almuerzos Ejecutivos</h3>
                    <p className="text-[10px] text-slate-300">Desde 15 Bs. con sopa y segundo</p>
                  </div>
                </div>

                <div
                  onClick={() => setActiveTab("mercados")}
                  className="cursor-pointer bg-gradient-to-tr from-[#004D2E] to-[#402B42] text-white rounded-3xl p-4 shadow-md flex flex-col justify-between h-36"
                >
                  <span className="bg-[#F5C22B] text-slate-950 font-black text-[9px] px-2 py-0.5 rounded-full w-fit">
                    Mercado
                  </span>
                  <div>
                    <h3 className="font-black text-sm">Combos Despensa</h3>
                    <p className="text-[10px] text-emerald-100">Arroz, aceite, leche y gaseosa</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================== */}
        {/* VISTA 7: MIS PEDIDOS (ESTILO PDF PÁGINA 9) */}
        {/* ========================================================== */}
        {activeTab === "pedidos" && (
          <div className="space-y-5">
            {/* Header del módulo */}
            <div className="flex items-end justify-between gap-3 pt-1">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#C84B09]">
                  Historial
                </p>
                <h2 className="font-display text-2xl font-bold text-[#1E1620]">Mis pedidos</h2>
              </div>
              <button
                onClick={() => goTab("carrito")}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F4ECF5] text-[#402B42]"
                title="Ver carrito"
              >
                <ShoppingCart className="h-5 w-5" />
              </button>
            </div>

            {liveOrderIds.length > 0 && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#DCEFE3] bg-[#F0FBF4] px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold text-[#004D2E]">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      ordersSyncing ? "animate-pulse bg-[#C84B09]" : "bg-[#004D2E]"
                    }`}
                  />
                  <span className="truncate">
                    {ordersSyncing
                      ? "Actualizando estado..."
                      : ordersLastSync
                      ? `Estado en vivo · ${ordersLastSync.toLocaleTimeString("es-BO", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}`
                      : "Estado en vivo de tus pedidos"}
                  </span>
                </div>
                <button
                  onClick={() => void refreshOrdersStatus()}
                  className="flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-black text-[#004D2E] shadow-sm"
                >
                  <RotateCcw
                    className={`h-3 w-3 ${ordersSyncing ? "animate-spin" : ""}`}
                  />
                  Actualizar
                </button>
              </div>
            )}

            {/* Seguimiento rápido */}
            <button
              onClick={() => goTab("rastreo")}
              className="flex w-full items-center gap-3 rounded-2xl border border-[#E6D9C8] bg-white p-4 text-left shadow-sm transition-all hover:border-[#C84B09]"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F0FBF4] text-[#004D2E]">
                <Route className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-black text-[#1E1620]">
                  Rastrear pedido o carrera
                </span>
                <span className="block text-[10px] text-[#786673]">
                  Ingresa tu código TRP-XXXX o VIAJE-XXXX
                </span>
              </span>
              <ArrowRight className="h-4 w-4 text-[#C84B09]" />
            </button>

            {/* Toggle de Filtro: enviados vs cancelados */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setOrdersFilter("ENVIADOS")}
                className={`px-5 py-2 rounded-full text-xs font-black transition-all ${
                  ordersFilter === "ENVIADOS"
                    ? "bg-[#402B42] text-white shadow-sm"
                    : "bg-[#F4ECF5] text-[#52434E] hover:bg-[#EFE0CB]"
                }`}
              >
                Enviados
              </button>
              <button
                onClick={() => setOrdersFilter("CANCELADOS")}
                className={`px-5 py-2 rounded-full text-xs font-black transition-all ${
                  ordersFilter === "CANCELADOS"
                    ? "bg-[#402B42] text-white shadow-sm"
                    : "bg-[#F4ECF5] text-[#52434E] hover:bg-[#EFE0CB]"
                }`}
              >
                Cancelados
              </button>
            </div>

            {/* Listado de pedidos web enviados por WhatsApp */}
            <div className="space-y-3">
              <h3 className="font-extrabold text-sm text-slate-500 uppercase tracking-wider">
                Pedidos enviados desde tu dispositivo
              </h3>

              {(() => {
                const visibleOrders = savedOrders.filter((order) =>
                  ordersFilter === "ENVIADOS"
                    ? order.status !== "CANCELADO"
                    : order.status === "CANCELADO"
                );

                if (visibleOrders.length === 0) {
                  return (
                    <div className="bg-white rounded-3xl border border-dashed border-slate-200 p-8 text-center space-y-2">
                      <Receipt className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="text-xs font-bold text-slate-600">
                        {ordersFilter === "ENVIADOS"
                          ? "Todavía no enviaste ningún pedido"
                          : "No tienes pedidos cancelados"}
                      </p>
                      {ordersFilter === "ENVIADOS" && (
                        <button
                          onClick={() => setActiveTab("delivery")}
                          className="text-[11px] font-bold text-[#004D2E] underline"
                        >
                          Ver locales y pedir ahora
                        </button>
                      )}
                    </div>
                  );
                }

                return visibleOrders.map((order) => {
                  const live =
                    liveTracking[
                      order.orderId || extractOrderId(order.trackingUrl) || ""
                    ];
                  const effectiveStatus = live?.status || order.status;
                  return (
                  <div
                    key={order.code}
                    className="bg-white rounded-3xl border border-slate-100 p-4 sm:p-5 shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span
                          className={`text-[11px] font-bold ${
                            effectiveStatus === "CANCELADO" ? "text-rose-600" : "text-[#004D2E]"
                          }`}
                        >
                          {order.direct
                            ? orderStatusLabel(effectiveStatus)
                            : "Enviado por WhatsApp"}{" "}
                          • {formatOrderDate(order.createdAt)}
                        </span>
                        <h4 className="font-mono font-black text-sm sm:text-base text-slate-900 leading-tight">
                          {order.code}
                        </h4>
                        <p className="text-[11px] text-slate-500 truncate">
                          {order.zoneName ?? "Zona a confirmar"}
                        </p>
                      </div>
                      <span className="font-black text-sm sm:text-base text-slate-900 shrink-0">
                        {formatBs(order.total)}
                      </span>
                    </div>

                    {order.direct &&
                      live &&
                      !FINAL_TRACKING_STATUSES.has(effectiveStatus) && (
                        <div className="overflow-hidden rounded-2xl border border-[#EDE3D5] bg-[#FBF8F3]">
                          <IvirgarzamaInteractiveMap
                            mode="tracking"
                            heightClass="h-40 sm:h-48"
                            origin={
                              live.originLat != null && live.originLng != null
                                ? {
                                    lat: live.originLat,
                                    lng: live.originLng,
                                    label: live.originAddress || "Comercio",
                                  }
                                : null
                            }
                            destination={
                              live.destinationLat != null &&
                              live.destinationLng != null
                                ? {
                                    lat: live.destinationLat,
                                    lng: live.destinationLng,
                                    label:
                                      live.destinationAddress ||
                                      deliveryAddress ||
                                      "Tu entrega",
                                  }
                                : null
                            }
                            riderLocation={
                              live.rider?.latitude != null &&
                              live.rider?.longitude != null
                                ? {
                                    lat: live.rider.latitude,
                                    lng: live.rider.longitude,
                                    label: `${live.rider.name} · ${live.rider.vehicleType}`,
                                  }
                                : null
                            }
                            riderVehicleType={live.rider?.vehicleType ?? null}
                          />
                          <div className="flex items-center justify-between gap-2 px-3 py-2 text-[10px] font-semibold text-[#786673]">
                            <span>
                              {live.rider?.latitude != null
                                ? "Moto en vivo · se mueve cada 12 s"
                                : live.rider
                                ? "Moto asignada · GPS pendiente"
                                : "Preparando tu pedido"}
                            </span>
                            {typeof live.etaMinutes === "number" &&
                              live.etaMinutes >= 0 && (
                                <span className="shrink-0 font-black text-[#C84B09]">
                                  ~{live.etaMinutes} min
                                </span>
                              )}
                          </div>
                        </div>
                      )}

                    {order.direct && (
                      <div className="rounded-2xl border border-[#EDE3D5] bg-[#FBF8F3] px-3 py-2.5 space-y-2">
                        {effectiveStatus === "CANCELADO" ? (
                          <p className="text-[11px] font-bold text-rose-600">
                            Pedido cancelado. Escríbenos por WhatsApp si necesitas ayuda.
                          </p>
                        ) : (
                          <>
                            <div className="flex items-start justify-between gap-1">
                              {ORDER_FLOW.map((step, index) => {
                                const current = orderFlowIndex(effectiveStatus);
                                const done = current >= 0 && index <= current;
                                return (
                                  <div
                                    key={step.key}
                                    className="flex flex-1 flex-col items-center gap-1"
                                  >
                                    <span
                                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-black ${
                                        done
                                          ? "bg-[#004D2E] text-white"
                                          : "border border-[#D8C9DC] bg-white text-[#B3A2B0]"
                                      }`}
                                    >
                                      {done ? "✓" : index + 1}
                                    </span>
                                    <span
                                      className={`text-center text-[8px] font-bold leading-tight ${
                                        done ? "text-[#004D2E]" : "text-[#A08F9C]"
                                      }`}
                                    >
                                      {step.short}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[10px] text-[#786673]">
                              <span className="truncate">
                                {live?.rider?.name
                                  ? `🛵 ${live.rider.name}${
                                      live.rider.plateNumber
                                        ? ` · ${live.rider.plateNumber}`
                                        : ""
                                    }`
                                  : effectiveStatus === "ENTREGADO"
                                  ? "Pedido entregado"
                                  : "En preparación / buscando repartidor"}
                              </span>
                              {typeof live?.etaMinutes === "number" &&
                                live.etaMinutes >= 0 &&
                                effectiveStatus !== "ENTREGADO" && (
                                  <span className="shrink-0 font-black text-[#C84B09]">
                                    ~{live.etaMinutes} min
                                  </span>
                                )}
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {/* Fila de miniaturas de los productos enviados */}
                    <div className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-none">
                      {order.items.map((item) => (
                        <div
                          key={`${order.code}-${item.id}`}
                          className="w-16 h-16 rounded-2xl bg-[#F4ECF5] overflow-hidden p-1 border border-slate-100 shrink-0 relative"
                        >
                          <img
                            src={
                              item.image && item.image.trim()
                                ? item.image
                                : "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%23F4EEF2'/%3E%3Ctext x='32' y='40' font-size='26' text-anchor='middle'%3E%F0%9F%8D%B2%3C/text%3E%3C/svg%3E"
                            }
                            alt={item.name}
                            className="w-full h-full object-cover rounded-xl"
                          />
                          <span className="absolute -bottom-1 -right-1 bg-[#1E1620] text-white font-black text-[9px] w-5 h-5 rounded-full flex items-center justify-center">
                            {item.quantity}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-1 text-[11px] text-slate-500">
                      <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span>{formatBs(order.subtotal)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Envío</span>
                        <span>{formatBs(order.deliveryFee)}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => handleRepeatOrder(order)}
                        className="bg-[#F4ECF5] hover:bg-[#e9dfe6] text-[#1E1620] font-black text-xs py-2.5 rounded-full flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-[#004D2E]" />
                        <span>Repetir</span>
                      </button>
                      <a
                        href={
                          order.direct && order.trackingUrl
                            ? order.trackingUrl
                            : `https://wa.me/59157770679?text=${encodeURIComponent(
                                `Hola TropiBot, quiero consultar el estado de mi pedido ${order.code}`
                              )}`
                        }
                        target={order.direct ? undefined : "_blank"}
                        rel="noreferrer"
                        className="bg-[#004D2E] hover:bg-[#402B42] text-white font-black text-xs py-2.5 rounded-full flex items-center justify-center gap-1.5"
                      >
                        {order.direct ? (
                          <Navigation className="w-3.5 h-3.5" />
                        ) : (
                          <MessageCircle className="w-3.5 h-3.5" />
                        )}
                        <span>{order.direct ? "Ver mapa y estado" : "Seguimiento"}</span>
                      </a>
                    </div>
                  </div>
                  );
                });
              })()}
            </div>

            {savedOrders.length > 0 && (
              <p className="text-[10px] text-slate-400 text-center">
                El estado se actualiza solo cada 12 segundos. También puedes abrir el mapa
                en vivo desde cada pedido.
              </p>
            )}
          </div>
        )}

        {/* ========================================================== */}
        {/* VISTA 8: MI PERFIL (ESTILO PDF PÁGINA 10) */}
        {/* ========================================================== */}
                {activeTab === "perfil" && (
          <div className="space-y-5">
            <div className="pt-1">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#C84B09]">
                Tu cuenta
              </p>
              <h2 className="font-display text-2xl font-bold text-[#1E1620]">Mi perfil</h2>
            </div>

            {/* Tarjeta de usuario premium */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#402B42] via-[#573B59] to-[#2A1B2C] p-5 text-white shadow-xl">
              <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-[#F5C22B]/20 blur-2xl" />
              <div className="relative z-10 flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-[#F5C22B]/60 bg-white/10 text-xl font-black text-[#F5C22B]">
                  {customerName.trim()
                    ? customerName
                        .trim()
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((part) => part[0]?.toUpperCase() ?? "")
                        .join("")
                    : "TG"}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-base font-black leading-tight sm:text-lg">
                    {customerName.trim() || "Cliente TropiGO"}
                  </h3>
                  <p className="truncate text-xs text-white/65">
                    {customerPhone.trim() || "Agrega tu número de WhatsApp"}
                  </p>
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#F5C22B] px-2.5 py-0.5 text-[10px] font-black text-[#1E1620]">
                    {phoneVerified ? (
                      <>
                        <ShieldCheck className="h-3 w-3" /> WhatsApp verificado
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3 w-3" /> Cliente TropiGO
                      </>
                    )}
                  </span>
                </div>
                <button
                  onClick={() => {
                    setProfileDraftName(customerName);
                    setProfileDraftPhone(customerPhone);
                    setIsProfileModalOpen(true);
                  }}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                  title="Editar mis datos"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              </div>

              <div className="relative z-10 mt-4 grid grid-cols-3 divide-x divide-white/15 rounded-2xl bg-white/10 py-2.5 text-center backdrop-blur">
                <div>
                  <p className="text-base font-black text-[#F5C22B]">{savedOrders.length}</p>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-white/60">Pedidos</p>
                </div>
                <div>
                  <p className="text-base font-black text-[#F5C22B]">{cart.length}</p>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-white/60">En carrito</p>
                </div>
                <div>
                  <p className="text-base font-black text-[#F5C22B]">7/11</p>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-white/60">Ruletas</p>
                </div>
              </div>
            </div>

            {/* Verificación de la cuenta */}
            <div className="rounded-3xl border border-[#E6D9C8] bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-[#C84B09]">
                    Seguridad
                  </p>
                  <h3 className="text-sm font-black text-[#1E1620]">Verificación de cuenta</h3>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-black ${
                    phoneVerified
                      ? "bg-[#F0FBF4] text-[#004D2E]"
                      : "bg-[#FFF8E1] text-[#9A5B00]"
                  }`}
                >
                  {phoneVerified ? "Verificado" : "Pendiente"}
                </span>
              </div>
              <PhoneVerification
                phone={customerPhone}
                purpose="CUSTOMER"
                verified={phoneVerified}
                onVerified={() => setPhoneVerified(true)}
              />
              <p className="mt-2 text-[10px] leading-snug text-[#A08F9C]">
                Al verificar tu WhatsApp, tus pedidos, el seguimiento y la tarjeta de
                fidelidad quedan asociados a tu número. Si cambias de número, vuelve a
                verificarlo.
              </p>
            </div>

            {/* Accesos rápidos de servicios */}
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: "viajes" as PortalTab, label: "Viajes", icon: Car, tone: "bg-[#F4ECF5] text-[#402B42]" },
                { id: "envios" as PortalTab, label: "Envíos", icon: Package, tone: "bg-[#FFF3E8] text-[#C84B09]" },
                { id: "premios" as PortalTab, label: "Premios", icon: Gift, tone: "bg-[#FFF8E1] text-[#9A5B00]" },
                { id: "rastreo" as PortalTab, label: "Rastreo", icon: Route, tone: "bg-[#F0FBF4] text-[#004D2E]" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => goTab(item.id)}
                    className="flex flex-col items-center gap-1.5 rounded-2xl border border-[#E6D9C8] bg-white p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.tone}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-[10px] font-black text-[#402B42]">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Opciones */}
            <div className="divide-y divide-[#E6D9C8] overflow-hidden rounded-3xl border border-[#E6D9C8] bg-white shadow-sm">
              <button
                onClick={() => setIsAddressModalOpen(true)}
                className="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-[#FFFDF9]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F0FBF4] text-[#004D2E]">
                    <MapPin className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-xs font-black text-[#1E1620] sm:text-sm">Mis direcciones</h4>
                    <p className="truncate text-[11px] text-[#786673]">
                      {deliveryAddress.trim() || "Agrega tu dirección de entrega"}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#C9B9A5]" />
              </button>

              <button
                onClick={() => goTab("carrito")}
                className="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-[#FFFDF9]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4ECF5] text-[#402B42]">
                    <CreditCard className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-xs font-black text-[#1E1620] sm:text-sm">Métodos de pago</h4>
                    <p className="text-[11px] text-[#786673]">
                      {paymentMethod === "EFECTIVO" ? "Efectivo al recibir" : "QR Simple Bancario"}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#C9B9A5]" />
              </button>

              <button
                onClick={() => goTab("promos")}
                className="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-[#FFFDF9]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF3E8] text-[#C84B09]">
                    <Ticket className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-xs font-black text-[#1E1620] sm:text-sm">Cupones</h4>
                    <p className="text-[11px] text-[#786673]">Tus descuentos disponibles</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#C9B9A5]" />
              </button>

              <button
                onClick={() => goTab("pedidos")}
                className="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-[#FFFDF9]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF8E1] text-[#9A5B00]">
                    <Receipt className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-xs font-black text-[#1E1620] sm:text-sm">Mis pedidos y seguimiento</h4>
                    <p className="text-[11px] text-[#786673]">Historial y estado en vivo</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#C9B9A5]" />
              </button>

              <Link
                href="/trabajadores"
                className="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-[#FFFDF9]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF3E8] text-[#C84B09]">
                    <Store className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-xs font-black text-[#1E1620] sm:text-sm">
                      Soy repartidor o comercio
                    </h4>
                    <p className="text-[11px] text-[#786673]">
                      Registrarme o entrar a mi panel para tomar pedidos
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#C9B9A5]" />
              </Link>

              <button
                onClick={() => {
                  setAuthDraftName(customerName);
                  setAuthDraftPhone(customerPhone);
                  setIsAuthModalOpen(true);
                }}
                className="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-[#FFFDF9]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4ECF5] text-[#280119]">
                    <User className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-xs font-black text-[#280119] sm:text-sm">
                      Mis datos de contacto
                    </h4>
                    <p className="text-[11px] text-[#786673]">
                      {customerPhone || "Nombre y WhatsApp para tus pedidos"}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#C9B9A5]" />
              </button>

              <a
                href="/tropigo.apk"
                download="TropiGO.apk"
                className="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-[#FFFDF9]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F0FBF4] text-[#004D2E]">
                    <Phone className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-xs font-black text-[#1E1620] sm:text-sm">Descargar App Android (APK)</h4>
                    <p className="text-[11px] text-[#786673]">Instala TropiGO directo en tu celular</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#C9B9A5]" />
              </a>

              <Link
                href="https://wa.me/59157770679?text=Hola%20TropiBot%2C%20necesito%20ayuda%20con%20mi%20cuenta"
                target="_blank"
                className="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-[#FFFDF9]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F0FBF4] text-[#004D2E]">
                    <HelpCircle className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-xs font-black text-[#1E1620] sm:text-sm">Ayuda y soporte WhatsApp</h4>
                    <p className="text-[11px] text-[#786673]">Atención oficial con IA (+591 57770679)</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#C9B9A5]" />
              </Link>
            </div>

            <p className="pb-2 text-center text-[10px] text-[#786673]">
              TropiGO · Delivery, viajes y envíos en Ivirgarzama 🌴
            </p>
          </div>
        )}

      </main>

      {/* ============================================================== */}
      {/* 3. MODAL DE PRODUCTO ESTILO PEDIDOSYA (FOTO + NOTAS AL CHEF + EXTRA) */}
      {/* ============================================================== */}
      {selectedProductForModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-100 flex flex-col max-h-[90vh]">
            {/* Foto grande superior con botón de cerrar */}
            <div className="relative h-48 sm:h-56 w-full bg-white">
              <img
                src={getProductPhoto(selectedProductForModal.product)}
                alt={selectedProductForModal.product.name}
                className="w-full h-full object-contain p-4"
              />
              <button
                onClick={() => setSelectedProductForModal(null)}
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/50 hover:bg-black/70 text-white font-black flex items-center justify-center text-sm transition-colors"
              >
                ✕
              </button>
              <div className="absolute bottom-3 left-3">
                <span className="bg-[#402B42] text-white text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider">
                  {selectedProductForModal.merchantName}
                </span>
              </div>
            </div>

            {/* Contenido del modal */}
            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div>
                <h3 className="font-black text-lg text-slate-900 leading-tight">
                  {selectedProductForModal.product.name}
                </h3>
                <p className="font-black text-base text-[#004D2E] mt-1">
                  {selectedProductForModal.product.price.toFixed(2)} Bs.
                </p>
                {selectedProductForModal.product.description && (
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                    {selectedProductForModal.product.description}
                  </p>
                )}
              </div>

              {/* Instrucciones para la cocina */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <label
                  htmlFor="modalNotes"
                  className="text-xs font-bold text-slate-700 flex items-center justify-between"
                >
                  <span>Notas especiales para el restaurante</span>
                  <span className="text-[10px] font-normal text-slate-400">Opcional</span>
                </label>
                <textarea
                  id="modalNotes"
                  name="modalNotes"
                  rows={2}
                  placeholder="Ej: Sin cebolla, bien tostado, con harto llajwa..."
                  value={modalNotes}
                  onChange={(e) => setModalNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#004D2E] focus:bg-white focus:outline-none resize-none"
                />
              </div>

              {/* Selector de Cantidad */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-xs font-bold text-slate-700">Cantidad</span>
                <div className="flex items-center gap-3 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
                  <button
                    onClick={() => setModalQuantity((q) => Math.max(1, q - 1))}
                    disabled={modalQuantity <= 1}
                    className="text-slate-600 hover:text-slate-900 disabled:opacity-30"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="font-black text-sm text-slate-900 min-w-5 text-center">
                    {modalQuantity}
                  </span>
                  <button
                    onClick={() => setModalQuantity((q) => q + 1)}
                    className="text-slate-600 hover:text-slate-900"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Footer con Botón Verde Grande */}
            <div className="p-4 bg-slate-50 border-t border-slate-100">
              <button
                onClick={handleAddFromModal}
                className="w-full bg-[#C84B09] hover:bg-[#A83D05] text-white font-black text-xs sm:text-sm py-3.5 rounded-2xl shadow-md transition-all flex items-center justify-between px-5 active:scale-98"
              >
                <span>Agregar al Pedido</span>
                <span className="bg-black/15 px-2.5 py-1 rounded-lg text-xs font-black">
                  {(selectedProductForModal.product.price * modalQuantity).toFixed(2)} Bs.
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 4. BARRA DE PEDIDO FLOTANTE (STICKY CART BAR ESTILO PEDIDOSYA) */}
      {/* ============================================================== */}
      {cart.length > 0 &&
        !isCartOpen &&
        !isCheckoutOpen &&
        !selectedProductForModal &&
        activeTab !== "carrito" &&
        activeTab !== "menu" && (
        <div className="fixed bottom-[4.75rem] left-4 right-4 z-40 mx-auto max-w-xl animate-in fade-in slide-in-from-bottom-4 duration-200 lg:bottom-6">
          <div
            onClick={() => goTab("carrito")}
            className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#402B42] p-3.5 text-white shadow-2xl transition-transform hover:scale-[1.01] sm:p-4"
          >
            <div className="flex items-center gap-3">
              <div className="relative rounded-xl bg-white/15 p-2">
                <ShoppingBag className="h-5 w-5 text-[#F5C22B]" />
                <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#C84B09] text-[10px] font-black text-white shadow">
                  {totalItemsCount}
                </span>
              </div>
              <div>
                <p className="text-xs font-black sm:text-sm">Ver tu carrito</p>
                <p className="text-[11px] text-white/65">
                  {cart.length} {cart.length === 1 ? "ítem seleccionado" : "productos en orden"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm font-black text-[#F5C22B] sm:text-base">
                {formatBs(subtotal)}
              </span>
              <div className="rounded-lg bg-white/15 p-1.5">
                <ArrowRight className="h-4 w-4 text-white" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 5. DRAWER / MODAL DEL CARRITO */}
      {/* ============================================================== */}
      {isCartOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex justify-end">
          <div className="bg-white w-full max-w-md h-full flex flex-col shadow-2xl p-5 space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-[#402B42]" />
                <h3 className="font-black text-base text-[#1E1620]">Tu Pedido TropiGO</h3>
              </div>
              <button
                onClick={() => setIsCartOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            {cart.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center space-y-2 text-slate-400">
                <ShoppingBag className="w-12 h-12 stroke-1" />
                <p className="text-xs font-bold text-slate-600">Tu carrito está vacío</p>
                <p className="text-[11px]">Agrega platos de los locales de Ivirgarzama para comenzar.</p>
              </div>
            ) : (
              <div className="flex-1 space-y-3 overflow-y-auto pr-1">
                {cart.map((item) => (
                  <div
                    key={item.product.id}
                    className="p-3 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{item.product.name}</p>
                      <p className="text-[10px] text-slate-500 truncate">{item.merchantName}</p>
                      {item.notes && (
                        <p className="text-[10px] text-purple-700 italic truncate">
                          Nota: {item.notes}
                        </p>
                      )}
                      <p className="font-black text-[#004D2E] mt-0.5">
                        {(item.product.price * item.quantity).toFixed(2)} Bs.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1.5 bg-white border border-slate-200 px-2 py-0.5 rounded-lg">
                        <button
                          onClick={() => updateQuantity(item.product.id, -1)}
                          className="text-slate-500 hover:text-slate-900"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-bold text-xs">{item.quantity}</span>
                        <button
                          onClick={() => updateQuantity(item.product.id, 1)}
                          className="text-slate-500 hover:text-slate-900"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <button
                        onClick={() => removeFromCart(item.product.id)}
                        className="text-rose-500 hover:text-rose-700 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {cart.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="space-y-1.5 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>Subtotal platos:</span>
                    <span>{subtotal.toFixed(2)} Bs.</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Envío:</span>
                    <span className="text-[#004D2E] font-bold">
                      {selectedZone
                        ? `${formatBs(deliveryFee)} • ${selectedZone.name}`
                        : `Desde ${formatBs(defaultDeliveryFee)}`}
                    </span>
                  </div>
                  <div className="flex justify-between font-black text-sm text-slate-900 pt-1 border-t border-slate-100">
                    <span>Total estimado:</span>
                    <span className="text-[#004D2E]">{formatBs(grandTotal)}</span>
                  </div>
                </div>
                {!selectedZone && (
                  <p className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    Elige tu zona en el checkout para confirmar el costo de envío.
                  </p>
                )}

                <button
                  onClick={() => {
                    setIsCartOpen(false);
                    setIsCheckoutOpen(true);
                    setOrderSubmitError(null);
                  }}
                  className="w-full bg-[#C84B09] hover:bg-[#A83D05] text-white font-black text-xs sm:text-sm py-3.5 rounded-2xl shadow-md flex items-center justify-center gap-2 transition-all active:scale-98"
                >
                  <span>Continuar al Checkout</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 6. MODAL DE CHECKOUT FINAL */}
      {/* ============================================================== */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="max-h-[92vh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl border border-[#E6D9C8] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#E6D9C8] pb-3">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#C84B09]">
                  Checkout seguro
                </p>
                <h3 className="font-display text-lg font-bold text-[#402B42]">
                  Finalizar pedido en TropiGO
                </h3>
              </div>
              <button
                onClick={() => setIsCheckoutOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F4ECF5] text-[#402B42]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitOrder} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label htmlFor="customerName" className="font-bold text-slate-700">
                  Tu nombre completo
                </label>
                <input
                  id="customerName"
                  name="customerName"
                  type="text"
                  required
                  placeholder="Ej: Jhosep Carrasco"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#004D2E] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="customerPhone" className="font-bold text-slate-700">
                  Número de WhatsApp
                </label>
                <input
                  id="customerPhone"
                  name="customerPhone"
                  type="tel"
                  required
                  placeholder="Ej: 57770679"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#004D2E] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="deliveryAddressModal" className="font-bold text-slate-700">
                  Dirección exacta de entrega
                </label>
                <input
                  id="deliveryAddressModal"
                  name="deliveryAddressModal"
                  type="text"
                  required
                  placeholder="Ej: Av. Mortensen esq. Cochabamba"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#004D2E] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="referencePoint" className="font-bold text-slate-700">
                  Referencia de tu casa o local
                </label>
                <input
                  id="referencePoint"
                  name="referencePoint"
                  type="text"
                  placeholder="Ej: Portón verde, al lado de la tienda Don Juan"
                  value={referencePoint}
                  onChange={(e) => setReferencePoint(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#004D2E] focus:bg-white focus:outline-none"
                />
              </div>

              {zones.length > 0 && (
                <div className="space-y-1">
                  <label htmlFor="deliveryZone" className="font-bold text-slate-700">
                    Zona de entrega
                  </label>
                  <select
                    id="deliveryZone"
                    name="deliveryZone"
                    required
                    value={selectedZoneId}
                    onChange={(e) => setSelectedZoneId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#004D2E] focus:bg-white focus:outline-none"
                  >
                    <option value="">Selecciona tu zona</option>
                    {zones.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.name} — {formatBs(zone.baseDeliveryCost)}
                      </option>
                    ))}
                  </select>
                  {selectedZone && (
                    <p className="text-[10px] text-slate-500">
                      Tiempo estimado de entrega: {selectedZone.estimatedMinutes} min.
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-1">
                <label className="font-bold text-slate-700">Forma de pago</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("EFECTIVO")}
                    className={`p-2.5 rounded-xl border text-center transition-all ${
                      paymentMethod === "EFECTIVO"
                        ? "border-[#004D2E] bg-emerald-50 font-bold text-[#004D2E]"
                        : "border-slate-200 text-slate-600"
                    }`}
                  >
                    💵 Efectivo al recibir
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("QR_BANCO")}
                    className={`p-2.5 rounded-xl border text-center transition-all ${
                      paymentMethod === "QR_BANCO"
                        ? "border-[#004D2E] bg-emerald-50 font-bold text-[#004D2E]"
                        : "border-slate-200 text-slate-600"
                    }`}
                  >
                    📲 QR Simple Bancario
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-1 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal platos:</span>
                  <span>{formatBs(subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Envío ({selectedZone?.name ?? "zona a confirmar"}):</span>
                  <span>{formatBs(deliveryFee)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm text-slate-900 pt-1">
                  <span>Total estimado:</span>
                  <span className="text-[#004D2E]">{formatBs(grandTotal)}</span>
                </div>
              </div>

              {orderSubmitError && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
                  {orderSubmitError}
                </p>
              )}

              <button
                type="submit"
                disabled={submittingOrder}
                className="w-full bg-[#C84B09] hover:bg-[#A83D05] disabled:opacity-60 text-white font-black text-xs sm:text-sm py-3.5 rounded-2xl shadow-md transition-all active:scale-98 inline-flex items-center justify-center gap-2"
              >
                {submittingOrder ? (
                  <>
                    <div className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                    Registrando pedido...
                  </>
                ) : (
                  "Confirmar pedido en la app"
                )}
              </button>
              <p className="text-[10px] text-slate-500 text-center leading-snug">
                TropiGO valida precios, envío y disponibilidad en el servidor. Si no hay
                conexión, el pedido se puede enviar por WhatsApp sin perder tus datos.
              </p>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 7. MODAL DE PEDIDO ENVIADO (RESUMEN + WHATSAPP + RASTREO) */}
      {/* ============================================================== */}
      {isOrderSentOpen && lastSentOrder && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 text-center">
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-[#004D2E] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h3 className="font-black text-base text-slate-900">
                {lastSentOrder.direct ? "¡Pedido registrado!" : "¡Pedido enviado!"}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                {lastSentOrder.direct
                  ? "La cocina ya recibió tu pedido y lo está confirmando. Sigue el estado en el mapa en tiempo real."
                  : "TropiBot recibió tu resumen en WhatsApp. Confirma el mensaje para que el pedido quede registrado y te asigne un repartidor."}
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3.5 text-left space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {lastSentOrder.direct ? "Número de pedido" : "Código web"}
                </span>
                <button
                  onClick={() => copyPromoCode(lastSentOrder.code)}
                  className="text-[11px] font-black font-mono text-[#004D2E] flex items-center gap-1"
                >
                  {lastSentOrder.code}
                  <Copy className="w-3 h-3" />
                </button>
              </div>
              <div className="flex justify-between text-xs text-slate-600">
                <span>Subtotal</span>
                <span>{formatBs(lastSentOrder.subtotal)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-600">
                <span>Envío</span>
                <span>{formatBs(lastSentOrder.deliveryFee)}</span>
              </div>
              <div className="flex justify-between text-sm font-black text-slate-900 pt-1 border-t border-slate-200">
                <span>Total estimado</span>
                <span className="text-[#004D2E]">{formatBs(lastSentOrder.total)}</span>
              </div>
            </div>

            {copiedCode === lastSentOrder.code && (
              <p className="text-[11px] font-bold text-[#004D2E]">Código copiado</p>
            )}

            <div className="space-y-2">
              {lastSentOrder.direct ? (
                <a
                  href={lastSentOrder.trackingUrl || "#"}
                  className="w-full bg-[#004D2E] hover:bg-[#0A5A37] text-white font-black text-xs sm:text-sm py-3 rounded-2xl flex items-center justify-center gap-2 shadow-md"
                >
                  <Navigation className="w-4 h-4" />
                  <span>Ver estado en el mapa</span>
                </a>
              ) : (
                <a
                  href={`https://wa.me/59157770679?text=${encodeURIComponent(
                    `Hola TropiBot, acabo de enviar el pedido ${lastSentOrder.code}. ¿Me confirmas la cotización y el tiempo de entrega?`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full bg-[#004D2E] hover:bg-[#004D2E] text-white font-black text-xs sm:text-sm py-3 rounded-2xl flex items-center justify-center gap-2 shadow-md"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Abrir WhatsApp de nuevo</span>
                </a>
              )}
              <button
                onClick={() => {
                  setIsOrderSentOpen(false);
                  setActiveTab("pedidos");
                }}
                className="w-full bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs py-2.5 rounded-2xl flex items-center justify-center gap-2"
              >
                <Receipt className="w-4 h-4 text-[#004D2E]" />
                <span>Ver mis pedidos enviados</span>
              </button>
              <button
                onClick={() => setIsOrderSentOpen(false)}
                className="w-full text-[11px] font-bold text-slate-500 hover:text-slate-700 py-1"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 8. MODAL DE EDICIÓN DE PERFIL */}
      {/* ============================================================== */}
      {isProfileModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-black text-sm text-slate-900">Mis datos</h3>
              <button
                onClick={() => setIsProfileModalOpen(false)}
                className="text-slate-400 font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleProfileSave} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label htmlFor="profileName" className="font-bold text-slate-700">
                  Nombre completo
                </label>
                <input
                  id="profileName"
                  name="profileName"
                  type="text"
                  value={profileDraftName}
                  onChange={(e) => setProfileDraftName(e.target.value)}
                  placeholder="Ej: María Fernández"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#004D2E] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="profilePhone" className="font-bold text-slate-700">
                  WhatsApp
                </label>
                <input
                  id="profilePhone"
                  name="profilePhone"
                  type="tel"
                  value={profileDraftPhone}
                  onChange={(e) => setProfileDraftPhone(e.target.value)}
                  placeholder="Ej: 71234567"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#004D2E] focus:bg-white focus:outline-none"
                />
              </div>

              <p className="text-[10px] text-slate-500 leading-snug">
                Estos datos se guardan solo en este dispositivo y se completan automáticamente en
                tu próximo pedido.
              </p>

              <button
                type="submit"
                className="w-full bg-[#004D2E] hover:bg-[#004D2E] text-white font-black text-xs py-3 rounded-2xl shadow-md"
              >
                Guardar datos
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 9. MODAL DE CAMBIO RÁPIDO DE DIRECCIÓN CON MAPA INTERACTIVO */}
      {/* ============================================================== */}
      {isAddressModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-black text-sm text-slate-900">Elige tu ubicación en el mapa</h3>
              <button
                onClick={() => setIsAddressModalOpen(false)}
                className="text-slate-400 font-bold"
              >
                ✕
              </button>
            </div>

            <IvirgarzamaInteractiveMap
              mode="single"
              heightClass="h-56 sm:h-64"
              zones={mapZones}
              selectedPoint={deliveryCoord || IVIRGARZAMA_CENTER}
              onSelectPoint={(coord) => {
                setDeliveryCoord(coord);
                if (coord.label) setDeliveryAddress(coord.label);
              }}
            />

            <div className="space-y-2">
              <p className="text-[11px] font-bold text-slate-500">O toca un punto frecuente de Ivirgarzama:</p>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {ivirgarzamaPOIs.map((poi) => (
                  <button
                    key={poi}
                    type="button"
                    onClick={() => {
                      setDeliveryAddress(poi);
                      const finalCoord = deliveryCoord || IVIRGARZAMA_CENTER;
                      if (!deliveryCoord) setDeliveryCoord(finalCoord);
                      setHasConfirmedLocation(true);
                      setLocationPopoverDismissed(true);
                      try {
                        const prev = JSON.parse(
                          window.localStorage.getItem(CUSTOMER_STORAGE_KEY) || "{}"
                        );
                        window.localStorage.setItem(
                          CUSTOMER_STORAGE_KEY,
                          JSON.stringify({
                            ...prev,
                            address: poi,
                            confirmedLocation: true,
                            coord: finalCoord,
                          })
                        );
                      } catch {}
                      setIsAddressModalOpen(false);
                    }}
                    className="px-2.5 py-1.5 rounded-full text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-emerald-50 hover:text-[#004D2E] flex items-center gap-1 border border-slate-200 transition-colors"
                  >
                    <MapPin className="w-3 h-3 text-[#004D2E] shrink-0" />
                    <span>{poi}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const finalAddress =
                  deliveryAddress.trim() || "Plaza Principal de Ivirgarzama";
                const finalCoord = deliveryCoord || IVIRGARZAMA_CENTER;
                if (!deliveryAddress.trim()) setDeliveryAddress(finalAddress);
                if (!deliveryCoord) setDeliveryCoord(finalCoord);
                setHasConfirmedLocation(true);
                setLocationPopoverDismissed(true);
                try {
                  const prev = JSON.parse(window.localStorage.getItem(CUSTOMER_STORAGE_KEY) || "{}");
                  window.localStorage.setItem(
                    CUSTOMER_STORAGE_KEY,
                    JSON.stringify({
                      ...prev,
                      address: finalAddress,
                      confirmedLocation: true,
                      coord: finalCoord,
                    })
                  );
                } catch {}
                setIsAddressModalOpen(false);
              }}
              className="w-full rounded-2xl bg-[#54801A] py-3.5 text-xs font-black text-white shadow-md hover:bg-[#466B15]"
            >
              Confirmar ubicación · Envío {formatBs(deliveryFee)}
            </button>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 10. MODAL DE DATOS DEL CLIENTE (NOMBRE Y WHATSAPP) */}
      {/* ============================================================== */}
      {isAuthModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/65 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-[2rem] bg-[#F6F2E7] p-6 shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between pb-3">
              <div className="flex items-center gap-2.5">
                <TropiGOLogo size={40} />
                <div>
                  <p className="text-lg leading-none">
                    <TropiGOWordmark dark />
                  </p>
                  <p className="text-[10px] font-semibold text-[#52434E]">
                    Tu delivery tropical, rápido y fresco
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAuthModalOpen(false)}
                className="rounded-full bg-white p-2 text-xs font-bold text-[#52434E] shadow-xs"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const finalName = authDraftName.trim() || "Cliente TropiGO";
                const finalPhone = authDraftPhone.trim();
                setCustomerName(finalName);
                setRidePassengerName(finalName);
                setCustomerPhone(finalPhone);
                setRidePassengerPhone(finalPhone);
                try {
                  const prev = JSON.parse(
                    window.localStorage.getItem(CUSTOMER_STORAGE_KEY) || "{}"
                  );
                  window.localStorage.setItem(
                    CUSTOMER_STORAGE_KEY,
                    JSON.stringify({
                      ...prev,
                      name: finalName,
                      phone: finalPhone || prev.phone,
                    })
                  );
                } catch {}
                setIsAuthModalOpen(false);
              }}
              className="mt-2 space-y-3 text-xs"
            >
              <h3 className="text-base font-black text-[#280119]">
                Tus datos para pedir
              </h3>
              <p className="text-[11px] leading-relaxed text-[#52434E]">
                Te avisamos por WhatsApp cuando tu pedido esté en camino.
              </p>

              <div className="space-y-1">
                <label className="font-bold text-[#280119]">Tu nombre</label>
                <input
                  type="text"
                  required
                  value={authDraftName}
                  onChange={(e) => setAuthDraftName(e.target.value)}
                  placeholder="Ej: Carlos Mendoza"
                  className="w-full rounded-xl border border-[#E6D9C8] bg-white px-3 py-3 text-sm text-[#280119] outline-none focus:border-[#54801A]"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-[#280119]">
                  Tu WhatsApp
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  required
                  value={authDraftPhone}
                  onChange={(e) => setAuthDraftPhone(e.target.value)}
                  placeholder="Ej: 71234567"
                  className="w-full rounded-xl border border-[#E6D9C8] bg-white px-3 py-3 text-sm text-[#280119] outline-none focus:border-[#54801A]"
                />
              </div>

              <button
                type="submit"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#54801A] px-4 py-3 text-sm font-black text-white shadow-md hover:bg-[#466B15]"
              >
                <MessageCircle className="h-4 w-4" />
                Guardar y continuar
              </button>
              <button
                type="button"
                onClick={() => setIsAuthModalOpen(false)}
                className="w-full py-2 text-center text-[11px] font-bold text-[#786673] hover:text-[#280119]"
              >
                Ahora no
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 8. BARRA DE NAVEGACIÓN INFERIOR PREMIUM */}
      {/* ============================================================== */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#E6D9C8] bg-[#FFFDF9]/95 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 shadow-[0_-10px_34px_-20px_rgba(30,22,32,0.35)] backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-md items-center justify-around">
          {[
            { id: "inicio" as PortalTab, label: "Inicio", icon: Home },
            { id: "buscar" as PortalTab, label: "Buscar", icon: Search },
            { id: "viajes" as PortalTab, label: "Viajes", icon: Car },
            { id: "carrito" as PortalTab, label: "Carrito", icon: ShoppingCart },
            { id: "perfil" as PortalTab, label: "Perfil", icon: User },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => goTab(tab.id)}
                className="relative flex flex-col items-center gap-0.5 px-3 py-1"
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-2xl transition-all ${
                    isActive
                      ? "bg-[#402B42] text-[#F5C22B] shadow-md"
                      : "text-[#786673] hover:bg-[#F4ECF5]"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {tab.id === "carrito" && totalItemsCount > 0 && (
                    <span className="absolute right-1 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C84B09] px-1 text-[9px] font-black text-white">
                      {totalItemsCount}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[10px] ${
                    isActive ? "font-black text-[#402B42]" : "font-semibold text-[#786673]"
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
