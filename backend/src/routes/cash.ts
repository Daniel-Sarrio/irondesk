import { Router } from "express";
import { z } from "zod";
import { gymDayKey } from "../utils/dates";
import { dayRange, getIncome } from "../utils/income";

const router = Router();

// Que el día exista: "2026-02-31" no vale (JavaScript lo convertiría en 3 de marzo)
function isRealDay(day: string): boolean {
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

const dayQuery = z.object({
  // "2026-11-12"; por defecto, hoy en la hora del gimnasio
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato AAAA-MM-DD")
    .refine(isRealDay, "Fecha no válida")
    .optional(),
});

// GET /api/cash/day?date=2026-11-12
// La caja de un día: lo ingresado por método de pago, separando cuotas y
// productos, y la lista de movimientos. Es la base del futuro cierre de caja.
router.get("/day", async (req, res) => {
  const { date = gymDayKey() } = dayQuery.parse(req.query);
  const { entries, totals } = await getIncome(dayRange(date));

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
  });
});

export default router;
