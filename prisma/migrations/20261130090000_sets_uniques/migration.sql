-- AlterTable
ALTER TABLE "Item" ADD COLUMN "setId" TEXT,
ADD COLUMN "uniqueId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Item_uniqueId_key" ON "Item"("uniqueId");
