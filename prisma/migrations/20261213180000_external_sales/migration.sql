CREATE TABLE "ExternalSale" (
  "id" TEXT PRIMARY KEY,
  "ownerId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "operation" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "customer" TEXT,
  "channel" TEXT NOT NULL,
  "method" TEXT NOT NULL,
  "soldOn" DATE NOT NULL,
  "freight" BIGINT NOT NULL CHECK ("freight" >= 0),
  "discount" BIGINT NOT NULL CHECK ("discount" >= 0),
  "total" BIGINT NOT NULL CHECK ("total" > 0),
  "received" BIGINT NOT NULL CHECK ("received" BETWEEN 0 AND "total"),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "voidedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "ExternalSale_ownerId_operation_key" ON "ExternalSale"("ownerId","operation");
CREATE INDEX "ExternalSale_ownerId_createdAt_id_idx" ON "ExternalSale"("ownerId","createdAt","id");

-- Snapshot survives product deletion.
CREATE TABLE "ExternalSaleLine" (
  "saleId" TEXT NOT NULL REFERENCES "ExternalSale"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "productId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "quantity" DECIMAL(12,3) NOT NULL CHECK ("quantity" > 0),
  "priceCOP" INTEGER NOT NULL CHECK ("priceCOP" > 0),
  PRIMARY KEY ("saleId","productId")
);
