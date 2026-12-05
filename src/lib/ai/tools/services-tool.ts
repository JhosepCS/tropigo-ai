import { prisma } from "../../prisma";
import { IAssistantTool } from "./types";

export const servicesTool: IAssistantTool = {
  name: "consultar_servicios",
  description:
    "Consulta la información oficial de los servicios que ofrece TropiGO en Ivirgarzama (Delivery de restaurantes, farmacia y abarrotes, mandados express y movilidad en mototaxi/torito).",
  parameters: {
    type: "object",
    properties: {
      servicio: {
        type: "string",
        description: "Nombre del servicio a consultar (ej: 'delivery', 'mandados', 'mototaxi', 'torito', 'farmacia').",
      },
    },
  },
  async execute(args: { servicio?: string }) {
    try {
      // 1. Consultar servicios registrados en base de datos
      const dbServices = await prisma.service.findMany({
        where: { isActive: true },
        orderBy: { order: "asc" },
      });

      // 2. Servicios multifunción de TropiGO en Ivirgarzama (tarifa mínima 10 Bs.)
      const coreServices = [
        {
          id: "srv_delivery_comida",
          nombre: "Delivery de Restaurantes y Comida",
          descripcion:
            "Envío rápido de pollo a la broaster, almuerzos, pique macho, bebidas y comida rápida desde restaurantes de Ivirgarzama.",
          tarifaBaseBs: 10.0,
          tiempoAproximadoMinutos: 25,
          condiciones: "Tarifa mínima 10 Bs. Entrega puerta a puerta.",
        },
        {
          id: "srv_farmacia_abarrotes",
          nombre: "Compras de Farmacia, Abarrotes y Regalos",
          descripcion:
            "Compra y despacho de medicamentos de venta libre, abarrotes, regalos y artículos de primera necesidad.",
          tarifaBaseBs: 10.0,
          tiempoAproximadoMinutos: 20,
          condiciones: "Tarifa mínima 10 Bs. Medicamentos controlados requieren receta.",
        },
        {
          id: "srv_moto_envios",
          nombre: "Moto Envíos, Paquetes y Mandados Express",
          descripcion:
            "Envío urgente de paquetes, sobres, regalos, encomiendas, pagos de servicios y retiros en terminal.",
          tarifaBaseBs: 10.0,
          tiempoAproximadoMinutos: 20,
          condiciones: "Tarifa mínima 10 Bs. Indicar punto de recojo y entrega.",
        },
        {
          id: "srv_mototaxi",
          nombre: "Movilidad en Mototaxi (Individual)",
          descripcion:
            "Traslado rápido y seguro de 1 pasajero por todo Ivirgarzama.",
          tarifaBaseBs: 10.0,
          tiempoAproximadoMinutos: 15,
          condiciones: "Carrera mínima 10 Bs. Capacidad 1 pasajero.",
        },
        {
          id: "srv_torito_trimovil",
          nombre: "Movilidad en Torito Trimóvil",
          descripcion:
            "Traslado en motocarro techado para hasta 3 pasajeros o bolsas de mercado.",
          tarifaBaseBs: 10.0,
          tiempoAproximadoMinutos: 20,
          condiciones: "Mínimo 10 Bs. + recargo Torito según distancia.",
        },
        {
          id: "srv_auto_taxi",
          nombre: "Auto / Taxi Privado (hasta 4 pasajeros)",
          descripcion:
            "Traslado cómodo en vehículo para hasta 4 pasajeros o viajes con equipaje en Ivirgarzama y carretera.",
          tarifaBaseBs: 15.0,
          tiempoAproximadoMinutos: 20,
          condiciones: "Sujeto a disponibilidad de unidad; cotización según distancia.",
        },
        {
          id: "srv_carga_mudanza",
          nombre: "Carga y Mudanza (300 kg a 3000 kg)",
          descripcion:
            "Transporte de carga liviana y pesada (300 kg, 600 kg, 1000 kg, 2000 kg, 3000 kg) para mudanzas y mercadería.",
          tarifaBaseBs: 30.0,
          tiempoAproximadoMinutos: 35,
          condiciones: "Requiere indicar peso aproximado y punto de carga/descarga.",
        },
        {
          id: "srv_grua_auxilio",
          nombre: "Grúa y Auxilio Vial (Plancha / Pluma)",
          descripcion:
            "Servicio de grúa plancha o pluma para remolque de motos, autos y auxilio mecánico en Ivirgarzama y ruta RN4/RN15.",
          tarifaBaseBs: 80.0,
          tiempoAproximadoMinutos: 35,
          condiciones: "Requiere ubicación GPS exacta y tipo de vehículo; se coordina con operador.",
        },
      ];

      // Combinar servicios de BD con los servicios core
      const allServices = [
        ...coreServices,
        ...dbServices.map((s) => ({
          id: s.id,
          nombre: s.name,
          descripcion: s.description,
          tarifaBaseBs: s.price,
          tiempoAproximadoMinutos: s.durationMinutes,
          condiciones: s.requiresAssessment ? "Requiere cotización previa" : "Tarifa estándar",
        })),
      ];

      // Filtrar si el usuario especificó un término
      let filtered = allServices;
      if (args.servicio && args.servicio.trim()) {
        const q = args.servicio.trim().toLowerCase();
        filtered = allServices.filter(
          (s) =>
            s.nombre.toLowerCase().includes(q) ||
            s.descripcion.toLowerCase().includes(q) ||
            (q.includes("moto") && s.nombre.toLowerCase().includes("moto")) ||
            (q.includes("tori") && s.nombre.toLowerCase().includes("tori")) ||
            (q.includes("comida") && s.nombre.toLowerCase().includes("comida")) ||
            (q.includes("manda") && s.nombre.toLowerCase().includes("manda"))
        );
      }

      return {
        total: filtered.length,
        servicios: filtered,
        mensaje: `TropiGO ofrece ${filtered.length} servicios oficiales en Ivirgarzama:`,
      };
    } catch (err: any) {
      console.error("[Tool: consultar_servicios] Error:", err);
      return {
        error: `Error al consultar servicios: ${err.message}`,
        servicios: [],
      };
    }
  },
};
