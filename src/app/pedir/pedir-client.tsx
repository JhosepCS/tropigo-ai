"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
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
  FileText,
  LocateFixed,
  Route,
  Ticket,
  Phone,
  Heart,
  KeyRound,
  TrendingUp,
  PartyPopper,
  LogOut,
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
import {
  CustomerAuthGate,
  type AuthChannelsInfo,
  type AuthenticatedCustomerUser,
} from "@/components/pedir/customer-auth-gate";
import {
  EmptyPanel,
  MerchantRow,
  ProductCard,
  ProductRow,
  QtyStepper,
  SectionHeader,
  ServiceTile,
} from "@/components/pedir/ui";

// El selector de ubicación con mapa se carga solo al abrir el modal: el
// catálogo inicial pesa menos en redes lentas.
const CustomerLocationPicker = dynamic(
  () =>
    import("@/components/map/customer-location-picker").then(
      (mod) => mod.CustomerLocationPicker
    ),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50"
      >
        <span className="rounded-2xl border border-[#EDE4D7] bg-white px-4 py-3 text-[13px] font-semibold text-[#52434E]">
          Abriendo mapa…
        </span>
      </div>
    ),
  }
);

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
  status:
    | "ENVIADO"
    | "PROGRAMADO"
    | "RECIBIDO"
    | "EN_PREPARACION"
    | "LISTO_RECOJO"
    | "ASIGNADO"
    | "EN_CAMINO"
    | "ENTREGADO"
    | "CANCELADO";
  /** Pedido registrado directamente en la base por la app (sin WhatsApp). */
  direct?: boolean;
  trackingUrl?: string;
  orderNumber?: string;
  /** ID interno del pedido para consultar el estado en vivo. */
  orderId?: string;
  scheduledFor?: string | null;
  deliveryPin?: string | null;
  shareUrl?: string | null;
  recipientUrl?: string | null;
  isGift?: boolean;
  recipientName?: string | null;
  recipientPhone?: string | null;
  tipAmount?: number;
  merchantName?: string | null;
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
  scheduledFor?: string | null;
  tipAmount?: number;
  isGift?: boolean;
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
      : status === "PROGRAMADO"
      ? "Programado"
      : status === "FINALIZADO"
      ? "Finalizado"
      : status)
  );
}

function orderFlowIndex(status: string): number {
  return ORDER_FLOW.findIndex((step) => step.key === status);
}

function formatBoliviaDateTimeLabel(value?: string | null): string {
  if (!value) return "";
  try {
    return new Intl.DateTimeFormat("es-BO", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "America/La_Paz",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

/**
 * Valor para <input type="datetime-local"> en hora de Bolivia (UTC-4 todo el
 * año): el servidor interpreta la hora sin zona como America/La_Paz.
 */
function boliviaLocalInputValue(date: Date): string {
  const shifted = new Date(date.getTime() - 4 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 16);
}

/** Valida una hora local de Bolivia con el mismo margen que el servidor. */
function validateBoliviaSchedule(value: string): string | null {
  if (!value) return "Elige la fecha y la hora.";
  const parsed = new Date(`${value}:00-04:00`);
  if (Number.isNaN(parsed.getTime())) return "La fecha programada no es válida.";
  const now = Date.now();
  if (parsed.getTime() < now + 20 * 60_000) {
    return "Programa con al menos 20 minutos de anticipación.";
  }
  if (parsed.getTime() > now + 14 * 24 * 60 * 60_000) {
    return "Solo puedes programar hasta 14 días adelante.";
  }
  return null;
}

const CUSTOMER_STORAGE_KEY = "tropigo.customer";
const ORDERS_STORAGE_KEY = "tropigo.orders";
const MAX_SAVED_ORDERS = 20;

function formatBs(value: number): string {
  return `${value.toFixed(2)} Bs.`;
}

/** Tarifa de envío para un punto del mapa (misma fórmula que el checkout). */
function deliveryFeeForCoord(coord: { lat: number; lng: number }): number {
  const roadKm =
    Math.round(haversineKm(IVIRGARZAMA_CENTER, coord) * 1.25 * 100) / 100;
  const extraKm = Math.max(0, roadKm - 1.2);
  return Math.max(10, Math.round(10 + extraKm * 2.2));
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
      className={`rounded-[22%] bg-[#004D2E] flex items-center justify-center shadow-sm select-none shrink-0 overflow-hidden ${className}`}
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
      <span className={dark ? "text-[#2A1B2C]" : "text-white"}>Tropi</span>
      <span className={dark ? "text-[#004D2E]" : "text-[#F5C22B]"}>GO</span>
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
  initialAuthMode,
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
  initialAuthMode?: "LOGIN" | "REGISTER" | "VERIFY_ONLY";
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
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderSubmitError, setOrderSubmitError] = useState<string | null>(null);
  const orderAttemptRef = useRef<{ key: string; id: string } | null>(null);
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [ordersFilter, setOrdersFilter] = useState<"ENVIADOS" | "CANCELADOS">("ENVIADOS");
  const [selectedZoneId, setSelectedZoneId] = useState("");

  // Formulario Checkout & Sesión Verificada TropiGO
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [accountVerified, setAccountVerified] = useState(false);
  const [verifiedChannel, setVerifiedChannel] = useState<string | null>(null);
  const [showPreLoginScreen, setShowPreLoginScreen] = useState(Boolean(initialAuthMode));
  const [preLoginMode, setPreLoginMode] = useState<"LOGIN" | "REGISTER" | "VERIFY_ONLY">(
    initialAuthMode || "LOGIN"
  );
  const [authGateReason, setAuthGateReason] = useState<string | null>(null);
  const pendingAuthActionRef = useRef<(() => void) | null>(null);
  const [authResumeTick, setAuthResumeTick] = useState(0);
  const [rideSubmitError, setRideSubmitError] = useState<string | null>(null);
  const [authChannels, setAuthChannels] = useState<AuthChannelsInfo>({
    whatsappConnected: false,
    emailEnabled: true,
    googleEnabled: false,
    facebookEnabled: false,
  });

  const [hasConfirmedLocation, setHasConfirmedLocation] = useState(Boolean(initialAddress));
  const [locationPopoverDismissed, setLocationPopoverDismissed] = useState(false);

  const [deliveryAddress, setDeliveryAddress] = useState(initialAddress);
  const [referencePoint, setReferencePoint] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"EFECTIVO" | "QR_BANCO">("EFECTIVO");

  // Checkout ampliado: programación, regalo, PIN de entrega y propina.
  const [scheduleMode, setScheduleMode] = useState<"NOW" | "SCHEDULE">("NOW");
  const [scheduledAt, setScheduledAt] = useState("");
  const [isGiftOrder, setIsGiftOrder] = useState(false);
  const [giftRecipientName, setGiftRecipientName] = useState("");
  const [giftRecipientPhone, setGiftRecipientPhone] = useState("");
  const [giftMessage, setGiftMessage] = useState("");
  const [requireDeliveryPin, setRequireDeliveryPin] = useState(true);
  const [tipAmount, setTipAmount] = useState(0);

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
  const [isDeleteAccountOpen, setIsDeleteAccountOpen] = useState(false);
  const [deleteAccountConfirm, setDeleteAccountConfirm] = useState("");
  const [deleteAccountError, setDeleteAccountError] = useState("");
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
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

  const rideVehicleOptions: Array<{
    id: typeof rideVehicle;
    ctaName: string;
    name: string;
    detail: string;
    image: string;
    price: number;
  }> = [
    {
      id: "MOTO",
      ctaName: "TropiMoto",
      name: "TropiMoto",
      detail: "Llega en 2 min · 1 pasajero",
      image: "/images/categories/viajes.jpg",
      price: Math.max(10, rideRouteCalc.motoFare),
    },
    {
      id: "TORITO",
      ctaName: "TropiTorito",
      name: "TropiTorito",
      detail: "Llega en 4 min · Hasta 3 personas",
      image: "/images/vehicles/torito.svg",
      price: Math.max(
        12,
        Math.round(rideRouteCalc.motoFare + Math.max(2, toritoFare - motoFare))
      ),
    },
    {
      id: "AUTO_TAXI",
      ctaName: "TropiAuto",
      name: "TropiAuto / Taxi",
      detail: "Comodidad · Hasta 4 personas",
      image: "/images/vehicles/auto.svg",
      price: Math.max(15, rideRouteCalc.motoFare + 5),
    },
    {
      id: "CARGA_LIVIANA",
      ctaName: "Carga",
      name: "Carga y mudanza",
      detail: "Camioneta · 300–1000 kg",
      image: "/images/vehicles/carga.svg",
      price: Math.max(30, rideRouteCalc.motoFare + 20),
    },
    {
      id: "GRUA_PLANCHA",
      ctaName: "Grúa",
      name: "Grúa y auxilio vial",
      detail: "Plancha o pluma · En ruta o pueblo",
      image: "/images/categories/grua.svg",
      price: Math.max(80, rideRouteCalc.motoFare + 70),
    },
  ];

  const selectedRideVehicle =
    rideVehicleOptions.find((vehicle) => vehicle.id === rideVehicle) ??
    rideVehicleOptions[0];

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
  const [createdRidePin, setCreatedRidePin] = useState<string | null>(null);
  const [createdRideShareUrl, setCreatedRideShareUrl] = useState<string | null>(null);
  const [createdRideScheduledLabel, setCreatedRideScheduledLabel] = useState<string | null>(
    null
  );
  const [rideScheduleMode, setRideScheduleMode] = useState<"NOW" | "SCHEDULE">("NOW");
  const [rideScheduledAt, setRideScheduledAt] = useState("");
  const [rideTipAmount, setRideTipAmount] = useState(0);
  const [rideStop1, setRideStop1] = useState("");
  const [rideStop2, setRideStop2] = useState("");
  const createdRideId = useMemo(
    () => extractOrderId(createdRideUrl ?? undefined),
    [createdRideUrl]
  );

  // Límites para los selectores de fecha/hora (hora de Bolivia).
  const scheduleBounds = useMemo(() => {
    const now = Date.now();
    return {
      min: boliviaLocalInputValue(new Date(now + 20 * 60_000)),
      max: boliviaLocalInputValue(new Date(now + 14 * 24 * 60 * 60_000)),
    };
  }, []);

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
      const res = await fetch(`/api/public/account/profile`, {
        cache: "no-store",
      });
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

  const applyAuthenticatedUser = (user: AuthenticatedCustomerUser) => {
    setIsAuthenticated(true);
    setAccountVerified(Boolean(user.verified));
    setVerifiedChannel(user.verifiedChannel || null);
    setPhoneVerified(Boolean(user.phoneVerified));

    const resolvedName = user.name?.trim() || "";
    const resolvedPhone = user.phone?.trim() || "";
    const resolvedEmail = user.email?.trim() || "";

    if (resolvedName) {
      setCustomerName(resolvedName);
      setRidePassengerName((current) => current || resolvedName);
    }
    if (resolvedPhone) {
      setCustomerPhone(resolvedPhone);
      setRidePassengerPhone((current) => current || resolvedPhone);
    }
    if (resolvedEmail) setCustomerEmail(resolvedEmail);

    const savedAddress = user.customer?.defaultAddress?.trim();
    const savedRef = user.customer?.referencePoint?.trim();
    const savedLat = user.customer?.savedLatitude;
    const savedLng = user.customer?.savedLongitude;

    if (savedAddress) {
      setDeliveryAddress((current) => current || savedAddress);
      setHasConfirmedLocation(true);
    }
    if (savedRef) {
      setReferencePoint((current) => current || savedRef);
    }
    if (typeof savedLat === "number" && typeof savedLng === "number") {
      setDeliveryCoord((current) =>
        current || { lat: savedLat, lng: savedLng, label: savedAddress || undefined }
      );
      setHasConfirmedLocation(true);
    }

    try {
      const prev = JSON.parse(window.localStorage.getItem(CUSTOMER_STORAGE_KEY) || "{}");
      window.localStorage.setItem(
        CUSTOMER_STORAGE_KEY,
        JSON.stringify({
          ...prev,
          name: resolvedName || prev.name,
          phone: resolvedPhone || prev.phone,
          email: resolvedEmail || prev.email,
          address: savedAddress || prev.address,
          reference: savedRef || prev.reference,
        })
      );
    } catch {}

    setShowPreLoginScreen(false);
    setAuthGateReason(null);
    if (pendingAuthActionRef.current) {
      setAuthResumeTick((tick) => tick + 1);
    }
  };

  // Reanuda la acción que el cliente intentó hacer como invitado (agregar,
  // confirmar, viaje, envío) justo después de iniciar sesión o registrarse.
  useEffect(() => {
    if (authResumeTick === 0) return;
    const action = pendingAuthActionRef.current;
    pendingAuthActionRef.current = null;
    if (action) action();
  }, [authResumeTick]);

  const handleCloseAuthGate = () => {
    pendingAuthActionRef.current = null;
    setAuthGateReason(null);
    setShowPreLoginScreen(false);
  };

  const requireAuthAction = (action: () => void, reason?: string) => {
    if (isAuthenticated) {
      action();
      return;
    }
    pendingAuthActionRef.current = action;
    setAuthGateReason(
      reason || "Inicia sesión o crea tu cuenta para continuar con tu pedido."
    );
    setPreLoginMode("LOGIN");
    setShowPreLoginScreen(true);
  };

  const openLoginGate = (
    mode: "LOGIN" | "REGISTER" | "VERIFY_ONLY" = "LOGIN",
    reason?: string
  ) => {
    pendingAuthActionRef.current = null;
    setAuthGateReason(
      reason ||
        (mode === "REGISTER"
          ? "Crea tu cuenta para pedir, viajar y acumular sellos."
          : "Inicia sesión para continuar.")
    );
    setPreLoginMode(mode);
    setShowPreLoginScreen(true);
  };

  const handleCustomerLogout = async () => {
    try {
      await fetch("/api/public/customer-auth/logout", { method: "POST" });
    } catch {}
    try {
      window.sessionStorage.removeItem("tropigo.guest_explored");
    } catch {}
    pendingAuthActionRef.current = null;
    setAuthGateReason(null);
    setIsAuthenticated(false);
    setAccountVerified(false);
    setVerifiedChannel(null);
    setPhoneVerified(false);
    setPreLoginMode("LOGIN");
    setShowPreLoginScreen(false);
    setActiveTab("inicio");
    setCart([]);
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteAccountConfirm.trim().toUpperCase() !== "ELIMINAR") {
      setDeleteAccountError("Escribe ELIMINAR para confirmar la baja de tu cuenta.");
      return;
    }
    setIsDeletingAccount(true);
    setDeleteAccountError("");
    try {
      const res = await fetch("/api/public/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: deleteAccountConfirm }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteAccountError(
          data?.error || "No se pudo eliminar la cuenta. Inténtalo nuevamente."
        );
        return;
      }
      try {
        window.localStorage.removeItem(CUSTOMER_STORAGE_KEY);
        window.localStorage.removeItem(ORDERS_STORAGE_KEY);
        window.sessionStorage.removeItem("tropigo.guest_explored");
      } catch {}
      setIsAuthenticated(false);
      setAccountVerified(false);
      setVerifiedChannel(null);
      setPhoneVerified(false);
      setCustomerName("");
      setCustomerPhone("");
      setCustomerEmail("");
      setDeliveryAddress("");
      setReferencePoint("");
      setLoyaltyCode("");
      setSavedOrders([]);
      setIsDeleteAccountOpen(false);
      setDeleteAccountConfirm("");
      setDeleteAccountError("");
      pendingAuthActionRef.current = null;
      setAuthGateReason(null);
      setPreLoginMode("LOGIN");
      setShowPreLoginScreen(false);
      setActiveTab("inicio");
    } catch {
      setDeleteAccountError("No hay conexión. Revisa tu internet e inténtalo de nuevo.");
    } finally {
      setIsDeletingAccount(false);
    }
  };

  // Hidratar sesión verificada del servidor + datos locales al abrir /pedir o la APK
  useEffect(() => {
    let cancelled = false;

    const bootstrapSession = async () => {
      try {
        const rawCustomer = window.localStorage.getItem(CUSTOMER_STORAGE_KEY);
        if (rawCustomer) {
          const saved = JSON.parse(rawCustomer) as {
            name?: string;
            phone?: string;
            email?: string;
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
          }
          if (saved.email) setCustomerEmail(saved.email);
          if (saved.address) setDeliveryAddress(saved.address);
          if (saved.reference) setReferencePoint(saved.reference);
          if (saved.coord) setDeliveryCoord(saved.coord);
          if (saved.confirmedLocation) setHasConfirmedLocation(true);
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

      // Si regresa desde enlace de verificación por correo u OAuth (#access_token=...)
      try {
        const hash = window.location.hash || "";
        if (hash.includes("access_token=")) {
          const params = new URLSearchParams(hash.replace(/^#/, ""));
          const accessToken = params.get("access_token");
          if (accessToken) {
            let pending: { name?: string; phone?: string; password?: string } = {};
            try {
              const rawPending = window.sessionStorage.getItem("tropigo.pending_auth");
              if (rawPending) pending = JSON.parse(rawPending);
              window.sessionStorage.removeItem("tropigo.pending_auth");
            } catch {}

            const verifyRes = await fetch("/api/public/customer-auth/supabase-verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                accessToken,
                name: pending.name,
                phone: pending.phone,
                password: pending.password,
              }),
            });

            window.history.replaceState(
              null,
              "",
              window.location.pathname + window.location.search
            );

            if (!cancelled && verifyRes.ok) {
              const verifyData = await verifyRes.json().catch(() => null);
              if (verifyData?.user) {
                applyAuthenticatedUser(verifyData.user as AuthenticatedCustomerUser);
                setAuthChecked(true);
                return;
              }
            }
          }
        }
      } catch {
        // Continuamos comprobando la cookie de sesión normal.
      }

      try {
        const res = await fetch("/api/public/customer-auth/me", {
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);
        if (!cancelled && data) {
          if (data.channels) {
            setAuthChannels(data.channels as AuthChannelsInfo);
          }
          if (data.authenticated && data.user) {
            const authUser = data.user as AuthenticatedCustomerUser;
            applyAuthenticatedUser(authUser);
            if (authUser.phone) {
              void loadAccountProfile(authUser.phone);
            }
          } else {
            setIsAuthenticated(false);
            // El catálogo siempre es navegable como invitado; el login se pide
            // recién al agregar, confirmar un pedido, pedir un viaje o envío.
            // Si se llegó desde /login con ?auth=register|login, abrir el gate.
            if (initialAuthMode) {
              setPreLoginMode(initialAuthMode);
              setAuthGateReason(
                initialAuthMode === "REGISTER"
                  ? "Crea tu cuenta para pedir, viajar y acumular sellos."
                  : "Inicia sesión para continuar."
              );
              setShowPreLoginScreen(true);
            } else {
              setShowPreLoginScreen(false);
              setPreLoginMode("LOGIN");
            }
          }
        }
      } catch {
        // Si falla la red al arrancar, mantenemos pantalla de login disponible.
      } finally {
        if (!cancelled) setAuthChecked(true);
      }
    };

    void bootstrapSession();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const addFromModalNow = () => {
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
  };

  const handleAddFromModal = () => {
    if (isAuthenticated) {
      addFromModalNow();
      return;
    }
    requireAuthAction(
      addFromModalNow,
      "Inicia sesión o crea tu cuenta para agregar productos a tu pedido."
    );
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

  const handleQuickAdd = (product: Product, merchantName: string) => {
    if (isAuthenticated) {
      addToCartQuick(product, merchantName);
      return;
    }
    requireAuthAction(
      () => addToCartQuick(product, merchantName),
      "Inicia sesión o crea tu cuenta para agregar productos a tu carrito."
    );
  };

  // Repetir un pedido anterior: vuelve a llenar el carrito con los mismos ítems
  const repeatOrderNow = (order: SavedOrder) => {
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
    goTab("carrito");
  };

  const handleRepeatOrder = (order: SavedOrder) => {
    if (isAuthenticated) {
      repeatOrderNow(order);
      return;
    }
    requireAuthAction(
      () => repeatOrderNow(order),
      "Inicia sesión para repetir este pedido en tu cuenta."
    );
  };

  const subtotal = cart.reduce((acc, item) => acc + item.product.price * item.quantity, 0);
  const selectedZone = zones.find((zone) => zone.id === selectedZoneId) ?? null;
  const deliveryFee = useMemo(() => {
    if (deliveryCoord) return deliveryFeeForCoord(deliveryCoord);
    return Math.max(10, selectedZone ? selectedZone.baseDeliveryCost : defaultDeliveryFee);
  }, [deliveryCoord, selectedZone, defaultDeliveryFee]);
  const grandTotal = subtotal + deliveryFee;
  const totalItemsCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  // Registrar el pedido: primero en la app (directo a la base y a cocina).
  // Si la red o el servidor fallan, cae al flujo de WhatsApp como respaldo.
  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingOrder) return;
    if (!isAuthenticated) {
      openLoginGate("LOGIN", "Inicia sesión o crea tu cuenta para confirmar tu pedido.");
      return;
    }
    setOrderSubmitError(null);
    if (!customerName.trim() || !customerPhone.trim() || !deliveryAddress.trim()) {
      setOrderSubmitError("Por favor completa tu nombre, teléfono y dirección de entrega.");
      return;
    }
    if (zones.length > 0 && !selectedZoneId) {
      setOrderSubmitError("Selecciona tu zona de entrega para calcular el costo de envío.");
      return;
    }
    if (cart.length === 0) {
      setOrderSubmitError("Tu carrito está vacío.");
      return;
    }
    if (scheduleMode === "SCHEDULE") {
      const scheduleError = validateBoliviaSchedule(scheduledAt);
      if (scheduleError) {
        setOrderSubmitError(scheduleError);
        return;
      }
    }
    if (isGiftOrder) {
      if (giftRecipientName.trim().length < 2) {
        setOrderSubmitError("Escribe el nombre de la persona que recibe el regalo.");
        return;
      }
      const recipientDigits = giftRecipientPhone.replace(/\D/g, "");
      const recipientNational = recipientDigits.startsWith("591")
        ? recipientDigits.slice(3)
        : recipientDigits;
      if (!/^\d{7,8}$/.test(recipientNational)) {
        setOrderSubmitError(
          "El WhatsApp de quien recibe el regalo no es válido (ej: 71234567)."
        );
        return;
      }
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
        scheduledFor: scheduleMode === "SCHEDULE" ? scheduledAt : "",
        gift: isGiftOrder
          ? `${giftRecipientName.trim().toLowerCase()}|${giftRecipientPhone.replace(/\D/g, "")}|${giftMessage.trim().toLowerCase()}`
          : "",
        pin: requireDeliveryPin ? "1" : "0",
        tip: tipAmount,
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
          scheduledFor: scheduleMode === "SCHEDULE" ? scheduledAt : undefined,
          isGift: isGiftOrder,
          recipientName: isGiftOrder ? giftRecipientName.trim() : undefined,
          recipientPhone: isGiftOrder ? giftRecipientPhone.trim() : undefined,
          giftMessage: isGiftOrder ? giftMessage.trim() || undefined : undefined,
          requireDeliveryPin,
          tipAmount,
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
          if (res.status === 401 || code === "UNAUTHORIZED") {
            openLoginGate(
              "LOGIN",
              "Tu sesión venció. Ingresa de nuevo para confirmar tu pedido."
            );
            return;
          }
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
          status: apiOrder.status === "PROGRAMADO" ? "PROGRAMADO" : "RECIBIDO",
          direct: true,
          trackingUrl: apiOrder.trackingUrl,
          scheduledFor: apiOrder.scheduledFor ?? null,
          deliveryPin: apiOrder.deliveryPin ?? null,
          shareUrl: apiOrder.shareUrl ?? null,
          recipientUrl: apiOrder.recipientUrl ?? null,
          isGift: Boolean(apiOrder.isGift),
          recipientName: apiOrder.recipientName ?? null,
          recipientPhone: apiOrder.recipientPhone ?? null,
          tipAmount: typeof apiOrder.tipAmount === "number" ? apiOrder.tipAmount : 0,
          merchantName: apiOrder.merchantName ?? null,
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
        setIsCheckoutOpen(false);
        setCart([]);
        setScheduleMode("NOW");
        setScheduledAt("");
        setIsGiftOrder(false);
        setGiftRecipientName("");
        setGiftRecipientPhone("");
        setGiftMessage("");
        setRequireDeliveryPin(true);
        setTipAmount(0);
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
      }\n` +
      (scheduleMode === "SCHEDULE" && scheduledAt
        ? `🗓️ *Programado para:* ${scheduledAt.replace("T", " ")} (hora Bolivia)\n`
        : "") +
      (isGiftOrder
        ? `🎁 *Regalo para:* ${giftRecipientName.trim()} (${giftRecipientPhone.trim()})\n` +
          (giftMessage.trim() ? `💌 *Mensaje:* ${giftMessage.trim()}\n` : "")
        : "") +
      `\n📋 *DETALLE DEL PEDIDO:*\n${itemsDetail}\n\n` +
      `💰 *Subtotal productos:* ${formatBs(subtotal)}\n` +
      `🛵 *Envío estimado:* ${formatBs(deliveryFee)}\n` +
      `🧮 *Total estimado:* *${formatBs(grandTotal)}*\n` +
      (tipAmount > 0
        ? `🙌 *Propina voluntaria:* ${formatBs(tipAmount)} (se paga aparte en efectivo al repartidor)\n`
        : "") +
      `\n¡Hola TropiBot! Confirma mi pedido, valida el envío y asígname un repartidor.`;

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
    setIsCheckoutOpen(false);
    setCart([]);
    setScheduleMode("NOW");
    setScheduledAt("");
    setIsGiftOrder(false);
    setGiftRecipientName("");
    setGiftRecipientPhone("");
    setGiftMessage("");
    setRequireDeliveryPin(true);
    setTipAmount(0);

    if (!opened) {
      // Algunos navegadores bloquean window.open. El modal muestra el enlace directo.
      console.warn("El navegador bloqueó la apertura automática de WhatsApp.");
    }
  };

  // Solicitar carrera de mototaxi (requiere sesión de cliente, igual que pedir).
  const handleRequestRide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      openLoginGate("LOGIN", "Inicia sesión o crea tu cuenta para solicitar tu viaje.");
      return;
    }
    setRideSubmitError(null);
    if (!hasConfirmedLocation && !rideDestCoord) {
      setIsAddressModalOpen(true);
      return;
    }
    if (!ridePassengerName || !ridePassengerPhone || !rideOrigin || !rideDestination) {
      setRideSubmitError("Completa tu nombre, WhatsApp, origen y destino para solicitar el viaje.");
      return;
    }
    if (rideScheduleMode === "SCHEDULE") {
      const rideScheduleError = validateBoliviaSchedule(rideScheduledAt);
      if (rideScheduleError) {
        setRideSubmitError(rideScheduleError);
        return;
      }
    }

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
          scheduledFor: rideScheduleMode === "SCHEDULE" ? rideScheduledAt : undefined,
          tipAmount: rideTipAmount,
          stops: [rideStop1, rideStop2]
            .map((address) => address.trim())
            .filter((address) => address.length >= 3)
            .map((address) => ({ address })),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setCreatedRideCode(data.tripNumber);
        setCreatedRideUrl(data.urlSeguimiento ?? null);
        setCreatedRideFare(typeof data.fareAmount === "number" ? data.fareAmount : null);
        setCreatedRideTracking(null);
        setCreatedRidePin(typeof data.boardingPin === "string" ? data.boardingPin : null);
        setCreatedRideShareUrl(typeof data.shareUrl === "string" ? data.shareUrl : null);
        setCreatedRideScheduledLabel(
          typeof data.scheduledLabel === "string" ? data.scheduledLabel : null
        );
        setCustomerName((current) => current || ridePassengerName);
        setCustomerPhone((current) => current || ridePassengerPhone);
        try {
          const prev = JSON.parse(
            window.localStorage.getItem(CUSTOMER_STORAGE_KEY) || "{}"
          );
          window.localStorage.setItem(
            CUSTOMER_STORAGE_KEY,
            JSON.stringify({
              ...prev,
              name: prev.name || ridePassengerName,
              phone: prev.phone || ridePassengerPhone,
            })
          );
        } catch {}
      } else {
        const data = await res.json().catch(() => null);
        if (res.status === 401 || data?.code === "UNAUTHORIZED") {
          openLoginGate(
            "LOGIN",
            "Tu sesión venció. Ingresa de nuevo para solicitar tu viaje."
          );
          return;
        }
        setRideSubmitError(data?.error || "Error al solicitar conductor.");
      }
    } catch (err) {
      console.error(err);
      setRideSubmitError("Error de conexión al pedir mototaxi.");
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

    // Guarda el perfil también en el servidor solo si hay sesión autenticada;
    // los invitados conservan sus datos únicamente en este dispositivo.
    if (isAuthenticated) {
      void fetch("/api/public/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
    }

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

  if (!authChecked) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#402B42] px-6 text-white">
        <TropiGOLogo size={60} />
        <p className="text-2xl">
          <TropiGOWordmark />
        </p>
        <p className="text-xs font-semibold text-white/75">
          Cargando tu experiencia TropiGO...
        </p>
      </div>
    );
  }

  if (showPreLoginScreen) {
    return (
      <CustomerAuthGate
        initialMode={preLoginMode}
        initialName={customerName}
        initialPhone={customerPhone}
        initialEmail={customerEmail}
        channels={authChannels}
        notice={authGateReason}
        onAuthenticated={applyAuthenticatedUser}
        onContinueGuest={
          isAuthenticated
            ? undefined
            : () => {
                pendingAuthActionRef.current = null;
                setAuthGateReason(null);
                setShowPreLoginScreen(false);
                setPreLoginMode("LOGIN");
              }
        }
        canClose
        onClose={handleCloseAuthGate}
      />
    );
  }

  const shipExpressWaUrl = `https://wa.me/59157770679?text=${encodeURIComponent(
    `📦 *NUEVO ENVÍO EXPRESS TROPIGO*\n\n📐 Tipo: ${shipSize}\n📍 Recoger en: ${shipOrigin}${
      shipOriginCoord
        ? ` (https://maps.google.com/?q=${shipOriginCoord.lat},${shipOriginCoord.lng})`
        : ""
    }\n🎯 Entregar en: ${shipDestination || "A confirmar"}${
      shipDestCoord
        ? ` (https://maps.google.com/?q=${shipDestCoord.lat},${shipDestCoord.lng})`
        : ""
    }\n💰 Tarifa estimada: Bs. ${shipEstimatedFare}\n👤 Destinatario: ${
      shipRecipient || "A confirmar"
    }\n📱 WhatsApp: ${shipRecipientPhone || "A confirmar"}\n\n¡Hola TropiBot! Confirma el envío y asígname un repartidor.`
  )}`;

  const deliveryHeaderTabs: PortalTab[] = [
    "inicio",
    "buscar",
    "menu",
    "delivery",
    "mercados",
    "promos",
  ];
  const showDeliveryHeader = deliveryHeaderTabs.includes(activeTab);

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#FAF7F2] pb-28 font-sans text-[#2A1B2C] lg:pb-12">
      {/* ============================================================== */}
      {/* 1. HEADER OFICIAL TROPIGO (PALETA MORADO / AGUACATE / MANGO) */}
      {/* ============================================================== */}
      <header className="sticky top-0 z-30 border-b border-[#EDE4D7] bg-[#FAF7F2]/95 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-md sm:px-6">
        <div className="mx-auto max-w-6xl space-y-3">
          {/* Navegación de escritorio */}
          <div className="hidden flex-wrap items-center justify-between gap-3 lg:flex">
            <button onClick={() => goTab("inicio")} className="flex items-center gap-2.5">
              <TropiGOLogo size={38} />
              <div className="text-left">
                <p className="text-xl leading-none">
                  <TropiGOWordmark dark />
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-[#7A6A75]">
                  Delivery, mercado y viajes en Ivirgarzama
                </p>
              </div>
            </button>

            <nav className="flex items-center gap-1">
              {[
                { id: "inicio" as PortalTab, label: "Inicio" },
                { id: "buscar" as PortalTab, label: "Buscar" },
                { id: "viajes" as PortalTab, label: "Viajes" },
                { id: "envios" as PortalTab, label: "Envíos" },
                { id: "premios" as PortalTab, label: "Premios" },
                { id: "pedidos" as PortalTab, label: "Pedidos" },
              ].map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => goTab(item.id)}
                    className={`rounded-lg px-3 py-2 text-[13px] font-bold transition-colors ${
                      isActive
                        ? "bg-[#F2E9F3] text-[#402B42]"
                        : "text-[#7A6A75] hover:bg-[#F2E9F3]/70 hover:text-[#402B42]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {showDeliveryHeader && (
                <button
                  onClick={() => setIsAddressModalOpen(true)}
                  className="flex max-w-[190px] items-center gap-1.5 rounded-xl border border-[#EDE4D7] bg-white px-3 py-2 text-xs font-semibold text-[#2A1B2C]"
                >
                  <MapPin className="h-4 w-4 shrink-0 text-[#004D2E]" />
                  <span className="truncate">{deliveryAddress.trim() || "Elegir ubicación"}</span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#7A6A75]" />
                </button>
              )}
              <button
                onClick={() => goTab("carrito")}
                className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#EDE4D7] bg-white text-[#402B42]"
                title="Ver carrito"
                aria-label="Ver carrito"
              >
                <ShoppingCart className="h-5 w-5" />
                {totalItemsCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C84B09] px-1 text-[10px] font-black text-white">
                    {totalItemsCount}
                  </span>
                )}
              </button>
              <Link
                href="/cuenta"
                className="flex h-10 items-center gap-1.5 rounded-xl border border-[#EDE4D7] bg-white px-2.5 text-[11.5px] font-bold text-[#402B42] transition-colors hover:bg-[#FAF7F2]"
                title="Mi cuenta: datos, contraseña y sesiones"
              >
                <User className="h-4 w-4 text-[#004D2E]" />
                Mi cuenta
              </Link>
              {isAuthenticated ? (
                <span className="flex h-10 items-center gap-1.5 rounded-xl border border-[#CBE3D4] bg-[#EAF3EC] px-2.5 text-[11.5px] font-bold text-[#004D2E]">
                  <ShieldCheck className="h-4 w-4" />
                  Sesión activa
                </span>
              ) : (
                <>
                  <Link
                    href="/login?from=/pedir"
                    className="flex h-10 items-center rounded-xl bg-[#402B42] px-3 text-[11.5px] font-bold text-white transition-colors hover:bg-[#2A1B2C]"
                  >
                    Iniciar sesión
                  </Link>
                  <Link
                    href="/forgot-password"
                    className="flex h-10 items-center rounded-xl border border-[#EDE4D7] bg-white px-2.5 text-[11.5px] font-bold text-[#402B42] transition-colors hover:bg-[#FAF7F2]"
                  >
                    Recuperar
                  </Link>
                </>
              )}
              <button
                onClick={() => goTab("perfil")}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#402B42] text-white"
                title="Mi perfil"
                aria-label="Mi perfil"
              >
                <User className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Fila superior móvil / APK */}
          <div className="flex items-center justify-between gap-2 lg:hidden">
            <button onClick={() => goTab("inicio")} className="shrink-0" aria-label="Inicio TropiGO">
              <TropiGOLogo size={36} />
            </button>
            {showDeliveryHeader && (
              <button
                onClick={() => setIsAddressModalOpen(true)}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[#EDE4D7] bg-white px-2.5 py-1.5 text-left"
              >
                <MapPin className="h-4 w-4 shrink-0 text-[#004D2E]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-bold uppercase tracking-wide text-[#7A6A75]">
                    Entregar en
                  </span>
                  <span className="block truncate text-[12.5px] font-bold text-[#2A1B2C]">
                    {deliveryAddress.trim() || "Elige tu ubicación"}
                  </span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#7A6A75]" />
              </button>
            )}
            <Link
              href="/cuenta"
              aria-label="Mi cuenta: datos, contraseña y sesiones"
              title="Mi cuenta"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#EDE4D7] bg-white text-[#402B42]"
            >
              <User className="h-5 w-5" />
            </Link>
            <button
              onClick={() => goTab("carrito")}
              className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#EDE4D7] bg-white text-[#402B42]"
              title="Ver carrito"
              aria-label="Ver carrito"
            >
              <ShoppingCart className="h-5 w-5" />
              {totalItemsCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C84B09] px-1 text-[10px] font-black text-white">
                  {totalItemsCount}
                </span>
              )}
            </button>
          </div>

          {/* Enganche visible a cuenta / login / recuperación en móvil y APK */}
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-xl border border-[#EDE4D7] bg-white px-3 py-1.5 lg:hidden">
            <span className="text-[11px] font-bold text-[#52434E]">
              {isAuthenticated
                ? "Sesión activa · compra y viaja con tu cuenta"
                : "Explora como invitado · inicia sesión para pedir"}
            </span>
            <span className="flex flex-wrap items-center gap-x-2.5 text-[11px] font-bold">
              {!isAuthenticated && (
                <>
                  <Link
                    href="/login?from=/pedir"
                    className="inline-flex min-h-9 items-center text-[#402B42] underline decoration-[#402B42]/40 underline-offset-2"
                  >
                    Iniciar sesión
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      openLoginGate(
                        "REGISTER",
                        "Crea tu cuenta para pedir, viajar y acumular sellos."
                      )
                    }
                    className="inline-flex min-h-9 items-center text-[#004D2E] underline decoration-[#004D2E]/40 underline-offset-2"
                  >
                    Crear cuenta
                  </button>
                  <Link
                    href="/forgot-password"
                    className="inline-flex min-h-9 items-center text-[#C84B09] underline decoration-[#C84B09]/40 underline-offset-2"
                  >
                    Recuperar
                  </Link>
                </>
              )}
              <Link
                href="/cuenta"
                className="inline-flex min-h-9 items-center text-[#402B42] underline decoration-[#402B42]/40 underline-offset-2"
              >
                Mi cuenta
              </Link>
            </span>
          </div>

          {/* Buscador principal */}
          {showDeliveryHeader && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#7A6A75]" />
              <input
                id="searchAppInput"
                name="searchAppInput"
                type="search"
                placeholder="Buscar locales, platos o productos"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => {
                  if (activeTab === "inicio") goTab("buscar");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") goTab("buscar");
                }}
                className="h-12 w-full rounded-2xl border border-[#EDE4D7] bg-white pl-10 pr-4 text-[14px] font-medium text-[#2A1B2C] placeholder-[#9A8C95] outline-none focus:border-[#402B42]"
              />
            </div>
          )}

        </div>
      </header>

      {/* ============================================================== */}
      {/* CUADRO FLOTANTE "CONFIRMAR UBICACIÓN" ESTILO PEDIDOSYA */}
      {/* ============================================================== */}
      {activeTab === "inicio" &&
        !hasConfirmedLocation &&
        !locationPopoverDismissed &&
        !showPreLoginScreen && (
        <div className="relative z-30 mx-auto w-full max-w-2xl px-4 pt-3 lg:max-w-6xl lg:px-6">
          <div className="max-w-[320px] rounded-2xl border border-[#EDE4D7] bg-white p-4">
            <h4 className="flex items-center gap-2 text-[14px] font-bold leading-snug text-[#2A1B2C]">
              <MapPin className="h-4 w-4 shrink-0 text-[#004D2E]" />
              Confirma tu ubicación
            </h4>
            <p className="mt-1 text-[12.5px] leading-relaxed text-[#7A6A75]">
              Así mostramos locales cerca de ti y calculamos el envío exacto.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsAddressModalOpen(true)}
                className="min-h-10 rounded-xl bg-[#004D2E] px-4 text-[12.5px] font-bold text-white"
              >
                Elegir en mapa
              </button>
              <button
                type="button"
                onClick={() => setLocationPopoverDismissed(true)}
                className="min-h-10 rounded-xl px-3 text-[12.5px] font-semibold text-[#52434E]"
              >
                Después
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 2. CUERPO PRINCIPAL */}
      {/* ============================================================== */}
      <main className="relative z-20 mx-auto w-full max-w-2xl space-y-6 px-4 pt-4 lg:max-w-6xl lg:px-6">
        {/* ========================================================== */}
        {/* VISTA: BUSCAR (EXPLORAR) */}
        {/* ========================================================== */}
        {activeTab === "buscar" && (
          <div className="space-y-5">
            <div className="pt-1">
              <h1 className="font-display text-[24px] font-bold leading-tight text-[#2A1B2C]">
                Buscar
              </h1>
              <p className="mt-0.5 text-[13px] text-[#7A6A75]">
                {searchQuery.trim()
                  ? `${filteredMerchants.length} resultados para “${searchQuery.trim()}”`
                  : `${merchants.length} locales abiertos en Ivirgarzama`}
              </p>
            </div>

            <div className="scrollbar-none -mx-4 flex items-center gap-2 overflow-x-auto px-4">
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
                    className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#EDE4D7] bg-white px-3.5 text-[12px] font-semibold text-[#52434E]"
                  >
                    <ChipIcon className="h-4 w-4 text-[#004D2E]" />
                    {chip.label}
                  </span>
                );
              })}
            </div>

            {!searchQuery.trim() && (
              <div className="space-y-2.5">
                <SectionHeader
                  title="Búsquedas frecuentes"
                  subtitle="Toca una para buscar al instante"
                />
                <div className="flex flex-wrap gap-2">
                  {["Pizza artesanal", "Pollo a la brasa", "Helados", "Salteñas", "Farmacia"].map(
                    (term) => (
                      <button
                        key={term}
                        onClick={() => setSearchQuery(term)}
                        className="min-h-9 rounded-full bg-[#F2E9F3] px-3.5 text-[12.5px] font-semibold text-[#402B42]"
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
                  <span className="block aspect-square w-full overflow-hidden rounded-xl border border-[#EDE4D7] bg-white p-1">
                    <img
                      src={item.image}
                      alt={item.label}
                      loading="lazy"
                      className="h-full w-full rounded-lg object-cover"
                    />
                  </span>
                  <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-[#2A1B2C]">
                    {item.label}
                  </span>
                </button>
              ))}
            </div>

            <section className="space-y-3">
              <SectionHeader
                title={searchQuery.trim() ? "Resultados" : "Los mejores de tu zona"}
                subtitle={
                  searchQuery.trim() ? "Locales y productos que coinciden" : "Abiertos ahora"
                }
                actionLabel={searchQuery.trim() ? "Limpiar" : undefined}
                onAction={searchQuery.trim() ? () => setSearchQuery("") : undefined}
              />

              {filteredMerchants.length === 0 ? (
                <EmptyPanel
                  icon={<Search className="h-5 w-5" />}
                  title="Sin resultados"
                  description="Prueba con otro plato, local o categoría."
                  actionLabel="Limpiar búsqueda"
                  onAction={() => {
                    setSearchQuery("");
                    setSelectedCategory("TODOS");
                  }}
                />
              ) : (
                <div className="space-y-2">
                  {filteredMerchants.map((merchant) => (
                    <MerchantRow
                      key={merchant.id}
                      name={merchant.name}
                      image={getMerchantCover(merchant)}
                      rating={merchant.rating}
                      meta={`25–35 min · Envío ${formatBs(defaultDeliveryFee)} · ${merchant.products.length} productos`}
                      description={merchant.description}
                      onClick={() => openMerchantMenu(merchant.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ========================================================== */}
        {/* VISTA: MENÚ DEL LOCAL */}
        {/* ========================================================== */}
        {activeTab === "menu" && (
          <div className="space-y-4">
            <button
              onClick={() => goTab("buscar")}
              className="flex min-h-9 items-center gap-1.5 text-[13px] font-bold text-[#7A6A75]"
            >
              <ArrowLeft className="h-4 w-4" /> Volver
            </button>

            {!selectedMerchant ? (
              <EmptyPanel
                icon={<StoreIcon className="h-5 w-5" />}
                title="Elige un local"
                description="Abre un comercio para ver sus productos y precios."
                actionLabel="Explorar locales"
                onAction={() => goTab("delivery")}
              />
            ) : (
              <>
                {/* Cabecera del local */}
                <div className="overflow-hidden rounded-2xl border border-[#EDE4D7] bg-white">
                  <div className="relative h-36 w-full sm:h-44">
                    <img
                      src={getMerchantCover(selectedMerchant)}
                      alt={selectedMerchant.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <h1 className="font-display text-[22px] font-bold leading-tight text-[#2A1B2C]">
                        {selectedMerchant.name}
                      </h1>
                      <span className="flex shrink-0 items-center gap-1 rounded-md bg-[#FDF2CC] px-2 py-1 text-[12px] font-bold text-[#7A5200]">
                        <Star className="h-3.5 w-3.5 fill-current" />
                        {selectedMerchant.rating.toFixed(1)}
                      </span>
                    </div>
                    {selectedMerchant.description && (
                      <p className="mt-1 text-[12.5px] leading-snug text-[#7A6A75]">
                        {selectedMerchant.description}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[#52434E]">
                      <span className="flex items-center gap-1">
                        <Clock className="h-4 w-4 text-[#7A6A75]" /> 25–35 min
                      </span>
                      <span className="flex items-center gap-1">
                        <Bike className="h-4 w-4 text-[#7A6A75]" /> Envío{" "}
                        {formatBs(defaultDeliveryFee)}
                      </span>
                      <span className="flex items-center gap-1">
                        <MapPin className="h-4 w-4 text-[#7A6A75]" />
                        {selectedMerchant.address || "Ivirgarzama"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Categorías del menú */}
                <div className="scrollbar-none -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1">
                  {["DESTACADOS", ...Array.from(new Set(selectedMerchant.products.map((p) => p.category).filter(Boolean) as string[]))].map(
                    (cat) => {
                      const isActive = menuCategory === cat;
                      return (
                        <button
                          key={cat}
                          onClick={() => setMenuCategory(cat)}
                          className={`min-h-10 shrink-0 whitespace-nowrap rounded-full border px-4 text-[12.5px] font-bold transition-colors ${
                            isActive
                              ? "border-[#402B42] bg-[#402B42] text-white"
                              : "border-[#EDE4D7] bg-white text-[#52434E]"
                          }`}
                        >
                          {cat === "DESTACADOS" ? "Destacados" : cat}
                        </button>
                      );
                    }
                  )}
                </div>

                {/* Productos */}
                <div className="space-y-2">
                  {selectedMerchant.products
                    .filter((p) => menuCategory === "DESTACADOS" || p.category === menuCategory)
                    .map((product) => {
                      const inCart = cart.find((it) => it.product.id === product.id);
                      return (
                        <ProductRow
                          key={product.id}
                          name={product.name}
                          image={getProductPhoto(product)}
                          price={formatBs(product.price)}
                          description={product.description}
                          quantity={inCart?.quantity ?? 0}
                          onOpen={() => openProductModal(product, selectedMerchant.name)}
                          onAdd={() => openProductModal(product, selectedMerchant.name)}
                          onDecrease={() => updateQuantity(product.id, -1)}
                          onIncrease={() => updateQuantity(product.id, 1)}
                        />
                      );
                    })}
                </div>

                <button
                  onClick={() => goTab("carrito")}
                  className={`sticky bottom-20 z-30 flex w-full items-center justify-between rounded-2xl bg-[#004D2E] px-4 py-3.5 text-white shadow-lg lg:bottom-4 ${
                    cart.length === 0 ? "hidden" : ""
                  }`}
                >
                  <span className="flex items-center gap-2 text-[13.5px] font-bold">
                    <ShoppingBag className="h-4 w-4" /> {totalItemsCount}{" "}
                    {totalItemsCount === 1 ? "producto" : "productos"} · Ver carrito
                  </span>
                  <span className="text-[15px] font-black">{formatBs(subtotal)}</span>
                </button>
              </>
            )}
          </div>
        )}

        {/* ========================================================== */}
        {/* VISTA: CARRITO Y PAGO */}
        {/* ========================================================== */}
        {activeTab === "carrito" && (
          <div className="space-y-4">
            <div className="flex items-end justify-between gap-3 pt-1">
              <div>
                <h1 className="font-display text-[24px] font-bold leading-tight text-[#2A1B2C]">
                  Tu pedido
                </h1>
                <p className="mt-0.5 text-[13px] text-[#7A6A75]">
                  {cart.length === 0
                    ? "Aún no agregaste productos"
                    : `${cart.length} ${cart.length === 1 ? "producto" : "productos"} · ${formatBs(subtotal)}`}
                </p>
              </div>
              <button
                onClick={() => goTab("delivery")}
                className="shrink-0 text-[12.5px] font-bold text-[#004D2E]"
              >
                Seguir comprando
              </button>
            </div>

            <button
              onClick={() => setIsAddressModalOpen(true)}
              className="flex w-full items-center gap-3 rounded-2xl border border-[#EDE4D7] bg-white p-3.5 text-left"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF3EC] text-[#004D2E]">
                <MapPin className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[10.5px] font-bold uppercase tracking-wide text-[#7A6A75]">
                  Entregar en
                </span>
                <span className="block truncate text-[13.5px] font-bold text-[#2A1B2C]">
                  {deliveryAddress.trim() || "Elige tu dirección de entrega"}
                </span>
                <span className="block truncate text-[12px] text-[#7A6A75]">
                  {referencePoint.trim() || "Agrega una referencia para el repartidor"}
                </span>
              </span>
              <Pencil className="h-4 w-4 shrink-0 text-[#7A6A75]" />
            </button>

            {cart.length === 0 ? (
              <EmptyPanel
                icon={<ShoppingBag className="h-5 w-5" />}
                title="Tu carrito está vacío"
                description="Agrega productos de los locales de Ivirgarzama para comenzar."
                actionLabel="Ver locales"
                onAction={() => goTab("delivery")}
              />
            ) : (
              <>
                <div className="space-y-2">
                  {cart.map((item) => (
                    <div
                      key={item.product.id}
                      className="flex items-center gap-3 rounded-2xl border border-[#EDE4D7] bg-white p-2.5"
                    >
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#FAF7F2] p-1">
                        <img
                          src={getProductPhoto(item.product)}
                          alt={item.product.name}
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-bold text-[#2A1B2C]">
                          {item.product.name}
                        </p>
                        <p className="truncate text-[11.5px] text-[#7A6A75]">{item.merchantName}</p>
                        {item.notes && (
                          <p className="truncate text-[11px] italic text-[#7A6A75]">
                            {item.notes}
                          </p>
                        )}
                        <p className="mt-0.5 text-[13.5px] font-black text-[#004D2E]">
                          {formatBs(item.product.price * item.quantity)}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1.5">
                        <QtyStepper
                          quantity={item.quantity}
                          onDecrease={() => updateQuantity(item.product.id, -1)}
                          onIncrease={() => updateQuantity(item.product.id, 1)}
                          min={1}
                        />
                        <button
                          onClick={() => removeFromCart(item.product.id)}
                          className="flex items-center gap-1 text-[11px] font-semibold text-[#A91D48]"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Quitar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {promotions.length > 0 && (
                  <div className="rounded-xl border border-[#EDE4D7] bg-[#FDF2CC] p-3">
                    <p className="flex items-center gap-1.5 text-[12px] font-bold text-[#7A5200]">
                      <Ticket className="h-4 w-4" /> {promotions[0].title}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-[#7A5200]/80">
                      Código <strong className="font-mono">{promotions[0].code}</strong> · se aplica
                      al confirmar
                    </p>
                  </div>
                )}

                <div className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
                  <div className="space-y-2 text-[13px] text-[#52434E]">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>{formatBs(subtotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Envío {selectedZone ? `· ${selectedZone.name}` : ""}</span>
                      <span>{formatBs(deliveryFee)}</span>
                    </div>
                    <div className="flex justify-between border-t border-[#EDE4D7] pt-2 text-[15px] font-black text-[#2A1B2C]">
                      <span>Total</span>
                      <span>{formatBs(grandTotal)}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-[13px] font-bold text-[#2A1B2C]">Forma de pago</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setPaymentMethod("EFECTIVO")}
                      className={`flex min-h-14 items-center gap-2.5 rounded-xl border px-3 text-left transition-colors ${
                        paymentMethod === "EFECTIVO"
                          ? "border-[#004D2E] bg-[#EAF3EC]"
                          : "border-[#EDE4D7] bg-white"
                      }`}
                    >
                      <Wallet className="h-5 w-5 shrink-0 text-[#004D2E]" />
                      <span>
                        <span className="block text-[13px] font-bold text-[#2A1B2C]">Efectivo</span>
                        <span className="block text-[11px] text-[#7A6A75]">Al recibir</span>
                      </span>
                    </button>
                    <button
                      onClick={() => setPaymentMethod("QR_BANCO")}
                      className={`flex min-h-14 items-center gap-2.5 rounded-xl border px-3 text-left transition-colors ${
                        paymentMethod === "QR_BANCO"
                          ? "border-[#004D2E] bg-[#EAF3EC]"
                          : "border-[#EDE4D7] bg-white"
                      }`}
                    >
                      <QrCode className="h-5 w-5 shrink-0 text-[#004D2E]" />
                      <span>
                        <span className="block text-[13px] font-bold text-[#2A1B2C]">QR Simple</span>
                        <span className="block text-[11px] text-[#7A6A75]">Pago digital</span>
                      </span>
                    </button>
                  </div>
                </div>

                <div className="sticky bottom-20 z-30 space-y-2 lg:bottom-4">
                  <button
                    onClick={() => {
                      const openCheckout = () => {
                        setIsCheckoutOpen(true);
                        setOrderSubmitError(null);
                      };
                      if (isAuthenticated) {
                        openCheckout();
                      } else {
                        requireAuthAction(
                          openCheckout,
                          "Inicia sesión o crea tu cuenta para confirmar tu pedido."
                        );
                      }
                    }}
                    className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl bg-[#004D2E] px-4 py-3.5 text-white"
                  >
                    <span className="text-[14.5px] font-bold">Confirmar pedido</span>
                    <span className="text-[14.5px] font-black">{formatBs(grandTotal)}</span>
                  </button>
                  <p className="text-center text-[11px] leading-snug text-[#7A6A75]">
                    Para confirmar tu pedido inicia sesión o crea tu cuenta. Tus datos y
                    direcciones quedan guardados para la próxima.
                  </p>
                </div>
              </>
            )}
          </div>
        )}

        {/* ========================================================== */}
        {/* VISTA: ENVÍOS EXPRESS */}
        {/* ========================================================== */}
        {activeTab === "envios" && (
          <div className="space-y-4">
            <SectionHeader
              title="Envía lo que necesites"
              subtitle="Paquetes y mandados punto a punto en Ivirgarzama."
            />

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                {
                  id: "SOBRE" as const,
                  label: "Sobre / docs",
                  price: 10,
                  icon: FileText,
                },
                {
                  id: "CAJA" as const,
                  label: "Paquete / caja",
                  price: 12,
                  icon: Package,
                },
                {
                  id: "REGALO" as const,
                  label: "Regalo",
                  price: 15,
                  icon: Gift,
                },
                {
                  id: "CARGA" as const,
                  label: "Carga",
                  price: 30,
                  icon: Truck,
                },
              ].map((size) => {
                const Icon = size.icon;
                const selected = shipSize === size.id;
                return (
                  <button
                    key={size.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setShipSize(size.id)}
                    className={`flex min-h-[96px] flex-col items-start justify-between rounded-2xl border p-2.5 text-left transition-colors ${
                      selected
                        ? "border-[#004D2E] bg-[#F2F8F3]"
                        : "border-[#EDE4D7] bg-white"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                        selected
                          ? "bg-[#004D2E] text-white"
                          : "bg-[#FAF7F2] text-[#402B42]"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="mt-2 block">
                      <span className="block text-[12.5px] font-bold leading-tight text-[#2A1B2C]">
                        {size.label}
                      </span>
                      <span className="mt-0.5 block text-[11px] font-semibold text-[#004D2E]">
                        Desde {formatBs(size.price)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#EDE4D7] bg-white">
              <IvirgarzamaInteractiveMap
                mode="route"
                heightClass="h-48 sm:h-56"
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
            </div>

            <div className="rounded-2xl border border-[#EDE4D7] bg-white px-3 py-2">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EAF3EC] text-[#004D2E]">
                  <LocateFixed className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="shipOrigin"
                    className="block text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]"
                  >
                    Recoger en
                  </label>
                  <input
                    id="shipOrigin"
                    value={shipOrigin}
                    onChange={(e) => setShipOrigin(e.target.value)}
                    className="h-9 w-full bg-transparent text-[14px] font-semibold text-[#2A1B2C] outline-none placeholder:text-[#B8AAB3]"
                    placeholder="Dirección de recojo"
                  />
                </div>
              </div>
              <div className="ml-11 border-t border-[#EDE4D7]" />
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FBEADF] text-[#C84B09]">
                  <MapPin className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="shipDestination"
                    className="block text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]"
                  >
                    Entregar en
                  </label>
                  <input
                    id="shipDestination"
                    value={shipDestination}
                    onChange={(e) => setShipDestination(e.target.value)}
                    className="h-9 w-full bg-transparent text-[14px] font-semibold text-[#2A1B2C] outline-none placeholder:text-[#B8AAB3]"
                    placeholder="Mercado Campesino, Puesto 14"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#EDE4D7] bg-white p-3">
              <p className="mb-2 text-[12px] font-semibold text-[#7A6A75]">
                Destinatario
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  value={shipRecipient}
                  onChange={(e) => setShipRecipient(e.target.value)}
                  aria-label="Nombre del destinatario"
                  className="h-11 rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-3 text-[13px] font-semibold text-[#2A1B2C] outline-none focus:border-[#004D2E] focus:bg-white"
                  placeholder="Nombre del destinatario"
                />
                <input
                  value={shipRecipientPhone}
                  onChange={(e) => setShipRecipientPhone(e.target.value)}
                  aria-label="WhatsApp del destinatario"
                  className="h-11 rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-3 text-[13px] font-semibold text-[#2A1B2C] outline-none focus:border-[#004D2E] focus:bg-white"
                  placeholder="WhatsApp del destinatario"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#EDE4D7] bg-white p-3.5">
              <div className="flex items-center justify-between gap-3 text-[12px]">
                <span className="text-[#7A6A75]">Envío express</span>
                <span className="font-semibold text-[#2A1B2C]">
                  {shipSize === "SOBRE"
                    ? "Sobre / documentos"
                    : shipSize === "CAJA"
                    ? "Paquete / caja"
                    : shipSize === "REGALO"
                    ? "Regalo"
                    : "Carga"}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-[13px] font-semibold text-[#2A1B2C]">
                  Tarifa estimada
                </span>
                <span className="text-[20px] font-black text-[#004D2E]">
                  {formatBs(shipEstimatedFare)}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-[#7A6A75]">
                El repartidor confirma la tarifa final por WhatsApp.
              </p>
            </div>

            <a
              href={shipExpressWaUrl}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => {
                if (isAuthenticated) return;
                e.preventDefault();
                requireAuthAction(() => {
                  const opened = window.open(shipExpressWaUrl, "_blank");
                  if (!opened) window.location.assign(shipExpressWaUrl);
                }, "Inicia sesión o crea tu cuenta para solicitar tu envío express.");
              }}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 py-3.5 text-[14.5px] font-bold text-white"
            >
              <Package className="h-4 w-4" />
              Solicitar envío · {formatBs(shipEstimatedFare)}
            </a>
          </div>
        )}

        {/* ========================================================== */}
        {/* VISTA: PREMIOS Y RULETAS */}
        {/* ========================================================== */}
        {activeTab === "premios" && (
          <div className="space-y-4">
            <SectionHeader
              title="Premios y ruletas"
              subtitle="Junta sellos con cada pedido o viaje. Gira en el servicio 7 y en el 11 para ganar premios reales."
            />

            <div className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
              <label className="text-[10px] font-bold uppercase tracking-wider text-[#7A6A75]">
                Abre tu tarjeta con tu código
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  value={loyaltyCode}
                  onChange={(e) => setLoyaltyCode(e.target.value.toUpperCase())}
                  placeholder="TGO-XXXXXXXX"
                  className="min-w-0 flex-1 rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-3 py-2.5 font-mono text-xs font-bold uppercase text-[#2A1B2C] focus:border-[#C84B09] focus:outline-none"
                />
                <Link
                  href={loyaltyCode.trim() ? `/fidelidad/${loyaltyCode.trim()}` : "#"}
                  className="flex items-center gap-1.5 rounded-xl bg-[#C84B09] px-4 py-2.5 text-xs font-black text-white"
                >
                  Abrir <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <p className="mt-1.5 text-[10px] text-[#7A6A75]">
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
                <div key={wheel.tier} className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-wider" style={{ color: wheel.color }}>
                        {wheel.tier}
                      </p>
                      <h3 className="text-sm font-black text-[#2A1B2C]">Se activa en el servicio {wheel.at}</h3>
                    </div>
                    <span className="rounded-full bg-[#FDF2CC] px-2.5 py-1 text-[10px] font-bold text-[#7A5200]">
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
                            <p className="truncate text-[11px] font-black text-[#2A1B2C]">{prize.title}</p>
                            <p className="truncate text-[9px] text-[#7A6A75]">{prize.desc}</p>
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
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] py-3.5 text-[13.5px] font-bold text-white"
            >
              <PartyPopper className="h-4 w-4 text-white" />
              Ver mis premios por WhatsApp
            </a>
          </div>
        )}

        {/* ========================================================== */}
        {/* VISTA 1: INICIO (HOME SUPER-APP PREMIUM) */}
        {/* ========================================================== */}
        {activeTab === "inicio" && (
          <div className="space-y-7">
            {/* Saludo */}
            <div className="pt-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#004D2E]">
                Ivirgarzama · 10–35 min
              </p>
              <h1 className="mt-1 font-display text-[26px] font-bold leading-[1.15] text-[#2A1B2C]">
                ¿Qué pedimos hoy?
              </h1>
              <p className="mt-1 text-[13px] leading-snug text-[#7A6A75]">
                Comida, mercado, viajes y envíos en un solo lugar.
              </p>
            </div>

            {/* Servicios principales */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <ServiceTile
                icon={<UtensilsCrossed className="h-5 w-5" />}
                label="Delivery"
                hint="Comida y farmacia"
                tone="green"
                onClick={() => goTab("delivery")}
              />
              <ServiceTile
                icon={<Bike className="h-5 w-5" />}
                label="Viajes"
                hint="Moto y torito"
                tone="yellow"
                onClick={() => goTab("viajes")}
              />
              <ServiceTile
                icon={<Package className="h-5 w-5" />}
                label="Envíos"
                hint="Paquetes express"
                tone="orange"
                onClick={() => goTab("envios")}
              />
              <ServiceTile
                icon={<ShoppingBag className="h-5 w-5" />}
                label="Súper"
                hint="Mercado TropiGO"
                tone="plum"
                onClick={() => goTab("mercados")}
              />
            </div>

            {/* Categorías */}
            <section className="space-y-3">
              <SectionHeader
                title="Categorías"
                actionLabel="Ver todo"
                onAction={() => goTab("buscar")}
              />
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
                    className="group flex w-[68px] shrink-0 flex-col items-center gap-1.5 text-center"
                  >
                    <span className="block h-16 w-16 overflow-hidden rounded-2xl border border-[#EDE4D7] bg-white p-1">
                      <img
                        src={item.image}
                        alt={item.label}
                        loading="lazy"
                        className="h-full w-full rounded-xl object-cover"
                      />
                    </span>
                    <span className="line-clamp-2 text-[11.5px] font-semibold leading-tight text-[#2A1B2C] group-active:text-[#004D2E]">
                      {item.label}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Locales populares */}
            <section className="space-y-3">
              <SectionHeader
                title="Cerca de ti"
                subtitle="Locales abiertos en Ivirgarzama"
                actionLabel="Ver todos"
                onAction={() => goTab("delivery")}
              />
              <div className="space-y-2">
                {merchants.slice(0, 4).map((merchant) => (
                  <MerchantRow
                    key={merchant.id}
                    name={merchant.name}
                    image={getMerchantCover(merchant)}
                    rating={merchant.rating}
                    meta={`25–35 min · Envío ${formatBs(defaultDeliveryFee)}`}
                    description={merchant.description}
                    onClick={() => openMerchantMenu(merchant.id)}
                  />
                ))}
              </div>
            </section>

            {/* Recomendados */}
            <section className="space-y-3">
              <SectionHeader
                title="Recomendados"
                subtitle="Lo más pedido hoy en Ivirgarzama"
                actionLabel="Ver menú"
                onAction={() => goTab("delivery")}
              />
              <div className="grid grid-cols-2 gap-2.5">
                {featuredProducts.slice(0, 4).map(({ product, merchantName }) => (
                  <ProductCard
                    key={`${product.merchantId}-${product.id}`}
                    name={product.name}
                    image={getProductPhoto(product)}
                    price={formatBs(product.price)}
                    merchantName={merchantName}
                    onClick={() => openProductModal(product, merchantName)}
                  />
                ))}
              </div>
            </section>

            {/* Promos */}
            {promoBanners[0] && (
              <section className="space-y-3">
                <SectionHeader
                  title="Promos para ti"
                  actionLabel="Ver promos"
                  onAction={() => goTab("promos")}
                />
                <button
                  type="button"
                  onClick={promoBanners[0].action}
                  className="relative block h-36 w-full overflow-hidden rounded-2xl text-left"
                >
                  <img
                    src={promoBanners[0].img}
                    alt={promoBanners[0].title}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute inset-0 bg-gradient-to-t from-[#2A1B2C]/85 via-[#2A1B2C]/25 to-transparent" />
                  <span className="absolute inset-x-4 bottom-3 block text-white">
                    <span className="inline-block rounded-md bg-[#F5C22B] px-2 py-0.5 text-[11px] font-bold text-[#2A1B2C]">
                      {promoBanners[0].tag}
                    </span>
                    <span className="mt-1 block text-[15px] font-bold leading-snug">
                      {promoBanners[0].title}
                    </span>
                    <span className="mt-0.5 line-clamp-1 block text-[12px] text-white/80">
                      {promoBanners[0].desc}
                    </span>
                  </span>
                </button>
              </section>
            )}
          </div>
        )}

        {/* VISTA 2: DELIVERY (CATÁLOGO COMPLETO DE RESTAURANTES) */}
        {/* ========================================================== */}
        {activeTab === "delivery" && (
          <div className="space-y-4">
            <div className="pt-1">
              <h1 className="font-display text-[24px] font-bold leading-tight text-[#2A1B2C]">
                Delivery
              </h1>
              <p className="mt-0.5 text-[13px] text-[#7A6A75]">
                {filteredMerchants.length}{" "}
                {filteredMerchants.length === 1 ? "local abierto" : "locales abiertos"} en Ivirgarzama
              </p>
            </div>

            {/* Filtros de categorías */}
            <div className="scrollbar-none -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1">
              {categoryOptions.map((cat) => {
                const isActive = selectedCategory === cat && !searchQuery;
                return (
                  <button
                    key={cat}
                    onClick={() => {
                      setSelectedCategory(cat);
                      setSearchQuery("");
                    }}
                    className={`min-h-10 whitespace-nowrap rounded-full border px-4 text-[12.5px] font-bold transition-colors ${
                      isActive
                        ? "border-[#402B42] bg-[#402B42] text-white"
                        : "border-[#EDE4D7] bg-white text-[#52434E]"
                    }`}
                  >
                    {cat === "TODOS" ? "Todos" : cat}
                  </button>
                );
              })}
            </div>

            {filteredMerchants.length === 0 ? (
              <EmptyPanel
                icon={<UtensilsCrossed className="h-5 w-5" />}
                title="Sin resultados"
                description="Prueba con otra palabra o cambia de categoría."
                actionLabel="Ver todos los locales"
                onAction={() => {
                  setSelectedCategory("TODOS");
                  setSearchQuery("");
                }}
              />
            ) : (
              <div className="space-y-2">
                {filteredMerchants.map((merchant) => (
                  <MerchantRow
                    key={merchant.id}
                    name={merchant.name}
                    image={getMerchantCover(merchant)}
                    rating={merchant.rating}
                    meta={`25–35 min · Envío ${formatBs(defaultDeliveryFee)} · ${merchant.products.length} productos`}
                    description={merchant.description}
                    onClick={() => openMerchantMenu(merchant.id)}
                  />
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
            <SectionHeader
              title="¿A dónde vamos?"
              subtitle="Mototaxi, carga y auxilio en Ivirgarzama."
              actionLabel="Mis viajes"
              onAction={() => setActiveTab("pedidos")}
            />

            {!createdRideCode && (
              <div className="overflow-hidden rounded-2xl border border-[#EDE4D7] bg-white">
                <IvirgarzamaInteractiveMap
                  mode="route"
                  heightClass="h-52 sm:h-60"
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
              </div>
            )}

            {createdRideCode ? (
              <div className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EAF3EC] text-[#004D2E]">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[16px] font-bold text-[#2A1B2C]">
                      Conductor solicitado
                    </h3>
                    <p className="mt-0.5 text-[12.5px] text-[#7A6A75]">
                      Código{" "}
                      <strong className="font-mono text-[13px] text-[#004D2E]">
                        {createdRideCode}
                      </strong>
                      {createdRideFare != null && (
                        <>
                          {" · "}
                          <strong className="font-bold text-[#2A1B2C]">
                            {formatBs(createdRideFare)}
                          </strong>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {createdRideScheduledLabel && (
                  <p className="mt-3 flex items-center gap-2 rounded-xl border border-[#E4D3E6] bg-[#F2E9F3] px-3 py-2.5 text-[12px] font-bold text-[#402B42]">
                    <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Viaje programado para {createdRideScheduledLabel}. Los conductores lo
                    verán 30 minutos antes.
                  </p>
                )}

                {createdRidePin && (
                  <div className="mt-3 rounded-xl border border-[#CBE3D4] bg-[#EAF3EC] px-3 py-2.5 text-left">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#004D2E]">
                      PIN de abordaje
                    </p>
                    <button
                      type="button"
                      onClick={() => copyPromoCode(createdRidePin)}
                      className="mt-0.5 flex items-center gap-2 font-mono text-2xl font-black tracking-[0.3em] text-[#004D2E]"
                      title="Copiar PIN"
                    >
                      {createdRidePin}
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <p className="mt-1 text-[11px] leading-snug text-[#2F5F45]">
                      {copiedCode === createdRidePin ? "PIN copiado. " : ""}
                      Compártelo solo con tu conductor cuando subas al vehículo. Así
                      confirmamos que es la unidad asignada.
                    </p>
                  </div>
                )}

                {(createdRideShareUrl || rideTipAmount > 0) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {createdRideShareUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() => copyPromoCode(createdRideShareUrl)}
                          className="min-h-10 rounded-xl border border-[#E6D9C8] bg-white px-3 text-[12px] font-bold text-[#402B42]"
                        >
                          {copiedCode === createdRideShareUrl
                            ? "Enlace copiado"
                            : "Copiar enlace para compartir"}
                        </button>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(
                            `Sigue en vivo mi viaje de TropiGO: ${createdRideShareUrl}`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-10 items-center rounded-xl border border-[#E6D9C8] bg-white px-3 text-[12px] font-bold text-[#402B42]"
                        >
                          Compartir avance
                        </a>
                      </>
                    )}
                    {rideTipAmount > 0 && (
                      <span className="inline-flex min-h-10 items-center rounded-xl bg-[#FDF2CC] px-3 text-[11.5px] font-semibold text-[#7A5200]">
                        Propina en efectivo: {formatBs(rideTipAmount)}
                      </span>
                    )}
                  </div>
                )}

                <div className="mt-3 overflow-hidden rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2] text-left">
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
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-[11.5px] font-semibold text-[#52434E]">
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
                        <span className="shrink-0 font-bold text-[#C84B09]">
                          ~{createdRideTracking.etaMinutes} min
                        </span>
                      )}
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  {createdRideUrl && (
                    <Link
                      href={createdRideUrl}
                      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 text-[13px] font-bold text-white"
                    >
                      <Navigation className="h-4 w-4" /> Ver seguimiento
                    </Link>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href={`https://wa.me/59157770679?text=Hola,%20acabo%20de%20pedir%20el%20viaje%20${createdRideCode}%20en%20TropiGO`}
                      target="_blank"
                      className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[#EDE4D7] bg-white px-3 text-[12px] font-bold text-[#402B42]"
                    >
                      <MessageCircle className="h-4 w-4" /> WhatsApp
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setCreatedRideCode(null);
                        setCreatedRideUrl(null);
                        setCreatedRideFare(null);
                        setCreatedRideTracking(null);
                        setCreatedRidePin(null);
                        setCreatedRideShareUrl(null);
                        setCreatedRideScheduledLabel(null);
                        setRideScheduleMode("NOW");
                        setRideScheduledAt("");
                        setRideTipAmount(0);
                        setRideStop1("");
                        setRideStop2("");
                      }}
                      className="min-h-10 rounded-xl border border-[#EDE4D7] bg-white px-3 text-[12px] font-semibold text-[#7A6A75]"
                    >
                      Pedir otro viaje
                    </button>
                  </div>
                </div>

                <p className="mt-3 flex items-start gap-2 text-[11px] leading-snug text-[#7A6A75]">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#004D2E]" aria-hidden="true" />
                  <span>
                    Durante el viaje puedes usar el botón SOS y compartir tu
                    recorrido desde{" "}
                    <Link href="/seguridad" className="font-bold text-[#402B42] underline">
                      Seguridad
                    </Link>
                    .
                  </span>
                </p>
              </div>
            ) : (
              <form onSubmit={handleRequestRide} className="space-y-4">
                <div className="rounded-2xl border border-[#EDE4D7] bg-white px-3 py-2">
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EAF3EC] text-[#004D2E]">
                      <LocateFixed className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor="rideOrigin"
                        className="block text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]"
                      >
                        Recoger en
                      </label>
                      <input
                        id="rideOrigin"
                        name="rideOrigin"
                        value={rideOrigin}
                        onChange={(e) => setRideOrigin(e.target.value)}
                        required
                        className="h-9 w-full bg-transparent text-[14px] font-semibold text-[#2A1B2C] outline-none placeholder:text-[#B8AAB3]"
                        placeholder="Tu punto de partida"
                      />
                    </div>
                  </div>
                  <div className="ml-11 border-t border-[#EDE4D7]" />
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FBEADF] text-[#C84B09]">
                      <MapPin className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor="rideDestination"
                        className="block text-[11px] font-semibold uppercase tracking-wide text-[#7A6A75]"
                      >
                        Destino
                      </label>
                      <input
                        id="rideDestination"
                        name="rideDestination"
                        value={rideDestination}
                        onChange={(e) => setRideDestination(e.target.value)}
                        required
                        className="h-9 w-full bg-transparent text-[14px] font-semibold text-[#2A1B2C] outline-none placeholder:text-[#B8AAB3]"
                        placeholder="¿A dónde vamos?"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-[12px] font-semibold text-[#7A6A75]">
                    Destinos frecuentes
                  </p>
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {ivirgarzamaPOIs.slice(0, 8).map((poi) => (
                      <button
                        key={poi}
                        type="button"
                        onClick={() => setRideDestination(poi)}
                        className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-[12px] font-semibold transition-colors ${
                          rideDestination === poi
                            ? "border-[#004D2E] bg-[#004D2E] text-white"
                            : "border-[#EDE4D7] bg-white text-[#52434E]"
                        }`}
                      >
                        <MapPin
                          className={`h-3.5 w-3.5 ${
                            rideDestination === poi ? "text-white" : "text-[#004D2E]"
                          }`}
                        />
                        {poi}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <p className="text-[14px] font-bold text-[#2A1B2C]">Elige tu viaje</p>
                    <span className="text-[11.5px] font-semibold text-[#7A6A75]">
                      {rideRouteCalc.roadKm.toFixed(1)} km
                    </span>
                  </div>
                  <div className="space-y-2">
                    {rideVehicleOptions.map((vehicle) => {
                      const selected = rideVehicle === vehicle.id;
                      return (
                        <button
                          key={vehicle.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setRideVehicle(vehicle.id)}
                          className={`flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition-colors ${
                            selected
                              ? "border-[#004D2E] bg-[#F2F8F3]"
                              : "border-[#EDE4D7] bg-white"
                          }`}
                        >
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#FAF7F2] p-1">
                            <img
                              src={vehicle.image}
                              alt=""
                              className="h-full w-full object-contain"
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#2A1B2C]">
                              {vehicle.name}
                              {selected && (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#004D2E]" />
                              )}
                            </span>
                            <span className="mt-0.5 block text-[11.5px] leading-snug text-[#7A6A75]">
                              {vehicle.detail}
                            </span>
                          </span>
                          <span
                            className={`shrink-0 text-[13.5px] font-black ${
                              selected ? "text-[#004D2E]" : "text-[#2A1B2C]"
                            }`}
                          >
                            {formatBs(vehicle.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#EDE4D7] bg-white p-3">
                  <p className="mb-2 text-[12px] font-semibold text-[#7A6A75]">
                    Pasajero
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      id="ridePassengerName"
                      name="ridePassengerName"
                      value={ridePassengerName}
                      onChange={(e) => setRidePassengerName(e.target.value)}
                      required
                      placeholder="Tu nombre"
                      aria-label="Nombre del pasajero"
                      className="h-11 rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-3 text-[13px] font-semibold text-[#2A1B2C] outline-none focus:border-[#004D2E] focus:bg-white"
                    />
                    <input
                      id="ridePassengerPhone"
                      name="ridePassengerPhone"
                      type="tel"
                      value={ridePassengerPhone}
                      onChange={(e) => setRidePassengerPhone(e.target.value)}
                      required
                      placeholder="Tu WhatsApp"
                      aria-label="WhatsApp del pasajero"
                      className="h-11 rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-3 text-[13px] font-semibold text-[#2A1B2C] outline-none focus:border-[#004D2E] focus:bg-white"
                    />
                  </div>
                </div>

                <div className="rounded-2xl border border-[#EDE4D7] bg-white p-3.5">
                  <div className="flex items-center justify-between gap-3 text-[12px]">
                    <span className="text-[#7A6A75]">{selectedRideVehicle.name}</span>
                    <span className="font-semibold text-[#2A1B2C]">
                      {rideRouteCalc.label} · {rideRouteCalc.roadKm.toFixed(1)} km
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <span className="text-[13px] font-semibold text-[#2A1B2C]">
                      Tarifa estimada
                    </span>
                    <span className="text-[20px] font-black text-[#004D2E]">
                      {formatBs(estimatedRideFare)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#7A6A75]">
                    La tarifa final se calcula según la ruta real. Se paga en efectivo
                    al conductor.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#EDE4D7] bg-white p-3.5">
                  <p className="mb-2 text-[13px] font-bold text-[#2A1B2C]">
                    ¿Para cuándo?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-pressed={rideScheduleMode === "NOW"}
                      onClick={() => setRideScheduleMode("NOW")}
                      className={`min-h-11 rounded-xl border px-3 text-[13px] font-bold transition-colors ${
                        rideScheduleMode === "NOW"
                          ? "border-[#004D2E] bg-[#EAF3EC] text-[#004D2E]"
                          : "border-[#EDE4D7] bg-white text-[#52434E]"
                      }`}
                    >
                      Ahora
                    </button>
                    <button
                      type="button"
                      aria-pressed={rideScheduleMode === "SCHEDULE"}
                      onClick={() => setRideScheduleMode("SCHEDULE")}
                      className={`min-h-11 rounded-xl border px-3 text-[13px] font-bold transition-colors ${
                        rideScheduleMode === "SCHEDULE"
                          ? "border-[#004D2E] bg-[#EAF3EC] text-[#004D2E]"
                          : "border-[#EDE4D7] bg-white text-[#52434E]"
                      }`}
                    >
                      Programar
                    </button>
                  </div>
                  {rideScheduleMode === "SCHEDULE" && (
                    <div className="mt-2 space-y-1.5">
                      <label
                        htmlFor="rideScheduledAt"
                        className="text-[12px] font-bold text-[#2A1B2C]"
                      >
                        Fecha y hora del viaje (Bolivia)
                      </label>
                      <input
                        id="rideScheduledAt"
                        type="datetime-local"
                        required
                        min={scheduleBounds.min}
                        max={scheduleBounds.max}
                        value={rideScheduledAt}
                        onChange={(e) => setRideScheduledAt(e.target.value)}
                        className="h-11 w-full rounded-xl border border-[#EDE4D7] bg-white px-3 text-[13.5px] text-[#2A1B2C] outline-none focus:border-[#402B42]"
                      />
                      <p className="text-[11px] leading-snug text-[#7A6A75]">
                        Mínimo 20 minutos de anticipación, máximo 14 días. Los
                        conductores ven tu viaje 30 minutos antes.
                      </p>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-[#EDE4D7] bg-white p-3.5">
                  <p className="mb-2 text-[13px] font-bold text-[#2A1B2C]">
                    ¿Paradas intermedias? (opcional)
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      id="rideStop1"
                      type="text"
                      maxLength={160}
                      value={rideStop1}
                      onChange={(e) => setRideStop1(e.target.value)}
                      placeholder="Parada 1 (ej: Farmacia Carrasco)"
                      aria-label="Primera parada intermedia"
                      className="h-11 rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-3 text-[13px] font-semibold text-[#2A1B2C] outline-none focus:border-[#004D2E] focus:bg-white"
                    />
                    <input
                      id="rideStop2"
                      type="text"
                      maxLength={160}
                      value={rideStop2}
                      onChange={(e) => setRideStop2(e.target.value)}
                      placeholder="Parada 2 (opcional)"
                      aria-label="Segunda parada intermedia"
                      className="h-11 rounded-xl border border-[#EDE4D7] bg-[#FAF7F2] px-3 text-[13px] font-semibold text-[#2A1B2C] outline-none focus:border-[#004D2E] focus:bg-white"
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-[#7A6A75]">
                    Se avisa al conductor; no cambian la tarifa cotizada.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#EDE4D7] bg-white p-3.5">
                  <p className="text-[13px] font-bold text-[#2A1B2C]">
                    Propina para el conductor (opcional)
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {[0, 2, 5, 10].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={rideTipAmount === preset}
                        onClick={() => setRideTipAmount(preset)}
                        className={`min-h-10 rounded-xl border px-3 text-[12.5px] font-bold transition-colors ${
                          rideTipAmount === preset
                            ? "border-[#004D2E] bg-[#EAF3EC] text-[#004D2E]"
                            : "border-[#EDE4D7] bg-white text-[#52434E]"
                        }`}
                      >
                        {preset === 0 ? "Sin propina" : formatBs(preset)}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step={0.5}
                      inputMode="decimal"
                      value={rideTipAmount}
                      onChange={(e) =>
                        setRideTipAmount(
                          Math.max(
                            0,
                            Math.min(50, Math.round((Number(e.target.value) || 0) * 2) / 2)
                          )
                        )
                      }
                      aria-label="Otro monto de propina en bolivianos"
                      className="h-10 w-24 rounded-xl border border-[#EDE4D7] bg-white px-3 text-[13px] font-semibold text-[#2A1B2C] outline-none focus:border-[#402B42]"
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-[#7A6A75]">
                    Se paga en efectivo al conductor, aparte de la tarifa. Al confirmar
                    generamos un PIN de abordaje de 4 dígitos para tu seguridad.
                  </p>
                </div>

                {rideSubmitError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] px-3 py-2 text-[12px] font-semibold text-[#A91D48]"
                  >
                    {rideSubmitError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmittingRide}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 py-3.5 text-[14.5px] font-bold text-white transition-transform active:scale-[0.99] disabled:opacity-60"
                >
                  <Navigation className="h-4 w-4" />
                  {isSubmittingRide
                    ? rideScheduleMode === "SCHEDULE"
                      ? "Programando viaje…"
                      : "Buscando unidad…"
                    : rideScheduleMode === "SCHEDULE"
                    ? `Programar ${selectedRideVehicle.ctaName} · ${formatBs(estimatedRideFare)}`
                    : `Solicitar ${selectedRideVehicle.ctaName} · ${formatBs(estimatedRideFare)}`}
                </button>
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
                <div className="w-12 h-12 rounded-2xl bg-[#F2E9F3] text-[#004D2E] flex items-center justify-center mx-auto mb-2">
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
                <div className="bg-[#FAF7F2] border border-dashed border-slate-200 rounded-2xl p-4 text-center space-y-1">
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
                      : "bg-[#F2E9F3] border-slate-200/70 group-hover:border-[#004D2E]"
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
                        : "bg-[#F2E9F3] border-slate-200/70 group-hover:border-[#004D2E]"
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
              <span className="bg-[#F2E9F3] text-[#2A1B2C] font-extrabold text-xs px-3.5 py-1.5 rounded-full shadow-xs flex items-center gap-1">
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
                  <h3 className="text-base sm:text-lg font-black text-[#2A1B2C] leading-tight">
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
                          onClick={() => handleQuickAdd(product, merchantName)}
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
            <SectionHeader
              title="Cupones y promos"
              subtitle="Descuentos activos para tu próximo pedido en Ivirgarzama."
            />

            {/* Cupones reales activos cargados desde la base de datos */}
            {promotions.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-[15px] font-bold text-[#2A1B2C]">
                  Cupones activos
                </h2>
                <div className="space-y-2.5">
                  {promotions.map((promotion) => (
                    <div
                      key={promotion.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#EDE4D7] bg-white p-3.5"
                    >
                      <div className="min-w-0">
                        <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#004D2E]">
                          {promotion.merchantName ?? "TropiGO"}
                        </span>
                        <h4 className="text-[13.5px] font-bold leading-tight text-[#2A1B2C]">
                          {promotion.title}
                        </h4>
                        <p className="text-[11.5px] text-[#7A6A75]">
                          {promotion.discountType === "PERCENTAGE"
                            ? `${promotion.discountValue}% de descuento`
                            : `${formatBs(promotion.discountValue)} de descuento`}
                          {promotion.minOrderAmount > 0
                            ? ` • mínimo ${formatBs(promotion.minOrderAmount)}`
                            : ""}
                        </p>
                        <p className="text-[10.5px] text-[#7A6A75]">
                          Vence {formatOrderDate(promotion.expiresAt)}
                        </p>
                      </div>
                      <button
                        onClick={() => copyPromoCode(promotion.code)}
                        className="flex shrink-0 items-center gap-1.5 rounded-xl bg-[#F2E9F3] px-3 py-2 text-[11px] font-bold text-[#2A1B2C] transition-colors hover:bg-[#E4D3E6]"
                        title="Copiar código"
                      >
                        <Copy className="w-3.5 h-3.5 text-[#004D2E]" />
                        <span>{copiedCode === promotion.code ? "¡Copiado!" : promotion.code}</span>
                      </button>
                    </div>
                  ))}
                </div>
                <p className="text-[11.5px] text-[#7A6A75]">
                  Envía el código por WhatsApp al confirmar tu pedido para aplicarlo.
                </p>
              </div>
            )}

            {/* Sección Productos Destacados estilo PDF Pág 5 */}
            <div className="space-y-3">
              <h2 className="text-[15px] font-bold text-[#2A1B2C]">
                Productos destacados
              </h2>

              {featuredProducts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#EDE4D7] bg-white p-6 text-center text-[12.5px] text-[#7A6A75]">
                  Aún no hay productos publicados por los locales de Ivirgarzama.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {featuredProducts.map(({ product, merchantName }) => (
                    <div
                      key={`${product.merchantId}-${product.id}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#EDE4D7] bg-white p-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#FAF7F2]">
                          <img
                            src={getProductPhoto(product)}
                            alt={product.name}
                            className="h-full w-full object-contain p-1"
                          />
                        </div>

                        <div className="min-w-0 space-y-0.5">
                          <span className="block truncate text-[10.5px] font-semibold uppercase text-[#004D2E]">
                            {merchantName}
                          </span>
                          <h4 className="line-clamp-2 text-[13.5px] font-bold leading-snug text-[#2A1B2C]">
                            {product.name}
                          </h4>
                          <div className="flex items-center gap-2 pt-0.5">
                            <span className="text-[14px] font-bold text-[#004D2E]">
                              {formatBs(product.price)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => handleQuickAdd(product, merchantName)}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#004D2E] text-white transition-colors hover:bg-[#003B23] active:scale-95"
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
              <h2 className="text-[15px] font-bold text-[#2A1B2C]">
                Promos más buscadas
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div
                  onClick={() => {
                    setActiveTab("delivery");
                    setSelectedCategory("Restaurante");
                  }}
                  className="flex h-36 cursor-pointer flex-col justify-between rounded-2xl border border-[#EDE4D7] bg-[#F2E9F3] p-4"
                >
                  <span className="w-fit rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#402B42]">
                    Almuerzos
                  </span>
                  <div>
                    <h3 className="text-[14px] font-bold text-[#2A1B2C]">Almuerzos ejecutivos</h3>
                    <p className="mt-0.5 text-[11px] text-[#7A6A75]">
                      Desde 15 Bs. con sopa y segundo
                    </p>
                  </div>
                </div>

                <div
                  onClick={() => setActiveTab("mercados")}
                  className="flex h-36 cursor-pointer flex-col justify-between rounded-2xl border border-[#EDE4D7] bg-[#EAF3EC] p-4"
                >
                  <span className="w-fit rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#004D2E]">
                    Mercado
                  </span>
                  <div>
                    <h3 className="text-[14px] font-bold text-[#2A1B2C]">Combos despensa</h3>
                    <p className="mt-0.5 text-[11px] text-[#7A6A75]">
                      Arroz, aceite, leche y gaseosa
                    </p>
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
                <h2 className="font-display text-2xl font-bold text-[#2A1B2C]">Mis pedidos</h2>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/seguridad"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FBE4DF] text-[#9B1C1C]"
                  title="Seguridad y SOS"
                  aria-label="Seguridad y SOS"
                >
                  <ShieldCheck className="h-5 w-5" />
                </Link>
                <button
                  onClick={() => goTab("carrito")}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F2E9F3] text-[#402B42]"
                  title="Ver carrito"
                >
                  <ShoppingCart className="h-5 w-5" />
                </button>
              </div>
            </div>

            {liveOrderIds.length > 0 && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#DCEFE3] bg-[#EAF3EC] px-4 py-2.5">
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
              className="flex w-full items-center gap-3 rounded-2xl border border-[#EDE4D7] bg-white p-4 text-left shadow-sm transition-all hover:border-[#C84B09]"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF3EC] text-[#004D2E]">
                <Route className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-black text-[#2A1B2C]">
                  Rastrear pedido o carrera
                </span>
                <span className="block text-[10px] text-[#7A6A75]">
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
                    : "bg-[#F2E9F3] text-[#52434E] hover:bg-[#EFE0CB]"
                }`}
              >
                Enviados
              </button>
              <button
                onClick={() => setOrdersFilter("CANCELADOS")}
                className={`px-5 py-2 rounded-full text-xs font-black transition-all ${
                  ordersFilter === "CANCELADOS"
                    ? "bg-[#402B42] text-white shadow-sm"
                    : "bg-[#F2E9F3] text-[#52434E] hover:bg-[#EFE0CB]"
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

                    {(order.isGift || (order.tipAmount ?? 0) > 0) && (
                      <div className="flex flex-wrap gap-1.5">
                        {order.isGift && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F2E9F3] px-2.5 py-1 text-[11px] font-bold text-[#402B42]">
                            <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                            Regalo
                            {order.recipientName ? ` para ${order.recipientName}` : ""}
                          </span>
                        )}
                        {(order.tipAmount ?? 0) > 0 && (
                          <span className="rounded-full bg-[#FDF2CC] px-2.5 py-1 text-[11px] font-semibold text-[#7A5200]">
                            Propina en efectivo: {formatBs(order.tipAmount || 0)}
                          </span>
                        )}
                      </div>
                    )}

                    {effectiveStatus === "PROGRAMADO" && (
                      <p className="flex items-center gap-1.5 rounded-xl bg-[#F2E9F3] px-3 py-2 text-[11.5px] font-semibold text-[#402B42]">
                        <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                        Programado para{" "}
                        {formatBoliviaDateTimeLabel(
                          order.scheduledFor || live?.scheduledFor || order.createdAt
                        )}
                        {" · "}se activa solo ~20 min antes.
                      </p>
                    )}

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
                          <div className="flex items-center justify-between gap-2 px-3 py-2 text-[10px] font-semibold text-[#7A6A75]">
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
                        ) : effectiveStatus === "PROGRAMADO" ? (
                          <p className="text-[11px] font-semibold text-[#402B42]">
                            Aún no se envía a cocina. Empieza la preparación unos 20
                            minutos antes de la hora programada.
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
                                        done ? "text-[#004D2E]" : "text-[#7A6A75]"
                                      }`}
                                    >
                                      {step.short}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[10px] text-[#7A6A75]">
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

                    {order.deliveryPin &&
                      effectiveStatus !== "ENTREGADO" &&
                      effectiveStatus !== "CANCELADO" && (
                        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#CBE3D4] bg-[#EAF3EC] px-3 py-2.5">
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold text-[#004D2E]">
                              PIN de entrega
                            </p>
                            <p className="text-[11px] leading-snug text-[#2F5F45]">
                              Dáselo al repartidor solo cuando recibas tu pedido.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyPromoCode(order.deliveryPin || "")}
                            className="shrink-0 font-mono text-xl font-black tracking-[0.3em] text-[#004D2E]"
                            title="Copiar PIN"
                          >
                            {order.deliveryPin}
                          </button>
                        </div>
                      )}

                    {/* Fila de miniaturas de los productos enviados */}
                    <div className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-none">
                      {order.items.map((item) => (
                        <div
                          key={`${order.code}-${item.id}`}
                          className="w-16 h-16 rounded-2xl bg-[#F2E9F3] overflow-hidden p-1 border border-slate-100 shrink-0 relative"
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
                          <span className="absolute -bottom-1 -right-1 bg-[#2A1B2C] text-white font-black text-[9px] w-5 h-5 rounded-full flex items-center justify-center">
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
                        className="bg-[#F2E9F3] hover:bg-[#e9dfe6] text-[#2A1B2C] font-black text-xs py-2.5 rounded-full flex items-center justify-center gap-1.5 transition-colors"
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

                    {(order.shareUrl || order.recipientUrl) && (
                      <div className="flex flex-wrap gap-2">
                        {order.shareUrl && (
                          <>
                            <button
                              type="button"
                              onClick={() => copyPromoCode(order.shareUrl || "")}
                              className="min-h-10 rounded-full border border-[#E6D9C8] bg-white px-3 text-[11px] font-bold text-[#402B42]"
                            >
                              {copiedCode === order.shareUrl
                                ? "Enlace copiado"
                                : "Copiar enlace de seguimiento"}
                            </button>
                            <a
                              href={`https://wa.me/?text=${encodeURIComponent(
                                `Sigue en vivo mi pedido de TropiGO: ${order.shareUrl}`
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-10 items-center rounded-full border border-[#E6D9C8] bg-white px-3 text-[11px] font-bold text-[#402B42]"
                            >
                              Compartir avance
                            </a>
                          </>
                        )}
                        {order.recipientUrl && (
                          <a
                            href={order.recipientUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-10 items-center gap-1 rounded-full border border-[#E6D9C8] bg-white px-3 text-[11px] font-bold text-[#402B42]"
                          >
                            <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                            Enlace del regalo
                          </a>
                        )}
                      </div>
                    )}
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
          <div className="space-y-4">
            <SectionHeader
              title="Mi perfil"
              subtitle="Tus datos, pedidos y seguridad."
            />

            {!isAuthenticated && (
              <div className="space-y-2.5 rounded-2xl border border-[#CBE3D4] bg-[#EAF3EC] p-4">
                <div>
                  <p className="text-[13.5px] font-bold text-[#004D2E]">
                    Estás explorando como invitado
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-[#52434E]">
                    Puedes ver comercios, menús y precios libremente. Para agregar al
                    carrito, pedir, viajar o acumular sellos, inicia sesión o crea tu cuenta.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openLoginGate(
                        "LOGIN",
                        "Inicia sesión para pedir, viajar y ver tu cuenta."
                      )
                    }
                    className="min-h-11 rounded-xl bg-[#402B42] px-3 text-[12px] font-bold text-white transition-colors hover:bg-[#2A1B2C]"
                  >
                    Iniciar sesión
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openLoginGate(
                        "REGISTER",
                        "Crea tu cuenta para pedir, viajar y acumular sellos."
                      )
                    }
                    className="min-h-11 rounded-xl bg-[#004D2E] px-3 text-[12px] font-bold text-white transition-colors hover:bg-[#003B23]"
                  >
                    Crear cuenta
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/forgot-password"
                    className="flex min-h-10 items-center justify-center rounded-xl border border-[#EDE4D7] bg-white px-3 text-center text-[11.5px] font-bold text-[#402B42]"
                  >
                    Recuperar contraseña
                  </Link>
                  <Link
                    href="/cuenta"
                    className="flex min-h-10 items-center justify-center rounded-xl border border-[#EDE4D7] bg-white px-3 text-center text-[11.5px] font-bold text-[#402B42]"
                  >
                    Entrar a Mi cuenta
                  </Link>
                </div>
              </div>
            )}

            {isAuthenticated && (
              <Link
                href="/cuenta"
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#EDE4D7] bg-white px-4 py-3.5 text-left transition-colors hover:bg-[#FAF7F2]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F2E9F3] text-[#402B42]">
                    <KeyRound className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[13.5px] font-bold text-[#2A1B2C]">
                      Mi cuenta TropiGO
                    </p>
                    <p className="text-[11.5px] text-[#7A6A75]">
                      Cambia tu contraseña, correo, teléfono y revisa tus sesiones
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#B8AAB3]" />
              </Link>
            )}

            <Link
              href="/seguridad"
              className="flex items-center justify-between gap-3 rounded-2xl border border-[#EDE4D7] bg-white px-4 py-3.5 text-left transition-colors hover:bg-[#FAF7F2]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FBE4DF] text-[#9B1C1C]">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[13.5px] font-bold text-[#2A1B2C]">
                    Seguridad y contactos
                  </p>
                  <p className="text-[11.5px] text-[#7A6A75]">
                    Botón SOS, servicios activos y contactos de confianza
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#B8AAB3]" />
            </Link>

            <div className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#F2E9F3] text-[15px] font-bold text-[#402B42]">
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
                  <h3 className="truncate text-[16px] font-bold leading-tight text-[#2A1B2C]">
                    {customerName.trim() || "Cliente TropiGO"}
                  </h3>
                  <p className="truncate text-[12px] text-[#7A6A75]">
                    {customerPhone.trim() || "Agrega tu número de WhatsApp"}
                  </p>
                  <span
                    className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      accountVerified || phoneVerified
                        ? "bg-[#EAF3EC] text-[#004D2E]"
                        : "bg-[#FDF2CC] text-[#7A5200]"
                    }`}
                  >
                    {accountVerified || phoneVerified ? (
                      <>
                        <ShieldCheck className="h-3 w-3" />
                        {phoneVerified
                          ? "Cuenta verificada · WhatsApp"
                          : verifiedChannel === "EMAIL"
                          ? "Cuenta verificada · Correo"
                          : "Cuenta verificada"}
                      </>
                    ) : isAuthenticated ? (
                      <>
                        <Sparkles className="h-3 w-3" /> Pendiente de verificación
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3 w-3" /> Modo invitado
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
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#EDE4D7] bg-white text-[#402B42] transition-colors hover:bg-[#FAF7F2]"
                  title="Editar mis datos"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 grid grid-cols-3 divide-x divide-[#EDE4D7] rounded-xl bg-[#FAF7F2] py-2.5 text-center">
                <div>
                  <p className="text-[16px] font-bold text-[#2A1B2C]">{savedOrders.length}</p>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                    Pedidos
                  </p>
                </div>
                <div>
                  <p className="text-[16px] font-bold text-[#2A1B2C]">{cart.length}</p>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                    En carrito
                  </p>
                </div>
                <div>
                  <p className="text-[16px] font-bold text-[#2A1B2C]">7/11</p>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                    Ruletas
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#EDE4D7] bg-white p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wide text-[#C84B09]">
                    Seguridad
                  </p>
                  <h3 className="text-[14px] font-bold text-[#2A1B2C]">Verificación de cuenta</h3>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ${
                    accountVerified || phoneVerified
                      ? "bg-[#EAF3EC] text-[#004D2E]"
                      : "bg-[#FDF2CC] text-[#7A5200]"
                  }`}
                >
                  {accountVerified || phoneVerified ? "Verificado" : "Pendiente"}
                </span>
              </div>

              {!accountVerified && !phoneVerified && (
                <button
                  type="button"
                  onClick={() =>
                    openLoginGate(
                      isAuthenticated ? "VERIFY_ONLY" : "REGISTER",
                      isAuthenticated
                        ? "Verifica tu cuenta por WhatsApp o correo."
                        : "Crea tu cuenta y verifica tu WhatsApp para pedir."
                    )
                  }
                  className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 py-2.5 text-[12.5px] font-bold text-white transition-colors hover:bg-[#003B23]"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {isAuthenticated
                    ? "Verificar cuenta por WhatsApp o Correo"
                    : "Iniciar sesión y verificar cuenta"}
                </button>
              )}

              <PhoneVerification
                phone={customerPhone}
                purpose="CUSTOMER"
                verified={phoneVerified}
                onVerified={() => {
                  setPhoneVerified(true);
                  setAccountVerified(true);
                  setVerifiedChannel("WHATSAPP");
                }}
              />
              <p className="mt-2 text-[10.5px] leading-snug text-[#7A6A75]">
                Al verificar tu cuenta con WhatsApp o Correo, tus pedidos, el seguimiento y
                la tarjeta de fidelidad quedan protegidos y asociados a tu perfil.
              </p>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[
                { id: "viajes" as PortalTab, label: "Viajes", icon: Car, tone: "bg-[#F2E9F3] text-[#402B42]" },
                { id: "envios" as PortalTab, label: "Envíos", icon: Package, tone: "bg-[#FBEADF] text-[#C84B09]" },
                { id: "premios" as PortalTab, label: "Premios", icon: Gift, tone: "bg-[#FDF2CC] text-[#7A5200]" },
                { id: "rastreo" as PortalTab, label: "Rastreo", icon: Route, tone: "bg-[#EAF3EC] text-[#004D2E]" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => goTab(item.id)}
                    className="flex flex-col items-center gap-1.5 rounded-2xl border border-[#EDE4D7] bg-white p-3 transition-colors hover:bg-[#FAF7F2]"
                  >
                    <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.tone}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-[11px] font-semibold text-[#402B42]">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="divide-y divide-[#EDE4D7] overflow-hidden rounded-2xl border border-[#EDE4D7] bg-white">
              <button
                onClick={() => setIsAddressModalOpen(true)}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-[#FAF7F2]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF3EC] text-[#004D2E]">
                    <MapPin className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-[13.5px] font-bold text-[#2A1B2C]">Mis direcciones</h4>
                    <p className="truncate text-[11.5px] text-[#7A6A75]">
                      {deliveryAddress.trim() || "Agrega tu dirección de entrega"}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#B8AAB3]" />
              </button>

              <button
                onClick={() => goTab("carrito")}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-[#FAF7F2]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2E9F3] text-[#402B42]">
                    <CreditCard className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-[13.5px] font-bold text-[#2A1B2C]">Métodos de pago</h4>
                    <p className="text-[11.5px] text-[#7A6A75]">
                      {paymentMethod === "EFECTIVO" ? "Efectivo al recibir" : "QR Simple Bancario"}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#B8AAB3]" />
              </button>

              <button
                onClick={() => goTab("promos")}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-[#FAF7F2]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FBEADF] text-[#C84B09]">
                    <Ticket className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-[13.5px] font-bold text-[#2A1B2C]">Cupones</h4>
                    <p className="text-[11.5px] text-[#7A6A75]">Tus descuentos disponibles</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#B8AAB3]" />
              </button>

              <button
                onClick={() => goTab("pedidos")}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-[#FAF7F2]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF2CC] text-[#7A5200]">
                    <Receipt className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-[13.5px] font-bold text-[#2A1B2C]">Mis pedidos y seguimiento</h4>
                    <p className="text-[11.5px] text-[#7A6A75]">Historial y estado en vivo</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#B8AAB3]" />
              </button>

              <Link
                href="/trabajadores"
                className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-[#FAF7F2]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FBEADF] text-[#C84B09]">
                    <Store className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-[13.5px] font-bold text-[#2A1B2C]">
                      Soy repartidor o comercio
                    </h4>
                    <p className="text-[11.5px] text-[#7A6A75]">
                      Registrarme o entrar a mi panel para tomar pedidos
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#B8AAB3]" />
              </Link>

              <button
                onClick={() => {
                  setProfileDraftName(customerName);
                  setProfileDraftPhone(customerPhone);
                  setIsProfileModalOpen(true);
                }}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-[#FAF7F2]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2E9F3] text-[#402B42]">
                    <User className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-[13.5px] font-bold text-[#2A1B2C]">
                      Mis datos de contacto
                    </h4>
                    <p className="text-[11.5px] text-[#7A6A75]">
                      {customerPhone || "Nombre y WhatsApp para tus pedidos"}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#B8AAB3]" />
              </button>

              {isAuthenticated && (
                <button
                  onClick={() => {
                    setDeleteAccountConfirm("");
                    setDeleteAccountError("");
                    setIsDeleteAccountOpen(true);
                  }}
                  className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-[#FBEBE8]"
                >
                  <div className="flex items-center gap-3.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FBEBE8] text-[#A22A1A]">
                      <Trash2 className="h-4 w-4" />
                    </span>
                    <div>
                      <h4 className="text-[13.5px] font-bold text-[#A22A1A]">Eliminar mi cuenta</h4>
                      <p className="text-[11.5px] text-[#7A6A75]">
                        Baja definitiva y borrado de tus datos personales
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#B8AAB3]" />
                </button>
              )}

              {isAuthenticated ? (
                <button
                  onClick={() => void handleCustomerLogout()}
                  className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-[#FBEBE8]"
                >
                  <div className="flex items-center gap-3.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FBEBE8] text-[#A22A1A]">
                      <LogOut className="h-4 w-4" />
                    </span>
                    <div>
                      <h4 className="text-[13.5px] font-bold text-[#A22A1A]">Cerrar sesión</h4>
                      <p className="text-[11.5px] text-[#7A6A75]">
                        Salir y seguir explorando como invitado
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#B8AAB3]" />
                </button>
              ) : (
                <button
                  onClick={() =>
                    openLoginGate(
                      "LOGIN",
                      "Inicia sesión para pedir, viajar y gestionar tu cuenta."
                    )
                  }
                  className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-[#FAF7F2]"
                >
                  <div className="flex items-center gap-3.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF3EC] text-[#004D2E]">
                      <ShieldCheck className="h-4 w-4" />
                    </span>
                    <div>
                      <h4 className="text-[13.5px] font-bold text-[#004D2E]">
                        Iniciar sesión o crear cuenta
                      </h4>
                      <p className="text-[11.5px] text-[#7A6A75]">
                        Ingresa con contraseña, WhatsApp o correo
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#B8AAB3]" />
                </button>
              )}

              <Link
                href="/forgot-password"
                className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-[#FAF7F2]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF2CC] text-[#7A5200]">
                    <KeyRound className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-[13.5px] font-bold text-[#2A1B2C]">
                      Recuperar mi contraseña
                    </h4>
                    <p className="text-[11.5px] text-[#7A6A75]">
                      Te enviamos un enlace por WhatsApp para cambiarla
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#B8AAB3]" />
              </Link>

              <a
                href="/tropigo.apk"
                download="TropiGO.apk"
                className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-[#FAF7F2]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF3EC] text-[#004D2E]">
                    <Phone className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-[13.5px] font-bold text-[#2A1B2C]">
                      Descargar App Android (APK)
                    </h4>
                    <p className="text-[11.5px] text-[#7A6A75]">Instala TropiGO directo en tu celular</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#B8AAB3]" />
              </a>

              <Link
                href="https://wa.me/59157770679?text=Hola%20TropiBot%2C%20necesito%20ayuda%20con%20mi%20cuenta"
                target="_blank"
                className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-[#FAF7F2]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF3EC] text-[#004D2E]">
                    <HelpCircle className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-[13.5px] font-bold text-[#2A1B2C]">
                      Ayuda y soporte WhatsApp
                    </h4>
                    <p className="text-[11.5px] text-[#7A6A75]">
                      Atención oficial con IA (+591 57770679)
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#B8AAB3]" />
              </Link>
            </div>

            <p className="pb-2 text-center text-[10.5px] text-[#7A6A75]">
              TropiGO · Delivery, viajes y envíos en Ivirgarzama 🌴
            </p>
          </div>
        )}

      </main>

      {/* ============================================================== */}
      {/* 3. MODAL DE PRODUCTO ESTILO PEDIDOSYA (FOTO + NOTAS AL CHEF + EXTRA) */}
      {/* ============================================================== */}
      {selectedProductForModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white sm:rounded-3xl">
            <div className="flex justify-center pt-2.5">
              <span className="h-1 w-10 rounded-full bg-[#E3D8CE]" />
            </div>

            <div className="relative h-40 w-full shrink-0 bg-[#FAF7F2] sm:h-48">
              <img
                src={getProductPhoto(selectedProductForModal.product)}
                alt={selectedProductForModal.product.name}
                className="h-full w-full object-contain p-4"
              />
              <button
                onClick={() => setSelectedProductForModal(null)}
                aria-label="Cerrar"
                className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border border-[#EDE4D7] bg-white text-[#402B42]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              <div>
                <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#7A6A75]">
                  {selectedProductForModal.merchantName}
                </p>
                <h2 className="mt-1 font-display text-[21px] font-bold leading-tight text-[#2A1B2C]">
                  {selectedProductForModal.product.name}
                </h2>
                <p className="mt-1 text-[19px] font-black text-[#004D2E]">
                  {formatBs(selectedProductForModal.product.price)}
                </p>
                {selectedProductForModal.product.description && (
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#7A6A75]">
                    {selectedProductForModal.product.description}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="modalNotes"
                  className="flex items-center justify-between text-[12.5px] font-bold text-[#2A1B2C]"
                >
                  <span>Notas para el local</span>
                  <span className="text-[11px] font-medium text-[#9A8C95]">Opcional</span>
                </label>
                <textarea
                  id="modalNotes"
                  name="modalNotes"
                  rows={2}
                  placeholder="Ej: sin cebolla, bien tostado…"
                  value={modalNotes}
                  onChange={(e) => setModalNotes(e.target.value)}
                  className="w-full resize-none rounded-xl border border-[#EDE4D7] bg-white px-3 py-2.5 text-[13px] text-[#2A1B2C] outline-none placeholder-[#9A8C95] focus:border-[#402B42]"
                />
              </div>

              <div className="flex items-center justify-between border-t border-[#EDE4D7] pt-3">
                <span className="text-[13.5px] font-bold text-[#2A1B2C]">Cantidad</span>
                <QtyStepper
                  quantity={modalQuantity}
                  onDecrease={() => setModalQuantity((q) => Math.max(1, q - 1))}
                  onIncrease={() => setModalQuantity((q) => q + 1)}
                  min={1}
                  size="md"
                />
              </div>
            </div>

            <div className="border-t border-[#EDE4D7] p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
              <button
                onClick={handleAddFromModal}
                className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl bg-[#004D2E] px-4 text-white"
              >
                <span className="text-[14.5px] font-bold">Agregar al pedido</span>
                <span className="text-[14.5px] font-black">
                  {formatBs(selectedProductForModal.product.price * modalQuantity)}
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
        !isCheckoutOpen &&
        !selectedProductForModal &&
        activeTab !== "carrito" &&
        activeTab !== "menu" && (
        <div className="fixed bottom-[4.75rem] left-4 right-4 z-40 mx-auto max-w-xl lg:bottom-6">
          <button
            type="button"
            onClick={() => goTab("carrito")}
            className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[#004D2E] p-3.5 text-white shadow-lg sm:p-4"
          >
            <span className="flex items-center gap-3">
              <span className="relative rounded-xl bg-white/15 p-2">
                <ShoppingBag className="h-5 w-5" />
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C84B09] px-1 text-[10px] font-black text-white">
                  {totalItemsCount}
                </span>
              </span>
              <span className="text-left">
                <span className="block text-[13.5px] font-bold">Ver tu carrito</span>
                <span className="block text-[11.5px] text-white/75">
                  {cart.length} {cart.length === 1 ? "producto" : "productos"} ·{" "}
                  {formatBs(subtotal)}
                </span>
              </span>
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>
        </div>
      )}


      {/* ============================================================== */}
      {/* 6. MODAL DE CHECKOUT FINAL */}
      {/* ============================================================== */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <form
            onSubmit={handleSubmitOrder}
            className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white sm:rounded-3xl"
          >
            <div className="flex justify-center pt-2.5">
              <span className="h-1 w-10 rounded-full bg-[#E3D8CE]" />
            </div>

            <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-1.5">
              <div>
                <h2 className="font-display text-[21px] font-bold leading-tight text-[#2A1B2C]">
                  Confirmar pedido
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#7A6A75]">
                  Revisa los datos y listo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(false)}
                aria-label="Cerrar"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#EDE4D7] bg-white text-[#402B42]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-4">
              <section className="space-y-2.5">
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-[#7A6A75]">
                  Entrega
                </h3>
                <div className="space-y-1.5">
                  <label htmlFor="deliveryAddressModal" className="text-[12.5px] font-bold text-[#2A1B2C]">
                    Dirección
                  </label>
                  <input
                    id="deliveryAddressModal"
                    name="deliveryAddressModal"
                    type="text"
                    required
                    placeholder="Av. Mortensen esq. Cochabamba"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[#EDE4D7] bg-white px-3 text-[13.5px] text-[#2A1B2C] outline-none placeholder-[#9A8C95] focus:border-[#402B42]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="referencePoint" className="text-[12.5px] font-bold text-[#2A1B2C]">
                    Referencia
                  </label>
                  <input
                    id="referencePoint"
                    name="referencePoint"
                    type="text"
                    placeholder="Portón verde, al lado de la tienda Don Juan"
                    value={referencePoint}
                    onChange={(e) => setReferencePoint(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[#EDE4D7] bg-white px-3 text-[13.5px] text-[#2A1B2C] outline-none placeholder-[#9A8C95] focus:border-[#402B42]"
                  />
                </div>
                {zones.length > 0 && (
                  <div className="space-y-1.5">
                    <label htmlFor="deliveryZone" className="text-[12.5px] font-bold text-[#2A1B2C]">
                      Zona
                    </label>
                    <select
                      id="deliveryZone"
                      name="deliveryZone"
                      required
                      value={selectedZoneId}
                      onChange={(e) => setSelectedZoneId(e.target.value)}
                      className="h-11 w-full rounded-xl border border-[#EDE4D7] bg-white px-3 text-[13.5px] text-[#2A1B2C] outline-none focus:border-[#402B42]"
                    >
                      <option value="">Selecciona tu zona</option>
                      {zones.map((zone) => (
                        <option key={zone.id} value={zone.id}>
                          {zone.name} — {formatBs(zone.baseDeliveryCost)}
                        </option>
                      ))}
                    </select>
                    {selectedZone && (
                      <p className="text-[11.5px] text-[#7A6A75]">
                        Llega en ~{selectedZone.estimatedMinutes} min.
                      </p>
                    )}
                  </div>
                )}
              </section>

              <section className="space-y-2.5 border-t border-[#EDE4D7] pt-4">
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-[#7A6A75]">
                  Contacto
                </h3>
                <div className="space-y-1.5">
                  <label htmlFor="customerName" className="text-[12.5px] font-bold text-[#2A1B2C]">
                    Nombre
                  </label>
                  <input
                    id="customerName"
                    name="customerName"
                    type="text"
                    required
                    placeholder="Jhosep Carrasco"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[#EDE4D7] bg-white px-3 text-[13.5px] text-[#2A1B2C] outline-none placeholder-[#9A8C95] focus:border-[#402B42]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="customerPhone" className="text-[12.5px] font-bold text-[#2A1B2C]">
                    WhatsApp
                  </label>
                  <input
                    id="customerPhone"
                    name="customerPhone"
                    type="tel"
                    required
                    placeholder="57770679"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[#EDE4D7] bg-white px-3 text-[13.5px] text-[#2A1B2C] outline-none placeholder-[#9A8C95] focus:border-[#402B42]"
                  />
                </div>
              </section>

              <section className="space-y-2.5 border-t border-[#EDE4D7] pt-4">
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-[#7A6A75]">
                  Pago
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("EFECTIVO")}
                    className={`flex min-h-14 items-center gap-2.5 rounded-xl border px-3 text-left ${
                      paymentMethod === "EFECTIVO"
                        ? "border-[#004D2E] bg-[#EAF3EC]"
                        : "border-[#EDE4D7] bg-white"
                    }`}
                  >
                    <Wallet className="h-5 w-5 shrink-0 text-[#004D2E]" />
                    <span>
                      <span className="block text-[13px] font-bold text-[#2A1B2C]">Efectivo</span>
                      <span className="block text-[11px] text-[#7A6A75]">Al recibir</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("QR_BANCO")}
                    className={`flex min-h-14 items-center gap-2.5 rounded-xl border px-3 text-left ${
                      paymentMethod === "QR_BANCO"
                        ? "border-[#004D2E] bg-[#EAF3EC]"
                        : "border-[#EDE4D7] bg-white"
                    }`}
                  >
                    <QrCode className="h-5 w-5 shrink-0 text-[#004D2E]" />
                    <span>
                      <span className="block text-[13px] font-bold text-[#2A1B2C]">QR Simple</span>
                      <span className="block text-[11px] text-[#7A6A75]">Pago digital</span>
                    </span>
                  </button>
                </div>
              </section>

              <section className="space-y-2.5 border-t border-[#EDE4D7] pt-4">
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-[#7A6A75]">
                  ¿Cuándo lo quieres?
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={scheduleMode === "NOW"}
                    onClick={() => setScheduleMode("NOW")}
                    className={`min-h-11 rounded-xl border px-3 text-[13px] font-bold transition-colors ${
                      scheduleMode === "NOW"
                        ? "border-[#004D2E] bg-[#EAF3EC] text-[#004D2E]"
                        : "border-[#EDE4D7] bg-white text-[#52434E]"
                    }`}
                  >
                    Ahora
                  </button>
                  <button
                    type="button"
                    aria-pressed={scheduleMode === "SCHEDULE"}
                    onClick={() => setScheduleMode("SCHEDULE")}
                    className={`min-h-11 rounded-xl border px-3 text-[13px] font-bold transition-colors ${
                      scheduleMode === "SCHEDULE"
                        ? "border-[#004D2E] bg-[#EAF3EC] text-[#004D2E]"
                        : "border-[#EDE4D7] bg-white text-[#52434E]"
                    }`}
                  >
                    Programar
                  </button>
                </div>
                {scheduleMode === "SCHEDULE" && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="orderScheduledAt"
                      className="text-[12.5px] font-bold text-[#2A1B2C]"
                    >
                      Fecha y hora (Bolivia)
                    </label>
                    <input
                      id="orderScheduledAt"
                      type="datetime-local"
                      required
                      min={scheduleBounds.min}
                      max={scheduleBounds.max}
                      value={scheduledAt}
                      onChange={(e) => setScheduledAt(e.target.value)}
                      className="h-11 w-full rounded-xl border border-[#EDE4D7] bg-white px-3 text-[13.5px] text-[#2A1B2C] outline-none focus:border-[#402B42]"
                    />
                    <p className="text-[11px] leading-snug text-[#7A6A75]">
                      La cocina recibe tu pedido unos 20 minutos antes de la hora elegida.
                      Mínimo 20 minutos de anticipación, máximo 14 días.
                    </p>
                  </div>
                )}
              </section>

              <section className="space-y-2.5 border-t border-[#EDE4D7] pt-4">
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-[#7A6A75]">
                  Regalo
                </h3>
                <label className="flex min-h-11 items-start justify-between gap-3 rounded-xl border border-[#EDE4D7] bg-white px-3 py-2.5">
                  <span>
                    <span className="block text-[13px] font-bold text-[#2A1B2C]">
                      Enviar como regalo
                    </span>
                    <span className="block text-[11px] leading-snug text-[#7A6A75]">
                      Quien recibe confirmará por un enlace privado. Si no puede recibirlo, te
                      avisamos sin cancelar el pedido.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={isGiftOrder}
                    onChange={(e) => setIsGiftOrder(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#004D2E]"
                    aria-label="Enviar como regalo"
                  />
                </label>
                {isGiftOrder && (
                  <div className="space-y-2 rounded-xl bg-[#FAF7F2] p-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="giftRecipientName"
                        className="text-[12px] font-bold text-[#2A1B2C]"
                      >
                        Nombre de quien recibe
                      </label>
                      <input
                        id="giftRecipientName"
                        type="text"
                        required
                        maxLength={80}
                        placeholder="Ej: Rosa Villarroel"
                        value={giftRecipientName}
                        onChange={(e) => setGiftRecipientName(e.target.value)}
                        className="h-11 w-full rounded-xl border border-[#EDE4D7] bg-white px-3 text-[13.5px] text-[#2A1B2C] outline-none placeholder-[#9A8C95] focus:border-[#402B42]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="giftRecipientPhone"
                        className="text-[12px] font-bold text-[#2A1B2C]"
                      >
                        WhatsApp de quien recibe
                      </label>
                      <input
                        id="giftRecipientPhone"
                        type="tel"
                        required
                        inputMode="tel"
                        placeholder="71234567"
                        value={giftRecipientPhone}
                        onChange={(e) => setGiftRecipientPhone(e.target.value)}
                        className="h-11 w-full rounded-xl border border-[#EDE4D7] bg-white px-3 text-[13.5px] text-[#2A1B2C] outline-none placeholder-[#9A8C95] focus:border-[#402B42]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="giftMessage"
                        className="text-[12px] font-bold text-[#2A1B2C]"
                      >
                        Mensaje de regalo (opcional)
                      </label>
                      <textarea
                        id="giftMessage"
                        rows={2}
                        maxLength={200}
                        placeholder="Ej: Disfruta tu almuerzo, con cariño"
                        value={giftMessage}
                        onChange={(e) => setGiftMessage(e.target.value)}
                        className="w-full rounded-xl border border-[#EDE4D7] bg-white px-3 py-2 text-[13px] text-[#2A1B2C] outline-none placeholder-[#9A8C95] focus:border-[#402B42]"
                      />
                    </div>
                  </div>
                )}
              </section>

              <section className="space-y-2.5 border-t border-[#EDE4D7] pt-4">
                <h3 className="text-[12px] font-bold uppercase tracking-wide text-[#7A6A75]">
                  Seguridad y propina
                </h3>
                <label className="flex min-h-11 items-start gap-3 rounded-xl border border-[#EDE4D7] bg-white px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={requireDeliveryPin}
                    onChange={(e) => setRequireDeliveryPin(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#004D2E]"
                  />
                  <span>
                    <span className="block text-[13px] font-bold text-[#2A1B2C]">
                      Pedir PIN de entrega
                    </span>
                    <span className="block text-[11px] leading-snug text-[#7A6A75]">
                      Generamos un PIN de 4 dígitos. El repartidor te lo pedirá antes de
                      entregarte el pedido. Tú solo lo ves en esta app y en tu seguimiento.
                    </span>
                  </span>
                </label>
                <div className="space-y-1.5">
                  <p className="text-[12.5px] font-bold text-[#2A1B2C]">
                    Propina para el repartidor (opcional)
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {[0, 2, 5, 10].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={tipAmount === preset}
                        onClick={() => setTipAmount(preset)}
                        className={`min-h-10 rounded-xl border px-3 text-[12.5px] font-bold transition-colors ${
                          tipAmount === preset
                            ? "border-[#004D2E] bg-[#EAF3EC] text-[#004D2E]"
                            : "border-[#EDE4D7] bg-white text-[#52434E]"
                        }`}
                      >
                        {preset === 0 ? "Sin propina" : formatBs(preset)}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step={0.5}
                      inputMode="decimal"
                      value={tipAmount}
                      onChange={(e) =>
                        setTipAmount(
                          Math.max(0, Math.min(50, Math.round((Number(e.target.value) || 0) * 2) / 2))
                        )
                      }
                      aria-label="Otro monto de propina en bolivianos"
                      className="h-10 w-24 rounded-xl border border-[#EDE4D7] bg-white px-3 text-[13px] font-semibold text-[#2A1B2C] outline-none focus:border-[#402B42]"
                    />
                  </div>
                  <p className="text-[11px] leading-snug text-[#7A6A75]">
                    Se paga en efectivo directamente al repartidor al recibir. No se suma al
                    total del pedido.
                  </p>
                </div>
              </section>

              {orderSubmitError && (
                <p className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] px-3 py-2 text-[12px] font-semibold text-[#A91D48]">
                  {orderSubmitError}
                </p>
              )}
            </div>

            <div className="border-t border-[#EDE4D7] p-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
              <div className="mb-2.5 space-y-1 text-[12.5px] text-[#52434E]">
                <div className="flex justify-between">
                  <span>Subtotal + envío</span>
                  <span>
                    {formatBs(subtotal)} + {formatBs(deliveryFee)}
                  </span>
                </div>
                <div className="flex justify-between text-[15px] font-black text-[#2A1B2C]">
                  <span>Total</span>
                  <span>{formatBs(grandTotal)}</span>
                </div>
                {tipAmount > 0 && (
                  <div className="flex justify-between text-[11.5px] text-[#7A6A75]">
                    <span>Propina en efectivo al repartidor (aparte)</span>
                    <span>{formatBs(tipAmount)}</span>
                  </div>
                )}
                {scheduleMode === "SCHEDULE" && scheduledAt && (
                  <p className="text-[11.5px] font-semibold text-[#402B42]">
                    Programado para {scheduledAt.replace("T", " ")} (hora Bolivia)
                  </p>
                )}
              </div>
              <button
                type="submit"
                disabled={submittingOrder}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#004D2E] px-4 text-[14.5px] font-bold text-white disabled:opacity-60"
              >
                {submittingOrder ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Registrando pedido…
                  </>
                ) : scheduleMode === "SCHEDULE" ? (
                  `Programar pedido · ${formatBs(grandTotal)}`
                ) : (
                  `Confirmar pedido · ${formatBs(grandTotal)}`
                )}
              </button>
              <p className="mt-2 text-center text-[11px] leading-snug text-[#7A6A75]">
                TropiGO valida precios y disponibilidad. Si no hay conexión, puedes enviarlo por
                WhatsApp desde tu cuenta sin perder tus datos.
              </p>
            </div>
          </form>
        </div>
      )}

      {/* ============================================================== */}
      {/* 7. MODAL DE PEDIDO ENVIADO (RESUMEN + WHATSAPP + RASTREO) */}
      {/* ============================================================== */}
      {isOrderSentOpen && lastSentOrder && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto p-6 shadow-2xl border border-slate-100 space-y-4 text-center">
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-[#004D2E] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h3 className="font-black text-base text-slate-900">
                {lastSentOrder.status === "PROGRAMADO"
                  ? "¡Pedido programado!"
                  : lastSentOrder.direct
                  ? "¡Pedido registrado!"
                  : "¡Pedido enviado!"}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                {lastSentOrder.status === "PROGRAMADO"
                  ? "Tu pedido se activa solo para cocina y repartidor unos 20 minutos antes de la hora elegida. Puedes seguir el estado en el mapa."
                  : lastSentOrder.direct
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
              {(lastSentOrder.tipAmount ?? 0) > 0 && (
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>Propina en efectivo al repartidor (aparte)</span>
                  <span>{formatBs(lastSentOrder.tipAmount || 0)}</span>
                </div>
              )}
            </div>

            {lastSentOrder.scheduledFor && (
              <p className="flex items-center justify-center gap-2 rounded-xl border border-[#E4D3E6] bg-[#F2E9F3] px-3 py-2.5 text-xs font-bold text-[#402B42]">
                <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                Programado para {formatBoliviaDateTimeLabel(lastSentOrder.scheduledFor)}
              </p>
            )}

            {lastSentOrder.deliveryPin && (
              <div className="rounded-2xl border border-[#CBE3D4] bg-[#EAF3EC] p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#004D2E]">
                  Tu PIN de entrega
                </p>
                <button
                  type="button"
                  onClick={() => copyPromoCode(lastSentOrder.deliveryPin || "")}
                  className="mx-auto mt-1 flex items-center gap-2 font-mono text-3xl font-black tracking-[0.35em] text-[#004D2E]"
                  title="Copiar PIN"
                >
                  {lastSentOrder.deliveryPin}
                  <Copy className="h-4 w-4" aria-hidden="true" />
                </button>
                <p className="mt-1 text-[11px] leading-snug text-[#2F5F45]">
                  {copiedCode === lastSentOrder.deliveryPin
                    ? "PIN copiado. "
                    : ""}
                  Dáselo al repartidor solo cuando tengas tu pedido en la mano. Nunca lo compartas por WhatsApp.
                </p>
              </div>
            )}

            {lastSentOrder.isGift && lastSentOrder.recipientUrl && (
              <div className="rounded-2xl border border-[#EDE4D7] bg-[#FAF7F2] p-3.5 text-left">
                <p className="flex items-center gap-2 text-xs font-bold text-[#402B42]">
                  <Gift className="h-4 w-4" aria-hidden="true" />
                  Regalo para {lastSentOrder.recipientName || "tu contacto"}
                </p>
                <p className="mt-1 text-[11px] leading-snug text-[#5F4B66]">
                  Comparte este enlace con quien recibe para que confirme la entrega:
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => copyPromoCode(lastSentOrder.recipientUrl || "")}
                    className="min-h-11 rounded-xl border border-[#E6D9C8] bg-white px-3 text-xs font-bold text-[#402B42]"
                  >
                    {copiedCode === lastSentOrder.recipientUrl ? "Enlace copiado" : "Copiar enlace"}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `¡Hola${lastSentOrder.recipientName ? ` ${lastSentOrder.recipientName}` : ""}! Te envié un regalo por TropiGO. Confírmalo aquí: ${lastSentOrder.recipientUrl}`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#004D2E] px-3 text-xs font-bold text-white"
                  >
                    Enviar por WhatsApp
                  </a>
                </div>
              </div>
            )}

            {lastSentOrder.shareUrl && (
              <div className="rounded-2xl border border-[#EDE4D7] bg-white p-3.5 text-left">
                <p className="flex items-center gap-2 text-xs font-bold text-[#402B42]">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Compartir seguimiento
                </p>
                <p className="mt-1 text-[11px] leading-snug text-[#5F4B66]">
                  Enlace de solo lectura para que un familiar vea el avance. No muestra
                  teléfonos ni tu PIN.
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => copyPromoCode(lastSentOrder.shareUrl || "")}
                    className="min-h-11 rounded-xl border border-[#E6D9C8] bg-white px-3 text-xs font-bold text-[#402B42]"
                  >
                    {copiedCode === lastSentOrder.shareUrl ? "Enlace copiado" : "Copiar enlace"}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Sigue en vivo mi pedido de TropiGO: ${lastSentOrder.shareUrl}`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#E6D9C8] bg-white px-3 text-xs font-bold text-[#402B42]"
                  >
                    Compartir por WhatsApp
                  </a>
                </div>
              </div>
            )}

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
      {/* 8.1 MODAL DE ELIMINACIÓN DE CUENTA (GOOGLE PLAY / PRIVACIDAD) */}
      {/* ============================================================== */}
      {isDeleteAccountOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-2xs">
          <div className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-black text-[#A22A1A]">Eliminar mi cuenta</h3>
              <button
                type="button"
                onClick={() => setIsDeleteAccountOpen(false)}
                disabled={isDeletingAccount}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 text-[11.5px] leading-relaxed text-[#5F4B66]">
              <p>
                Esta acción es <strong className="text-[#2A1B2C]">definitiva</strong>. Se borrarán tu
                nombre, teléfono, correo, direcciones, ubicación, conversaciones, sellos y premios.
              </p>
              <p>
                Los pedidos y carreras ya cerrados se conservan solo con fines contables, sin tus
                datos personales. Si tienes un pedido o carrera en curso, primero debes terminarlo
                o cancelarlo.
              </p>
            </div>

            <form onSubmit={handleDeleteAccount} className="space-y-3">
              <label htmlFor="deleteAccountConfirm" className="block text-xs font-bold text-slate-700">
                Escribe ELIMINAR para confirmar
              </label>
              <input
                id="deleteAccountConfirm"
                name="deleteAccountConfirm"
                type="text"
                autoComplete="off"
                value={deleteAccountConfirm}
                onChange={(e) => setDeleteAccountConfirm(e.target.value)}
                placeholder="ELIMINAR"
                disabled={isDeletingAccount}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#A22A1A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#A22A1A]/20"
              />

              {deleteAccountError && (
                <p role="alert" className="rounded-xl bg-[#FBEBE8] px-3 py-2 text-[11.5px] font-semibold text-[#A22A1A]">
                  {deleteAccountError}
                </p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsDeleteAccountOpen(false)}
                  disabled={isDeletingAccount}
                  className="min-h-11 flex-1 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    isDeletingAccount || deleteAccountConfirm.trim().toUpperCase() !== "ELIMINAR"
                  }
                  className="min-h-11 flex-1 rounded-xl bg-[#A22A1A] px-3 text-xs font-bold text-white hover:bg-[#861f12] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isDeletingAccount ? "Eliminando..." : "Eliminar cuenta"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 9. MODAL DE CAMBIO RÁPIDO DE DIRECCIÓN CON MAPA INTERACTIVO */}
      {/* ============================================================== */}
      {isAddressModalOpen && (
        <CustomerLocationPicker
          initialAddress={deliveryAddress}
          initialCoord={deliveryCoord}
          zones={mapZones}
          getDeliveryFeeLabel={(coord) => formatBs(deliveryFeeForCoord(coord))}
          onClose={() => setIsAddressModalOpen(false)}
          onConfirm={({ address, coord }) => {
            setDeliveryAddress(address);
            setDeliveryCoord(coord);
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
                  address,
                  confirmedLocation: true,
                  coord,
                })
              );
            } catch {}
            if (isAuthenticated) {
              void fetch("/api/public/customer-auth/me", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  defaultAddress: address,
                  savedLatitude: coord.lat,
                  savedLongitude: coord.lng,
                }),
              }).catch(() => {});
            }
            setIsAddressModalOpen(false);
          }}
        />
      )}

      {/* ============================================================== */}
      {/* 8. BARRA DE NAVEGACIÓN INFERIOR PREMIUM */}
      {/* ============================================================== */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#EDE4D7] bg-white/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-md lg:hidden">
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
                aria-label={tab.label}
                aria-current={isActive ? "page" : undefined}
                className="relative flex min-h-12 min-w-14 flex-col items-center justify-center gap-0.5 px-1 py-1"
              >
                <span
                  className={`relative flex h-8 w-12 items-center justify-center rounded-xl transition-colors ${
                    isActive ? "bg-[#EAF3EC] text-[#004D2E]" : "text-[#7A6A75]"
                  }`}
                >
                  <Icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.4 : 2} />
                  {tab.id === "carrito" && totalItemsCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#C84B09] px-1 text-[10px] font-bold text-white">
                      {totalItemsCount}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[11px] leading-none ${
                    isActive ? "font-bold text-[#004D2E]" : "font-medium text-[#7A6A75]"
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
