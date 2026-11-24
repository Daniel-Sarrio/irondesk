import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { addDays, startOfDayInGym } from "../utils/dates";
import { createReturn, createSale, saleInclude } from "../utils/sales";
import { returnTicket, saleTicket } from "../utils/tickets";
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

// GET /api/sales/12/ticket  (ticket de la venta, para imprimir)
router.get("/:id/ticket", async (req, res) => {
  res.json(await saleTicket(idParam.parse(req.params.id)));
});

// GET /api/sales/returns/3/ticket  (ticket rectificativo de una devolución)
router.get("/returns/:id/ticket", async (req, res) => {
  res.json(await returnTicket(idParam.parse(req.params.id)));
});

// POST /api/sales  { items: [{ variantId, quantity }], method, clientId? }
router.post("/", async (req, res) => {
  const data = saleSchema.parse(req.body);
  const sale = await createSale(data, res.locals.adminId ?? null);
  res.status(201).json(sale);
});

const reason = z.string().trim().min(3, "Explica brevemente el motivo").max(200, "Como mucho 200 caracteres");

const returnSchema = z.object({
  items: z
    .array(
      z.object({
        saleItemId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int("La cantidad tiene que ser un número entero").min(1, "La cantidad mínima es 1"),
      }),
    )
    .min(1, "Elige al menos un artículo"),
  reason,
});

// POST /api/sales/12/returns  { items: [{ saleItemId, quantity }], reason }
// Devolver algunos artículos. Resta en la caja del día de hoy.
router.post("/:id/returns", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const data = returnSchema.parse(req.body);
  res.status(201).json(await createReturn(id, data, res.locals.adminId ?? null));
});

// PATCH /api/sales/12/void  { reason }
// Anular: devolver todo lo que quede. También resta en la caja de hoy.
router.patch("/:id/void", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const data = z.object({ reason }).parse(req.body ?? {});
  res.json(await createReturn(id, { all: true, reason: data.reason }, res.locals.adminId ?? null));
});

export default router;
