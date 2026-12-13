ALTER TABLE "FarmActivity" ADD COLUMN "expectedQuantity" DECIMAL(12,3),
  ADD COLUMN "expectedUnit" TEXT,
  ADD CONSTRAINT "FarmActivity_estimate_check" CHECK (
    ("expectedQuantity" IS NULL AND "expectedUnit" IS NULL) OR
    ("activityType" = 'HARVEST' AND "expectedQuantity" IS NOT NULL AND "expectedQuantity" > 0 AND "expectedUnit" IS NOT NULL)
  );

CREATE TABLE "StockWatch" (
  "productId" TEXT PRIMARY KEY REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "minimum" DECIMAL(12,3) NOT NULL CHECK ("minimum" >= 0),
  "triggeredAt" TIMESTAMP(3),
  "dismissed" BOOLEAN NOT NULL DEFAULT false
);

-- All inventory writes, including order reservations and reversals, pass here.
CREATE FUNCTION update_stock_watch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.unit IS DISTINCT FROM OLD.unit OR NEW."ownerId" IS DISTINCT FROM OLD."ownerId" THEN
    DELETE FROM "StockWatch" WHERE "productId" = NEW.id;
  ELSE
    UPDATE "StockWatch" SET
      "triggeredAt" = CASE WHEN NEW."availableQuantity" <= minimum THEN CURRENT_TIMESTAMP AT TIME ZONE 'UTC' END,
      dismissed = false
    WHERE "productId" = NEW.id AND
      (NEW."availableQuantity" <= minimum) IS DISTINCT FROM (OLD."availableQuantity" <= minimum);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER stock_watch_change AFTER UPDATE OF "availableQuantity", unit, "ownerId" ON "Product"
FOR EACH ROW EXECUTE FUNCTION update_stock_watch();
