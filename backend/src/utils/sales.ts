import { Prisma } from "@prisma/client";
import type { PaymentMethod } from "@prisma/client";
import { prisma } from "../prisma";
import { HttpError } from "../middleware/errors";
import { assertDayOpen } from "./cash";
import { displayName } from "./products";
import { nextTicketNumber } from "./tickets";

export interface NewSale {
  items: { variantId: number; quantity: number }[];
  method: PaymentMethod;
  clientId?: number | null;
}

// Lo que se devuelve de una venta: sus líneas, el cliente, quién la registró
// y sus devoluciones (con qué se devolvió de cada línea, cuándo, por qué y quién)
export const saleInclude = {
  items: { orderBy: { id: "asc" } },
  client: { select: { id: true, firstName: true, lastName: true, memberNumber: true, anonymizedAt: true } },
  admin: { select: { id: true, name: true } },
  returns: {
    orderBy: { id: "asc" },
    include: { items: true, admin: { select: { id: true, name: true } } },
  },
} as const;

/**
 * Registra una venta en recepción. Todo va dentro de una transacción: si algo
 * falla (por ejemplo, no queda stock de un artículo), no se guarda nada.
 * - El precio sale siempre de la base de datos, nunca de lo que envía el navegador.
 * - Las líneas repetidas de la misma variación se juntan en una.
 * - El stock se baja con un updateMany condicionado (solo si stock >= cantidad).
 *   La base de datos bloquea la fila mientras la cambia, así que si llegan dos
 *   ventas a la vez de la última unidad, la segunda ya ve el stock a 0, no
 *   actualiza nada y se cancela con un 409. El stock nunca queda negativo.
 */
export async function createSale(input: NewSale, adminId: number | null) {
  // { 7: 2, 9: 1 }: variación -> unidades, juntando las líneas repetidas
  const quantities = new Map<number, number>();
  for (const item of input.items) {
    quantities.set(item.variantId, (quantities.get(item.variantId) ?? 0) + item.quantity);
  }

  return prisma.$transaction(async (tx) => {
    await assertDayOpen(new Date(), tx); // con la caja de hoy cerrada no se vende
    const variants = await tx.productVariant.findMany({
      where: { id: { in: [...quantities.keys()] } },
      include: { product: true },
    });

    if (input.clientId) {
      const client = await tx.client.findFirst({ where: { id: input.clientId, anonymizedAt: null } });
      if (!client) throw new HttpError(400, "El cliente ya no existe. Recarga la página.");
    }

    let total = new Prisma.Decimal(0);
    const lines = [];

    for (const [variantId, quantity] of quantities) {
      const variant = variants.find((v) => v.id === variantId);
      if (!variant) throw new HttpError(400, "Uno de los artículos ya no existe. Recarga la página.");
      const name = displayName(variant.product.name, variant.name);
      if (!variant.active || !variant.product.active) {
        throw new HttpError(409, `${name} está desactivado y no se puede vender.`);
      }

      const { count } = await tx.productVariant.updateMany({
        where: { id: variantId, stock: { gte: quantity } },
        data: { stock: { decrement: quantity } },
      });
      if (count === 0) {
        const { stock } = await tx.productVariant.findUniqueOrThrow({ where: { id: variantId } });
        const left = stock === 0 ? `No queda stock de ${name}.` : stock === 1 ? `Solo queda 1 de ${name}.` : `Solo quedan ${stock} de ${name}.`;
        throw new HttpError(409, left);
      }

      total = total.add(variant.price.mul(quantity)); // Decimal: sin errores de redondeo
      lines.push({
        variantId,
        quantity,
        unitPrice: variant.price,
        taxRate: variant.product.taxRate, // copia del IVA, como el nombre y el precio
        // Copias: si mañana se renombra el producto, esta venta no cambia
        productName: variant.product.name,
        variantName: variant.name,
      });
    }

    const sale = await tx.sale.create({
      data: {
        clientId: input.clientId ?? null,
        method: input.method,
        ticketNumber: await nextTicketNumber(tx, "T"),
        total,
        adminId,
        items: { create: lines },
      },
      include: saleInclude,
    });

    await tx.stockMovement.createMany({
      data: lines.map((line) => ({ variantId: line.variantId, change: -line.quantity, reason: "SALE", saleId: sale.id })),
    });

    return sale;
  });
}

export interface NewReturn {
  // Qué se devuelve: unas líneas con su cantidad, o todo lo que quede (anular)
  items?: { saleItemId: number; quantity: number }[];
  all?: boolean;
  reason: string;
}

/**
 * Devuelve artículos de una venta (todos o algunos).
 * - El dinero se devuelve con la misma forma de pago de la venta y resta en
 *   la caja del día de la devolución, no en la del día de la venta: así los
 *   días pasados (y su cierre de caja) no cambian.
 * - Las unidades vuelven al stock con un movimiento RETURN.
 * - No se puede devolver más de lo que se vendió menos lo ya devuelto.
 * - Si ya no queda nada por devolver, la venta pasa a VOIDED (anulada).
 */
export async function createReturn(saleId: number, input: NewReturn, adminId: number | null) {
  return prisma.$transaction(async (tx) => {
    await assertDayOpen(new Date(), tx); // con la caja de hoy cerrada no se devuelve nada
    // Bloquea la venta hasta que termine la transacción: si llegan dos
    // devoluciones a la vez, la segunda espera y ya ve lo que devolvió la primera.
    await tx.$executeRaw`SELECT "id" FROM "Sale" WHERE "id" = ${saleId} FOR UPDATE`;

    const sale = await tx.sale.findUniqueOrThrow({
      where: { id: saleId },
      include: { items: { include: { returns: true } } },
    });

    // Unidades que aún se pueden devolver de cada línea
    const remaining = new Map(
      sale.items.map((item) => [item.id, item.quantity - item.returns.reduce((sum, r) => sum + r.quantity, 0)]),
    );

    // Qué se devuelve: { 12: 2 } (línea -> unidades), juntando líneas repetidas
    const wanted = new Map<number, number>();
    if (input.all) {
      for (const [itemId, left] of remaining) if (left > 0) wanted.set(itemId, left);
    } else {
      for (const line of input.items ?? []) {
        if (!remaining.has(line.saleItemId)) throw new HttpError(400, "Ese artículo no es de esta venta. Recarga la página.");
        wanted.set(line.saleItemId, (wanted.get(line.saleItemId) ?? 0) + line.quantity);
      }
    }
    if (wanted.size === 0) throw new HttpError(409, "No queda nada por devolver en esta venta.");

    let amount = new Prisma.Decimal(0);
    const lines = [];
    for (const [itemId, quantity] of wanted) {
      const item = sale.items.find((i) => i.id === itemId)!;
      const left = remaining.get(itemId)!;
      const name = displayName(item.productName, item.variantName);
      if (quantity > left) {
        throw new HttpError(409, left === 0 ? `${name} ya está devuelto.` : `De ${name} solo se pueden devolver ${left}.`);
      }
      const lineAmount = item.unitPrice.mul(quantity); // al precio al que se vendió
      amount = amount.add(lineAmount);
      lines.push({ item, quantity, lineAmount });
    }

    const created = await tx.saleReturn.create({
      data: {
        saleId,
        amount,
        reason: input.reason,
        ticketNumber: await nextTicketNumber(tx, "R"), // ticket rectificativo
        adminId,
        items: { create: lines.map((line) => ({ saleItemId: line.item.id, quantity: line.quantity, amount: line.lineAmount })) },
      },
    });

    for (const line of lines) {
      await tx.productVariant.update({
        where: { id: line.item.variantId },
        data: { stock: { increment: line.quantity } },
      });
    }
    await tx.stockMovement.createMany({
      data: lines.map((line) => ({
        variantId: line.item.variantId,
        change: line.quantity,
        reason: "RETURN" as const,
        note: input.reason,
        saleId,
        returnId: created.id,
      })),
    });

    // ¿Se ha devuelto ya todo? Entonces la venta queda anulada
    const nothingLeft = [...remaining].every(([itemId, left]) => left - (wanted.get(itemId) ?? 0) === 0);
    if (nothingLeft) {
      await tx.sale.update({ where: { id: saleId }, data: { status: "VOIDED", voidedAt: new Date() } });
    }

    return tx.sale.findUniqueOrThrow({ where: { id: saleId }, include: saleInclude });
  });
}
