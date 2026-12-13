CREATE TABLE "CashEntry" (
  "id" TEXT PRIMARY KEY,
  "ownerId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "operation" TEXT NOT NULL,
  "income" BOOLEAN NOT NULL,
  "amount" BIGINT NOT NULL CHECK ("amount" > 0),
  "category" TEXT NOT NULL,
  "crop" TEXT,
  "day" DATE NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "voidedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "CashEntry_ownerId_operation_key" ON "CashEntry"("ownerId","operation");
CREATE INDEX "CashEntry_ownerId_day_idx" ON "CashEntry"("ownerId","day");
CREATE INDEX "ExternalSale_ownerId_soldOn_idx" ON "ExternalSale"("ownerId","soldOn");
