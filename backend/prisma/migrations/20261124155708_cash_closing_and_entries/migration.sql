-- CreateEnum
CREATE TYPE "CashEntryType" AS ENUM ('IN', 'OUT');

-- AlterTable
ALTER TABLE "CashClosing" ADD COLUMN     "cashIn" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "cashOut" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "leftCash" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "openingCash" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "CashEntry" (
    "id" SERIAL NOT NULL,
    "type" "CashEntryType" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "adminId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CashEntry_createdAt_idx" ON "CashEntry"("createdAt");

-- AddForeignKey
ALTER TABLE "CashEntry" ADD CONSTRAINT "CashEntry_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE SET NULL ON UPDATE CASCADE;
