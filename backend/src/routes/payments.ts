import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { addDays, startOfDayInGym } from "../utils/dates";
import { lastMonthKeys, listIncome, monthsRange, sumByMonthAndSource } from "../utils/income";
import { assertDayOpen } from "../utils/cash";
import { clientMatches, searchWords } from "../utils/search";
import { amount, idParam, optionalText, paymentMethod } from "../utils/validation";

const router = Router();

const paymentSchema = z.object({
  clientId: z.coerce.number().int().positive(),
  amount,
  method: paymentMethod,
  status: z.enum(["PAID", "PENDING"]).default("PAID"),
  concept: optionalText,
});

const PAGE_SIZE = 25;

const listQuery = z
  .object({
    status: z.enum(["PAID", "PENDING"]).optional(),
    clientId: z.coerce.number().int().positive().optional(),
    q: z.string().trim().max(100).optional(), // nombre, teléfono, DNI o nº de socio del cliente
    from: z.coerce.date().optional(), // días de calendario, ambos incluidos
    to: z.coerce.date().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(PAGE_SIZE),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: "La fecha de inicio no puede ser posterior a la de fin",
    path: ["from"],
  });

// GET /api/payments?status=PENDING&q=garcia&from=2026-11-01&to=2026-11-30&page=2
// Devuelve una página de pagos, el total de resultados y lo que suman
// todos ellos (no solo los de la página).
router.get("/", async (req, res) => {
  const { status, clientId, q, from, to, page, pageSize } = listQuery.parse(req.query);

  const filters: Prisma.PaymentWhereInput[] = [];
  if (status) filters.push({ status });
  if (clientId) filters.push({ clientId });
  if (q) filters.push({ clientId: { in: await findClientIds(q) } });
  if (from || to) {
    // Por la fecha que se ve en la lista: la del cobro o, si está pendiente,
    // la de registro. Los días empiezan a las 00:00 en la hora del gimnasio
    // y "to" es inclusive: llegamos hasta el final de ese día.
    const range = {
      ...(from && { gte: startOfDayInGym(from) }),
      ...(to && { lt: startOfDayInGym(addDays(to, 1)) }),
    };
    filters.push({ OR: [{ paidAt: range }, { paidAt: null, createdAt: range }] });
  }
  const where: Prisma.PaymentWhereInput = { AND: filters };

  const [items, total, sums] = await Promise.all([
    prisma.payment.findMany({
      where,
      // Por la fecha que se ve en la lista: primero los pendientes (paidAt vacío),
      // del más reciente al más antiguo, y después los cobrados por fecha de cobro.
      // id como desempate: así el orden es siempre el mismo y ningún pago
      // se repite ni se salta al cambiar de página.
      orderBy: [{ paidAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        client: { select: { id: true, firstName: true, lastName: true, memberNumber: true, anonymizedAt: true } },
      },
    }),
    prisma.payment.count({ where }),
    prisma.payment.groupBy({ by: ["status"], where, _sum: { amount: true } }),
  ]);

  const sumOf = (wanted: "PAID" | "PENDING") =>
    Number(sums.find((row) => row.status === wanted)?._sum.amount ?? 0);

  res.json({ items, total, page, pageSize, totals: { paid: sumOf("PAID"), pending: sumOf("PENDING") } });
});

// Ids de los clientes que coinciden con la búsqueda, con las mismas reglas que
// la lista de clientes (sin tildes ni mayúsculas). Los clientes borrados (RGPD)
// ya no tienen nombre, así que no se pueden encontrar.
async function findClientIds(q: string): Promise<number[]> {
  const clients = await prisma.client.findMany({
    where: { anonymizedAt: null },
    select: { id: true, firstName: true, lastName: true, email: true, phone: true, dni: true, memberNumber: true },
  });
  const words = searchWords(q);
  return clients.filter((client) => clientMatches(client, words)).map((client) => client.id);
}

const monthlyQuery = z.object({
  months: z.coerce.number().int().min(1).max(24).default(12),
});

// GET /api/payments/monthly?months=12  (lo ingresado cada mes, para el gráfico)
// Devuelve todos los meses del rango, también los de 0 €, del más antiguo al actual.
// Cada mes: { month, total, count, fees, products }. total = cuotas + productos;
// count = nº de cobros y ventas.
router.get("/monthly", async (req, res) => {
  const { months } = monthlyQuery.parse(req.query);
  const keys = lastMonthKeys(months);

  const entries = await listIncome(monthsRange(keys[0], keys[keys.length - 1]));
  res.json(sumByMonthAndSource(entries, keys));
});

// POST /api/payments  (cobro suelto, no ligado a un plan)
router.post("/", async (req, res) => {
  const data = paymentSchema.parse(req.body);

  const client = await prisma.client.findFirst({ where: { id: data.clientId, anonymizedAt: null } });
  if (!client) {
    res.status(400).json({ error: "El cliente o el registro relacionado ya no existe. Recarga la página." });
    return;
  }
  if (data.status === "PAID") await assertDayOpen(); // un cobro cuenta en la caja de hoy

  const payment = await prisma.payment.create({
    data: { ...data, paidAt: data.status === "PAID" ? new Date() : null },
  });

  res.status(201).json(payment);
});

// PATCH /api/payments/8/pay  (marcar como pagado un pago pendiente)
router.patch("/:id/pay", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const { method } = z.object({ method: paymentMethod.optional() }).parse(req.body ?? {});
  await prisma.payment.findUniqueOrThrow({ where: { id } }); // 404 si no existe
  await assertDayOpen(); // se cobra hoy: la caja de hoy tiene que estar abierta

  // Solo si sigue pendiente. Con el estado dentro del "where", la comprobación
  // y el cambio son una sola operación: aunque lleguen dos clics a la vez,
  // solo uno cobra y el otro recibe el aviso.
  const { count } = await prisma.payment.updateMany({
    where: { id, status: "PENDING" },
    data: { status: "PAID", paidAt: new Date(), ...(method && { method }) },
  });
  if (count === 0) {
    res.status(409).json({ error: "Este pago ya estaba cobrado." });
    return;
  }

  res.json(await prisma.payment.findUniqueOrThrow({ where: { id } }));
});

// PATCH /api/payments/8/unpay  (deshacer un cobro marcado por error: vuelve a pendiente)
router.patch("/:id/unpay", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const existing = await prisma.payment.findUniqueOrThrow({
    where: { id },
    include: { membership: { include: { plan: true } }, client: true },
  });
  // Sus pagos cobrados ya son solo un registro contable anónimo
  if (existing.client.anonymizedAt) {
    res.status(409).json({ error: "Los datos de este cliente se han borrado: su cobro ya no se puede deshacer." });
    return;
  }
  // Deshacer el cobro lo quitaría de la caja del día en que se cobró
  if (existing.paidAt) await assertDayOpen(existing.paidAt);

  // Un pago pendiente de un plan siempre vale el precio actual del plan
  // (ver PUT /api/plans/:id), así que al volver a pendiente se actualiza también.
  // Igual que al cobrar: solo si sigue cobrado.
  const { count } = await prisma.payment.updateMany({
    where: { id, status: "PAID" },
    data: {
      status: "PENDING",
      paidAt: null,
      ...(existing.membership && { amount: existing.membership.plan.price }),
    },
  });
  if (count === 0) {
    res.status(409).json({ error: "Este pago ya estaba pendiente." });
    return;
  }

  res.json(await prisma.payment.findUniqueOrThrow({ where: { id } }));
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
  // Un pago cobrado de un día cerrado no se puede borrar: cambiaría esa caja
  if (payment.paidAt) await assertDayOpen(payment.paidAt);

  await prisma.payment.delete({ where: { id } });
  res.status(204).end();
});

export default router;
