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

  // Mínimo 10 Bs. SIEMPRE tanto en carrera como en delivery ("a 10 simples")
  const extraRideKm = Math.max(0, roadKm - 1.4);
  const rideCost = Math.max(10, Math.round(10 + extraRideKm * 2.5 + diffRideBonus));

  const extraDelKm = Math.max(0, roadKm - 1.2);
  const deliveryCost = Math.max(10, Math.round(10 + extraDelKm * 2.2 + diffDeliveryBonus));

  const estimatedMinutes = Math.max(
    10,
    Math.round(10 + roadKm * 4 + (difficulty === "ALTA" ? 10 : difficulty === "MEDIA" ? 5 : 0))
  );

  return { roadKm, rideCost, deliveryCost, estimatedMinutes };
}

function inferDifficulty(distKm: number, category: ZoneCategory): { difficulty: Difficulty; note: string } {
  if (distKm > 2.8) {
    return { difficulty: "ALTA", note: "Zona alejada (>2.8 km del centro)" };
  }
  if (distKm > 1.6 || category === "RESIDENCIAL") {
    return { difficulty: "MEDIA", note: "Sector intermedio / calles secundarias" };
  }
  return { difficulty: "FACIL", note: "Pavimento / acceso urbano" };
}

function gm(
  name: string,
  category: ZoneCategory,
  latitude: number,
  longitude: number,
  streets: string,
  description?: string,
  forcedDifficulty?: Difficulty,
  forcedNote?: string
): LocationSeed {
  const distKm = haversineKm(CENTER_LAT, CENTER_LNG, latitude, longitude);
  const inferred = inferDifficulty(distKm, category);
  return {
    name,
    category,
    latitude,
    longitude,
    streets: streets && streets !== "—" ? streets : "Ivirgarzama",
    description: description || `${name} en Ivirgarzama.`,
    terrainDifficulty: forcedDifficulty || inferred.difficulty,
    terrainNote: forcedNote || inferred.note,
  };
}

// TODAS las ubicaciones extraídas directamente de Google Maps (!3d<lat>!4d<lng>)
const GOOGLE_MAPS_VERIFIED_LOCATIONS: LocationSeed[] = [
  // --- CENTRO OFICIAL ---
  gm("FARMACIA CARRASCO (Centro Oficial)", "HOSPITAL", -17.0350281, -64.8600981, "X47Q+XXF, Ruta 15 céntrica", "Farmacia Carrasco - Punto cero oficial para cobro y tarifas.", "FACIL", "Pavimento céntrico"),
  gm("NOVAGRO Ivirgarzama", "TIENDA", -17.03518, -64.86011, "Ruta 15, al sur de Farmacia Carrasco", "Tienda agropecuaria Novagro.", "FACIL", "Pavimento céntrico"),
  gm("Farmacia Ivirgarzama Don Choco", "HOSPITAL", -17.03462, -64.86008, "Ruta 15, al norte de Ecofuturo", "Farmacia Ivirgarzama Don Choco.", "FACIL", "Pavimento céntrico"),
  gm("Plaza 2 de Agosto", "GENERAL", -17.0336503, -64.8574709, "X48V+G32, Av. Mortenzon", "Plaza Principal 2 de Agosto frente a la Alcaldía.", "FACIL", "Pavimento céntrico"),

  // --- TIENDAS, LICORERÍAS, FERRETERÍAS, COMERCIALES ---
  gm("Kantesport", "TIENDA", -17.0361216, -64.8619646, "Calle Buenos Aires"),
  gm("Elita's Boutique", "TIENDA", -17.0344963, -64.8586804, "Av. Mortenzon"),
  gm("COMERCIAL E&E FRIAL COCHABAMBA", "TIENDA", -17.0345904, -64.8598928, "X48R+529, Av. Mortenzon"),
  gm("Eventos y Decoraciones ALTA MODA", "TIENDA", -17.0363317, -64.8613254, "Calle Punata"),
  gm("CENTRO COMERCIAL FRAMALUX", "TIENDA", -17.0337064, -64.8612314, "Calle Cochabamba"),
  gm("TIENDA FLORILU", "TIENDA", -17.0363336, -64.8612416, "Calle Punata"),
  gm("Punto del castor", "TIENDA", -17.053667, -64.854927, "Sector Sur W4WV+FG"),
  gm("LICORERIA LA BARBIE", "TIENDA", -17.032426, -64.8606675, "Calle La Paz"),
  gm("Licoreria QUE CHALITA", "TIENDA", -17.0379101, -64.8690132, "Sector Oeste RN4"),
  gm("Licorería Stragos", "TIENDA", -17.0346234, -64.8646235, "Av. Mortenzon Oeste"),
  gm("Licoreria la chaskañawi", "TIENDA", -17.0413862, -64.8609584, "Avenida Santa Cruz"),
  gm("Mini Bar & Licoreria DRACARYS", "TIENDA", -17.0440539, -64.8610287, "Av. Santa Cruz"),
  gm("COMERCIAL TODO FIERRO", "TIENDA", -17.0412425, -64.8661303, "Carretera a Santa Cruz RN4"),
  gm("Panaderia punata", "TIENDA", -17.0325486, -64.8614886, "Zona Cochabamba"),
  gm("OMNILIFE SEYTU IVIRGARZAMA", "TIENDA", -17.0344635, -64.8601181, "Calle Pando s/n"),
  gm("Un buen sabor", "TIENDA", -17.0372216, -64.8611375, "Calle Pando"),
  gm("Electric anyely", "TIENDA", -17.0319661, -64.8621903, "Calle Suecia"),
  gm("Ferreteria Veizaga", "TIENDA", -17.0332438, -64.858825, "Calle Cochabamba"),
  gm("Comercial Veizaga", "TIENDA", -17.0421721, -64.860885, "Sector Sur Av. Santa Cruz"),
  gm("Ferreteria EL CONSTRUCTOR", "TIENDA", -17.0446801, -64.8582875, "Sector Sur"),
  gm("COMERCIAL NINA", "TIENDA", -17.0347112, -64.8657642, "Av. Mortenzon"),
  gm("FERRETERÍA VALDIVIA", "TIENDA", -17.0374102, -64.8616726, "Calle Chuquisaca"),
  gm("Centro Comercial LA GAIBA", "TIENDA", -17.0344784, -64.8582507, "Av. Mortenzon esquina"),
  gm("Comercial ventura", "TIENDA", -17.0347329, -64.8616276, "Ruta 15"),

  // --- MERCADOS ---
  gm("Minimarket pinto", "MERCADO", -17.0344635, -64.8601181, "Esquina Pando y Tarija"),
  gm("MERCADO 15 DE ABRIL", "MERCADO", -17.0379856, -64.8634294, "Mercado 15 de Abril"),
  gm("Mercado Regional Ivirgarzama", "MERCADO", -17.0457224, -64.8529898, "Sector Sudeste"),
  gm("MERCADO ABASTO IVIRGARZAMA", "MERCADO", -17.037987, -64.8736488, "Sector Sudoeste Abasto"),
  gm("Mercado Huacaplaya", "MERCADO", -17.0381584, -64.8627713, "Sector Mercado"),
  gm("Mercado Central", "MERCADO", -17.0346, -64.8581, "Av. Mortensen / Calle Cochabamba"),

  // --- CLÍNICAS, HOSPITALES Y FARMACIAS ---
  gm("Hospital Central De Ivirgarzama", "HOSPITAL", -17.0332893, -64.8621681, "Calle Oruro"),
  gm("CLINICA LEDEZMA", "HOSPITAL", -17.0371091, -64.8603253, "Av. Santa Cruz esq. Pando"),
  gm("Ecografías Albarado", "HOSPITAL", -17.0340669, -64.8618015, "Calle Suecia"),
  gm("Centro médico Provincia", "HOSPITAL", -17.03681, -64.8619177, "Calle Chuquisaca esq. Punata"),
  gm("Centro Medico San Alberto", "HOSPITAL", -17.0333885, -64.8580445, "Zona Céntrica"),
  gm("Centro Medico Cabrera", "HOSPITAL", -17.0334942, -64.8588123, "Zona Céntrica"),
  gm("Centro Médico Trans Carrasco Tropical", "HOSPITAL", -17.0348024, -64.8605024, "Ruta 15"),
  gm("CERPAX IVIRGARZAMA", "HOSPITAL", -17.0365961, -64.8609778, "Calle Punata"),
  gm("Farmacia San Agustin", "HOSPITAL", -17.0332326, -64.8612474, "Zona Céntrica"),
  gm("Farmacia natural vida", "HOSPITAL", -17.0426733, -64.8658898, "Carretera RN4"),
  gm("Tukuyfarma", "HOSPITAL", -17.0337195, -64.860587, "Zona Céntrica"),
  gm("Farmacia Gamboa", "HOSPITAL", -17.0337344, -64.8617776, "Cerca Hospital Central"),
  gm("Farmacia Marañon", "HOSPITAL", -17.0334963, -64.8587863, "Calle Cochabamba"),
  gm("Farmacia Salud", "HOSPITAL", -17.0333106, -64.8595027, "Calle Cochabamba"),
  gm("Fc farma", "HOSPITAL", -17.0365546, -64.8605392, "Sector Sur Céntrico"),
  gm("Farmacia Comunitaria", "HOSPITAL", -17.0325631, -64.8588287, "Calle Oruro"),
  gm("FARMACIA COPALI", "HOSPITAL", -17.0352986, -64.8603209, "Zona Céntrica"),
  gm("Farmacia EDÉN", "HOSPITAL", -17.0344635, -64.8601181, "Zona Céntrica"),

  // --- HOTELES, HOSTALES Y RESIDENCIALES ---
  gm("Residencial Avila", "HOTEL", -17.0355815, -64.8593892, "X47R+Q69 Zona Céntrica"),
  gm("MOTEL AVILA", "HOTEL", -17.0446381, -64.8424482, "Sector Este Puerto Villarroel"),
  gm("Hotel Integracion", "HOTEL", -17.0403373, -64.8657267, "Carretera Integración"),
  gm("HOSPEDAJE COSTA RICA 24 HRS", "HOTEL", -17.0403034, -64.8683103, "Calle 12 de Octubre esq. La Joya"),
  gm("Alojamiento San José", "HOTEL", -17.0334702, -64.8592909, "Zona Céntrica"),
  gm("Hotel Torero I", "HOTEL", -17.0335759, -64.8589121, "Zona Céntrica"),
  gm("HOTEL TORERO II", "HOTEL", -17.0442515, -64.8639109, "Carretera RN4 salida sur"),
  gm("HOTEL PANTANAL", "HOTEL", -17.0410635, -64.860987, "Sector Sur"),
  gm("Hotel DEY", "HOTEL", -17.03782, -64.8691514, "Sector Oeste RN4"),
  gm("Residencial Rodriguez", "HOTEL", -17.0366056, -64.8645197, "Sector Oeste"),
  gm("Residencial Ecologica", "HOTEL", -17.0363262, -64.8571718, "Sector Este"),
  gm("Alojamiento Santa Cruz", "HOTEL", -17.0354318, -64.8603381, "Zona Céntrica"),
  gm("Residencial Tronkito", "HOTEL", -17.0362726, -64.8590877, "Barrio Tajibo, Calle Punata"),
  gm("Residencial El TRÓPICO", "HOTEL", -17.031717, -64.8629987, "Sector Norte"),
  gm("Alojamiento La Paz", "HOTEL", -17.0341976, -64.8589299, "Zona Céntrica"),
  gm("Alojamiento la Amistad", "HOTEL", -17.0353564, -64.860037, "Zona Céntrica"),

  // --- RESTAURANTES Y GASTRONOMÍA ---
  gm("Cafetería Pastelería La Bocana", "RESTAURANTE", -17.0346512, -64.8658408, "Av. Mortenzon"),
  gm("Parada Açai", "RESTAURANTE", -17.0450054, -64.8620599, "Sector Sur"),
  gm("Restaurant Los Amigos", "RESTAURANTE", -17.039424, -64.8666779, "Carretera RN4"),
  gm("LA CASA DEL TAMBAQUI", "RESTAURANTE", -17.0328125, -64.8736875, "Carretera RN4 Oeste"),
  gm("La casona tradicional", "RESTAURANTE", -17.0322414, -64.8479045, "Ruta 15"),
  gm("FARIS", "RESTAURANTE", -17.0345684, -64.8582612, "Av. Mortenzon"),
  gm("Restaurant Charly Ivirgarzama", "RESTAURANTE", -17.0325706, -64.8619748, "Sector Hospital Central"),
  gm("COMIDAS SALUDABLES FIT", "RESTAURANTE", -17.0349126, -64.8600913, "Ruta 15"),
  gm("Confiteria DISSNEY", "RESTAURANTE", -17.0335875, -64.8598085, "Zona Céntrica"),
  gm("Los Calditos", "RESTAURANTE", -17.0347098, -64.8600629, "Zona Céntrica"),
  gm("Restaurant Perú Gourmet", "RESTAURANTE", -17.039132, -64.8589418, "Zona Sur"),
  gm("PEÑA RESTAURANT TOMATITOS", "RESTAURANTE", -17.0365499, -64.8595134, "Calle San Andrés"),
  gm("Pizzería anitas Sucursal Ivirgarzama", "RESTAURANTE", -17.0334945, -64.8588118, "Zona Céntrica"),
  gm("Sabor a Casa", "RESTAURANTE", -17.0350784, -64.8672965, "Sector Oeste"),
  gm("MISQU'I pollitos", "RESTAURANTE", -17.0265265, -64.8573761, "Zona Norte"),
  gm("Bar - Restaurant Pahuichi", "RESTAURANTE", -17.0342453, -64.8608406, "Zona Céntrica"),
  gm("Las Cochabambinas", "RESTAURANTE", -17.0322134, -64.8473876, "Recta Ruta 15"),
  gm("Bar restaurant Son Delicias", "RESTAURANTE", -17.0326836, -64.8491397, "Recta Ruta 15"),
  gm("Churrasqueria El Chaqueño", "RESTAURANTE", -17.0349197, -64.8602768, "Zona Céntrica"),
  gm("RESTAURATE EL DORADO", "RESTAURANTE", -17.0317499, -64.8644455, "Calle Pando"),
  gm("Club Coffee Center", "RESTAURANTE", -17.0363032, -64.8612431, "Calle Punata"),
  gm("Restaurante Ivirgarzama", "RESTAURANTE", -17.0411575, -64.860985, "Sector Sur X45Q+GJJ"),
  gm("4 Arroyos Parque Ecoturístico Restaurant", "RESTAURANTE", -17.0315, -64.8885, "Carretera RN4 Oeste"),

  // --- COLEGIOS, UNIVERSIDADES E INSTITUTOS ---
  gm("UNITEPC Ivirgarzama", "EDUCACION", -17.0346859, -64.8603079, "Av. Mortenzon"),
  gm("U.E. EBEN-EZER A", "EDUCACION", -17.0305877, -64.8582049, "Sector Norte"),
  gm("Unidad Educativa Bello Horizonte", "EDUCACION", -17.056731, -64.8625666, "Comunidad Bello Horizonte"),
  gm("Técnico Humanístico IVIRGARZAMA", "EDUCACION", -17.0242399, -64.8558947, "Zona Norte"),
  gm("Unidad Educativa Juana Azurduy De Padilla", "EDUCACION", -17.0473901, -64.8554175, "Sector Sudeste"),
  gm("Unidad Educativa Evo Morales Ayma", "EDUCACION", -17.0485372, -64.8541433, "Sector Sudeste"),
  gm("INSTITUTO TECNOLÓGICO SUPERIOR IVIRGARZAMA", "EDUCACION", -17.0304832, -64.8741979, "Sector Oeste"),
  gm("Colegio Adventista Ivirgarzama", "EDUCACION", -17.0336436, -64.8557389, "Calle Cochabamba Este"),
  gm("Colegio Bolivia", "EDUCACION", -17.0402965, -64.8717289, "Barrio Bolivia"),
  gm("Colegio San Antonio De Padua", "EDUCACION", -17.0320817, -64.8579097, "Zona Norte Céntrica"),
  gm("U. E. Simon Bolivar y Palacios", "EDUCACION", -17.0314605, -64.8571008, "Zona Norte Céntrica"),
  gm("U.E. 2 de Marzo", "EDUCACION", -17.0317499, -64.8644455, "Sector Noroeste"),

  // --- TERMINALES Y PARADAS ---
  gm("Terminal de Ivirgarzama", "TERMINAL", -17.0464902, -64.8596039, "Carretera RN4 salida sur"),
  gm("Terminal Trans CARRASCO TROPICAL", "TERMINAL", -17.0346616, -64.8606272, "Av. Mortenzon"),
  gm("Terminal de santa cruz", "TERMINAL", -17.0464622, -64.8596138, "RN4 salida sur"),
  gm("Parada de Minibuses Ivirgarzama", "TERMINAL", -17.0332675, -64.859894, "Zona Céntrica"),
  gm("Agencia Carpa Azul", "TERMINAL", -17.0496473, -64.8593106, "RN4 Sur X42R+47W"),

  // --- CALLES Y BARRIOS ---
  gm("Av. Mortenzon", "CALLE", -17.0347764, -64.8637929, "Av. Mortenzon"),
  gm("Calle Oruro", "CALLE", -17.0325597, -64.8607971, "Calle Oruro"),
  gm("Calle La Paz", "CALLE", -17.033499, -64.8606658, "Calle La Paz"),
  gm("Calle Suecia", "CALLE", -17.0335816, -64.8619377, "Calle Suecia"),
  gm("Calle Cochabamba", "CALLE", -17.033398, -64.85983, "Calle Cochabamba"),
  gm("Calle Punata", "CALLE", -17.0339, -64.8585, "Calle Punata"),
  gm("Calle Chuquisaca", "CALLE", -17.0368, -64.8618, "Calle Chuquisaca"),
  gm("Calle Pando", "CALLE", -17.0345, -64.8601, "Calle Pando"),
  gm("Camino Santa Cruz", "CALLE", -17.039706, -64.865653, "Camino Santa Cruz"),
  gm("Barrio Juventud", "RESIDENCIAL", -17.0401954, -64.850785, "Barrio Juventud"),
  gm("Urbanización Munachi", "RESIDENCIAL", -17.029987, -64.8882798, "Sector Oeste"),
  gm("Urbanización Orquídea", "RESIDENCIAL", -17.0298433, -64.8723922, "Sector Noroeste"),
  gm("Bello Horizonte", "RESIDENCIAL", -17.0293372, -64.8813391, "Sector Oeste RN4"),
  gm("Valle Ivirgarzama", "RESIDENCIAL", -17.0520967, -64.8665158, "Sector Sur"),
  gm("San Joaquín Jaywayco", "RESIDENCIAL", -17.0307585, -64.8780303, "Sector Oeste"),
  gm("Villa 14", "RESIDENCIAL", -17.04, -64.865, "Sector Sudoeste"),

  // --- BANCOS, SURTIDORES, DEPORTE, IGLESIAS, INSTITUCIONES ---
  gm("Banco Union", "GENERAL", -17.0349452, -64.8639872, "Av. Mortenzon"),
  gm("ECOFUTURO", "GENERAL", -17.0349447, -64.8600603, "Ruta 15 céntrica"),
  gm("BANCO FIE", "GENERAL", -17.0342421, -64.8609166, "Zona Céntrica"),
  gm("Cooperativa Pio X", "GENERAL", -17.0344849, -64.8604578, "Av. Mortenzon"),
  gm("BDP Banco de Desarrollo Productivo", "GENERAL", -17.0344018, -64.8574733, "Av. Mortenzon"),
  gm("AGENTE BCP REGIAS BOUTIQUE", "GENERAL", -17.0333699, -64.8580693, "Zona Céntrica"),
  gm("CRECER IFD", "GENERAL", -17.0349094, -64.8634564, "Av. Mortenzon"),
  gm("Surtidor Cespedes Aguilar", "TIENDA", -17.0454568, -64.8616042, "Carretera RN4 Sur"),
  gm("Surtidor Ivirgarzama - YPFB", "TIENDA", -17.0399538, -64.8674078, "RN4 Ivirgarzama"),
  gm("Surtidor Alex", "TIENDA", -17.0364408, -64.8702677, "Distribuidor Oeste RN4"),
  gm("BANAIVIR", "GENERAL", -17.0448462, -64.863426, "Carretera Cochabamba - Santa Cruz km 248"),
  gm("Cruce Ruta Nacional 4 Ivirgarzama", "TERMINAL", -17.0350953, -64.8706281, "Av. Mortenzon Oeste"),
  gm("Centro Integral de Justicia", "GENERAL", -17.0384097, -64.8616354, "Calle Chuquisaca"),
  gm("multiservicios Hache R Wells", "TIENDA", -17.0365847, -64.8613908, "Calle Punata esq. Chuquisaca"),
  gm("LAVANDERÍA de Ropa LEO", "TIENDA", -17.0363899, -64.8615675, "Calle Punata esq. Chuquisaca"),
  gm("GAM Puerto Villarroel", "GENERAL", -17.0331088, -64.8574566, "Frente a Plaza 2 de Agosto"),
  gm("CENTRAL DE COMUNIDADES IVIRGARZAMA", "GENERAL", -17.0331624, -64.8576067, "Ruta 15"),
  gm("Estadium municipal Evo Morales", "GENERAL", -17.0500538, -64.8696064, "W4XJ+X5C Sector Sudoeste"),
  gm("Cancha Litoral", "GENERAL", -17.0323937, -64.8682048, "Ruta 15 / Parque Litoral"),
  gm("Parque Litoral", "GENERAL", -17.0340722, -64.8674772, "Av. Mortenzon Esq. Cobija"),
  gm("Complejo Deportivo 30 de Abril", "GENERAL", -17.0362254, -64.8712065, "Sector Oeste"),
  gm("Cancha de Futbol JERICÓ", "GENERAL", -17.0266352, -64.8551612, "Sector Norte"),
  gm("Cancha Fútbol 8 Barrio Carrasco", "GENERAL", -17.0421823, -64.8573858, "Barrio Carrasco"),
  gm("Mundo deportivo", "TIENDA", -17.034185, -64.8589052, "Zona Céntrica"),
  gm("Iglesia EL BUEN PASTOR U.C.E.", "GENERAL", -17.0430802, -64.8594749, "Sector Sur"),
  gm("Iglesia de Dios de la Profecía", "GENERAL", -17.0345476, -64.8659388, "Sector Oeste"),
  gm("Iglesia MCM Maranatha", "GENERAL", -17.0387389, -64.8608855, "Sector Sur"),
  gm("IEP Ivirgarzama - Templo Central", "GENERAL", -17.0392327, -64.8617566, "Av. Santa Cruz"),
  gm("Iglesia de Dios Reformada", "GENERAL", -17.0326921, -64.8592499, "Calle Oruro"),
  gm("FELCC Ivirgarzama", "GENERAL", -17.0385456, -64.8630402, "Sector Sur"),
  gm("GESTORA PÚBLICA IVIRGARZAMA", "GENERAL", -17.0326339, -64.8609864, "Zona Céntrica"),
  gm("Renta Dignidad Ivirgarzama", "GENERAL", -17.0343482, -64.8573131, "Av. Mortenzon"),
  gm("Juzgado Ivirgarzama", "GENERAL", -17.038092, -64.8622305, "Sector Sur"),
  gm("CUPE Mundo Acuatico", "GENERAL", -16.9963239, -64.855808, "Salida Norte"),
  gm("DISCOTECA MI LLAQTA", "GENERAL", -17.0348925, -64.8552618, "Camino a Puerto Villarroel"),
  gm("Salón de Eventos El Gran Faraón", "GENERAL", -17.0322, -64.8445, "Ruta 15 salida a Puerto Villarroel"),
];

async function main() {
  console.log("🚀 Sincronizando ubicaciones verificadas de Google Maps en Ivirgarzama...");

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
  for (const loc of GOOGLE_MAPS_VERIFIED_LOCATIONS) {
    allMap.set(loc.name.toLowerCase().trim(), loc);
  }

  // Agregar solo calles/barrios reales adicionales de OSM si no están ya en Google Maps
  const rawPath = path.join(process.cwd(), "scripts", "overpass-scan-raw.json");
  if (fs.existsSync(rawPath)) {
    const rawElements: any[] = JSON.parse(fs.readFileSync(rawPath, "utf8"));
    for (const elem of rawElements) {
      if (!elem.tags || !elem.tags.name) continue;
      if (!elem.tags.highway && !elem.tags.place) continue;
      const rawName: string = elem.tags.name.trim();
      const lat = elem.lat || elem.center?.lat;
      const lon = elem.lon || elem.center?.lon;
      if (!lat || !lon) continue;

      const distKm = haversineKm(CENTER_LAT, CENTER_LNG, lat, lon);
      if (distKm > 6.0) continue;

      const normName = rawName.toLowerCase();
      if (allMap.has(normName)) continue;

      const isStreet = !!elem.tags.highway;
      const category: ZoneCategory = isStreet ? "CALLE" : "RESIDENCIAL";
      const { difficulty, note } = inferDifficulty(distKm, category);
      allMap.set(normName, {
        name: rawName,
        category,
        latitude: lat,
        longitude: lon,
        streets: isStreet ? `Vía ${rawName}` : rawName,
        description: `${rawName} en Ivirgarzama.`,
        terrainDifficulty: difficulty,
        terrainNote: note,
      });
    }
  }

  // Desactivar zonas viejas inexactas para que queden activas únicamente las reales verificadas
  await prisma.deliveryZone.updateMany({
    where: { cityId: city.id },
    data: { isActive: false },
  });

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

  const totalActive = await prisma.deliveryZone.count({
    where: { cityId: city.id, isActive: true },
  });
  console.log(
    `🎉 Sincronización completada: ${createdCount} nuevas, ${updatedCount} actualizadas. Activas totales: ${totalActive}`
  );
}

main()
  .catch((e) => {
    console.error("Error en seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
