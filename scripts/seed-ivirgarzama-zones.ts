import { PrismaClient } from "@prisma/client";
import * as fs from "fs";
import * as path from "path";

const prisma = new PrismaClient();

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

  // Carrera base 10 Bs. ("carrera a 10 simples") hasta ~1.4 km en terreno fácil
  const extraRideKm = Math.max(0, roadKm - 1.4);
  const rideCost = Math.max(10, Math.round(10 + extraRideKm * 2.5 + diffRideBonus));

  // Delivery base 5 Bs. en casco céntrico
  const extraDelKm = Math.max(0, roadKm - 0.8);
  const deliveryCost = Math.max(5, Math.round(5 + extraDelKm * 2.2 + diffDeliveryBonus));

  const estimatedMinutes = Math.max(
    10,
    Math.round(10 + roadKm * 4 + (difficulty === "ALTA" ? 10 : difficulty === "MEDIA" ? 5 : 0))
  );

  return { roadKm, rideCost, deliveryCost, estimatedMinutes };
}

function classifyOsmElement(
  tags: Record<string, string>,
  distKm: number
): { category: ZoneCategory; difficulty: Difficulty; terrainNote: string; labelType: string } {
  const surface = (tags.surface || "").toLowerCase();
  let difficulty: Difficulty = "FACIL";
  let terrainNote = "Acceso urbano / asfaltado";

  if (surface === "unpaved" || surface === "ground" || surface === "dirt" || surface === "gravel") {
    difficulty = distKm > 2.5 ? "ALTA" : "MEDIA";
    terrainNote = `Superficie: ${surface} (tierra / ripio)`;
  } else if (surface === "asphalt" || surface === "concrete" || surface === "paved") {
    difficulty = distKm > 3.2 ? "MEDIA" : "FACIL";
    terrainNote = `Superficie: ${surface} (pavimentado)`;
  } else if (distKm > 3.0) {
    difficulty = "ALTA";
    terrainNote = "Zona alejada (>3 km del centro)";
  } else if (distKm > 1.6) {
    difficulty = "MEDIA";
    terrainNote = "Sector periférico / calles secundarias";
  }

  if (tags.amenity === "restaurant" || tags.amenity === "fast_food" || tags.amenity === "cafe") {
    return { category: "RESTAURANTE", difficulty, terrainNote, labelType: "Restaurante / Comida" };
  }
  if (tags.shop) {
    return {
      category: "TIENDA",
      difficulty,
      terrainNote,
      labelType: `Comercio / Tienda (${tags.shop})`,
    };
  }
  if (tags.tourism === "hotel" || tags.tourism === "hostel" || tags.tourism === "guest_house") {
    return { category: "HOTEL", difficulty, terrainNote, labelType: "Hotel / Hostal" };
  }
  if (tags.amenity === "hospital" || tags.amenity === "pharmacy" || tags.amenity === "clinic" || tags.healthcare) {
    return { category: "HOSPITAL", difficulty, terrainNote, labelType: "Salud / Farmacia" };
  }
  if (tags.amenity === "marketplace") {
    return { category: "MERCADO", difficulty, terrainNote, labelType: "Mercado / Abasto" };
  }
  if (tags.amenity === "bus_station" || tags.highway === "bus_stop" || tags.amenity === "taxi") {
    return { category: "TERMINAL", difficulty, terrainNote, labelType: "Terminal / Parada" };
  }
  if (tags.amenity === "school" || tags.amenity === "college" || tags.amenity === "university") {
    return { category: "EDUCACION", difficulty, terrainNote, labelType: "Unidad Educativa / Instituto" };
  }
  if (tags.highway) {
    return {
      category: "CALLE",
      difficulty,
      terrainNote,
      labelType: `Vía / Calle (${tags.highway})`,
    };
  }
  if (tags.place === "neighbourhood" || tags.place === "village" || tags.place === "hamlet" || tags.place === "suburb") {
    return { category: "RESIDENCIAL", difficulty, terrainNote, labelType: "Barrio / Comunidad" };
  }
  return {
    category: "GENERAL",
    difficulty,
    terrainNote,
    labelType: tags.amenity || tags.office || tags.leisure || "Punto de interés",
  };
}

// Puntos verificados de Google Maps / capturas del usuario y barrios locales
const EXTRA_VERIFIED_LOCATIONS: LocationSeed[] = [
  {
    name: "Farmacia Carrasco (Centro Oficial)",
    category: "HOSPITAL",
    latitude: -17.035028,
    longitude: -64.860098,
    streets: "Av. Mortensen / Ruta 15 céntrica",
    description: "Farmacia Carrasco, punto de referencia central de Ivirgarzama.",
    terrainDifficulty: "FACIL",
    terrainNote: "Asfalto / Centro urbano",
  },
  {
    name: "Hotel Torero II",
    category: "HOTEL",
    latitude: -17.0419,
    longitude: -64.8634,
    streets: "Carretera RN4 salida sur",
    description: "Hotel Torero II sobre Carretera RN4.",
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
    name: "Restaurant Los Amigos",
    category: "RESTAURANTE",
    latitude: -17.0392,
    longitude: -64.8685,
    streets: "Carretera RN4 sector oeste",
    description: "Restaurante Los Amigos cerca de RN4.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN4",
  },
  {
    name: "4 Arroyos Parque Ecoturístico Restaurant",
    category: "RESTAURANTE",
    latitude: -17.0315,
    longitude: -64.8885,
    streets: "Carretera RN4 rumbo al Puente Ichilo",
    description: "Parque ecoturístico y restaurante 4 Arroyos.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Carretera RN4 (~3.2 km del centro)",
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
    name: "Farmacia Natural Vida",
    category: "HOSPITAL",
    latitude: -17.0408,
    longitude: -64.8678,
    streets: "Carretera RN4 frente a zona sur-oeste",
    description: "Farmacia Natural Vida sobre RN4.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN4",
  },
  {
    name: "Agencia Carpa Azul",
    category: "TERMINAL",
    latitude: -17.0499,
    longitude: -64.8594,
    streets: "Carretera RN4 salida sur",
    description: "Agencia y parada Carpa Azul.",
    terrainDifficulty: "FACIL",
    terrainNote: "Carretera asfaltada RN4",
  },
  {
    name: "Estadium Municipal Evo Morales",
    category: "GENERAL",
    latitude: -17.0458,
    longitude: -64.8725,
    streets: "Sector sudoeste Estadium Municipal",
    description: "Estadium Municipal Evo Morales de Ivirgarzama.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles secundarias de ripio/tierra",
  },
  {
    name: "Técnico Humanístico Ivirgarzama",
    category: "EDUCACION",
    latitude: -17.0241,
    longitude: -64.8548,
    streets: "Zona Norte rumbo a U.E. Eben-Ezer",
    description: "Colegio Técnico Humanístico Ivirgarzama.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles secundarias zona norte",
  },
  {
    name: "Mercado Central",
    category: "MERCADO",
    latitude: -17.0346,
    longitude: -64.8581,
    streets: "Av. Mortensen / Mercado Central",
    description: "Mercado Central de Ivirgarzama.",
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
    terrainNote: "Pavimento céntrico",
  },
  {
    name: "Caja Nacional de Salud (CNS)",
    category: "HOSPITAL",
    latitude: -17.0341,
    longitude: -64.8558,
    streets: "Calle Cochabamba",
    description: "Policlínico Caja Nacional de Salud (CNS).",
    terrainDifficulty: "FACIL",
    terrainNote: "Pavimento urbano",
  },
  {
    name: "Barrio Magisterio",
    category: "RESIDENCIAL",
    latitude: -17.0289,
    longitude: -64.8521,
    streets: "Barrio Magisterio",
    description: "Barrio Magisterio al noreste del centro.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles de tierra / ripio",
  },
  {
    name: "Barrio 1ro de Mayo",
    category: "RESIDENCIAL",
    latitude: -17.0421,
    longitude: -64.8601,
    streets: "Barrio 1ro de Mayo / Camino Santa Cruz",
    description: "Barrio 1ro de Mayo.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles internas de tierra",
  },
  {
    name: "Barrio San Miguel",
    category: "RESIDENCIAL",
    latitude: -17.0395,
    longitude: -64.8512,
    streets: "Barrio San Miguel",
    description: "Barrio San Miguel sector sudeste.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles vecinales de ripio",
  },
  {
    name: "Villa 14",
    category: "RESIDENCIAL",
    latitude: -17.04,
    longitude: -64.865,
    streets: "Villa 14 / Camino Santa Cruz",
    description: "Villa 14 sector sudoeste.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Calles de tierra",
  },
  {
    name: "Senda III",
    category: "RESIDENCIAL",
    latitude: -17.026,
    longitude: -64.85,
    streets: "Senda III",
    description: "Senda III sector noreste.",
    terrainDifficulty: "MEDIA",
    terrainNote: "Camino vecinal de ripio",
  },
];

async function main() {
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

  const osmPath = path.join(process.cwd(), "scripts", "ivirgarzama-full-osm.json");
  const osmRaw: any[] = fs.existsSync(osmPath)
    ? JSON.parse(fs.readFileSync(osmPath, "utf8"))
    : [];

  const allLocations = new Map<string, LocationSeed>();

  for (const extra of EXTRA_VERIFIED_LOCATIONS) {
    allLocations.set(extra.name.toLowerCase(), extra);
  }

  for (const el of osmRaw) {
    const tags: Record<string, string> = el.tags || {};
    const rawName = (tags.name || "").trim();
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (!rawName || typeof lat !== "number" || typeof lon !== "number") continue;

    const dist = haversineKm(CENTER_LAT, CENTER_LNG, lat, lon);
    if (dist > 6.5) continue;
    if (
      tags.waterway ||
      rawName.toLowerCase().includes("basin") ||
      rawName.toLowerCase().startsWith("río ") ||
      rawName.toLowerCase().startsWith("rio ")
    ) {
      continue;
    }

    const key = rawName.toLowerCase();
    if (allLocations.has(key)) continue;

    const info = classifyOsmElement(tags, dist);
    allLocations.set(key, {
      name: rawName,
      category: info.category,
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lon.toFixed(6)),
      streets: info.labelType,
      description: `${info.labelType} en Ivirgarzama (${Number(dist.toFixed(2))} km del centro).`,
      terrainDifficulty: info.difficulty,
      terrainNote: info.terrainNote,
    });
  }

  let created = 0;
  let updated = 0;

  for (const loc of allLocations.values()) {
    const distKm = haversineKm(CENTER_LAT, CENTER_LNG, loc.latitude, loc.longitude);
    const { roadKm, rideCost, deliveryCost, estimatedMinutes } = computePricing(
      distKm,
      loc.terrainDifficulty
    );

    const geoPayload = JSON.stringify({
      latitude: loc.latitude,
      longitude: loc.longitude,
      category: loc.category,
      referenceName: loc.name,
      streets: loc.streets,
      terrainDifficulty: loc.terrainDifficulty,
      terrainNote: loc.terrainNote,
      distanceKm: roadKm,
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
          baseDeliveryCost: deliveryCost,
          baseRideCost: rideCost,
          estimatedMinutes,
          polygonGeoJson: geoPayload,
          isActive: true,
        },
      });
      updated++;
    } else {
      await prisma.deliveryZone.create({
        data: {
          cityId: city.id,
          name: loc.name,
          description: loc.description,
          baseDeliveryCost: deliveryCost,
          baseRideCost: rideCost,
          estimatedMinutes,
          polygonGeoJson: geoPayload,
          isActive: true,
        },
      });
      created++;
    }
  }

  console.log(
    `Escaneo completo Ivirgarzama guardado: ${created} nuevas, ${updated} actualizadas. Total: ${allLocations.size}`
  );
}

main()
  .catch((err) => {
    console.error("Error en seed-ivirgarzama-zones:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
