import type { Plan, Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "../prisma";
import { addDays, startOfToday } from "./dates";
import { periodEnd } from "./memberships";

// Cuotas sin pagar a partir de las cuales se deja de renovar automáticamente.
// Así, un cliente que deja de venir sin avisar no acumula deudas sin fin:
// aparece en "Impagos" (pantalla Hoy) y el gimnasio decide qué hacer.
export const MAX_UNPAID = 2;

type Db = PrismaClient | Prisma.TransactionClient;

/**
 * Crea un periodo de un plan con su pago pendiente.
 * Lo usan la renovación automática y la reactivación de un cliente.
 */
export async function createRenewal(
  db: Db,
  { clientId, plan, startDate, method }: { clientId: number; plan: Plan; startDate: Date; method: "CASH" | "CARD" | "TRANSFER" },
) {
  const membership = await db.membership.create({
    data: {
      clientId,
      planId: plan.id,
      startDate,
      endDate: periodEnd(startDate, plan),
      autoRenew: true,
    },
    include: { plan: true },
  });

  await db.payment.create({
    data: {
      clientId,
      membershipId: membership.id,
      amount: plan.price,
      method,
      status: "PENDING",
      concept: `Cuota ${plan.name}`,
      createdAt: startDate, // aparece en la lista de pagos el día que empieza el periodo
    },
  });

  return membership;
}

// Un periodo continúa con otro si él lo indica y su plan sigue siendo una cuota
// recurrente activa (si el gimnasio desactiva el plan, se deja de renovar).
export function renews(membership: { autoRenew: boolean; plan: { autoRenew: boolean; active: boolean } }) {
  return membership.autoRenew && membership.plan.autoRenew && membership.plan.active;
}

/**
 * Renueva las cuotas recurrentes que ya han terminado.
 *
 * Para cada cliente activo (no dado de baja) cuyo último periodo se renueva y
 * ya ha terminado, crea el siguiente (empieza el día después) con su pago
 * pendiente. Si el servidor ha estado apagado, se pone al día creando todos
 * los periodos que falten, pero se para al llegar a MAX_UNPAID cuotas sin pagar.
 *
 * Se puede ejecutar todas las veces que se quiera: si no hay nada que renovar,
 * no hace nada. clientIds sirve para limitarlo a unos clientes (pruebas).
 */
export async function renewMemberships({
  today = startOfToday(),
  clientIds,
}: { today?: Date; clientIds?: number[] } = {}) {
  const clients = await prisma.client.findMany({
    where: {
      status: "ACTIVE",
      memberships: { some: { autoRenew: true } },
      ...(clientIds && { id: { in: clientIds } }),
    },
    select: {
      id: true,
      memberships: { orderBy: { endDate: "desc" }, take: 1, include: { plan: true, payments: true } },
    },
  });

  let created = 0;

  for (const client of clients) {
    let last = client.memberships[0];
    if (!last || !renews(last) || last.endDate >= today) continue;

    let unpaid = await prisma.payment.count({
      where: { clientId: client.id, status: "PENDING", membershipId: { not: null } },
    });
    // Se cobra igual que el periodo anterior (se puede cambiar al cobrar)
    const method = last.payments[0]?.method ?? "CASH";

    while (renews(last) && last.endDate < today && unpaid < MAX_UNPAID) {
      const previous = last;
      const next = await prisma.$transaction((tx) =>
        createRenewal(tx, { clientId: client.id, plan: previous.plan, startDate: addDays(previous.endDate, 1), method }),
      );
      last = { ...next, payments: [] };
      unpaid++;
      created++;
    }
  }

  return created;
}

// Ejecuta la renovación al arrancar el servidor y luego cada hora.
// Si una ejecución tarda más de la cuenta, la siguiente espera a que acabe.
export function scheduleRenewals() {
  let running = false;

  async function run() {
    if (running) return;
    running = true;
    try {
      const created = await renewMemberships();
      if (created > 0) console.log(`Renovación automática: ${created} periodo(s) nuevo(s)`);
    } catch (error) {
      console.error("Error en la renovación automática:", error);
    } finally {
      running = false;
    }
  }

  void run();
  setInterval(run, 60 * 60 * 1000);
}
