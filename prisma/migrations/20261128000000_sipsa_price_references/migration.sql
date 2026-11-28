BEGIN;

CREATE TABLE "SipsaPriceReference" (
    "id" TEXT NOT NULL,
    "fingerprint" VARCHAR(64) NOT NULL,
    "productName" VARCHAR(120) NOT NULL,
    "sourceCategory" VARCHAR(100),
    "variety" VARCHAR(120),
    "presentation" VARCHAR(120),
    "market" VARCHAR(120) NOT NULL,
    "unit" VARCHAR(30) NOT NULL,
    "priceCOP" INTEGER,
    "minPriceCOP" INTEGER,
    "maxPriceCOP" INTEGER,
    "source" VARCHAR(40) NOT NULL,
    "sourceUrl" VARCHAR(2048) NOT NULL,
    "observedAt" DATE NOT NULL,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SipsaPriceReference_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SipsaPriceReference_price_check" CHECK (
        (
            "priceCOP" IS NOT NULL
            AND "priceCOP" > 0
            AND "minPriceCOP" IS NULL
            AND "maxPriceCOP" IS NULL
        )
        OR
        (
            "priceCOP" IS NULL
            AND "minPriceCOP" IS NOT NULL
            AND "minPriceCOP" > 0
            AND "maxPriceCOP" IS NOT NULL
            AND "maxPriceCOP" >= "minPriceCOP"
        )
    )
);

CREATE UNIQUE INDEX "SipsaPriceReference_fingerprint_key"
ON "SipsaPriceReference"("fingerprint");

CREATE INDEX "SipsaPriceReference_productName_market_variety_presentation_unit_observedAt_idx"
ON "SipsaPriceReference"("productName", "market", "variety", "presentation", "unit", "observedAt" DESC);

COMMIT;
