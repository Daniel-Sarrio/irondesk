import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { assertDayOpen } from "../utils/cash";
import { toDateOnly } from "../utils/dates";
import { calculateMembershipDates } from "../utils/memberships";
import { idParam, optionalDate, paymentMethod } from "../utils/validation";

const router = Router();

const membershipSchema = z.object({
  clientId: z.coerce.number().int().positive(),
  planId: z.coerce.number().int().positive(),
  startDate: optionalDate, // si no se indica, se calcula automáticamente
  // Si se envía, además de la membresía se registra el pago del plan
  payment: z
    .object({
      method: paymentMethod,
      status: z.enum(["PAID", "PENDING"]),
    })
    .optional(),
});

// POST /api/memberships  (asignar o renovar un plan a un cliente)
router.post("/", async (req, res) => {
  const { clientId, planId, startDate: requestedStart, payment } = membershipSchema.parse(req.body);

  const plan = await prisma.plan.findUniqueOrThrow({ where: { id: planId } });
  if (!plan.active) {
    res.status(400).json({ error: "Este plan está desactivado" });
    return;
  }

  const lastMembership = await prisma.membership.findFirst({
    where: { clientId },
    orderBy: { endDate: "desc" },
  });

  const { startDate, endDate } = calculateMembershipDates(
    plan,
    lastMembership?.endDate ?? null,
    requestedStart ? toDateOnly(requestedStart) : undefined,
  );

  // Todo o nada: si falla algo, no se guarda ni la membresía ni el pago
  const membership = await prisma.$transaction(async (tx) => {
    // Un cobro cuenta en la caja de hoy: tiene que estar abierta
    if (payment?.status === "PAID") await assertDayOpen(new Date(), tx);

    // Si el cliente estaba de baja, al contratar un plan vuelve a estar activo
    // (y si el cliente no existe o se borró por RGPD, esto lanza el error 404)
    await tx.client.update({ where: { id: clientId, anonymizedAt: null }, data: { status: "ACTIVE" } });

    const created = await tx.membership.create({
      data: { clientId, planId, startDate, endDate, autoRenew: plan.autoRenew },
      include: { plan: true },
    });

    if (payment) {
      await tx.payment.create({
        data: {
          clientId,
          membershipId: created.id,
          amount: plan.price,
          method: payment.method,
          status: payment.status,
          concept: `Cuota ${plan.name}`,
          paidAt: payment.status === "PAID" ? new Date() : null,
        },
      });
    }

    return created;
  });

  res.status(201).json(membership);
});

// POST /api/memberships/5/payment  (registrar el pago de un plan que se asignó sin pago)
// Queda ligado al plan como cualquier otro: sigue su precio mientras esté
// pendiente y no se puede borrar.
router.post("/:id/payment", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const { method, status } = z
    .object({ method: paymentMethod, status: z.enum(["PAID", "PENDING"]) })
    .parse(req.body);

  const membership = await prisma.membership.findFirstOrThrow({
    where: { id, client: { anonymizedAt: null } },
    include: { plan: true, _count: { select: { payments: true } } },
  });
  if (membership._count.payments > 0) {
    res.status(409).json({ error: "Este plan ya tiene su pago registrado." });
    return;
  }
  if (status === "PAID") await assertDayOpen();

  const payment = await prisma.payment.create({
    data: {
      clientId: membership.clientId,
      membershipId: membership.id,
      amount: membership.plan.price,
      method,
      status,
      concept: `Cuota ${membership.plan.name}`,
      paidAt: status === "PAID" ? new Date() : null,
    },
  });

  res.status(201).json(payment);
});

// DELETE /api/memberships/5  (para corregir un error al asignar un plan)
// Se borra junto con su pago pendiente, para que no quede una deuda de un
// plan que ya no tiene. Si el pago ya está cobrado, primero hay que deshacer
// el cobro: así nunca desaparece dinero cobrado sin que nadie se dé cuenta.
// Si era el último periodo de una cuota recurrente, el anterior deja de
// renovarse; si no, la renovación automática lo volvería a crear.
router.delete("/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const membership = await prisma.membership.findUniqueOrThrow({ where: { id } });

  const paid = await prisma.payment.count({ where: { membershipId: id, status: "PAID" } });
  if (paid > 0) {
    res.status(409).json({ error: "Este plan tiene un pago cobrado. Deshaz el cobro antes de quitar el plan." });
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.payment.deleteMany({ where: { membershipId: id } });
    await tx.membership.delete({ where: { id } });

    const newLast = await tx.membership.findFirst({
      where: { clientId: membership.clientId },
      orderBy: { endDate: "desc" },
    });
    if (newLast && newLast.endDate < membership.endDate) {
      await tx.membership.update({ where: { id: newLast.id }, data: { autoRenew: false } });
    }
  });
  res.status(204).end();
});

export default router;
