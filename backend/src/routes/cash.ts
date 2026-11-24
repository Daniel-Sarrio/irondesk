import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { gymDayKey } from "../utils/dates";
import { assertDayOpen, closeDay, expectedCash, getCashDay, reopenDay } from "../utils/cash";
import { amount, idParam, optionalText, price } from "../utils/validation";

const router = Router();

// Que el día exista: "2026-02-31" no vale (JavaScript lo convertiría en 3 de marzo)
function isRealDay(day: string): boolean {
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato AAAA-MM-DD")
  .refine(isRealDay, "Fecha no válida");

// GET /api/cash/day?date=2026-11-12  (por defecto, hoy en la hora del gimnasio)
// La caja de un día: lo ingresado por forma de pago (cuotas y productos),
// los movimientos, las entradas y salidas de efectivo, el efectivo que
// debería haber en el cajón y el cierre, si ya se ha cerrado.
router.get("/day", async (req, res) => {
  const { date = gymDayKey() } = z.object({ date: day.optional() }).parse(req.query);
  const { entries, totals, cashEntries, closing, cash } = await getCashDay(date);

  res.json({
    date,
    totals,
    movements: entries.map((entry) => ({
      type: entry.kind, // FEE, SALE o RETURN (en negativo)
      saleId: entry.saleId ?? null,
      id: entry.id,
      date: entry.date,
      description: entry.description,
      client: entry.client,
      method: entry.method,
      amount: entry.amount.toNumber(),
    })),
    cashEntries,
    cash: {
      openingCash: cash.openingCash.toNumber(),
      cashIncome: cash.cashIncome.toNumber(),
      cashIn: cash.cashIn.toNumber(),
      cashOut: cash.cashOut.toNumber(),
      expectedCash: expectedCash(cash).toNumber(),
    },
    closing,
  });
});

const entrySchema = z.object({
  type: z.enum(["IN", "OUT"]),
  amount,
  reason: z.string().trim().min(3, "Explica brevemente el motivo").max(200, "Como mucho 200 caracteres"),
});

// POST /api/cash/entries  { type: "IN" | "OUT", amount, reason }
// Meter o sacar efectivo de la caja hoy (no es un ingreso: no cuenta en los totales)
router.post("/entries", async (req, res) => {
  const data = entrySchema.parse(req.body);
  await assertDayOpen();
  const entry = await prisma.cashEntry.create({ data: { ...data, adminId: res.locals.adminId ?? null } });
  res.status(201).json(entry);
});

// DELETE /api/cash/entries/3  (corregir un error, solo si su día sigue abierto)
router.delete("/entries/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const entry = await prisma.cashEntry.findUniqueOrThrow({ where: { id } });
  await assertDayOpen(entry.createdAt);
  await prisma.cashEntry.delete({ where: { id } });
  res.status(204).end();
});

const closeSchema = z
  .object({
    date: day,
    openingCash: price, // euros, 0 o más
    countedCash: price,
    leftCash: price,
    notes: optionalText,
  })
  .refine((data) => data.leftCash <= data.countedCash, {
    message: "No puedes dejar en caja más de lo que has contado",
    path: ["leftCash"],
  });

// POST /api/cash/closings  { date, openingCash, countedCash, leftCash, notes? }
// Cerrar la caja de un día
router.post("/closings", async (req, res) => {
  const { date, ...data } = closeSchema.parse(req.body);
  const closing = await closeDay(date, data, res.locals.adminId);
  res.status(201).json(closing);
});

// DELETE /api/cash/closings/2026-11-24  (reabrir la caja de un día)
router.delete("/closings/:date", async (req, res) => {
  await reopenDay(day.parse(req.params.date));
  res.status(204).end();
});

export default router;
