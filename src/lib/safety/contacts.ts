import { prisma } from "@/lib/prisma";
import {
  normalizeCustomerPhone,
} from "@/lib/orders/order-service";

export const MAX_TRUSTED_CONTACTS = 3;

export type TrustedContactInput = {
  name: string;
  phone: string;
};

export type ContactResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status: number };

export async function listTrustedContacts(customerId: string) {
  return prisma.trustedContact.findMany({
    where: { customerId },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, phone: true, createdAt: true },
  });
}

export async function addTrustedContact(
  customerId: string,
  input: TrustedContactInput
): Promise<ContactResult<{ id: string; name: string; phone: string }>> {
  const name = String(input.name || "").trim().slice(0, 60);
  if (name.length < 2) {
    return { ok: false, error: "Escribe el nombre del contacto.", status: 400 };
  }

  const { e164 } = normalizeCustomerPhone(input.phone);
  const national = e164.replace(/^\+591/, "");
  if (!/^\d{7,8}$/.test(national)) {
    return {
      ok: false,
      error: "El número del contacto no es válido. Usa 8 dígitos (ej: 71234567).",
      status: 400,
    };
  }

  const [customer, count, existing] = await Promise.all([
    prisma.customer.findUnique({
      where: { id: customerId },
      select: { phone: true },
    }),
    prisma.trustedContact.count({ where: { customerId } }),
    prisma.trustedContact.findUnique({
      where: { customerId_phone: { customerId, phone: e164 } },
      select: { id: true },
    }),
  ]);

  if (existing) {
    return { ok: false, error: "Ese contacto ya está en tu lista.", status: 409 };
  }
  if (customer?.phone === e164) {
    return {
      ok: false,
      error: "No puedes agregar tu propio número como contacto de confianza.",
      status: 400,
    };
  }
  if (count >= MAX_TRUSTED_CONTACTS) {
    return {
      ok: false,
      error: `Solo puedes guardar hasta ${MAX_TRUSTED_CONTACTS} contactos de confianza.`,
      status: 409,
    };
  }

  try {
    const contact = await prisma.trustedContact.create({
      data: { customerId, name, phone: e164 },
      select: { id: true, name: true, phone: true },
    });
    return { ok: true, data: contact };
  } catch {
    return { ok: false, error: "Ese contacto ya está en tu lista.", status: 409 };
  }
}

export async function removeTrustedContact(
  customerId: string,
  contactId: string
): Promise<ContactResult<{ id: string }>> {
  const deleted = await prisma.trustedContact.deleteMany({
    where: { id: contactId, customerId },
  });
  if (deleted.count !== 1) {
    return { ok: false, error: "Contacto no encontrado.", status: 404 };
  }
  return { ok: true, data: { id: contactId } };
}
