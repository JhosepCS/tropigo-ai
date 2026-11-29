import { PrismaClient } from "@prisma/client";
import * as fs from "fs";
import * as path from "path";

const prisma = new PrismaClient();

// Centro oficial de cobranza/cálculo definido por el usuario (referenciado en la app como "Plaza Principal"):
const CENTER_LAT = -17.035028123456595;
const CENTER_LNG = -64.86009805670489;

type Difficulty = "FACIL" | "MEDIA" | "ALTA";
type ZoneCategory =
  | "GENERAL"
  | "MERCADO"
  | "HOSPITAL"
  | "TERMINAL"
  | "HOTEL"
  | "RESIDENCIAL"
  | "RESTAURANTE"
  | "TIENDA"
  | "CALLE"
  | "EDUCACION";

interface LocationSeed {
  name: string;
  category: ZoneCategory;
  latitude: number;
  longitude: number;
  streets: string;
  description: string;
  terrainDifficulty: Difficulty;
  terrainNote: string;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function computePricing(distKm: number, difficulty: Difficulty) {
  const roadKm = Math.round(distKm * 1.25 * 100) / 100;
  const diffRideBonus = difficulty === "ALTA" ? 5 : difficulty === "MEDIA" ? 2 : 0;
  const diffDeliveryBonus = difficulty === "ALTA" ? 4 : difficulty === "MEDIA" ? 2 : 0;

  // Tarifa base a 10 simples garantizada
  const extraRideKm = Math.max(0, roadKm - 1.4);
  const rideCost = Math.max(10, Math.round(10 + extraRideKm * 2.5 + diffRideBonus));

  // Delivery base 5 Bs. céntrico
  const extraDelKm = Math.max(0, roadKm - 0.8);
  const deliveryCost = Math.max(5, Math.round(5 + extraDelKm * 2.2 + diffDeliveryBonus));

  const estimatedMinutes = Math.max(
    10,
    Math.round(10 + roadKm * 4 + (difficulty === "ALTA" ? 10 : difficulty === "MEDIA" ? 5 : 0))
  );

  return { roadKm, rideCost, deliveryCost, estimatedMinutes };
}

// Ubicaciones verificadas directamente desde Google Maps (!3d lat !4d lng) y capturas del usuario
const GOOGLE_MAPS_VERIFIED_LOCATIONS: LocationSeed[] = [
  // --- CENTRO OFICIAL Y ENTORNO INMEDIATO ---
  {
    name: "Farmacia Carrasco (Centro Oficial de Cobro)",
    category: "HOSPITAL",
    latitude: -17.0350281,
    longitude: -64.8600981,
    streets: "Av. Mortensen / Ruta 15 céntrica",
    description: "Farmacia Carrasco - Punto cero oficial para el cálculo y cobro de tarifas.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Plaza Ivirgarzama (Plaza 2 de Agosto)",
    category: "GENERAL",
    latitude: -17.0337314,
    longitude: -64.8573723,
    streets: "Av. Mortensen esq. Calle Cochabamba",
    description: "Plaza Principal de Ivirgarzama frente al Gobierno Municipal.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano céntrico",
  },
  {
    name: "ECOFUTURO Ivirgarzama",
    category: "TIENDA",
    latitude: -17.03482,
    longitude: -64.86009,
    streets: "Ruta 15, al lado de Farmacia Carrasco",
    description: "Banco PyME Ecofuturo, punto de referencia céntrico.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "NOVAGRO Ivirgarzama",
    category: "TIENDA",
    latitude: -17.03518,
    longitude: -64.86011,
    streets: "Ruta 15, al sur de Farmacia Carrasco",
    description: "Tienda agropecuaria Novagro.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "UNITEPC Ivirgarzama",
    category: "EDUCACION",
    latitude: -17.0346859,
    longitude: -64.8603079,
    streets: "Av. Mortenzon, frente a Ecofuturo",
    description: "Universidad Técnica Privada Cosmos (UNITEPC).",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },

  // --- SALUD Y FARMACIAS (GOOGLE MAPS) ---
  {
    name: "Hospital Central De Ivirgarzama",
    category: "HOSPITAL",
    latitude: -17.0332893,
    longitude: -64.8621681,
    streets: "Calle Oruro y Av. Mortensen",
    description: "Hospital Central de Ivirgarzama (Hospital de Segundo Nivel).",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Centro Medico San Alberto",
    category: "HOSPITAL",
    latitude: -17.0333885,
    longitude: -64.8580445,
    streets: "Zona Céntrica, Ivirgarzama",
    description: "Centro Médico San Alberto.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "CLINICA LEDEZMA",
    category: "HOSPITAL",
    latitude: -17.0371091,
    longitude: -64.8603253,
    streets: "Av. Santa Cruz esq. Pando",
    description: "Clínica privada Ledezma.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Farmacia Ivirgarzama Don Choco",
    category: "HOSPITAL",
    latitude: -17.03462,
    longitude: -64.86008,
    streets: "Ruta 15, al norte de Ecofuturo",
    description: "Farmacia Ivirgarzama Don Choco.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Tukuyfarma",
    category: "HOSPITAL",
    latitude: -17.0337195,
    longitude: -64.860587,
    streets: "Zona Céntrica, Ivirgarzama",
    description: "Farmacia Tukuyfarma.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Farmacia Gamboa",
    category: "HOSPITAL",
    latitude: -17.0337344,
    longitude: -64.8617776,
    streets: "Cerca del Hospital Central",
    description: "Farmacia Gamboa.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Farmacia Salud",
    category: "HOSPITAL",
    latitude: -17.0333106,
    longitude: -64.8595027,
    streets: "Calle Cochabamba",
    description: "Farmacia Salud.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Fc farma",
    category: "HOSPITAL",
    latitude: -17.0365546,
    longitude: -64.8605392,
    streets: "Sector Sur Céntrico",
    description: "Farmacia Fc farma.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Farmacia Comunitaria",
    category: "HOSPITAL",
    latitude: -17.0325631,
    longitude: -64.8588287,
    streets: "Calle Oruro",
    description: "Farmacia Comunitaria.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "FARMACIA COPALI",
    category: "HOSPITAL",
    latitude: -17.0352986,
    longitude: -64.8603209,
    streets: "Zona Céntrica",
    description: "Farmacia Copali.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Farmacia EDÉN",
    category: "HOSPITAL",
    latitude: -17.0344635,
    longitude: -64.8601181,
    streets: "Zona Céntrica",
    description: "Farmacia Edén.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Farmacia Marañon",
    category: "HOSPITAL",
    latitude: -17.0334963,
    longitude: -64.8587863,
    streets: "Calle Cochabamba",
    description: "Farmacia Marañón.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Farmacia Natural Vida",
    category: "HOSPITAL",
    latitude: -17.0408,
    longitude: -64.8678,
    streets: "Carretera RN4 frente a zona sudoeste",
    description: "Farmacia y productos naturales sobre RN4.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN4",
  },

  // --- HOTELES Y RESIDENCIALES (GOOGLE MAPS) ---
  {
    name: "Residencial Avila",
    category: "HOTEL",
    latitude: -17.0355815,
    longitude: -64.8593892,
    streets: "Zona Céntrica (X47R+Q69)",
    description: "Residencial Avila / Hotel Avila.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "MOTEL AVILA",
    category: "HOTEL",
    latitude: -17.0446381,
    longitude: -64.8424482,
    streets: "Salida hacia Puerto Villarroel",
    description: "Motel Avila.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Sector periférico este",
  },
  {
    name: "Hotel Integracion",
    category: "HOTEL",
    latitude: -17.0403373,
    longitude: -64.8657267,
    streets: "Carretera Integración, Ivirgarzama",
    description: "Hotel Integración.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada",
  },
  {
    name: "Hotel Torero I",
    category: "HOTEL",
    latitude: -17.0335759,
    longitude: -64.8589121,
    streets: "Zona Céntrica",
    description: "Hotel Torero I.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "HOTEL TORERO II",
    category: "HOTEL",
    latitude: -17.0442515,
    longitude: -64.8639109,
    streets: "Carretera RN4 salida sur",
    description: "Hotel Torero II.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN4",
  },
  {
    name: "HOSPEDAJE COSTA RICA 24 HRS",
    category: "HOTEL",
    latitude: -17.0403034,
    longitude: -64.8683103,
    streets: "Calle 12 de Octubre esq. Calle La Joya",
    description: "Hospedaje Costa Rica 24 Horas.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento / Ripio urbano",
  },
  {
    name: "HOTEL PANTANAL",
    category: "HOTEL",
    latitude: -17.0410635,
    longitude: -64.860987,
    streets: "Zona Sur Céntrica",
    description: "Hotel Pantanal.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Hotel DEY",
    category: "HOTEL",
    latitude: -17.03782,
    longitude: -64.8691514,
    streets: "Sector Oeste RN4",
    description: "Hotel DEY.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Residencial Ecologica",
    category: "HOTEL",
    latitude: -17.0363262,
    longitude: -64.8571718,
    streets: "Sector Este",
    description: "Residencial Ecológica.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Alojamiento Santa Cruz",
    category: "HOTEL",
    latitude: -17.0354318,
    longitude: -64.8603381,
    streets: "Zona Céntrica",
    description: "Alojamiento Santa Cruz.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Residencial Rodriguez",
    category: "HOTEL",
    latitude: -17.0366056,
    longitude: -64.8645197,
    streets: "Sector Oeste",
    description: "Residencial Rodríguez.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Alojamiento La Paz",
    category: "HOTEL",
    latitude: -17.0341976,
    longitude: -64.8589299,
    streets: "Zona Céntrica",
    description: "Alojamiento La Paz.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Alojamiento la Amistad",
    category: "HOTEL",
    latitude: -17.0353564,
    longitude: -64.860037,
    streets: "Zona Céntrica",
    description: "Alojamiento La Amistad.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },

  // --- RESTAURANTES Y GASTRONOMÍA (GOOGLE MAPS) ---
  {
    name: "Cafetería Pastelería La Bocana",
    category: "RESTAURANTE",
    latitude: -17.0346512,
    longitude: -64.8658408,
    streets: "Av. Mortenzon, Ivirgarzama",
    description: "Cafetería Pastelería La Bocana.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Parada Açai",
    category: "RESTAURANTE",
    latitude: -17.0450054,
    longitude: -64.8620599,
    streets: "Sector Sur, Ivirgarzama",
    description: "Heladería y juguería Parada Açai.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Restaurant Los Amigos",
    category: "RESTAURANTE",
    latitude: -17.039424,
    longitude: -64.8666779,
    streets: "Carretera RN4 sector oeste",
    description: "Restaurante Los Amigos.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN4",
  },
  {
    name: "LA CASA DEL TAMBAQUI",
    category: "RESTAURANTE",
    latitude: -17.0328125,
    longitude: -64.8736875,
    streets: "Carretera RN4 oeste",
    description: "Especialidad en tambaquí.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN4",
  },
  {
    name: "La casona tradicional",
    category: "RESTAURANTE",
    latitude: -17.0322414,
    longitude: -64.8479045,
    streets: "Ruta 15",
    description: "Restaurante La Casona Tradicional.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN15",
  },
  {
    name: "FARIS",
    category: "RESTAURANTE",
    latitude: -17.0345684,
    longitude: -64.8582612,
    streets: "Av. Mortenzon",
    description: "Restaurante Faris.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Restaurant Charly Ivirgarzama",
    category: "RESTAURANTE",
    latitude: -17.0325706,
    longitude: -64.8619748,
    streets: "Sector Hospital Central",
    description: "Restaurant Charly.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "COMIDAS SALUDABLES FIT",
    category: "RESTAURANTE",
    latitude: -17.0349126,
    longitude: -64.8600913,
    streets: "Ruta 15 céntrica",
    description: "Comidas Saludables Fit.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Confiteria DISSNEY",
    category: "RESTAURANTE",
    latitude: -17.0335875,
    longitude: -64.8598085,
    streets: "Zona Céntrica",
    description: "Confitería Disney.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Los Calditos",
    category: "RESTAURANTE",
    latitude: -17.0347098,
    longitude: -64.8600629,
    streets: "Zona Céntrica",
    description: "Restaurante Los Calditos.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Restaurant Perú Gourmet",
    category: "RESTAURANTE",
    latitude: -17.039132,
    longitude: -64.8589418,
    streets: "Zona Sur",
    description: "Restaurante de comida peruana.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "PEÑA RESTAURANT TOMATITOS",
    category: "RESTAURANTE",
    latitude: -17.0365499,
    longitude: -64.8595134,
    streets: "Calle San Andrés",
    description: "Peña Restaurant Tomatitos.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Pizzería anitas Sucursal Ivirgarzama",
    category: "RESTAURANTE",
    latitude: -17.0334945,
    longitude: -64.8588118,
    streets: "Zona Céntrica",
    description: "Pizzería Anita's.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Sabor a Casa",
    category: "RESTAURANTE",
    latitude: -17.0350784,
    longitude: -64.8672965,
    streets: "Sector Oeste",
    description: "Restaurante familiar Sabor a Casa.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "MISQU'I pollitos",
    category: "RESTAURANTE",
    latitude: -17.0265265,
    longitude: -64.8573761,
    streets: "Zona Norte",
    description: "Pollería Misqu'i Pollitos.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles secundarias zona norte",
  },
  {
    name: "Bar - Restaurant Pahuichi",
    category: "RESTAURANTE",
    latitude: -17.0342453,
    longitude: -64.8608406,
    streets: "Zona Céntrica",
    description: "Bar Restaurant Pahuichi.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Las Cochabambinas",
    category: "RESTAURANTE",
    latitude: -17.0322134,
    longitude: -64.8473876,
    streets: "Ruta 15 Recta",
    description: "Restaurante Las Cochabambinas.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN15",
  },
  {
    name: "Bar restaurant Son Delicias",
    category: "RESTAURANTE",
    latitude: -17.0326836,
    longitude: -64.8491397,
    streets: "Ruta 15 Recta",
    description: "Bar Restaurant Son Delicias.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN15",
  },
  {
    name: "Churrasqueria El Chaqueño",
    category: "RESTAURANTE",
    latitude: -17.0349197,
    longitude: -64.8602768,
    streets: "Zona Céntrica",
    description: "Churrasquería El Chaqueño.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "4 Arroyos Parque Ecoturístico Restaurant",
    category: "RESTAURANTE",
    latitude: -17.0315,
    longitude: -64.8885,
    streets: "Carretera RN4 rumbo a Puente Ichilo",
    description: "Parque ecoturístico y restaurante con lagunas de pesca.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Carretera RN4 (~3.2 km del centro)",
  },

  // --- MERCADOS, COMERCIO Y TERMINALES ---
  {
    name: "MERCADO 15 DE ABRIL",
    category: "MERCADO",
    latitude: -17.0379856,
    longitude: -64.8634294,
    streets: "Mercado 15 de Abril, Ivirgarzama",
    description: "Mercado 15 de Abril.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Mercado Central",
    category: "MERCADO",
    latitude: -17.0346,
    longitude: -64.8581,
    streets: "Av. Mortensen / Calle Cochabamba",
    description: "Mercado Central de abasto y comidas populares.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Mercado Campesino 2 de Junio",
    category: "MERCADO",
    latitude: -17.0382,
    longitude: -64.8595,
    streets: "Zona Mercado 2 de Junio",
    description: "Mercado Campesino 2 de Junio.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "DISCOTECA MI LLAQTA",
    category: "GENERAL",
    latitude: -17.0348925,
    longitude: -64.8552618,
    streets: "Camino a Puerto Villarroel",
    description: "Discoteca Mi Llaqta.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Electric anyely",
    category: "TIENDA",
    latitude: -17.0319661,
    longitude: -64.8621903,
    streets: "Calle Suecia",
    description: "Tienda de materiales para la construcción Electric Anyely.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Estadium Municipal Evo Morales",
    category: "GENERAL",
    latitude: -17.0458,
    longitude: -64.8725,
    streets: "Sector sudoeste Estadium Municipal",
    description: "Estadium Municipal Evo Morales de Ivirgarzama.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles de ripio y tierra",
  },
  {
    name: "Salón de Eventos El Gran Faraón",
    category: "GENERAL",
    latitude: -17.0322,
    longitude: -64.8445,
    streets: "Ruta 15 salida a Puerto Villarroel",
    description: "Salón de eventos El Gran Faraón sobre Ruta 15.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN15",
  },
];

function classifyRawElement(tags: Record<string, string>, distKm: number) {
  const surface = (tags.surface || "").toLowerCase();
  let difficulty: Difficulty = "FACIL";
  let terrainNote = "Acceso asfaltado / urbano";

  if (surface === "unpaved" || surface === "ground" || surface === "dirt" || surface === "gravel") {
    difficulty = distKm > 2.5 ? "ALTA" : "MEDIA";
    terrainNote = `Superficie: ${surface} (tierra / ripio)`;
  } else if (distKm > 3.0) {
    difficulty = "ALTA";
    terrainNote = "Sector periférico / alejado (>3 km)";
  } else if (distKm > 1.6) {
    difficulty = "MEDIA";
    terrainNote = "Sector intermedio / calles secundarias";
  }

  if (tags.amenity === "restaurant" || tags.amenity === "fast_food" || tags.amenity === "cafe") {
    return { category: "RESTAURANTE" as ZoneCategory, difficulty, terrainNote };
  }
  if (tags.shop) {
    return { category: "TIENDA" as ZoneCategory, difficulty, terrainNote };
  }
  if (tags.tourism === "hotel" || tags.tourism === "hostel" || tags.tourism === "guest_house") {
    return { category: "HOTEL" as ZoneCategory, difficulty, terrainNote };
  }
  if (tags.amenity === "hospital" || tags.amenity === "pharmacy" || tags.amenity === "clinic" || tags.healthcare) {
    return { category: "HOSPITAL" as ZoneCategory, difficulty, terrainNote };
  }
  if (tags.amenity === "marketplace") {
    return { category: "MERCADO" as ZoneCategory, difficulty, terrainNote };
  }
  if (tags.amenity === "bus_station" || tags.highway === "bus_stop" || tags.amenity === "taxi") {
    return { category: "TERMINAL" as ZoneCategory, difficulty, terrainNote };
  }
  if (tags.amenity === "school" || tags.amenity === "college" || tags.amenity === "university") {
    return { category: "EDUCACION" as ZoneCategory, difficulty, terrainNote };
  }
  if (tags.highway) {
    return { category: "CALLE" as ZoneCategory, difficulty, terrainNote };
  }
  if (tags.place === "neighbourhood" || tags.place === "village" || tags.place === "hamlet" || tags.place === "suburb") {
    return { category: "RESIDENCIAL" as ZoneCategory, difficulty, terrainNote };
  }
  return { category: "GENERAL" as ZoneCategory, difficulty, terrainNote };
}

async function main() {
  console.log("🚀 Iniciando sincronización con coordenadas exactas de Google Maps...");

  const existingBiz = await prisma.businessProfile.findFirst();
  if (existingBiz) {
    await prisma.businessProfile.update({
      where: { id: existingBiz.id },
      data: {
        deliveryCenterName: "Plaza Principal de Ivirgarzama",
        deliveryCenterLatitude: CENTER_LAT,
        deliveryCenterLongitude: CENTER_LNG,
        rideMinFare: 10,
      },
    });
  }

  let city = await prisma.city.findFirst({
    where: { name: { contains: "Ivirgarzama", mode: "insensitive" } },
  });
  if (!city) {
    city = await prisma.city.findFirst({ where: { isActive: true } });
  }
  if (!city) {
    city = await prisma.city.create({
      data: { name: "Ivirgarzama", department: "Cochabamba", isActive: true },
    });
  }

  const allMap = new Map<string, LocationSeed>();

  // 1. Priorizar ubicaciones verificadas directamente desde Google Maps
  for (const loc of GOOGLE_MAPS_VERIFIED_LOCATIONS) {
    allMap.set(loc.name.toLowerCase().trim(), loc);
  }

  // 2. Complementar con calles, escuelas, barrios y tiendas de OSM que no choquen con las de Google Maps
  const rawPath = path.join(process.cwd(), "scripts", "overpass-scan-raw.json");
  if (fs.existsSync(rawPath)) {
    const rawElements: any[] = JSON.parse(fs.readFileSync(rawPath, "utf8"));
    for (const elem of rawElements) {
      if (!elem.tags || !elem.tags.name) continue;
      const rawName: string = elem.tags.name.trim();
      const lat = elem.lat || elem.center?.lat;
      const lon = elem.lon || elem.center?.lon;
      if (!lat || !lon) continue;

      const distKm = haversineKm(CENTER_LAT, CENTER_LNG, lat, lon);
      if (distKm > 6.0) continue;

      const normName = rawName.toLowerCase();
      if (allMap.has(normName)) continue;

      const { category, difficulty, terrainNote } = classifyRawElement(elem.tags, distKm);
      allMap.set(normName, {
        name: rawName,
        category,
        latitude: lat,
        longitude: lon,
        streets: elem.tags.highway ? `Vía ${rawName}` : elem.tags["addr:street"] || "Ivirgarzama",
        description: `${rawName} (${category}) en Ivirgarzama.`,
        terrainDifficulty: difficulty,
        terrainNote,
      });
    }
  }

  console.log(`📍 Total de ubicaciones a sincronizar: ${allMap.size}`);

  let createdCount = 0;
  let updatedCount = 0;

  for (const loc of allMap.values()) {
    const dist = haversineKm(CENTER_LAT, CENTER_LNG, loc.latitude, loc.longitude);
    const pricing = computePricing(dist, loc.terrainDifficulty);

    const geoPayload = JSON.stringify({
      latitude: loc.latitude,
      longitude: loc.longitude,
      category: loc.category,
      referenceName: loc.name,
      streets: loc.streets,
      terrainDifficulty: loc.terrainDifficulty,
      terrainNote: loc.terrainNote,
      distanceKm: pricing.roadKm,
    });

    const existing = await prisma.deliveryZone.findFirst({
      where: {
        cityId: city.id,
        name: { equals: loc.name, mode: "insensitive" },
      },
    });

    if (existing) {
      await prisma.deliveryZone.update({
        where: { id: existing.id },
        data: {
          description: loc.description,
          baseDeliveryCost: pricing.deliveryCost,
          baseRideCost: pricing.rideCost,
          estimatedMinutes: pricing.estimatedMinutes,
          polygonGeoJson: geoPayload,
          isActive: true,
        },
      });
      updatedCount++;
    } else {
      await prisma.deliveryZone.create({
        data: {
          city: { connect: { id: city.id } },
          name: loc.name,
          description: loc.description,
          baseDeliveryCost: pricing.deliveryCost,
          baseRideCost: pricing.rideCost,
          estimatedMinutes: pricing.estimatedMinutes,
          polygonGeoJson: geoPayload,
          isActive: true,
        },
      });
      createdCount++;
    }
  }

  const totalInDb = await prisma.deliveryZone.count({ where: { cityId: city.id } });
  console.log(`🎉 Sincronización completada: ${createdCount} nuevas, ${updatedCount} actualizadas. Total en BD: ${totalInDb}`);
}

main()
  .catch((e) => {
    console.error("Error en seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
