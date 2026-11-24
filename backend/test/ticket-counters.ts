// Las pruebas crean ventas y devoluciones de verdad (con su número de ticket)
// y las borran al terminar. El contador de tickets se quedaría avanzado y la
// siguiente venta real dejaría un hueco en la numeración, que en una serie de
// facturas no puede haber. Esto lo devuelve al último número que existe.

import { prisma } from "../src/prisma";

export async function resetTicketCounters() {
  await prisma.$executeRaw`
    UPDATE "TicketCounter" c
    SET "last" = COALESCE((
      SELECT MAX(SUBSTRING("ticketNumber" FROM 7)::INTEGER) FROM "Sale"
      WHERE "ticketNumber" LIKE 'T' || c."year" || '-%'
    ), 0)
    WHERE c."series" = 'T'`;
  await prisma.$executeRaw`
    UPDATE "TicketCounter" c
    SET "last" = COALESCE((
      SELECT MAX(SUBSTRING("ticketNumber" FROM 7)::INTEGER) FROM "SaleReturn"
      WHERE "ticketNumber" LIKE 'R' || c."year" || '-%'
    ), 0)
    WHERE c."series" = 'R'`;
}
