import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Bike,
  BookOpen,
  BrainCircuit,
  Compass,
  FlaskConical,
  Gift,
  LayoutDashboard,
  Map,
  MapPin,
  MessageSquare,
  Plug,
  Radio,
  Settings2,
  ShieldAlert,
  ShoppingBag,
  Store,
  TrendingUp,
  TriangleAlert,
  UtensilsCrossed,
  Users,
  Wallet,
} from "lucide-react";

export type CrmSectionBadge = "orders" | "conversations";

export interface CrmSection {
  href: string;
  name: string;
  title: string;
  description: string;
  steps: string[];
  tip: string;
  icon: LucideIcon;
  group: string;
  badge?: CrmSectionBadge;
}

export const CRM_GROUPS = [
  "Operación diaria",
  "Negocio y logística",
  "IA y canales",
  "Sistema y ayuda",
] as const;

export const CRM_SECTIONS: CrmSection[] = [
  {
    href: "/dashboard",
    name: "Panel Principal",
    title: "Panel Principal",
    description:
      "Tu centro de mando: pedidos, conversaciones, clientes y estado de las conexiones en una sola vista.",
    steps: [
      "Revisa las tarjetas KPI para detectar pedidos pendientes y volumen del día.",
      "Usa los accesos rápidos para entrar a Conversaciones, Pedidos o AI Studio.",
      "Confirma que WhatsApp, la base de datos y los modelos de IA estén activos.",
    ],
    tip: "Empieza y termina el día aquí: es la foto más rápida de la operación.",
    icon: LayoutDashboard,
    group: "Operación diaria",
  },
  {
    href: "/dashboard/conversaciones",
    name: "Conversaciones",
    title: "Bandeja de Conversaciones",
    description:
      "Todos los chats de WhatsApp y web en una bandeja. TropiBot responde solo y tú puedes intervenir cuando haga falta.",
    steps: [
      "Filtra por estado o busca por cliente para encontrar el chat correcto.",
      "Activa el Takeover humano para responder personalmente.",
      "Devuelve la conversación a TropiBot cuando termines la atención manual.",
    ],
    tip: "Los audios se transcriben automáticamente; revisa el contexto antes de responder.",
    icon: MessageSquare,
    group: "Operación diaria",
    badge: "conversations",
  },
  {
    href: "/dashboard/pedidos",
    name: "Pedidos",
    title: "Pedidos WhatsApp",
    description:
      "Ciclo completo del pedido: recibido, preparación, recojo, en camino y entregado, con montos en bolivianos.",
    steps: [
      "Atiende primero los pedidos en estado RECIBIDO.",
      "Avanza el estado a medida que cocina y reparto confirman.",
      "Asigna un repartidor y verifica el pago antes de cerrar la entrega.",
    ],
    tip: "Un pedido ENTREGADO suma un sello de fidelidad automáticamente.",
    icon: ShoppingBag,
    group: "Operación diaria",
    badge: "orders",
  },
  {
    href: "/dashboard/excepciones",
    name: "Excepciones",
    title: "Cola de Excepciones",
    description:
      "Pedidos que necesitan atención humana: sin repartidor disponible, sin aceptación o con comercio que no confirmó a tiempo.",
    steps: [
      "Revisa primero los pedidos con más tiempo esperando.",
      "Asigna un repartidor manualmente o contacta al comercio.",
      "El pedido sale de la cola cuando avanza de estado o se cancela.",
    ],
    tip: "El despacho automático reintenta hasta 3 repartidores antes de escalar un pedido.",
    icon: TriangleAlert,
    group: "Operación diaria",
  },
  {
    href: "/dashboard/seguridad",
    name: "Seguridad & SOS",
    title: "Central de Seguridad",
    description:
      "Alertas SOS e incidentes enviados por los clientes desde la app durante pedidos y viajes activos, con contacto directo y estado de atención.",
    steps: [
      "Atiende primero las alertas SOS abiertas: llama al cliente y al repartidor.",
      "Toma el caso para marcar la alerta como EN_ATENCION.",
      "Al terminar, agrega una nota y márcala RESUELTA.",
    ],
    tip: "Si hay riesgo inmediato, coordina con la Policía (110) mientras atiendes la alerta.",
    icon: ShieldAlert,
    group: "Operación diaria",
  },
  {
    href: "/dashboard/clientes",
    name: "Clientes & Memoria",
    title: "Clientes y Memoria",
    description:
      "Ficha 360 de cada cliente: historial de pedidos, dirección guardada, preferencias y notas que la IA recuerda.",
    steps: [
      "Busca por nombre o teléfono para abrir la ficha completa.",
      "Revisa la memoria y las conversaciones recientes antes de contactar.",
      "Gestiona el opt-out si el cliente pide no recibir mensajes.",
    ],
    tip: "La IA usa esta memoria para no volver a preguntar dirección o preferencias.",
    icon: Users,
    group: "Operación diaria",
  },
  {
    href: "/dashboard/fidelidad",
    name: "Fidelidad & Sellos",
    title: "Fidelidad y Sellos",
    description:
      "Tarjetas de fidelidad con QR personal, sellos por pedido o carrera, niveles y canje de premios.",
    steps: [
      "Busca al cliente por nombre, teléfono o código TGO-XXXXXXXX.",
      "Agrega sellos o canjea un premio cuando corresponda.",
      "Comparte el QR personal para que el cliente consulte su tarjeta.",
    ],
    tip: "Hay dos ruletas: en el servicio 7 (no reinicia sellos) y en el 11 (reinicia la tarjeta).",
    icon: Gift,
    group: "Operación diaria",
  },
  {
    href: "/dashboard/comercios",
    name: "Comercios",
    title: "Comercios",
    description:
      "Alta y administración de restaurantes, tiendas y socios: datos, categorías, horarios y sucursales.",
    steps: [
      "Crea el comercio con nombre, teléfono, dirección y categoría.",
      "Configura horarios de atención y sucursales si tiene varios puntos.",
      "Activa o pausa el comercio según su disponibilidad real.",
    ],
    tip: "Un comercio pausado deja de aparecer en las recomendaciones de la IA.",
    icon: Store,
    group: "Negocio y logística",
  },
  {
    href: "/dashboard/catalogo",
    name: "Catálogo & Menús",
    title: "Catálogo y Promociones",
    description:
      "Productos, precios, fotos, disponibilidad y promociones por horario que la IA ofrece a los clientes.",
    steps: [
      "Agrega productos con precio, categoría y foto.",
      "Marca como agotado lo que no esté disponible hoy.",
      "Programa promociones con día y hora para que la IA las anuncie.",
    ],
    tip: "Precios y disponibilidad desactualizados generan pedidos que no se pueden cumplir.",
    icon: UtensilsCrossed,
    group: "Negocio y logística",
  },
  {
    href: "/dashboard/zonas",
    name: "Zonas & Tarifas",
    title: "Zonas y Tarifas",
    description:
      "Cobertura de delivery y mototaxi, tarifa base por zona y recargo por kilómetro desde la Plaza Principal.",
    steps: [
      "Revisa la tarifa base de cada zona y el tiempo estimado.",
      "Ajusta los kilómetros incluidos y el costo por km adicional.",
      "Verifica que el centro de cálculo sea la Plaza Principal de Ivirgarzama.",
    ],
    tip: "Si una zona no aparece, revisa que esté activa y con coordenadas válidas.",
    icon: MapPin,
    group: "Negocio y logística",
  },
  {
    href: "/dashboard/mapa",
    name: "Mapa & Directorio",
    title: "Mapa y Directorio de Ivirgarzama",
    description:
      "Directorio orientativo de negocios, mercados y puntos de referencia con ubicación, logo, horarios, teléfono y estado de verificación.",
    steps: [
      "Busca por nombre o filtra por categoría (mercados, tiendas, comida, salud…).",
      "Toca un marcador para revisar su ficha o corregir sus datos y ubicación.",
      "Usa Registrar para dar de alta un negocio nuevo marcando el punto en el mapa.",
    ],
    tip: "Los lugares que registran los conductores quedan sin verificar hasta que la central los revise.",
    icon: Map,
    group: "Negocio y logística",
  },
  {
    href: "/dashboard/movilidad",
    name: "Movilidad",
    title: "Movilidad y Mototaxi",
    description:
      "Carreras solicitadas por WhatsApp o web, asignación de conductores y cierre de viajes.",
    steps: [
      "Monitorea las solicitudes nuevas y su origen/destino.",
      "Asigna el conductor disponible más adecuado.",
      "Marca la carrera como finalizada para sellar fidelidad si está activo.",
    ],
    tip: "La tarifa mínima de mototaxi se configura en Ajustes y Zonas.",
    icon: Bike,
    group: "Negocio y logística",
  },
  {
    href: "/dashboard/logistica",
    name: "Logística & Demanda",
    title: "Logística y Demanda",
    description:
      "Demanda de los últimos 7 días por zona y hora, disponibilidad de riders y próximas programaciones de pedidos y viajes.",
    steps: [
      "Mira las zonas con más demanda para decidir dónde ubicar riders.",
      "Revisa las horas pico para reforzar la flota en esos turnos.",
      "Anticipa los pedidos y viajes programados de las próximas 72 horas.",
    ],
    tip: "La foto se calcula en vivo con los datos reales; no necesita tablas nuevas.",
    icon: TrendingUp,
    group: "Negocio y logística",
  },
  {
    href: "/dashboard/repartidores",
    name: "Repartidores",
    title: "Repartidores y Flota",
    description:
      "Equipo de reparto: alta, disponibilidad, vehículo, placa y QR personal de cobro.",
    steps: [
      "Da de alta al repartidor con teléfono y vehículo.",
      "Activa su disponibilidad para recibir asignaciones.",
      "Carga su QR de cobro para mostrarlo en la página de pago del pedido.",
    ],
    tip: "La asignación automática elige al repartidor activo con menos entregas.",
    icon: Bike,
    group: "Negocio y logística",
  },
  {
    href: "/dashboard/liquidaciones",
    name: "Caja & Liquidaciones",
    title: "Liquidaciones y Cierre de Caja",
    description:
      "Auditoría y conciliación de cobranza de repartidores, cruce de efectivo vs pagos digitales (QR) y rendición de cuentas con comercios.",
    steps: [
      "Revisa las carreras y pedidos entregados por cada repartidor en el periodo.",
      "Audita el efectivo en mano que cobró el chofer frente a los subtotales de comida adeudados a cocina.",
      "Genera el cierre de caja, envía el resumen por WhatsApp y marca la liquidación como pagada.",
    ],
    tip: "Si el cliente pagó en efectivo, el repartidor rinde el subtotal del restaurante y retiene su tarifa de entrega.",
    icon: Wallet,
    group: "Negocio y logística",
  },
  {
    href: "/dashboard/ia",
    name: "AI Studio",
    title: "AI Studio",
    description:
      "Personalidad de TropiBot, horarios, mensaje fuera de turno, respuestas rápidas, modelos y métricas de tokens.",
    steps: [
      "Ajusta nombre, tono, bienvenida e instrucciones del asistente.",
      "Configura horarios y el mensaje que se envía fuera de turno.",
      "Revisa consumo de tokens, latencia y errores por modelo.",
    ],
    tip: "Los cambios se aplican a los mensajes nuevos; prueba el resultado en el Simulador.",
    icon: BrainCircuit,
    group: "IA y canales",
  },
  {
    href: "/dashboard/conocimiento",
    name: "Conocimiento",
    title: "Base de Conocimiento",
    description:
      "Información oficial que usa la IA: servicios, tarifas, políticas, preguntas frecuentes y texto libre.",
    steps: [
      "Actualiza servicios y precios cuando cambie el negocio.",
      "Agrega preguntas frecuentes con respuestas claras.",
      "Guarda los cambios y pruébalos en el Simulador.",
    ],
    tip: "Mientras más precisa sea esta base, menos inventará la IA.",
    icon: BookOpen,
    group: "IA y canales",
  },
  {
    href: "/dashboard/canales",
    name: "Canales",
    title: "Canales de Comunicación",
    description:
      "Conexión oficial de WhatsApp Cloud API de Meta y personalización del chat web de TropiGO.",
    steps: [
      "Carga Phone Number ID, WABA ID, token y App Secret de Meta.",
      "Verifica el webhook y el estado de la conexión.",
      "Personaliza el color y mensaje de bienvenida del chat web.",
    ],
    tip: "El webhook debe apuntar a /api/channels/whatsapp/webhook.",
    icon: Radio,
    group: "IA y canales",
  },
  {
    href: "/dashboard/integraciones",
    name: "Integraciones",
    title: "Integraciones",
    description:
      "Conecta Google Calendar, Gmail, Sheets, Slack, Stripe y webhooks para ampliar lo que puede hacer el asistente.",
    steps: [
      "Conecta la cuenta del servicio que quieras usar.",
      "Activa la integración y revisa sus permisos.",
      "Haz una prueba desde el Simulador o el flujo real.",
    ],
    tip: "Las integraciones fallidas quedan registradas en Actividad.",
    icon: Plug,
    group: "IA y canales",
  },
  {
    href: "/dashboard/ajustes",
    name: "Ajustes",
    title: "Ajustes Generales",
    description:
      "Datos del negocio, métodos de pago, tarifas, usuarios, seguridad y conexiones del sistema.",
    steps: [
      "Revisa nombre, teléfono, dirección y horarios del negocio.",
      "Configura métodos de pago y datos de cobro.",
      "Gestiona usuarios y cambia contraseñas cuando sea necesario.",
    ],
    tip: "Los cambios de tarifas afectan cotizaciones nuevas, no pedidos ya creados.",
    icon: Settings2,
    group: "Sistema y ayuda",
  },
  {
    href: "/dashboard/actividad",
    name: "Actividad",
    title: "Registro de Actividad",
    description:
      "Auditoría de acciones del sistema y de la IA: herramientas ejecutadas, citas, consultas y errores.",
    steps: [
      "Filtra por fecha o tipo de evento.",
      "Revisa los errores para detectar integraciones caídas.",
      "Usa el historial para explicar qué pasó en una conversación.",
    ],
    tip: "Es el primer lugar para investigar un comportamiento extraño del asistente.",
    icon: Activity,
    group: "Sistema y ayuda",
  },
  {
    href: "/dashboard/probar",
    name: "Simulador",
    title: "Simulador de TropiBot",
    description:
      "Prueba conversaciones como si fueras un cliente, sin usar WhatsApp, y observa qué herramientas ejecuta la IA.",
    steps: [
      "Escribe un pedido, una consulta de tarifa o una carrera.",
      "Observa las herramientas y datos que usa el asistente.",
      "Ajusta el prompt o la base de conocimiento y vuelve a probar.",
    ],
    tip: "Prueba siempre los cambios de AI Studio aquí antes de publicarlos.",
    icon: FlaskConical,
    group: "Sistema y ayuda",
  },
  {
    href: "/dashboard/guia",
    name: "Guía del CRM",
    title: "Guía del CRM",
    description:
      "Manual completo: flujo diario, mapa de módulos, glosario y buenas prácticas de operación.",
    steps: [
      "Lee el flujo diario recomendado.",
      "Explora la explicación de cada módulo.",
      "Consulta el glosario cuando aparezca un término nuevo.",
    ],
    tip: "Puedes volver a esta guía desde el botón Guía del menú superior.",
    icon: Compass,
    group: "Sistema y ayuda",
  },
];

export function getSectionByPath(pathname: string): CrmSection | undefined {
  if (pathname === "/dashboard") {
    return CRM_SECTIONS.find((section) => section.href === "/dashboard");
  }
  return CRM_SECTIONS.find(
    (section) => section.href !== "/dashboard" && pathname.startsWith(section.href)
  );
}

export function getSectionsByGroup(group: string): CrmSection[] {
  return CRM_SECTIONS.filter((section) => section.group === group);
}
