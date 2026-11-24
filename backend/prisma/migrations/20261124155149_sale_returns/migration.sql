-- AlterEnum
ALTER TYPE "StockReason" ADD VALUE 'RETURN';

-- AlterTable
ALTER TABLE "StockMovement" ADD COLUMN     "returnId" INTEGER;

-- CreateTable
CREATE TABLE "SaleReturn" (
    "id" SERIAL NOT NULL,
    "saleId" INTEGER NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "adminId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SaleReturn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaleReturnItem" (
    "id" SERIAL NOT NULL,
    "returnId" INTEGER NOT NULL,
    "saleItemId" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "SaleReturnItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SaleReturn_createdAt_idx" ON "SaleReturn"("createdAt");

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "SaleReturn"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleReturn" ADD CONSTRAINT "SaleReturn_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleReturn" ADD CONSTRAINT "SaleReturn_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleReturnItem" ADD CONSTRAINT "SaleReturnItem_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "SaleReturn"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleReturnItem" ADD CONSTRAINT "SaleReturnItem_saleItemId_fkey" FOREIGN KEY ("saleItemId") REFERENCES "SaleItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Datos: antes, una venta anulada no contaba en ningún total. Ahora la venta
-- cuenta el día en que se hizo y la anulación se guarda como una devolución
-- de todo, que resta el día en que se anuló. Si se anuló el mismo día (lo
-- normal), los totales del día y del mes no cambian.
INSERT INTO "SaleReturn" ("saleId", "amount", "reason", "createdAt")
SELECT s."id", s."total", 'Anulada (antes de existir las devoluciones)', COALESCE(s."voidedAt", s."createdAt")
FROM "Sale" s
WHERE s."status" = 'VOIDED';

INSERT INTO "SaleReturnItem" ("returnId", "saleItemId", "quantity", "amount")
SELECT r."id", si."id", si."quantity", si."quantity" * si."unitPrice"
FROM "SaleReturn" r
JOIN "SaleItem" si ON si."saleId" = r."saleId";
