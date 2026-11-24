-- IVA por producto (y copiado en cada línea de venta), datos fiscales del
-- gimnasio y número de ticket en ventas y devoluciones.

-- AlterTable
ALTER TABLE "GymSettings" ADD COLUMN "legalName" TEXT,
ADD COLUMN "taxId" TEXT;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "taxRate" INTEGER NOT NULL DEFAULT 21;

-- AlterTable
ALTER TABLE "SaleItem" ADD COLUMN "taxRate" INTEGER NOT NULL DEFAULT 21;

-- CreateTable
CREATE TABLE "TicketCounter" (
    "series" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "last" INTEGER NOT NULL,

    CONSTRAINT "TicketCounter_pkey" PRIMARY KEY ("series","year")
);

-- Número de ticket: primero se añade vacío, se rellena y luego se hace obligatorio
ALTER TABLE "Sale" ADD COLUMN "ticketNumber" TEXT;
ALTER TABLE "SaleReturn" ADD COLUMN "ticketNumber" TEXT;

-- Datos: las ventas y devoluciones que ya había se numeran por orden de fecha,
-- empezando en 1 cada año (el año en la hora de Madrid).
-- "createdAt" se guarda en UTC sin zona: AT TIME ZONE 'UTC' le pone la zona y
-- AT TIME ZONE 'Europe/Madrid' lo pasa a la hora del gimnasio.
UPDATE "Sale" s
SET "ticketNumber" = numbered."number"
FROM (
  SELECT "id", 'T' || "year" || '-' || LPAD((ROW_NUMBER() OVER (PARTITION BY "year" ORDER BY "createdAt", "id"))::TEXT, 6, '0') AS "number"
  FROM (
    SELECT "id", "createdAt", EXTRACT(YEAR FROM ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Madrid'))::INTEGER AS "year"
    FROM "Sale"
  ) AS by_year
) AS numbered
WHERE s."id" = numbered."id";

UPDATE "SaleReturn" r
SET "ticketNumber" = numbered."number"
FROM (
  SELECT "id", 'R' || "year" || '-' || LPAD((ROW_NUMBER() OVER (PARTITION BY "year" ORDER BY "createdAt", "id"))::TEXT, 6, '0') AS "number"
  FROM (
    SELECT "id", "createdAt", EXTRACT(YEAR FROM ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Madrid'))::INTEGER AS "year"
    FROM "SaleReturn"
  ) AS by_year
) AS numbered
WHERE r."id" = numbered."id";

-- Los contadores siguen desde el último número usado de cada año
INSERT INTO "TicketCounter" ("series", "year", "last")
SELECT 'T', EXTRACT(YEAR FROM ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Madrid'))::INTEGER AS "year", COUNT(*)
FROM "Sale" GROUP BY 2;

INSERT INTO "TicketCounter" ("series", "year", "last")
SELECT 'R', EXTRACT(YEAR FROM ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Madrid'))::INTEGER AS "year", COUNT(*)
FROM "SaleReturn" GROUP BY 2;

ALTER TABLE "Sale" ALTER COLUMN "ticketNumber" SET NOT NULL;
ALTER TABLE "SaleReturn" ALTER COLUMN "ticketNumber" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Sale_ticketNumber_key" ON "Sale"("ticketNumber");

-- CreateIndex
CREATE UNIQUE INDEX "SaleReturn_ticketNumber_key" ON "SaleReturn"("ticketNumber");
