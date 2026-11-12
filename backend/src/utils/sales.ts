import { Prisma } from "@prisma/client";
import type { PaymentMethod } from "@prisma/client";
import { prisma } from "../prisma";
import { HttpError } from "../middleware/errors";
import { displayName } from "./products";

export interface NewSale {
  items: { variantId: number; quantity: number }[];
  method: PaymentMethod;
  clientId?: number | null;
}

// Lo que se devuelve de una venta: sus líneas, el cliente y quién la registró
export const saleInclude = {
  items: { orderBy: { id: "asc" } },
  client: { select: { id: true, firstName: true, lastName: true, memberNumber: true, anonymizedAt: true } },
  admin: { select: { id: true, name: true } },
} as const;

/**
 * Registra una venta en recepción. Todo va dentro de una transacción: si algo
 * falla (por ejemplo, no queda stock de un artículo), no se guarda nada.
 * - El precio sale siempre de la base de datos, nunca de lo que envía el navegador.
 * - Las líneas repetidas de la misma versión se juntan en una.
 * - El stock se baja con un updateMany condicionado (solo si stock >= cantidad).
 *   La base de datos bloquea la fila mientras la cambia, así que si llegan dos
 *   ventas a la vez de la última unidad, la segunda ya ve el stock a 0, no
 *   actualiza nada y se cancela con un 409. El stock nunca queda negativo.
 */
export async function createSale(input: NewSale, adminId: number | null) {
  // { 7: 2, 9: 1 }: versión -> unidades, juntando las líneas repetidas
  const quantities = new Map<number, number>();
  for (const item of input.items) {
    quantities.set(item.variantId, (quantities.get(item.variantId) ?? 0) + item.quantity);
  }

  return prisma.$transaction(async (tx) => {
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
        // Copias: si mañana se renombra el producto, esta venta no cambia
        productName: variant.product.name,
        variantName: variant.name,
      });
    }

    const sale = await tx.sale.create({
      data: {
        clientId: input.clientId ?? null,
        method: input.method,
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

/**
 * Anula una venta: deja de contar en la caja y en los ingresos, y el stock
 * vuelve (con un movimiento VOID por línea). La venta se conserva, tachada.
 * El cambio de estado lleva la condición "status: ACTIVE" dentro del where:
 * aunque lleguen dos clics a la vez, solo uno la anula y devuelve el stock.
 */
export async function voidSale(id: number) {
  return prisma.$transaction(async (tx) => {
    const sale = await tx.sale.findUniqueOrThrow({ where: { id }, include: { items: true } });

    const { count } = await tx.sale.updateMany({
      where: { id, status: "ACTIVE" },
      data: { status: "VOIDED", voidedAt: new Date() },
    });
    if (count === 0) throw new HttpError(409, "Esta venta ya estaba anulada.");

    for (const item of sale.items) {
      await tx.productVariant.update({
        where: { id: item.variantId },
        data: { stock: { increment: item.quantity } },
      });
    }
    await tx.stockMovement.createMany({
      data: sale.items.map((item) => ({ variantId: item.variantId, change: item.quantity, reason: "VOID", saleId: id })),
    });

    return tx.sale.findUniqueOrThrow({ where: { id }, include: saleInclude });
  });
}
