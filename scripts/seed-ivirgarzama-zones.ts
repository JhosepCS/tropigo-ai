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

// Negocios locales, hoteles, restaurantes y calles específicas de Google Maps y reportadas por el usuario
const CURATED_IVIRGARZAMA_LOCATIONS: LocationSeed[] = [
  // --- CENTRO Y SALUD ---
  {
    name: "Farmacia Carrasco (Centro Oficial de Cobro)",
    category: "HOSPITAL",
    latitude: -17.035028,
    longitude: -64.860098,
    streets: "Av. Mortensen / RN15 céntrica",
    description: "Farmacia Carrasco - Punto cero oficial para el cálculo y cobro de tarifas.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Plaza Principal 2 de Agosto",
    category: "GENERAL",
    latitude: -17.033716,
    longitude: -64.857493,
    streets: "Av. Mortensen esq. Calle Cochabamba",
    description: "Plaza 2 de Agosto / Plaza Principal de Ivirgarzama frente a la Alcaldía.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano céntrico",
  },
  {
    name: "Hospital Central de Ivirgarzama",
    category: "HOSPITAL",
    latitude: -17.033347,
    longitude: -64.862569,
    streets: "Calle Oruro y Av. Mortensen",
    description: "Hospital Central de Ivirgarzama (Hospital de Segundo Nivel).",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Caja Nacional de Salud (CNS)",
    category: "HOSPITAL",
    latitude: -17.0341,
    longitude: -64.8558,
    streets: "Calle Cochabamba",
    description: "Policlínico y atención médica CNS.",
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
  {
    name: "Farmacia Don Choco",
    category: "HOSPITAL",
    latitude: -17.0348,
    longitude: -64.8592,
    streets: "Av. Mortensen céntrica",
    description: "Farmacia Don Choco, medicamentos y atención en el centro.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Farmacia Porvenir",
    category: "HOSPITAL",
    latitude: -17.0332,
    longitude: -64.8608,
    streets: "Av. Cochabamba esq. Calle La Paz",
    description: "Farmacia Porvenir.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Farmacia Popular",
    category: "HOSPITAL",
    latitude: -17.0354,
    longitude: -64.8585,
    streets: "Calle Cochabamba casi Mercado Central",
    description: "Farmacia Popular Ivirgarzama.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Farmacia Julián",
    category: "HOSPITAL",
    latitude: -17.0345,
    longitude: -64.8615,
    streets: "Av. Mortensen",
    description: "Farmacia Julián.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Farmacia Marañón",
    category: "HOSPITAL",
    latitude: -17.0338,
    longitude: -64.8565,
    streets: "Calle Sucre / Calle Cochabamba",
    description: "Farmacia Marañón.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Polifarma",
    category: "HOSPITAL",
    latitude: -17.0342,
    longitude: -64.8622,
    streets: "Av. Mortensen frente a Hospital",
    description: "Polifarma Ivirgarzama.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Farmacia Nueva Era",
    category: "HOSPITAL",
    latitude: -17.0361,
    longitude: -64.8638,
    streets: "Camino Santa Cruz céntrico",
    description: "Farmacia Nueva Era.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Farmacia Tayri",
    category: "HOSPITAL",
    latitude: -17.0351,
    longitude: -64.8572,
    streets: "Calle Montero",
    description: "Farmacia Tayri.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Tukuyfarma",
    category: "HOSPITAL",
    latitude: -17.0347,
    longitude: -64.8588,
    streets: "Av. Mortensen",
    description: "Farmacia Tukuyfarma.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Mifarma Ivirgarzama",
    category: "HOSPITAL",
    latitude: -17.0344,
    longitude: -64.8603,
    streets: "Av. Mortensen esq. Calle La Paz",
    description: "Mifarma Ivirgarzama.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Farmacia Copali",
    category: "HOSPITAL",
    latitude: -17.0339,
    longitude: -64.8631,
    streets: "Calle Oruro",
    description: "Farmacia Copali.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },

  // --- HOTELES Y RESIDENCIALES ---
  {
    name: "Residencial Avila (Residencial Avial)",
    category: "HOTEL",
    latitude: -17.0339,
    longitude: -64.8589,
    streets: "Calle Punata esq. Calle Montero",
    description: "Residencial Avila / Avial, habitaciones con AC, TV cable y garaje.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Hotel Avila 2",
    category: "HOTEL",
    latitude: -17.0326,
    longitude: -64.8571,
    streets: "Calle Santa Cruz / Zona Céntrica",
    description: "Hotel Avila 2, sucursal de hospedaje céntrico.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Hotel Torero II",
    category: "HOTEL",
    latitude: -17.0419,
    longitude: -64.8634,
    streets: "Carretera RN4 salida sur",
    description: "Hotel Torero II sobre la carretera RN4.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN4",
  },
  {
    name: "Hotel Integración",
    category: "HOTEL",
    latitude: -17.0318,
    longitude: -64.8562,
    streets: "Av. Integración / Zona Hotelera",
    description: "Hotel Integración y alojamientos céntricos.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Hostal Tropical Ivirgarzama",
    category: "HOTEL",
    latitude: -17.0352,
    longitude: -64.8596,
    streets: "Calle Cochabamba y Montero",
    description: "Hostal y hospedaje céntrico.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Alojamiento El Viajero",
    category: "HOTEL",
    latitude: -17.0455,
    longitude: -64.8598,
    streets: "Cerca de la Terminal de Buses",
    description: "Alojamiento cerca de la Terminal de Buses.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },

  // --- RESTAURANTES Y GASTRONOMÍA ---
  {
    name: "Pollos Bam Bam",
    category: "RESTAURANTE",
    latitude: -17.0346,
    longitude: -64.8598,
    streets: "Av. Mortensen / Zona Céntrica",
    description: "Pollos Bam Bam - Broaster y a la leña, muy concurrido.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Restaurant La Bocana",
    category: "RESTAURANTE",
    latitude: -17.0343,
    longitude: -64.8605,
    streets: "Av. Mortensen",
    description: "Restaurant La Bocana - Pescados, mariscos y gastronomía variada.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Restaurant El Asaí",
    category: "RESTAURANTE",
    latitude: -17.0349,
    longitude: -64.8591,
    streets: "Av. Mortensen céntrica",
    description: "Restaurant y heladería/juguería El Asaí.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Pollos Canaza",
    category: "RESTAURANTE",
    latitude: -17.0341,
    longitude: -64.8586,
    streets: "Av. Mortensen",
    description: "Pollos Canaza - Pollo broaster tradicional.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Palacio de Pollos",
    category: "RESTAURANTE",
    latitude: -17.0353,
    longitude: -64.8602,
    streets: "Calle Cochabamba casi Av. Mortensen",
    description: "Palacio de Pollos.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Pollos Beijing",
    category: "RESTAURANTE",
    latitude: -17.0348,
    longitude: -64.8611,
    streets: "Av. Mortensen",
    description: "Pollos y chifa Beijing.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Pollos Guerrero",
    category: "RESTAURANTE",
    latitude: -17.0358,
    longitude: -64.8625,
    streets: "Camino Santa Cruz",
    description: "Pollos a la broaster Guerrero.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Pollos A La Leña Y Broaster",
    category: "RESTAURANTE",
    latitude: -17.0366,
    longitude: -64.8641,
    streets: "Camino Santa Cruz sector Mercado",
    description: "Pollo a la leña y broaster crujiente.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Churrasquería El Chaqueño",
    category: "RESTAURANTE",
    latitude: -17.0335,
    longitude: -64.8569,
    streets: "Av. Mortensen esq. Calle Santa Cruz",
    description: "Carnes a la parrilla y churrasco.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Restaurant Dos Hermanos",
    category: "RESTAURANTE",
    latitude: -17.0361,
    longitude: -64.8619,
    streets: "Calle Chuquisaca",
    description: "Almuerzos familiares y platos tradicionales.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Peña Restaurant Tomatitos",
    category: "RESTAURANTE",
    latitude: -17.0384,
    longitude: -64.8655,
    streets: "Carretera RN4 entrada",
    description: "Peña Restaurant Tomatitos - Platos criollos y música.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada",
  },
  {
    name: "Cabaña Restaurante El Puente",
    category: "RESTAURANTE",
    latitude: -17.0339,
    longitude: -64.8729,
    streets: "Sobre el Puente Río Ivirgarzama",
    description: "Cabaña restaurante de pescado cerca del Río Ivirgarzama.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera RN4 asfaltada",
  },
  {
    name: "La Casa del Tambaqui",
    category: "RESTAURANTE",
    latitude: -17.032757,
    longitude: -64.873895,
    streets: "Carretera RN4 oeste",
    description: "Especialidad en tambaquí frito y a la parrilla.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN4",
  },
  {
    name: "Restaurant Los Amigos",
    category: "RESTAURANTE",
    latitude: -17.0392,
    longitude: -64.8685,
    streets: "Carretera RN4 sector oeste",
    description: "Restaurante Los Amigos sobre RN4.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN4",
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
  {
    name: "Restaurante Ivirgarzama",
    category: "RESTAURANTE",
    latitude: -17.039553,
    longitude: -64.866682,
    streets: "RN4 frente a Urbanización Orquídea",
    description: "Restaurante tradicional sobre carretera.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN4",
  },

  // --- MERCADOS, TERMINALES Y TRANSPORTE ---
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
    description: "Mercado Campesino 2 de Junio de frutas y verduras.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Mercado Regional Ivirgarzama",
    category: "MERCADO",
    latitude: -17.045766,
    longitude: -64.852949,
    streets: "Sector Sudeste / Barrio Regional",
    description: "Mercado Regional Ivirgarzama.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Ripio / Calles secundarias",
  },
  {
    name: "Mercado Abasto Ivirgarzama",
    category: "MERCADO",
    latitude: -17.038053,
    longitude: -64.873705,
    streets: "Sector Sudoeste Abasto",
    description: "Mercado Abasto mayorista.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento / Acceso directo",
  },
  {
    name: "Terminal de Buses de Ivirgarzama",
    category: "TERMINAL",
    latitude: -17.046601,
    longitude: -64.859453,
    streets: "Carretera RN4 salida sur",
    description: "Terminal Interdepartamental e Interprovincial de Ivirgarzama.",
    terrainDifficulty: "FACIL",
    terrainNote: "Asfalto / Carretera RN4",
  },
  {
    name: "Terminal Transporte CARRASCO TROPICAL",
    category: "TERMINAL",
    latitude: -17.0345,
    longitude: -64.8542,
    streets: "RN15 salida a Puerto Villarroel",
    description: "Parada y oficinas del Sindicato Carrasco Tropical.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN15",
  },
  {
    name: "Agencia Carpa Azul (Campo Ferial)",
    category: "TERMINAL",
    latitude: -17.049732,
    longitude: -64.859615,
    streets: "Carretera RN4 sur",
    description: "Campo Ferial Carpa Azul y parada de transporte.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN4",
  },
  {
    name: "Parada a Puerto Villarroel",
    category: "TERMINAL",
    latitude: -17.0338,
    longitude: -64.8538,
    streets: "Ruta 15",
    description: "Parada de trufis y surubíes hacia Puerto Villarroel.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada",
  },
  {
    name: "Cruce Puerto Villarroel",
    category: "TERMINAL",
    latitude: -17.0336,
    longitude: -64.8545,
    streets: "Intersección Av. Mortensen con Ruta 15",
    description: "Cruce principal hacia Puerto Villarroel.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },

  // --- CALLES PRINCIPALES Y EJES VIALES ---
  {
    name: "Avenida Mortensen (Tramo Céntrico)",
    category: "CALLE",
    latitude: -17.03433,
    longitude: -64.8593,
    streets: "Av. Mortensen",
    description: "Avenida principal comercial, bancaria y de negocios.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano céntrico",
  },
  {
    name: "Avenida Mortensen (Tramo Oeste)",
    category: "CALLE",
    latitude: -17.0349,
    longitude: -64.8664,
    streets: "Av. Mortensen oeste",
    description: "Av. Mortensen hacia la salida oeste y el río.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Calle Cochabamba",
    category: "CALLE",
    latitude: -17.033398,
    longitude: -64.85983,
    streets: "Calle Cochabamba",
    description: "Calle comercial paralela a Av. Mortensen.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Calle Oruro",
    category: "CALLE",
    latitude: -17.032675,
    longitude: -64.862609,
    streets: "Calle Oruro",
    description: "Calle que conecta con el Hospital Central.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Calle La Paz",
    category: "CALLE",
    latitude: -17.032708,
    longitude: -64.860646,
    streets: "Calle La Paz",
    description: "Calle céntrica transversal.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Calle Santa Cruz",
    category: "CALLE",
    latitude: -17.0325,
    longitude: -64.8568,
    streets: "Calle Santa Cruz",
    description: "Calle de conexión céntrica hacia el este.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Calle Punata",
    category: "CALLE",
    latitude: -17.0339,
    longitude: -64.8585,
    streets: "Calle Punata",
    description: "Calle donde se encuentra Residencial Avila.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Calle Montero",
    category: "CALLE",
    latitude: -17.0342,
    longitude: -64.8582,
    streets: "Calle Montero",
    description: "Calle comercial céntrica transversal.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Calle Tarija",
    category: "CALLE",
    latitude: -17.0319,
    longitude: -64.8612,
    streets: "Calle Tarija",
    description: "Calle sector norte de Ivirgarzama.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento / Ripio bueno",
  },
  {
    name: "Calle Chuquisaca",
    category: "CALLE",
    latitude: -17.0361,
    longitude: -64.8615,
    streets: "Calle Chuquisaca",
    description: "Calle que conecta con la zona sur y mercado.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Calle Suecia",
    category: "CALLE",
    latitude: -17.032201,
    longitude: -64.862025,
    streets: "Calle Suecia",
    description: "Calle residencial sector oeste.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Camino Santa Cruz",
    category: "CALLE",
    latitude: -17.039706,
    longitude: -64.865653,
    streets: "Camino Santa Cruz",
    description: "Vía de alta actividad comercial y ferias hacia el sur.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento / Asfalto",
  },
  {
    name: "Doble Vía Carretera RN4 (Tramo Urbano)",
    category: "CALLE",
    latitude: -17.042449,
    longitude: -64.864607,
    streets: "Doble Vía RN4",
    description: "Carretera troncal Cochabamba - Santa Cruz que bordea Ivirgarzama.",
    terrainDifficulty: "FACIL",
    terrainNote: "Autovía asfaltada",
  },
  {
    name: "Ruta RN15 a Puerto Villarroel",
    category: "CALLE",
    latitude: -17.033882,
    longitude: -64.854185,
    streets: "RN15",
    description: "Carretera pavimentada que une Ivirgarzama con Puerto Villarroel.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada",
  },
  {
    name: "Distribuidor Oeste Ivirgarzama",
    category: "CALLE",
    latitude: -17.035338,
    longitude: -64.869854,
    streets: "Distribuidor Oeste RN4",
    description: "Nudo distribuidor de ingreso y salida hacia el oeste.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento asfáltico",
  },
  {
    name: "Viaducto Este Ivirgarzama",
    category: "CALLE",
    latitude: -17.046439,
    longitude: -64.861515,
    streets: "Viaducto Este RN4",
    description: "Paso a desnivel y distribuidor este.",
    terrainDifficulty: "FACIL",
    terrainNote: "Asfalto",
  },

  // --- UNIDADES EDUCATIVAS E INSTITUCIONES ---
  {
    name: "U.E. EBEN-EZER A",
    category: "EDUCACION",
    latitude: -17.030495,
    longitude: -64.857908,
    streets: "Sector Norte / Barrio Eben-Ezer",
    description: "Unidad Educativa Eben-Ezer A.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Técnico Humanístico Ivirgarzama",
    category: "EDUCACION",
    latitude: -17.0241,
    longitude: -64.8548,
    streets: "Zona Norte hacia río",
    description: "Colegio Técnico Humanístico Ivirgarzama.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles secundarias zona norte",
  },
  {
    name: "Colegio Adventista Ivirgarzama",
    category: "EDUCACION",
    latitude: -17.033601,
    longitude: -64.855727,
    streets: "Calle Cochabamba este",
    description: "Unidad Educativa Adventista de Ivirgarzama.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "U.E. Simon Bolivar",
    category: "EDUCACION",
    latitude: -17.031415,
    longitude: -64.85734,
    streets: "Calle Bolívar norte",
    description: "Unidad Educativa Simón Bolívar.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Colegio San Antonio De Padua",
    category: "EDUCACION",
    latitude: -17.031999,
    longitude: -64.857805,
    streets: "Sector Parroquia San Antonio",
    description: "Colegio San Antonio De Padua.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Colegio Bolivia",
    category: "EDUCACION",
    latitude: -17.040194,
    longitude: -64.871547,
    streets: "Barrio Bolivia",
    description: "Unidad Educativa Bolivia.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Ripio urbano",
  },
  {
    name: "U.E. Maria Ayma Mamani",
    category: "EDUCACION",
    latitude: -17.040742,
    longitude: -64.871964,
    streets: "Barrio Maria Ayma",
    description: "U.E. María Ayma Mamani.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Ripio urbano",
  },
  {
    name: "U.E. Juana Azurduy De Padilla",
    category: "EDUCACION",
    latitude: -17.047343,
    longitude: -64.855264,
    streets: "Barrio Juana Azurduy",
    description: "Unidad Educativa Juana Azurduy.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles de ripio sector sudeste",
  },
  {
    name: "U.E. Evo Morales Ayma",
    category: "EDUCACION",
    latitude: -17.048516,
    longitude: -64.854216,
    streets: "Cerca de Villa 14 / Sector Sur",
    description: "Unidad Educativa Evo Morales Ayma.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles vecinales",
  },
  {
    name: "Instituto Tecnológico Ivirgarzama (ITI)",
    category: "EDUCACION",
    latitude: -17.031083,
    longitude: -64.874527,
    streets: "Camino RN4-Villa Nueva sector oeste",
    description: "Instituto Tecnológico Ivirgarzama.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Acceso pavimentado / ripio",
  },
  {
    name: "U.E. Bello Horizonte",
    category: "EDUCACION",
    latitude: -17.056867,
    longitude: -64.862581,
    streets: "Comunidad Bello Horizonte",
    description: "Unidad Educativa Técnico Humanística Bello Horizonte.",
    terrainDifficulty: "ALTA",
    terrainNote: "Camino vecinal (>2.5 km al sur)",
  },
  {
    name: "U.E. Libertad",
    category: "EDUCACION",
    latitude: -17.056908,
    longitude: -64.862627,
    streets: "Sector Libertad sur",
    description: "Unidad Educativa Libertad.",
    terrainDifficulty: "ALTA",
    terrainNote: "Camino vecinal sur",
  },

  // --- BARRIOS Y URBANIZACIONES ---
  {
    name: "Barrio 8 de Agosto",
    category: "RESIDENCIAL",
    latitude: -17.0312,
    longitude: -64.8528,
    streets: "Barrio 8 de Agosto",
    description: "Barrio 8 de Agosto al este de la Plaza Principal.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles consolidadas de ripio",
  },
  {
    name: "Urbanización Alto Ivirgarzama",
    category: "RESIDENCIAL",
    latitude: -17.0275,
    longitude: -64.8582,
    streets: "Alto Ivirgarzama norte",
    description: "Urbanización Alto Ivirgarzama hacia el norte.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles de tierra y ripio",
  },
  {
    name: "Urbanización San Miguel",
    category: "RESIDENCIAL",
    latitude: -17.0395,
    longitude: -64.8512,
    streets: "Barrio San Miguel",
    description: "Urbanización San Miguel sector sudeste.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles vecinales de ripio",
  },
  {
    name: "Urbanización Primavera",
    category: "RESIDENCIAL",
    latitude: -17.0372,
    longitude: -64.8485,
    streets: "Urbanización Primavera este",
    description: "Urbanización Primavera.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles de ripio y tierra",
  },
  {
    name: "Urbanización Nueva Vida I y II",
    category: "RESIDENCIAL",
    latitude: -17.0435,
    longitude: -64.8722,
    streets: "Nueva Vida sector sudoeste",
    description: "Urbanizaciones Nueva Vida I y II al suroeste.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles internas de tierra",
  },
  {
    name: "Urbanización Mendieta",
    category: "RESIDENCIAL",
    latitude: -17.0415,
    longitude: -64.8545,
    streets: "Zona Mendieta",
    description: "Urbanización Mendieta sector sur.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles de ripio",
  },
  {
    name: "Urbanización 2 de Septiembre",
    category: "RESIDENCIAL",
    latitude: -17.0468,
    longitude: -64.8672,
    streets: "Sector 2 de Septiembre",
    description: "Urbanización 2 de Septiembre detrás del Estadium.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles de tierra/ripio",
  },
  {
    name: "Barrio Magisterio",
    category: "RESIDENCIAL",
    latitude: -17.0289,
    longitude: -64.8521,
    streets: "Barrio Magisterio",
    description: "Barrio Magisterio al noreste del centro.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles de ripio",
  },
  {
    name: "Barrio 1ro de Mayo",
    category: "RESIDENCIAL",
    latitude: -17.0421,
    longitude: -64.8601,
    streets: "Barrio 1ro de Mayo",
    description: "Barrio 1ro de Mayo cercano a la terminal.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles de tierra",
  },
  {
    name: "Villa 14",
    category: "RESIDENCIAL",
    latitude: -17.04,
    longitude: -64.865,
    streets: "Villa 14",
    description: "Villa 14 sector sudoeste.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles de ripio",
  },
  {
    name: "Senda III",
    category: "RESIDENCIAL",
    latitude: -17.026,
    longitude: -64.85,
    streets: "Senda III camino noreste",
    description: "Comunidad y Senda III.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Camino vecinal de ripio",
  },
  {
    name: "San Joaquín Jaywayco",
    category: "RESIDENCIAL",
    latitude: -17.03214,
    longitude: -64.876383,
    streets: "Comunidad Jaywayco",
    description: "Comunidad San Joaquín Jaywayco al oeste del río.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Paso de puente y camino de ripio",
  },

  // --- RECREACIÓN, DEPORTES E INDUSTRIAS ---
  {
    name: "Estadium Municipal Evo Morales",
    category: "GENERAL",
    latitude: -17.0458,
    longitude: -64.8725,
    streets: "Sector sudoeste Estadium Municipal",
    description: "Estadium Municipal Evo Morales de Ivirgarzama para eventos y deportes.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles de ripio y tierra",
  },
  {
    name: "Coliseo Multifuncional Anacleto Rodríguez",
    category: "GENERAL",
    latitude: -17.03551,
    longitude: -64.869136,
    streets: "Zona Sudoeste Coliseo",
    description: "Coliseo Multifuncional cerrado.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Coliseo de Ivirgarzama",
    category: "GENERAL",
    latitude: -17.024316,
    longitude: -64.856926,
    streets: "Sector Norte Coliseo",
    description: "Coliseo deportivo zona norte.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles secundarias",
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
  {
    name: "Gobierno Autónomo Municipal de Ivirgarzama",
    category: "GENERAL",
    latitude: -17.033116,
    longitude: -64.857438,
    streets: "Frente a la Plaza 2 de Agosto",
    description: "Edificio municipal y oficinas públicas.",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Estación de Servicio Alex (Gasolinera)",
    category: "TIENDA",
    latitude: -17.036384,
    longitude: -64.870236,
    streets: "RN4 Distribuidor Oeste",
    description: "Estación de servicio y combustible Alex.",
    terrainDifficulty: "FACIL",
    terrainNote: "Asfalto",
  },
  {
    name: "Estación de Servicio YPFB Ivirgarzama",
    category: "TIENDA",
    latitude: -17.039979,
    longitude: -64.867328,
    streets: "Carretera RN4 km 220",
    description: "Estación de servicio YPFB oficial.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN4",
  },
  {
    name: "Estación de Servicio Céspedes Aguilar",
    category: "TIENDA",
    latitude: -17.045277,
    longitude: -64.86181,
    streets: "Carretera RN4 entrada sur",
    description: "Gasolinera Céspedes Aguilar sobre RN4.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN4",
  },
  {
    name: "Planta Procesadora de Piña y Palmito EBA",
    category: "GENERAL",
    latitude: -17.052581,
    longitude: -64.850647,
    streets: "Parque Industrial Sudeste",
    description: "Planta industrializadora EBA.",
    terrainDifficulty: "ALTA",
    terrainNote: "Zona industrial periférica (>2.5 km)",
  },
  {
    name: "Planta de Lácteos Ivirgarzama",
    category: "GENERAL",
    latitude: -17.054015,
    longitude: -64.852153,
    streets: "Parque Industrial Sudeste",
    description: "Planta procesadora de lácteos.",
    terrainDifficulty: "ALTA",
    terrainNote: "Zona industrial periférica (>2.5 km)",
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
  console.log("🚀 Iniciando registro y sincronización exhaustiva de Ivirgarzama...");

  // 1. Asegurar perfil y centro oficial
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
    console.log("✅ Perfil de negocio actualizado con el centro oficial (-17.035028, -64.860098)");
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

  // 2. Insertar primero todas las ubicaciones curadas y reportadas por el usuario
  for (const loc of CURATED_IVIRGARZAMA_LOCATIONS) {
    allMap.set(loc.name.toLowerCase().trim(), loc);
  }

  // 3. Incorporar todos los elementos con nombre del escaneo satelital/OSM si no están ya
  const rawPath = path.join(process.cwd(), "scripts", "overpass-scan-raw.json");
  if (fs.existsSync(rawPath)) {
    const rawElements: any[] = JSON.parse(fs.readFileSync(rawPath, "utf8"));
    for (const elem of rawElements) {
      if (!elem.tags || !elem.tags.name) continue;
      const rawName: string = elem.tags.name.trim();
      const lat = elem.lat || elem.center?.lat;
      const lon = elem.lon || elem.center?.lon;
      if (!lat || !lon) continue;

      // Descartar elementos fuera del radio del municipio (> 6 km)
      const distKm = haversineKm(CENTER_LAT, CENTER_LNG, lat, lon);
      if (distKm > 6.0) continue;

      const normName = rawName.toLowerCase();
      // Si ya tenemos una versión curada de mayor calidad, mantener la curada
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

  console.log(`📍 Total de ubicaciones verificadas a sincronizar en base de datos: ${allMap.size}`);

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
  console.log(`🎉 Sincronización finalizada con éxito:`);
  console.log(`- Nuevas creadas: ${createdCount}`);
  console.log(`- Actualizadas con coordenadas exactas: ${updatedCount}`);
  console.log(`- Total en base de datos: ${totalInDb}`);
}

main()
  .catch((e) => {
    console.error("Error en seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
