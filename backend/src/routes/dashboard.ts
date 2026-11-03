import { Router } from "express";
import { prisma } from "../prisma";
import { addDays, startOfMonth, startOfToday } from "../utils/dates";
import { EXPIRING_DAYS } from "../utils/memberships";

const router = Router();

// GET /api/dashboard  (resumen para la pantalla de inicio)
router.get("/", async (_req, res) => {
  const today = startOfToday();
  const limit = addDays(today, EXPIRING_DAYS);
  const monthStart = startOfMonth(today);

  const [active, expired, newThisMonth, expiringClients, income, pending] = await Promise.all([
    // Con membresía vigente
    prisma.client.count({
      where: { status: "ACTIVE", memberships: { some: { endDate: { gte: today } } } },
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
    // Caducan en los próximos días y no han renovado (no tienen otra membresía posterior)
    prisma.client.findMany({
      where: {
        status: "ACTIVE",
        memberships: {
          some: { endDate: { gte: today, lte: limit } },
          none: { endDate: { gt: limit } },
        },
      },
      include: { memberships: { orderBy: { endDate: "desc" }, take: 1, include: { plan: true } } },
    }),
    prisma.payment.aggregate({
      where: { status: "PAID", paidAt: { gte: monthStart } },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({
      where: { status: "PENDING" },
      _sum: { amount: true },
      _count: true,
    }),
  ]);

  const expiringSoon = expiringClients
    .map((client) => ({
      id: client.id,
      memberNumber: client.memberNumber,
      firstName: client.firstName,
      lastName: client.lastName,
      phone: client.phone,
      planName: client.memberships[0].plan.name,
      endDate: client.memberships[0].endDate,
    }))
    .sort((a, b) => a.endDate.getTime() - b.endDate.getTime());

  res.json({
    clients: { active, expired, newThisMonth },
    payments: {
      incomeThisMonth: Number(income._sum.amount ?? 0),
      pendingCount: pending._count,
      pendingAmount: Number(pending._sum.amount ?? 0),
    },
    expiringDays: EXPIRING_DAYS,
    expiringSoon,
  });
});

export default router;
