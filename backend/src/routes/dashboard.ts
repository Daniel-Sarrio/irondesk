import { Router } from "express";
import { prisma } from "../prisma";
import { addDays, startOfMonth, startOfToday } from "../utils/dates";
import { EXPIRING_DAYS } from "../utils/memberships";
import { MAX_UNPAID } from "../utils/renewals";
import { getIncome, monthKey, monthsRange } from "../utils/income";
import { displayName, stockState } from "../utils/products";

const router = Router();

const LOW_STOCK_LIMIT = 8;

// GET /api/dashboard  (resumen para la pantalla de inicio)
router.get("/", async (_req, res) => {
  const today = startOfToday();
  const limit = addDays(today, EXPIRING_DAYS);
  const monthStart = startOfMonth(today);

  // Caducan en los próximos días: dentro del plazo, sin otro periodo posterior...
  const endsSoon = { endDate: { gte: today, lte: limit } };
  // ...y que no se van a renovar solos (plan normal, renovación quitada o plan desactivado)
  const wontRenew = [{ autoRenew: false }, { plan: { autoRenew: false } }, { plan: { active: false } }];

  const [active, expired, newThisMonth, expiringClients, income, pending, unpaidGroups, lowStock] = await Promise.all([
    // Con membresía vigente (también los que se dan de baja pero aún tienen acceso)
    prisma.client.count({
      where: { anonymizedAt: null, memberships: { some: { endDate: { gte: today } } } },
    }),
    // Han tenido membresía pero ya no tienen ninguna vigente
    prisma.client.count({
      where: {
        status: "ACTIVE",
        AND: [
          { memberships: { some: {} } },
          { memberships: { none: { endDate: { gte: today } } } },
        ],
      },
    }),
    prisma.client.count({ where: { joinedAt: { gte: monthStart } } }),
    prisma.client.findMany({
      where: {
        anonymizedAt: null,
        memberships: { none: { endDate: { gt: limit } } },
        OR: [
          // Clientes activos con un plan que no se renueva solo
          { status: "ACTIVE", memberships: { some: { ...endsSoon, OR: wontRenew } } },
          // Clientes que se han dado de baja: su plan termina y no seguirá
          { status: "INACTIVE", memberships: { some: endsSoon } },
        ],
      },
      include: { memberships: { orderBy: { endDate: "desc" }, take: 1, include: { plan: true } } },
    }),
    // Cuotas y ventas del mes en curso (en Madrid), con la misma función que el gráfico de Pagos
    getIncome(monthsRange(monthKey(new Date()))),
    prisma.payment.aggregate({
      where: { status: "PENDING" },
      _sum: { amount: true },
      _count: true,
    }),
    // Impagos: clientes con MAX_UNPAID cuotas de plan sin pagar o más.
    // A partir de ahí la renovación automática se detiene.
    prisma.payment.groupBy({
      by: ["clientId"],
      where: { status: "PENDING", membershipId: { not: null } },
      _count: { _all: true },
      _sum: { amount: true },
      having: { clientId: { _count: { gte: MAX_UNPAID } } },
    }),
    // Variaciones a la venta con poco stock o agotadas (stock <= mínimo), las que menos tienen primero
    prisma.productVariant.findMany({
      where: {
        active: true,
        product: { active: true },
        stock: { lte: prisma.productVariant.fields.minStock },
      },
      orderBy: [{ stock: "asc" }, { id: "asc" }],
      take: LOW_STOCK_LIMIT,
      include: { product: { select: { name: true } } },
    }),
  ]);

  const expiringSoon = expiringClients
    .map((client) => ({
      id: client.id,
      memberNumber: client.memberNumber,
      firstName: client.firstName,
      lastName: client.lastName,
      phone: client.phone,
      leaving: client.status === "INACTIVE",
      planName: client.memberships[0].plan.name,
      endDate: client.memberships[0].endDate,
    }))
    .sort((a, b) => a.endDate.getTime() - b.endDate.getTime());

  const unpaidClients = await prisma.client.findMany({
    where: { id: { in: unpaidGroups.map((group) => group.clientId) } },
    select: { id: true, memberNumber: true, firstName: true, lastName: true, phone: true },
  });
  const unpaid = unpaidClients
    .map((client) => {
      const group = unpaidGroups.find((g) => g.clientId === client.id)!;
      return { ...client, count: group._count._all, amount: Number(group._sum.amount ?? 0) };
    })
    .sort((a, b) => b.amount - a.amount);

  res.json({
    clients: { active, expired, newThisMonth },
    payments: {
      incomeThisMonth: income.totals.total, // cuotas + productos
      pendingCount: pending._count,
      pendingAmount: Number(pending._sum.amount ?? 0),
    },
    expiringDays: EXPIRING_DAYS,
    expiringSoon,
    maxUnpaid: MAX_UNPAID,
    unpaid,
    lowStock: lowStock.map((variant) => ({
      id: variant.id,
      productId: variant.productId,
      displayName: displayName(variant.product.name, variant.name),
      stock: variant.stock,
      minStock: variant.minStock,
      state: stockState(variant.stock, variant.minStock),
    })),
  });
});

export default router;
