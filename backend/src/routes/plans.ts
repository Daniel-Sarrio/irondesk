import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { idParam, optionalText } from "../utils/validation";

const router = Router();

const planSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio"),
  description: optionalText,
  price: z.coerce.number().min(0, "El precio no puede ser negativo"),
  durationDays: z.coerce.number().int().min(1, "Mínimo 1 día").max(3650, "Máximo 3650 días"),
  active: z.boolean().optional(),
});

// GET /api/plans  (todos, también los desactivados)
router.get("/", async (_req, res) => {
  const plans = await prisma.plan.findMany({
    orderBy: [{ durationDays: "asc" }, { price: "asc" }],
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
router.put("/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const data = planSchema.parse(req.body);

  // Todo o nada: el plan y sus pagos pendientes se actualizan juntos
  const plan = await prisma.$transaction(async (tx) => {
    const updated = await tx.plan.update({ where: { id }, data });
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
