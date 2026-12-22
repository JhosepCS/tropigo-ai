import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  distanceKm,
  mapPlaceToDTO,
  validateMapPlaceInput,
  type MapPlaceActor,
  type MapPlaceDTO,
} from "./places";

export class MapPlaceError extends Error {
  status: number;
  existingId?: string;

  constructor(message: string, status = 400, existingId?: string) {
    super(message);
    this.name = "MapPlaceError";
    this.status = status;
    this.existingId = existingId;
  }
}

const DUPLICATE_RADIUS_KM = 0.08;

async function assertNoNearbyDuplicate(
  name: string,
  latitude: number,
  longitude: number,
  excludeId?: string
) {
  const candidates = await prisma.mapPlace.findMany({
    where: {
      isActive: true,
      name: { equals: name, mode: "insensitive" },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true, name: true, latitude: true, longitude: true },
    take: 8,
  });
  for (const candidate of candidates) {
    if (
      distanceKm(
        { lat: latitude, lng: longitude },
        { lat: candidate.latitude, lng: candidate.longitude }
      ) <= DUPLICATE_RADIUS_KM
    ) {
      throw new MapPlaceError(
        "Ya existe un negocio con ese nombre muy cerca. Búscalo en el mapa o edítalo.",
        409,
        candidate.id
      );
    }
  }
}

export async function listMapPlaces(
  actor: MapPlaceActor,
  options?: { includeInactive?: boolean }
): Promise<MapPlaceDTO[]> {
  const places = await prisma.mapPlace.findMany({
    where:
      options?.includeInactive && actor.isStaff ? {} : { isActive: true },
    orderBy: [{ isVerified: "desc" }, { name: "asc" }],
  });
  return places.map((place) => mapPlaceToDTO(place, actor));
}

export async function createMapPlace(
  body: unknown,
  actor: MapPlaceActor
): Promise<MapPlaceDTO> {
  const parsed = validateMapPlaceInput(body);
  if (!parsed.ok) throw new MapPlaceError(parsed.error, 400);

  await assertNoNearbyDuplicate(
    parsed.data.name,
    parsed.data.latitude,
    parsed.data.longitude
  );

  const created = await prisma.mapPlace.create({
    data: {
      name: parsed.data.name,
      category: parsed.data.category,
      description: parsed.data.description,
      address: parsed.data.address,
      phone: parsed.data.phone,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      hoursJson: parsed.data.hoursJson ?? null,
      logoUrl: parsed.data.logoUrl ?? null,
      isActive: true,
      isVerified: Boolean(actor.isStaff),
      source: actor.isStaff ? "STAFF" : "RIDER",
      createdByRiderId: actor.riderId ?? null,
      createdByUserId: actor.userId ?? null,
    },
  });

  return mapPlaceToDTO(created, actor);
}

export async function updateMapPlace(
  id: string,
  body: unknown,
  actor: MapPlaceActor
): Promise<MapPlaceDTO> {
  const existing = await prisma.mapPlace.findUnique({ where: { id } });
  if (!existing) throw new MapPlaceError("Lugar no encontrado.", 404);

  const canEdit =
    Boolean(actor.isStaff) ||
    (actor.riderId != null &&
      existing.createdByRiderId != null &&
      existing.createdByRiderId === actor.riderId) ||
    (actor.userId != null &&
      existing.createdByUserId != null &&
      existing.createdByUserId === actor.userId);
  if (!canEdit) {
    throw new MapPlaceError(
      "Solo puedes editar los negocios que registraste. Pide a la central cambiar la base.",
      403
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new MapPlaceError("Datos inválidos.", 400);
  }
  const input = body as Record<string, unknown>;
  const data: Prisma.MapPlaceUpdateInput = {};

  const contentKeys = [
    "name",
    "category",
    "description",
    "address",
    "phone",
    "latitude",
    "longitude",
    "hours",
    "hoursJson",
    "logoUrl",
  ];
  const hasContent = contentKeys.some((key) => key in input);
  if (hasContent) {
    // Se fusiona con lo guardado para aceptar ediciones parciales (por
    // ejemplo, cambiar solo el logo o el horario) sin perder otros campos.
    const merged: Record<string, unknown> = {
      name: "name" in input ? input.name : existing.name,
      category: "category" in input ? input.category : existing.category,
      description:
        "description" in input ? input.description : existing.description,
      address: "address" in input ? input.address : existing.address,
      phone: "phone" in input ? input.phone : existing.phone,
      latitude: "latitude" in input ? input.latitude : existing.latitude,
      longitude: "longitude" in input ? input.longitude : existing.longitude,
    };
    if ("hours" in input) merged.hours = input.hours;
    else if ("hoursJson" in input) merged.hoursJson = input.hoursJson;
    if ("logoUrl" in input) merged.logoUrl = input.logoUrl;

    const parsed = validateMapPlaceInput(merged);
    if (!parsed.ok) throw new MapPlaceError(parsed.error, 400);
    await assertNoNearbyDuplicate(
      parsed.data.name,
      parsed.data.latitude,
      parsed.data.longitude,
      id
    );
    data.name = parsed.data.name;
    data.category = parsed.data.category;
    data.description = parsed.data.description;
    data.address = parsed.data.address;
    data.phone = parsed.data.phone;
    data.latitude = parsed.data.latitude;
    data.longitude = parsed.data.longitude;
    if (Object.prototype.hasOwnProperty.call(parsed.data, "hoursJson")) {
      data.hoursJson = parsed.data.hoursJson ?? null;
    }
    if (Object.prototype.hasOwnProperty.call(parsed.data, "logoUrl")) {
      data.logoUrl = parsed.data.logoUrl ?? null;
    }
  }

  if (actor.isStaff) {
    if (typeof input.isActive === "boolean") data.isActive = input.isActive;
    if (typeof input.isVerified === "boolean") data.isVerified = input.isVerified;
  }

  if (Object.keys(data).length === 0) {
    throw new MapPlaceError("No hay cambios para guardar.", 400);
  }

  const updated = await prisma.mapPlace.update({ where: { id }, data });
  return mapPlaceToDTO(updated, actor);
}

export async function deleteMapPlace(
  id: string,
  actor: MapPlaceActor
): Promise<{ id: string }> {
  if (!actor.isStaff) {
    throw new MapPlaceError("No tienes permiso para eliminar lugares.", 403);
  }
  const existing = await prisma.mapPlace.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) throw new MapPlaceError("Lugar no encontrado.", 404);
  await prisma.mapPlace.delete({ where: { id } });
  return { id };
}
