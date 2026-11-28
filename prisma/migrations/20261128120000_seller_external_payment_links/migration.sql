ALTER TABLE "OrderExternalPayment"
    ADD COLUMN "externalUrl" VARCHAR(2048);

UPDATE "OrderExternalPayment"
SET "externalUrl" = "wompiUrl"
WHERE "method" = 'WOMPI' AND "wompiUrl" IS NOT NULL;

CREATE UNIQUE INDEX "OrderExternalPayment_externalUrl_key"
    ON "OrderExternalPayment"("externalUrl");

ALTER TABLE "OrderExternalPayment"
    DROP CONSTRAINT "OrderExternalPayment_method_check",
    ADD CONSTRAINT "OrderExternalPayment_method_check"
        CHECK ("method" IN ('TRANSFER', 'ON_DELIVERY', 'WOMPI', 'MERCADOPAGO', 'OTHER')),
    DROP CONSTRAINT "OrderExternalPayment_link_check",
    ADD CONSTRAINT "OrderExternalPayment_link_check" CHECK (
        ("method" = 'WOMPI' AND ("wompiUrl" IS NOT NULL OR "externalUrl" IS NOT NULL)
            AND ("externalUrl" IS NULL OR "externalUrl" = "wompiUrl")) OR
        ("method" IN ('MERCADOPAGO', 'OTHER') AND "externalUrl" IS NOT NULL AND "wompiUrl" IS NULL) OR
        ("method" IN ('TRANSFER', 'ON_DELIVERY') AND "wompiUrl" IS NULL AND "externalUrl" IS NULL)
    );

ALTER TABLE "OrderPaymentReceipt"
    DROP CONSTRAINT "OrderPaymentReceipt_method_check",
    ADD CONSTRAINT "OrderPaymentReceipt_method_check"
        CHECK ("method" IN ('TRANSFER', 'ON_DELIVERY', 'WOMPI', 'MERCADOPAGO', 'OTHER'));

ALTER TABLE "OrderPaymentEvent"
    DROP CONSTRAINT "OrderPaymentEvent_provider_check",
    ADD CONSTRAINT "OrderPaymentEvent_provider_check"
        CHECK ("provider" IN ('MANUAL', 'WOMPI', 'MERCADOPAGO', 'OTHER')),
    DROP CONSTRAINT "OrderPaymentEvent_method_check",
    ADD CONSTRAINT "OrderPaymentEvent_method_check"
        CHECK ("method" IN ('TRANSFER', 'ON_DELIVERY', 'WOMPI', 'MERCADOPAGO', 'OTHER'));
