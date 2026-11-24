import { Prisma } from "@prisma/client";
import type { PaymentMethod } from "@prisma/client";
import { prisma } from "../prisma";
import { addDays, addMonths, GYM_TIME_ZONE, startOfDayInGym } from "./dates";
import { displayName } from "./products";

// Lo ingresado por el gimnasio: cuotas (pagos cobrados) y ventas de productos.
// Este archivo es el ÚNICO sitio donde se consultan los ingresos. El gráfico
// mensual, el "cobrado este mes" de Hoy y la caja del día usan listIncome, así
// que siempre cuadran entre sí. Los totales no se guardan en ninguna tabla.
//
// Los días y los meses se cuentan en la hora del gimnasio (Europe/Madrid), no
// en UTC: un cobro a las 00:30 del día 1 es de ese mes, aunque en UTC aún sea el anterior.

// ---------- Rangos de fechas ----------

const yearMonth = new Intl.DateTimeFormat("en-US", {
  timeZone: GYM_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
});

// Mes de una fecha en Madrid, como texto: "2026-11"
export function monthKey(date: Date): string {
  const parts = yearMonth.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return `${year}-${month}`;
}

// Día 1 de un mes a las 00:00 UTC: "2026-11" -> 2026-11-01T00:00:00Z
export function monthStartUtc(key: string): Date {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1));
}

// Los últimos `count` meses, del más antiguo al actual (incluido):
// lastMonthKeys(3) en noviembre de 2026 -> ["2026-09", "2026-10", "2026-11"]
export function lastMonthKeys(count: number, now: Date = new Date()): string[] {
  const current = monthStartUtc(monthKey(now));
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    // Date.UTC pasa de año solo si el mes es negativo o mayor que 11
    const date = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - i, 1));
    keys.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return keys;
}

// Un rango de momentos: desde `from` (incluido) hasta `to` (sin incluir)
export interface Range {
  from: Date;
  to: Date;
}

// Meses completos en Madrid: monthsRange("2026-09", "2026-11") va del
// 1 de septiembre a las 00:00 al 1 de diciembre a las 00:00 (hora de Madrid)
export function monthsRange(firstKey: string, lastKey: string = firstKey): Range {
  return {
    from: startOfDayInGym(monthStartUtc(firstKey)),
    to: startOfDayInGym(addMonths(monthStartUtc(lastKey), 1)),
  };
}

// Un día en Madrid: dayRange("2026-11-12") va de las 00:00 del 12 a las 00:00 del 13
export function dayRange(day: string): Range {
  const midnightUtc = new Date(`${day}T00:00:00Z`);
  return { from: startOfDayInGym(midnightUtc), to: startOfDayInGym(addDays(midnightUtc, 1)) };
}

// ---------- La consulta de ingresos ----------

export type IncomeSource = "FEES" | "PRODUCTS"; // cuotas | ventas de productos

export interface IncomeEntry {
  source: IncomeSource;
  kind: "FEE" | "SALE" | "RETURN"; // cuota, venta o devolución (en negativo)
  id: number; // id del pago, de la venta o de la devolución
  saleId?: number; // en una devolución, la venta de la que viene
  date: Date;
  method: PaymentMethod;
  amount: Prisma.Decimal;
  description: string; // concepto del pago o artículos vendidos
  client: { id: number; firstName: string; lastName: string; anonymizedAt: Date | null } | null;
}

const clientFields = { select: { id: true, firstName: true, lastName: true, anonymizedAt: true } } as const;

/**
 * Todo lo ingresado en un rango, del más antiguo al más reciente:
 * - cuotas: pagos cobrados (PAID), por la fecha de cobro (paidAt);
 * - productos: ventas, por la fecha de la venta (también las que luego se
 *   devolvieron), y devoluciones en negativo, por la fecha de la devolución.
 *   Así lo que se cobró un día no cambia aunque se devuelva más tarde.
 */
export async function listIncome({ from, to }: Range): Promise<IncomeEntry[]> {
  const [payments, sales, returns] = await Promise.all([
    prisma.payment.findMany({
      where: { status: "PAID", paidAt: { gte: from, lt: to } },
      include: { client: clientFields },
    }),
    prisma.sale.findMany({
      where: { createdAt: { gte: from, lt: to } },
      include: { client: clientFields, items: { orderBy: { id: "asc" } } },
    }),
    prisma.saleReturn.findMany({
      where: { createdAt: { gte: from, lt: to } },
      include: {
        items: { include: { saleItem: true }, orderBy: { id: "asc" } },
        sale: { select: { method: true, ticketNumber: true, client: clientFields } },
      },
    }),
  ]);

  const entries: IncomeEntry[] = [
    ...payments.map((payment) => ({
      source: "FEES" as const,
      kind: "FEE" as const,
      id: payment.id,
      date: payment.paidAt!, // un pago cobrado siempre tiene paidAt
      method: payment.method,
      amount: payment.amount,
      description: payment.concept ?? "Pago",
      client: payment.client,
    })),
    ...sales.map((sale) => ({
      source: "PRODUCTS" as const,
      kind: "SALE" as const,
      id: sale.id,
      date: sale.createdAt,
      method: sale.method,
      amount: sale.total,
      // "T2026-000012: 2 × Creatina 1 kg, 1 × Shaker"
      description: `${sale.ticketNumber}: ${sale.items
        .map((item) => `${item.quantity} × ${displayName(item.productName, item.variantName)}`)
        .join(", ")}`,
      client: sale.client,
    })),
    ...returns.map((saleReturn) => ({
      source: "PRODUCTS" as const,
      kind: "RETURN" as const,
      id: saleReturn.id,
      saleId: saleReturn.saleId,
      date: saleReturn.createdAt,
      method: saleReturn.sale.method, // se devuelve como se pagó
      amount: saleReturn.amount.negated(), // resta
      description: `Devolución ${saleReturn.ticketNumber} de la venta ${saleReturn.sale.ticketNumber}: ${saleReturn.items
        .map((item) => `${item.quantity} × ${displayName(item.saleItem.productName, item.saleItem.variantName)}`)
        .join(", ")}`,
      client: saleReturn.sale.client,
    })),
  ];

  return entries.sort((a, b) => a.date.getTime() - b.date.getTime());
}

// ---------- Sumas ----------

export interface SourceTotals {
  fees: number; // cuotas
  products: number; // ventas de productos
  total: number; // fees + products
}

export interface IncomeTotals extends SourceTotals {
  byMethod: Record<PaymentMethod, SourceTotals>;
}

const METHODS: PaymentMethod[] = ["CASH", "CARD", "TRANSFER"];

/**
 * Suma unos ingresos por método de pago y por origen. Se suma con Decimal
 * (exacto) y se pasa a número de euros solo al final, para el JSON.
 */
export function sumIncome(entries: IncomeEntry[]): IncomeTotals {
  const zero = () => ({ fees: new Prisma.Decimal(0), products: new Prisma.Decimal(0) });
  const sums = { CASH: zero(), CARD: zero(), TRANSFER: zero() };

  for (const entry of entries) {
    const bucket = sums[entry.method];
    if (entry.source === "FEES") bucket.fees = bucket.fees.add(entry.amount);
    else bucket.products = bucket.products.add(entry.amount);
  }

  const toTotals = (fees: Prisma.Decimal, products: Prisma.Decimal): SourceTotals => ({
    fees: fees.toNumber(),
    products: products.toNumber(),
    total: fees.add(products).toNumber(),
  });

  const allFees = METHODS.reduce((sum, method) => sum.add(sums[method].fees), new Prisma.Decimal(0));
  const allProducts = METHODS.reduce((sum, method) => sum.add(sums[method].products), new Prisma.Decimal(0));

  return {
    ...toTotals(allFees, allProducts),
    byMethod: {
      CASH: toTotals(sums.CASH.fees, sums.CASH.products),
      CARD: toTotals(sums.CARD.fees, sums.CARD.products),
      TRANSFER: toTotals(sums.TRANSFER.fees, sums.TRANSFER.products),
    },
  };
}

// Lo ingresado en un rango, con sus totales
export async function getIncome(range: Range) {
  const entries = await listIncome(range);
  return { entries, totals: sumIncome(entries) };
}

// ---------- Por meses (gráfico de Pagos) ----------

// Un ingreso cualquiera, con su importe y su fecha
export interface Income {
  amount: Prisma.Decimal | number;
  date: Date;
}

export interface MonthlyIncome {
  month: string; // "2026-11"
  total: number; // euros, con 2 decimales como mucho
  count: number; // nº de cobros y ventas (las devoluciones no cuentan aquí)
}

export interface MonthlyIncomeBySource extends MonthlyIncome {
  fees: number; // cuotas
  products: number; // ventas de productos
}

/**
 * Suma los ingresos de cada mes de `months`. Los meses sin ingresos salen con 0
 * y los ingresos fuera de esos meses se ignoran.
 * Se suma en céntimos (números enteros) para que no aparezcan decimales raros
 * como 0.1 + 0.2 = 0.30000000000000004.
 */
export function sumByMonth(incomes: Income[], months: string[]): MonthlyIncome[] {
  const totals = new Map(months.map((month) => [month, { cents: 0, count: 0 }]));

  for (const income of incomes) {
    const entry = totals.get(monthKey(income.date));
    if (!entry) continue; // fuera del rango
    entry.cents += Math.round(Number(income.amount) * 100);
    if (Number(income.amount) > 0) entry.count += 1; // las devoluciones restan, pero no son un cobro
  }

  return months.map((month) => {
    const { cents, count } = totals.get(month)!;
    return { month, total: cents / 100, count };
  });
}

// Como sumByMonth, pero separando cuotas y productos. total = fees + products.
export function sumByMonthAndSource(entries: IncomeEntry[], months: string[]): MonthlyIncomeBySource[] {
  const fees = sumByMonth(entries.filter((entry) => entry.source === "FEES"), months);
  const products = sumByMonth(entries.filter((entry) => entry.source === "PRODUCTS"), months);

  return months.map((month, i) => ({
    month,
    total: Math.round((fees[i].total + products[i].total) * 100) / 100,
    count: fees[i].count + products[i].count,
    fees: fees[i].total,
    products: products[i].total,
  }));
}
