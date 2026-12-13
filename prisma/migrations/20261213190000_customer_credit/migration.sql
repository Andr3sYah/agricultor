CREATE TABLE "BusinessCustomer" (
  "id" TEXT PRIMARY KEY,
  "ownerId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" TEXT NOT NULL,
  "phone" TEXT,
  "archived" BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX "BusinessCustomer_ownerId_archived_name_idx" ON "BusinessCustomer"("ownerId","archived","name");
ALTER TABLE "ExternalSale" ADD COLUMN "customerId" TEXT REFERENCES "BusinessCustomer"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
CREATE INDEX "ExternalSale_customerId_idx" ON "ExternalSale"("customerId");
CREATE TABLE "SalePayment" (
  "id" TEXT PRIMARY KEY,
  "saleId" TEXT NOT NULL REFERENCES "ExternalSale"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "reference" TEXT NOT NULL,
  "amount" BIGINT NOT NULL CHECK ("amount" > 0),
  "method" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "SalePayment_saleId_reference_key" ON "SalePayment"("saleId","reference");
