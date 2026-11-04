import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { addDays } from "../utils/dates";
import { idParam, optionalText, paymentMethod } from "../utils/validation";

const router = Router();

const paymentSchema = z.object({
  clientId: z.coerce.number().int().positive(),
  amount: z.coerce.number().positive("El importe debe ser mayor que 0"),
  method: paymentMethod,
  status: z.enum(["PAID", "PENDING"]).default("PAID"),
  concept: optionalText,
});

const listQuery = z.object({
  status: z.enum(["PAID", "PENDING"]).optional(),
  clientId: z.coerce.number().int().positive().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

// GET /api/payments?status=PENDING&from=2026-11-01&to=2026-11-30
router.get("/", async (req, res) => {
  const { status, clientId, from, to } = listQuery.parse(req.query);

  const where: Prisma.PaymentWhereInput = {};
  if (status) where.status = status;
  if (clientId) where.clientId = clientId;
  if (from || to) {
    // "to" es inclusive: llegamos hasta el final de ese día
    where.createdAt = { ...(from && { gte: from }), ...(to && { lt: addDays(to, 1) }) };
  }

  const payments = await prisma.payment.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { client: { select: { id: true, firstName: true, lastName: true, memberNumber: true } } },
  });

  res.json(payments);
});

// POST /api/payments  (cobro suelto, no ligado a un plan)
router.post("/", async (req, res) => {
  const data = paymentSchema.parse(req.body);

  const payment = await prisma.payment.create({
    data: { ...data, paidAt: data.status === "PAID" ? new Date() : null },
  });

  res.status(201).json(payment);
});

// PATCH /api/payments/8/pay  (marcar como pagado un pago pendiente)
router.patch("/:id/pay", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const { method } = z.object({ method: paymentMethod.optional() }).parse(req.body ?? {});

  const payment = await prisma.payment.update({
    where: { id },
    data: { status: "PAID", paidAt: new Date(), ...(method && { method }) },
  });

  res.json(payment);
});

// PATCH /api/payments/8/unpay  (deshacer un cobro marcado por error: vuelve a pendiente)
router.patch("/:id/unpay", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const existing = await prisma.payment.findUniqueOrThrow({
    where: { id },
    include: { membership: { include: { plan: true } } },
  });

  // Un pago pendiente de un plan siempre vale el precio actual del plan
  // (ver PUT /api/plans/:id), así que al volver a pendiente se actualiza también
  const payment = await prisma.payment.update({
    where: { id },
    data: {
      status: "PENDING",
      paidAt: null,
      ...(existing.membership && { amount: existing.membership.plan.price }),
    },
  });

  res.json(payment);
});

// DELETE /api/payments/8  (para corregir un error de registro)
// Solo los cobros sueltos. El pago de un plan no se borra: si no ha pagado,
// se deja pendiente; así nunca queda un plan asignado sin su pago.
router.delete("/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const payment = await prisma.payment.findUniqueOrThrow({ where: { id } });

  if (payment.membershipId) {
    res.status(409).json({ error: "El pago de un plan no se puede borrar. Si no ha pagado, usa «Deshacer cobro»." });
    return;
  }

  await prisma.payment.delete({ where: { id } });
  res.status(204).end();
});

export default router;
