import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { startOfToday } from "../utils/dates";
import { idParam, optionalText, price } from "../utils/validation";

const router = Router();

const planSchema = z
  .object({
    name: z.string().trim().min(1, "El nombre es obligatorio"),
    description: optionalText,
    price,
    // 1 mes, 3 meses, 12 meses... o días para bonos (ver periodEnd en utils/memberships.ts)
    duration: z.coerce.number().int("Tiene que ser un número entero").min(1, "Mínimo 1"),
    durationUnit: z.enum(["DAYS", "MONTHS"]),
    active: z.boolean().optional(),
    autoRenew: z.boolean().optional(), // cuota recurrente (ver src/utils/renewals.ts)
  })
  .refine((plan) => plan.duration <= (plan.durationUnit === "MONTHS" ? 120 : 3650), {
    message: "Como mucho 120 meses o 3650 días",
    path: ["duration"],
  });

// GET /api/plans  (todos, también los desactivados)
router.get("/", async (_req, res) => {
  const plans = await prisma.plan.findMany({
    orderBy: [{ durationUnit: "asc" }, { duration: "asc" }, { price: "asc" }],
    include: { _count: { select: { memberships: true } } },
  });
  res.json(plans);
});

router.post("/", async (req, res) => {
  const data = planSchema.parse(req.body);
  const plan = await prisma.plan.create({ data });
  res.status(201).json(plan);
});

// Si cambia el precio, lo que deben los clientes de este plan cambia con él:
// los pagos PENDIENTES de sus membresías pasan al precio nuevo. Los pagos ya
// cobrados no se tocan, porque reflejan lo que se cobró de verdad.
// Si se activa la renovación automática, los periodos vigentes de este plan
// pasan a renovarse también (los ya caducados no, para no cobrar el pasado).
router.put("/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const data = planSchema.parse(req.body);

  // Todo o nada: el plan y sus pagos pendientes se actualizan juntos
  const plan = await prisma.$transaction(async (tx) => {
    const before = await tx.plan.findUniqueOrThrow({ where: { id } });
    const updated = await tx.plan.update({ where: { id }, data });

    if (updated.autoRenew && !before.autoRenew) {
      await tx.membership.updateMany({
        where: { planId: id, endDate: { gte: startOfToday() } },
        data: { autoRenew: true },
      });
    }

    await tx.payment.updateMany({
      where: { status: "PENDING", membership: { planId: id } },
      data: { amount: updated.price },
    });
    return updated;
  });

  res.json(plan);
});

// Un plan con membresías no se puede borrar (se perdería el historial):
// en ese caso se desactiva con PUT { active: false }.
router.delete("/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);

  const memberships = await prisma.membership.count({ where: { planId: id } });
  if (memberships > 0) {
    res.status(409).json({ error: "Este plan tiene membresías. Desactívalo en lugar de borrarlo." });
    return;
  }

  await prisma.plan.delete({ where: { id } });
  res.status(204).end();
});

export default router;
