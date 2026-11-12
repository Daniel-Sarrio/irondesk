import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { addDays, startOfDayInGym } from "../utils/dates";
import { createSale, saleInclude, voidSale } from "../utils/sales";
import { idParam, paymentMethod } from "../utils/validation";

const router = Router();

const saleSchema = z.object({
  items: z
    .array(
      z.object({
        variantId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int("La cantidad tiene que ser un número entero").min(1, "La cantidad mínima es 1").max(1000),
      }),
    )
    .min(1, "Añade al menos un artículo")
    .max(50),
  method: paymentMethod,
  clientId: z.coerce.number().int().positive().nullish(),
});

const listQuery = z
  .object({
    from: z.coerce.date().optional(), // días de calendario, ambos incluidos
    to: z.coerce.date().optional(),
    clientId: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: "La fecha de inicio no puede ser posterior a la de fin",
    path: ["from"],
  });

// GET /api/sales?from=2026-11-01&to=2026-11-30&clientId=4&limit=50
// Las más recientes primero. Incluye las anuladas (el historial las muestra tachadas).
router.get("/", async (req, res) => {
  const { from, to, clientId, limit } = listQuery.parse(req.query);

  const where: Prisma.SaleWhereInput = {};
  if (clientId) where.clientId = clientId;
  if (from || to) {
    // Igual que en Pagos: los días empiezan a las 00:00 en la hora del gimnasio
    where.createdAt = {
      ...(from && { gte: startOfDayInGym(from) }),
      ...(to && { lt: startOfDayInGym(addDays(to, 1)) }),
    };
  }

  const sales = await prisma.sale.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    include: saleInclude,
  });
  res.json(sales);
});

// POST /api/sales  { items: [{ variantId, quantity }], method, clientId? }
router.post("/", async (req, res) => {
  const data = saleSchema.parse(req.body);
  const sale = await createSale(data, res.locals.adminId ?? null);
  res.status(201).json(sale);
});

// PATCH /api/sales/12/void  (anular: devuelve el stock y deja de contar en los totales)
router.patch("/:id/void", async (req, res) => {
  const id = idParam.parse(req.params.id);
  res.json(await voidSale(id));
});

export default router;
