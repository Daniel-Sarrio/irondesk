-- AlterTable
ALTER TABLE "Membership" ADD COLUMN     "autoRenew" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Plan" ADD COLUMN     "autoRenew" BOOLEAN NOT NULL DEFAULT false;
