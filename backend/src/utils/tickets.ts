import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { gymDayKey } from "./dates";
import { displayName } from "./products";

// Tickets (facturas simplificadas) de las ventas y tickets rectificativos de
// las devoluciones.

export type TicketSeries = "T" | "R"; // T: venta · R: devolución (rectificativo)

/**
 * Siguiente número de ticket de una serie en el año actual (hora de Madrid):
 * "T2026-000124". Se llama dentro de la transacción de la venta o de la
 * devolución: si algo falla y se deshace, el contador también vuelve atrás,
 * así que la numeración nunca tiene huecos.
 * INSERT ... ON CONFLICT suma 1 en una sola operación y bloquea la fila: si
 * llegan dos ventas a la vez, la segunda espera y recibe el número siguiente.
 */
export async function nextTicketNumber(tx: Prisma.TransactionClient, series: TicketSeries, moment = new Date()) {
  const year = Number(gymDayKey(moment).slice(0, 4));
  const [{ last }] = await tx.$queryRaw<{ last: number }[]>`
    INSERT INTO "TicketCounter" ("series", "year", "last") VALUES (${series}, ${year}, 1)
    ON CONFLICT ("series", "year") DO UPDATE SET "last" = "TicketCounter"."last" + 1
    RETURNING "last"`;
  return `${series}${year}-${String(last).padStart(6, "0")}`;
}

export interface TaxLine {
  rate: number; // IVA en %: 21, 10, 4 o 0
  base: number; // sin IVA
  tax: number; // cuota de IVA
  total: number; // con IVA (lo que paga el cliente)
}

/**
 * Desglose del IVA por tipo, como lo pide una factura simplificada.
 * Los precios ya incluyen el IVA: base = total / (1 + tipo / 100), redondeada a
 * céntimos, y la cuota es lo que falta hasta el total. Así base + cuota da
 * siempre exactamente el total cobrado.
 */
export function taxBreakdown(lines: { amount: Prisma.Decimal; taxRate: number }[]): TaxLine[] {
  const byRate = new Map<number, Prisma.Decimal>();
  for (const line of lines) {
    byRate.set(line.taxRate, (byRate.get(line.taxRate) ?? new Prisma.Decimal(0)).add(line.amount));
  }

  return [...byRate.entries()]
    .sort(([a], [b]) => b - a) // primero el 21 %
    .map(([rate, total]) => {
      const base = total.div(1 + rate / 100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      return { rate, base: base.toNumber(), tax: total.sub(base).toNumber(), total: total.toNumber() };
    });
}

// IVA que se puede elegir para un producto
export const TAX_RATES = [21, 10, 4, 0];

// ---------- Datos del ticket ----------

const clientName = (client: { firstName: string; lastName: string; anonymizedAt: Date | null } | null) =>
  client && !client.anonymizedAt ? `${client.firstName} ${client.lastName}` : null;

async function gymData() {
  const gym = await prisma.gymSettings.findUnique({ where: { id: 1 } });
  return {
    name: gym?.name ?? "Mi gimnasio",
    legalName: gym?.legalName ?? null,
    taxId: gym?.taxId ?? null,
    address: gym?.address ?? null,
    phone: gym?.phone ?? null,
  };
}

// Ticket de una venta (factura simplificada). Precios con IVA incluido.
export async function saleTicket(saleId: number) {
  const sale = await prisma.sale.findUniqueOrThrow({
    where: { id: saleId },
    include: {
      items: { orderBy: { id: "asc" } },
      client: { select: { firstName: true, lastName: true, anonymizedAt: true } },
      returns: { select: { id: true, ticketNumber: true }, orderBy: { id: "asc" } },
    },
  });
  const lines = sale.items.map((item) => ({
    name: displayName(item.productName, item.variantName),
    quantity: item.quantity,
    unitPrice: item.unitPrice.toNumber(),
    taxRate: item.taxRate,
    amount: item.unitPrice.mul(item.quantity),
  }));

  return {
    kind: "SALE" as const,
    saleId: sale.id,
    number: sale.ticketNumber,
    date: sale.createdAt,
    gym: await gymData(),
    method: sale.method,
    client: clientName(sale.client),
    items: lines.map(({ amount, ...line }) => ({ ...line, total: amount.toNumber() })),
    total: sale.total.toNumber(),
    taxes: taxBreakdown(lines.map((line) => ({ amount: line.amount, taxRate: line.taxRate }))),
    returns: sale.returns, // si luego se devolvió algo, sus tickets rectificativos
  };
}

// Ticket rectificativo de una devolución: indica a qué ticket corrige y por qué
export async function returnTicket(returnId: number) {
  const saleReturn = await prisma.saleReturn.findUniqueOrThrow({
    where: { id: returnId },
    include: {
      items: { include: { saleItem: true }, orderBy: { id: "asc" } },
      sale: { include: { client: { select: { firstName: true, lastName: true, anonymizedAt: true } } } },
    },
  });
  const lines = saleReturn.items.map((line) => ({
    name: displayName(line.saleItem.productName, line.saleItem.variantName),
    quantity: line.quantity,
    unitPrice: line.saleItem.unitPrice.toNumber(),
    taxRate: line.saleItem.taxRate,
    amount: line.amount,
  }));

  return {
    kind: "RETURN" as const,
    saleId: saleReturn.saleId,
    number: saleReturn.ticketNumber,
    date: saleReturn.createdAt,
    gym: await gymData(),
    method: saleReturn.sale.method, // se devuelve como se pagó
    client: clientName(saleReturn.sale.client),
    rectifies: { number: saleReturn.sale.ticketNumber, date: saleReturn.sale.createdAt },
    reason: saleReturn.reason,
    items: lines.map(({ amount, ...line }) => ({ ...line, total: amount.toNumber() })),
    total: saleReturn.amount.toNumber(), // importe devuelto (en positivo)
    taxes: taxBreakdown(lines.map((line) => ({ amount: line.amount, taxRate: line.taxRate }))),
  };
}
