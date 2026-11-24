import { prisma } from "../prisma";
import { HttpError } from "../middleware/errors";

export type StockUpdate =
  | { mode: "add"; quantity: number; note?: string | null } // ha llegado mercancía: se suma
  | { mode: "set"; quantity: number; note?: string | null }; // se ha contado: este es el stock real

/**
 * Cambia el stock de una variación y deja el cambio en el historial.
 * - "add" suma lo recibido (movimiento RESTOCK).
 * - "set" fija el stock contado y guarda la diferencia (movimiento ADJUSTMENT).
 *   Aunque no haya diferencia se guarda, para que conste que se contó.
 * El stock y su movimiento se guardan juntos en una transacción.
 */
export async function updateStock(variantId: number, update: StockUpdate) {
  return prisma.$transaction(async (tx) => {
    const variant = await tx.productVariant.findUniqueOrThrow({ where: { id: variantId } });
    const note = update.note ?? null;

    if (update.mode === "add") {
      if (update.quantity < 1) throw new HttpError(400, "Indica cuántas unidades han llegado (al menos 1).");
      const updated = await tx.productVariant.update({
        where: { id: variantId },
        data: { stock: { increment: update.quantity } },
      });
      await tx.stockMovement.create({ data: { variantId, change: update.quantity, reason: "RESTOCK", note } });
      return updated;
    }

    // "set": solo si el stock sigue siendo el que hemos leído. Si justo
    // entre medias se ha vendido algo, la diferencia ya no sería correcta.
    const { count } = await tx.productVariant.updateMany({
      where: { id: variantId, stock: variant.stock },
      data: { stock: update.quantity },
    });
    if (count === 0) throw new HttpError(409, "El stock ha cambiado mientras guardabas (quizá una venta). Vuelve a intentarlo.");

    await tx.stockMovement.create({
      data: { variantId, change: update.quantity - variant.stock, reason: "ADJUSTMENT", note },
    });
    return tx.productVariant.findUniqueOrThrow({ where: { id: variantId } });
  });
}
