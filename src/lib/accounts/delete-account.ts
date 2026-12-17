import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";

export type DeleteCustomerAccountCode =
  | "CONFIRMATION_REQUIRED"
  | "NOT_CUSTOMER"
  | "ACCOUNT_NOT_FOUND"
  | "ACTIVE_ORDERS";

export type DeleteCustomerAccountResult =
  | { ok: true; supabaseAuthDeleted: boolean }
  | { ok: false; code: DeleteCustomerAccountCode; error: string };

const ACTIVE_ORDER_STATUSES = [
  "RECIBIDO",
  "EN_PREPARACION",
  "LISTO_RECOJO",
  "ASIGNADO",
  "EN_CAMINO",
];

const ACTIVE_RIDE_STATUSES = ["SOLICITADO", "CONDUCTOR_ASIGNADO", "EN_CURSO"];

function isSyntheticOrDeletedEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  return (
    /^wa\.\d+@clientes\.tropigo\.bo$/.test(clean) ||
    clean.endsWith("@eliminado.tropigo.local")
  );
}

/**
 * Borra la cuenta de Supabase Auth asociada a un correo real, si existe.
 * Es best-effort: la cuenta local ya quedó anonimizada y no debe fallar la baja
 * por una caída del proveedor de correo.
 */
async function deleteSupabaseAuthUserByEmail(email: string): Promise<boolean> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRole) return false;

  const cleanEmail = email.trim().toLowerCase();
  try {
    const listRes = await fetch(
      `${supabaseUrl}/auth/v1/admin/users?filter=${encodeURIComponent(cleanEmail)}&per_page=10`,
      {
        headers: {
          apikey: serviceRole,
          Authorization: `Bearer ${serviceRole}`,
        },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      }
    );
    if (!listRes.ok) return false;

    const data = await listRes.json();
    const users: Array<{ id?: string; email?: string }> = Array.isArray(data?.users)
      ? data.users
      : [];
    const matches = users.filter(
      (u) => String(u?.email || "").trim().toLowerCase() === cleanEmail && u?.id
    );

    let deleted = false;
    for (const match of matches) {
      const delRes = await fetch(
        `${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(String(match.id))}`,
        {
          method: "DELETE",
          headers: {
            apikey: serviceRole,
            Authorization: `Bearer ${serviceRole}`,
          },
          signal: AbortSignal.timeout(8000),
          cache: "no-store",
        }
      );
      if (delRes.ok) deleted = true;
    }
    return deleted;
  } catch {
    return false;
  }
}

/**
 * Baja de cuenta de cliente (Google Play / privacidad):
 * - exige confirmación explícita;
 * - bloquea la baja si hay un pedido o carrera en curso;
 * - elimina datos personales y conversaciones;
 * - conserva pedidos/carreras anonimizados por obligaciones contables.
 */
export async function deleteCustomerAccount(input: {
  userId: string;
  confirm: string;
}): Promise<DeleteCustomerAccountResult> {
  if (String(input.confirm || "").trim().toUpperCase() !== "ELIMINAR") {
    return {
      ok: false,
      code: "CONFIRMATION_REQUIRED",
      error: 'Escribe ELIMINAR para confirmar la baja de tu cuenta.',
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    include: { customerProfile: true },
  });

  if (!user || user.status === "INACTIVE") {
    return {
      ok: false,
      code: "ACCOUNT_NOT_FOUND",
      error: "La cuenta ya no está activa.",
    };
  }

  if (user.role !== "CUSTOMER") {
    return {
      ok: false,
      code: "NOT_CUSTOMER",
      error: "Esta opción solo está disponible para cuentas de cliente.",
    };
  }

  const customer = user.customerProfile
    ? user.customerProfile
    : await prisma.customer.findUnique({ where: { userId: user.id } });

  if (customer) {
    const [activeOrders, activeRides] = await Promise.all([
      prisma.order.count({
        where: {
          customerId: customer.id,
          status: { in: ACTIVE_ORDER_STATUSES },
        },
      }),
      prisma.rideTrip.count({
        where: {
          customerId: customer.id,
          status: { in: ACTIVE_RIDE_STATUSES },
        },
      }),
    ]);

    if (activeOrders + activeRides > 0) {
      return {
        ok: false,
        code: "ACTIVE_ORDERS",
        error:
          "Tienes un pedido o carrera en curso. Espera a que termine o cancélalo antes de eliminar tu cuenta.",
      };
    }
  }

  const originalEmail = user.email;
  const anonymizedEmail = `deleted-${user.id}@eliminado.tropigo.local`;
  const anonymizedPhone = `deleted-${customer?.id ?? user.id}`;
  const randomPasswordHash = await bcrypt.hash(
    `${randomUUID()}-${randomUUID()}`,
    10
  );

  await prisma.$transaction(async (tx) => {
    if (customer) {
      const orderIds = (
        await tx.order.findMany({
          where: { customerId: customer.id },
          select: { id: true },
        })
      ).map((o) => o.id);
      const rideIds = (
        await tx.rideTrip.findMany({
          where: { customerId: customer.id },
          select: { id: true },
        })
      ).map((r) => r.id);

      // Conversaciones, memoria, direcciones y citas contienen datos libres.
      await tx.orderQuote.deleteMany({ where: { customerId: customer.id } });
      await tx.conversation.deleteMany({ where: { customerId: customer.id } });
      await tx.customerMemoryFact.deleteMany({
        where: { customerId: customer.id },
      });
      await tx.appointment.deleteMany({ where: { customerId: customer.id } });
      await tx.loyaltyPrizeClaim.deleteMany({
        where: { customerId: customer.id },
      });
      await tx.loyaltyEvent.deleteMany({ where: { customerId: customer.id } });
      await tx.userAddress.deleteMany({
        where: {
          OR: [{ customerId: customer.id }, { userId: user.id }],
        },
      });

      // Pedidos y carreras se conservan solo con fines contables, sin PII.
      if (orderIds.length > 0) {
        await tx.order.updateMany({
          where: { id: { in: orderIds } },
          data: {
            deliveryAddressText: "Dirección eliminada",
            referencePoint: null,
            latitude: null,
            longitude: null,
            customerNotes: null,
            notes: null,
          },
        });
        await tx.orderItem.updateMany({
          where: { orderId: { in: orderIds } },
          data: { specialInstructions: null },
        });
        await tx.orderStatusHistory.updateMany({
          where: { orderId: { in: orderIds } },
          data: { comment: null },
        });
        await tx.orderRating.updateMany({
          where: { orderId: { in: orderIds } },
          data: { comment: null },
        });
        await tx.paymentRecord.updateMany({
          where: { orderId: { in: orderIds } },
          data: { receiptImageUrl: null, receiptAnalysisJson: null },
        });
      }

      if (rideIds.length > 0) {
        await tx.rideTrip.updateMany({
          where: { id: { in: rideIds } },
          data: {
            originAddress: "Ubicación eliminada",
            destinationAddress: "Ubicación eliminada",
            originLat: null,
            originLng: null,
            destLat: null,
            destLng: null,
            passengerNotes: null,
            cancellationReason: null,
          },
        });
        await tx.rideStatusHistory.updateMany({
          where: { rideTripId: { in: rideIds } },
          data: { comment: null },
        });
        await tx.paymentRecord.updateMany({
          where: { rideTripId: { in: rideIds } },
          data: { receiptImageUrl: null, receiptAnalysisJson: null },
        });
      }

      const phones = [customer.phone, user.phone].filter(
        (value): value is string => Boolean(value && value.trim())
      );
      if (phones.length > 0) {
        await tx.phoneVerification.deleteMany({
          where: { purpose: "CUSTOMER", phone: { in: phones } },
        });
      }

      await tx.customer.update({
        where: { id: customer.id },
        data: {
          userId: null,
          phone: anonymizedPhone,
          name: "Cliente eliminado",
          phoneVerifiedAt: null,
          whatsappLid: null,
          defaultAddress: null,
          referencePoint: null,
          savedLatitude: null,
          savedLongitude: null,
          lastLocationLabel: null,
          notes: null,
          memoryOptOut: true,
          loyaltyCode: null,
          loyaltyStamps: 0,
          loyaltyFirstWheelClaimed: false,
          loyaltyTotalEarned: 0,
          loyaltyRewardsRedeemed: 0,
        },
      });
    } else {
      await tx.userAddress.deleteMany({ where: { userId: user.id } });
      if (user.phone) {
        await tx.phoneVerification.deleteMany({
          where: { purpose: "CUSTOMER", phone: user.phone },
        });
      }
    }

    await tx.activityLog.deleteMany({ where: { userId: user.id } });
    await tx.profile.deleteMany({ where: { userId: user.id } });
    await tx.passwordResetToken.deleteMany({ where: { userId: user.id } });
    await tx.session.deleteMany({ where: { userId: user.id } });

    await tx.user.update({
      where: { id: user.id },
      data: {
        email: anonymizedEmail,
        phone: null,
        name: "Cuenta eliminada",
        password: randomPasswordHash,
        status: "INACTIVE",
      },
    });
  });

  let supabaseAuthDeleted = false;
  if (!isSyntheticOrDeletedEmail(originalEmail)) {
    supabaseAuthDeleted = await deleteSupabaseAuthUserByEmail(originalEmail);
  }

  return { ok: true, supabaseAuthDeleted };
}
