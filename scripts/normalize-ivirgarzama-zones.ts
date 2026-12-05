/**
 * Normaliza las zonas de reparto de Ivirgarzama:
 *  - fusiona duplicados creados por distintas corridas de seed
 *  - conserva el registro con mejor nombre/ubicación
 *  - reasigna direcciones, pedidos, cotizaciones y carreras antes de borrar
 *  - corrige tildes y errores de escritura en los nombres
 *
 * Uso:
 *   npx tsx scripts/normalize-ivirgarzama-zones.ts           (simulación)
 *   npx tsx scripts/normalize-ivirgarzama-zones.ts --apply   (aplica cambios)
 */
import type { DeliveryZone } from "@prisma/client";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prisma } from "../src/lib/prisma";

const CITY_ID = "city_ivirgarzama";

type MergeGroup = { keep: string; remove: string[] };

const MERGE_GROUPS: MergeGroup[] = [
  { keep: "Av. Mortensen", remove: ["Avenida Mortensen (Tramo Céntrico)", "Avenida Mortenson"] },
  { keep: "Agencia Carpa Azul (Campo Ferial)", remove: ["Agencia Carpa Azul", "Campo Ferial Carpa Azul"] },
  { keep: "Bello Horizonte", remove: ["Bello Horizonte y Urb. Munachi"] },
  { keep: "Barrio San Miguel", remove: ["Urbanización San Miguel"] },
  { keep: "Calle La Paz", remove: ["Calle La Paz y Calle Cochabamba"] },
  { keep: "Calle Oruro", remove: ["Calle Oruro y Calle Suecia"] },
  { keep: "Coliseo de Ivirgarzama", remove: ["Coliseo de Ivirgarzama y U.E. Eben-Ezer", "Coliseo de Ivirgazama"] },
  { keep: "Coliseo Multifuncional Anacleto Rodríguez", remove: ["Coliseo Anacleto Rodríguez y EE.SS. Alex"] },
  { keep: "Cuartel Umopar Naval", remove: ["Cuartel Umopar Naval (Ruta 15 Este)"] },
  { keep: "Distribuidor Oeste Ivirgarzama", remove: ["Distribuidor Oeste Ivirgazama"] },
  { keep: "Doble Vía Puente Ichilo-Ivirgarzama", remove: ["Puente Ivirgarzama", "Doble Vía Puente Ichilo-Ivirgazama"] },
  { keep: "Estación de Servicio Alex (Gasolinera)", remove: ["EE.SS. Alex", "Gasolinera"] },
  { keep: "Estación de Servicio Céspedes Aguilar", remove: ["Estación de Servicio Cespedes Aguilar"] },
  { keep: "Estación de Servicio YPFB Ivirgarzama", remove: ["EE.SS. Ivirgarzama - YPFB"] },
  { keep: "Farmacia Carrasco (Centro Oficial de Cobro)", remove: ["Farmacia Carrasco (Centro Oficial)", "FARMACIA CARRASCO (Centro Oficial)"] },
  { keep: "Farmacia Ivirgarzama Don Choco", remove: ["Farmacia Don Choco"] },
  { keep: "Farmacia Marañón", remove: ["Farmacia Marañon"] },
  { keep: "Gobierno Autónomo Municipal de Ivirgarzama", remove: ["Gobierno Autonomo Municipal de Ivirgarzama"] },
  { keep: "Hospital Ivirgarzama", remove: ["Hospital Central de Ivirgarzama", "Hospital Municipal de Ivirgarzama (2do Nivel)"] },
  { keep: "Hotel Integración", remove: ["Hotel Integracion"] },
  { keep: "Hotel Torero II", remove: ["Hotel Torero II y Ruta RN4"] },
  { keep: "Instituto Tecnológico Ivirgarzama (ITI)", remove: ["Instituto Tecnológico Ivirgarzama", "Intituto Tecnológico ivirgarzama"] },
  { keep: "La Casa del Tambaqui", remove: ["La Casa del Tambaqui y 4 Arroyos"] },
  { keep: "Libertad", remove: ["Libertad y U.E. Libertad"] },
  { keep: "Planta de Lácteos Ivirgarzama", remove: ["Planta de Lácteos Ivirgazama"] },
  { keep: "Planta Procesadora de Piña y Palmito EBA", remove: ["Planta Procesadora de Piña y Palmito"] },
  { keep: "Plaza 2 de Agosto", remove: ["Plaza Ivirgarzama (Plaza 2 de Agosto)", "Plaza Principal 2 de Agosto"] },
  { keep: "Residencial Avila", remove: ["Residencial Avila (Residencial Avial)"] },
  { keep: "RN15: Ivirgarzama-Puerto Villarroel", remove: ["Ruta RN15 a Puerto Villarroel"] },
  { keep: "Salón de Eventos El Gran Faraón", remove: ["Salón El Gran Faraón y Puente Magareño"] },
  { keep: "San Joaquín Jaywayco", remove: ["San Juaquin Jaywayco"] },
  { keep: "Terminal de Buses de Ivirgarzama", remove: ["Terminal de Buses Ivirgarzama"] },
  { keep: "U.E. Bello Horizonte", remove: ['Unidad Educativa Técnico Humanística "Bello Horizonte"'] },
  { keep: "U.E. Evo Morales Ayma", remove: ["Unidad Educativa Evo Morales Ayma"] },
  { keep: "U.E. Juana Azurduy De Padilla", remove: ["Unidad Educativa Juana Azurduy De Padilla"] },
  { keep: "U.E. Maria Ayma Mamani", remove: ["U. E. MARIA AYMA MAMANI"] },
  { keep: "URBANIZACIÓN ECOLÓGICA", remove: ["Urbanización Ecológica y 3 Pozos"] },
  { keep: "Urbanización Orquídea", remove: ["Urbanización Orquidea"] },
  { keep: "Viaducto Este Ivirgarzama", remove: ["Viaducto Este Ivirgazama"] },
  { keep: "Confitería DISSNEY", remove: ["Confiteria DISSNEY"] },
  { keep: "Churrasquería El Chaqueño", remove: ["Churrasqueria El Chaqueño"] },
  { keep: "CUPE Mundo Acuático", remove: ["CUPE Mundo Acuatico"] },
];

const RENAMES: Record<string, string> = {
  "Doble Vía Puente Ichilo-Ivirgazama": "Doble Vía Puente Ichilo-Ivirgarzama",
  "U.E. Maria Ayma Mamani": "U.E. María Ayma Mamani",
  "URBANIZACIÓN ECOLÓGICA": "Urbanización Ecológica",
  "Estación de Servicio Alex (Gasolinera)": "Estación de Servicio Alex",
  "Estadium Municipal Evo Morales": "Estadio Municipal Evo Morales",
  "Tienda Nora cruz": "Tienda Nora Cruz",
  "Tienda Maxima Calizaya": "Tienda Máxima Calizaya",
  "Tienda Placida Loza": "Tienda Plácida Loza",
  "Matilde choque": "Matilde Choque",
  "Confiteria DISSNEY": "Confitería DISSNEY",
  "Churrasqueria El Chaqueño": "Churrasquería El Chaqueño",
  "Alojamiento la Amistad": "Alojamiento La Amistad",
  "Bar restaurant Son Delicias": "Bar Restaurant Son Delicias",
  "La casona tradicional": "La Casona Tradicional",
  "Pollos A La Leña Y Broaster": "Pollos a la Leña y Broaster",
};

function updateGeoReference(raw: string | null, newName: string): string | null {
  if (!raw) return raw;
  try {
    const geo = JSON.parse(raw);
    if (geo && typeof geo === "object") {
      geo.referenceName = newName;
      return JSON.stringify(geo);
    }
  } catch {
    // deja el valor original si no es JSON válido
  }
  return raw;
}

async function main() {
  const apply = process.argv.includes("--apply");
  const zones = await prisma.deliveryZone.findMany({ where: { cityId: CITY_ID } });
  const byName = new Map<string, DeliveryZone>();
  for (const zone of zones) byName.set(zone.name, zone);

  console.log(`Zonas actuales: ${zones.length}`);
  console.log(apply ? "MODO: APLICAR" : "MODO: SIMULACIÓN (usa --apply para guardar)");

  if (apply) {
    const backupPath = join(tmpdir(), `zones-backup-${Date.now()}.json`);
    writeFileSync(backupPath, JSON.stringify(zones, null, 2), "utf8");
    console.log(`Backup: ${backupPath}`);
  }

  let merged = 0;
  let missing = 0;

  for (const group of MERGE_GROUPS) {
    const keep = byName.get(group.keep);
    if (!keep) {
      console.log(`  ! No existe la zona principal: ${group.keep}`);
      missing++;
      continue;
    }
    for (const name of group.remove) {
      const dup = byName.get(name);
      if (!dup) {
        console.log(`  - Ya no existe: ${name}`);
        continue;
      }
      console.log(`  → "${name}" se fusiona en "${group.keep}"`);
      if (apply) {
        await prisma.userAddress.updateMany({ where: { zoneId: dup.id }, data: { zoneId: keep.id } });
        await prisma.order.updateMany({ where: { deliveryZoneId: dup.id }, data: { deliveryZoneId: keep.id } });
        await prisma.orderQuote.updateMany({ where: { deliveryZoneId: dup.id }, data: { deliveryZoneId: keep.id } });
        await prisma.rideTrip.updateMany({ where: { originZoneId: dup.id }, data: { originZoneId: keep.id } });
        await prisma.rideTrip.updateMany({ where: { destZoneId: dup.id }, data: { destZoneId: keep.id } });
        await prisma.deliveryZone.delete({ where: { id: dup.id } });
      }
      byName.delete(name);
      merged++;
    }
  }

  let renamed = 0;
  for (const [from, to] of Object.entries(RENAMES)) {
    const zone = byName.get(from);
    if (!zone) continue;
    if (byName.has(to)) {
      console.log(`  ! No se renombra "${from}": ya existe "${to}"`);
      continue;
    }
    console.log(`  ✎ "${from}" → "${to}"`);
    if (apply) {
      await prisma.deliveryZone.update({
        where: { id: zone.id },
        data: {
          name: to,
          description: zone.description?.split(from).join(to) ?? null,
          polygonGeoJson: updateGeoReference(zone.polygonGeoJson, to),
        },
      });
    }
    byName.delete(from);
    byName.set(to, { ...zone, name: to });
    renamed++;
  }

  const finalCount = apply
    ? await prisma.deliveryZone.count({ where: { cityId: CITY_ID } })
    : zones.length - merged;

  console.log("");
  console.log(`Fusionadas: ${merged}`);
  console.log(`Renombradas: ${renamed}`);
  console.log(`No encontradas: ${missing}`);
  console.log(`Zonas finales: ${finalCount}`);
}

main()
  .catch((error) => {
    console.error("Error al normalizar zonas:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
