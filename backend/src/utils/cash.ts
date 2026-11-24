import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { HttpError } from "../middleware/errors";
import { gymDayKey } from "./dates";
import { dayRange, getIncome } from "./income";

// Caja del día y su cierre. Los días son de calendario en la hora del
// gimnasio (Madrid) y se escriben como texto: "2026-11-24".

// En la tabla CashClosing el día se guarda como fecha sin hora (@db.Date)
export const dayToDate = (day: string) => new Date(`${day}T00:00:00Z`);

// "2026-11-24" -> "24/11/2026", para los mensajes
const spanishDay = (day: string) => day.split("-").reverse().join("/");

// Cualquier cosa que pueda hacer consultas: prisma o una transacción
type Db = Prisma.TransactionClient;

/**
 * Lanza un 409 si la caja del día de `moment` está cerrada. Se llama antes de
 * cualquier cosa que cambie el dinero de un día: cobrar, vender, devolver,
 * meter o sacar efectivo, deshacer o borrar un cobro.
 * Dentro de una transacción, pasa `tx` para que la comprobación vaya con ella.
 */
export async function assertDayOpen(moment: Date = new Date(), db: Db = prisma) {
  const day = gymDayKey(moment);
  const closing = await db.cashClosing.findUnique({ where: { date: dayToDate(day) } });
  if (!closing) return;
  if (day === gymDayKey()) {
    throw new HttpError(409, "La caja de hoy ya está cerrada. Si necesitas registrar algo más, reábrela en Caja.", "DAY_CLOSED");
  }
  throw new HttpError(409, `La caja del ${spanishDay(day)} está cerrada: lo que pasó ese día ya no se puede cambiar.`, "DAY_CLOSED");
}

// Fondo con el que empieza un día: lo que se dejó en caja al cerrar el último día anterior
async function suggestedOpening(day: string, db: Db = prisma): Promise<Prisma.Decimal> {
  const previous = await db.cashClosing.findFirst({
    where: { date: { lt: dayToDate(day) } },
    orderBy: { date: "desc" },
  });
  return previous?.leftCash ?? new Prisma.Decimal(0);
}

/**
 * Todo lo de la caja de un día: ingresos (con la función de siempre),
 * entradas y salidas de efectivo, el cierre si lo hay y el efectivo que
 * debería haber en el cajón.
 */
export async function getCashDay(day: string, db: Db = prisma) {
  const range = dayRange(day);
  const [{ entries, totals }, cashEntries, closing, opening] = await Promise.all([
    getIncome(range), // usa prisma: lo cobrado no depende de la transacción
    db.cashEntry.findMany({
      where: { createdAt: { gte: range.from, lt: range.to } },
      orderBy: { createdAt: "asc" },
      include: { admin: { select: { id: true, name: true } } },
    }),
    db.cashClosing.findUnique({
      where: { date: dayToDate(day) },
      include: { admin: { select: { id: true, name: true } } },
    }),
    suggestedOpening(day, db),
  ]);

  const sumOf = (type: "IN" | "OUT") =>
    cashEntries.filter((entry) => entry.type === type).reduce((sum, entry) => sum.add(entry.amount), new Prisma.Decimal(0));

  return {
    entries, // cobros, ventas y devoluciones
    totals,
    cashEntries,
    closing,
    cash: {
      // Si el día ya está cerrado, el fondo es el que se usó al cerrar
      openingCash: closing?.openingCash ?? opening,
      cashIncome: new Prisma.Decimal(totals.byMethod.CASH.total),
      cashIn: sumOf("IN"),
      cashOut: sumOf("OUT"),
    },
  };
}

// Efectivo que debería haber en el cajón
export function expectedCash(cash: {
  openingCash: Prisma.Decimal;
  cashIncome: Prisma.Decimal;
  cashIn: Prisma.Decimal;
  cashOut: Prisma.Decimal;
}): Prisma.Decimal {
  return cash.openingCash.add(cash.cashIncome).add(cash.cashIn).sub(cash.cashOut);
}

export interface CloseDayInput {
  openingCash: number; // fondo con el que empezó el día
  countedCash: number; // efectivo contado
  leftCash: number; // lo que se deja en caja para mañana
  notes?: string | null;
}

/**
 * Cierra la caja de un día: guarda una foto de lo esperado y de lo contado.
 * No se pueden cerrar días futuros ni cerrar dos veces el mismo día.
 */
export async function closeDay(day: string, input: CloseDayInput, adminId: number) {
  if (day > gymDayKey()) throw new HttpError(400, "No se puede cerrar la caja de un día que aún no ha llegado.");
  if (input.leftCash > input.countedCash) {
    throw new HttpError(400, "No puedes dejar en caja más de lo que has contado.");
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.cashClosing.findUnique({ where: { date: dayToDate(day) } });
    if (existing) throw new HttpError(409, `La caja del ${spanishDay(day)} ya está cerrada.`);

    const { totals, cash } = await getCashDay(day, tx);
    const openingCash = new Prisma.Decimal(input.openingCash);

    return tx.cashClosing.create({
      data: {
        date: dayToDate(day),
        openingCash,
        cashIn: cash.cashIn,
        cashOut: cash.cashOut,
        expectedCash: expectedCash({ ...cash, openingCash }),
        expectedCard: totals.byMethod.CARD.total,
        expectedTransfer: totals.byMethod.TRANSFER.total,
        countedCash: input.countedCash,
        leftCash: input.leftCash,
        notes: input.notes ?? null,
        adminId,
      },
    });
  });
}

// Reabrir: se borra el cierre y el día vuelve a admitir cambios
export async function reopenDay(day: string) {
  const { count } = await prisma.cashClosing.deleteMany({ where: { date: dayToDate(day) } });
  if (count === 0) throw new HttpError(404, `La caja del ${spanishDay(day)} no estaba cerrada.`);
}

