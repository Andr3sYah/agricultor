import assert from "node:assert/strict";
import test from "node:test";
import {
  canManageExternalPayment,
  canUseExternalPaymentMethod,
  canUseWompiForProduct,
  canViewExternalPayment,
  getExternalPaymentHost,
  getPaymentLabel,
  isKnownExternalPaymentAmount,
  parseExternalPaymentLink,
  parsePaymentReference,
} from "./external-payment";

test("parsePaymentReference accepts a bounded external transaction reference", () => {
  assert.equal(parsePaymentReference("  TRX-2026_11:23.1  "), "TRX-2026_11:23.1");
});

test("parsePaymentReference rejects markup, empty values, and overlong references", () => {
  assert.equal(parsePaymentReference(null), null);
  assert.equal(parsePaymentReference("   "), null);
  assert.equal(parsePaymentReference("<script>"), null);
  assert.equal(parsePaymentReference("x".repeat(121)), null);
});

test("Wompi requires a fixed-price product with a positive persisted price", () => {
  assert.equal(canUseWompiForProduct({ pricingType: "FIXED", priceCOP: 1000 }), true);
  assert.equal(canUseWompiForProduct({ pricingType: "NEGOTIABLE", priceCOP: null }), false);
  assert.equal(canUseWompiForProduct({ pricingType: "NEGOTIABLE", priceCOP: 1000 }), false);
  assert.equal(canUseWompiForProduct({ pricingType: "FIXED", priceCOP: null }), false);
  assert.equal(canUseWompiForProduct({ pricingType: "FIXED", priceCOP: 0 }), false);
  assert.equal(canUseWompiForProduct(null), false);
});

test("external links are HTTPS, credential-free, and use the selected provider", () => {
  assert.equal(
    parseExternalPaymentLink("WOMPI", "https://checkout.wompi.co/l/abc_123"),
    "https://checkout.wompi.co/l/abc_123",
  );
  assert.equal(
    parseExternalPaymentLink("MERCADOPAGO", "https://link.mercadopago.com.co/tienda"),
    "https://link.mercadopago.com.co/tienda",
  );
  assert.equal(parseExternalPaymentLink("MERCADOPAGO", "https://mpago.la/AbC123"), "https://mpago.la/AbC123");
  assert.equal(parseExternalPaymentLink("OTHER", "https://pagos.example.co/checkout"), "https://pagos.example.co/checkout");
  assert.equal(parseExternalPaymentLink("WOMPI", "https://evil.example/l/abc"), null);
  assert.equal(parseExternalPaymentLink("MERCADOPAGO", "https://mercadopago.com.co/tienda"), null);
  assert.equal(parseExternalPaymentLink("MERCADOPAGO", "https://link.mercadopago.com.co/"), null);
  assert.equal(parseExternalPaymentLink("OTHER", "http://pagos.example.co/checkout"), null);
  assert.equal(parseExternalPaymentLink("OTHER", "javascript:alert(1)"), null);
  assert.equal(parseExternalPaymentLink("OTHER", "data:text/html,hi"), null);
  assert.equal(parseExternalPaymentLink("OTHER", "https://user:pass@pagos.example.co/"), null);
  assert.equal(parseExternalPaymentLink("OTHER", `https://pagos.example.co/${"x".repeat(2048)}`), null);
});

test("external payment amounts must be known, positive, and safe integers", () => {
  assert.equal(isKnownExternalPaymentAmount("100000"), true);
  assert.equal(isKnownExternalPaymentAmount("0"), false);
  assert.equal(isKnownExternalPaymentAmount(null), false);
  assert.equal(isKnownExternalPaymentAmount("12.50"), false);
  assert.equal(isKnownExternalPaymentAmount("9007199254740992"), false);
  assert.equal(
    canUseExternalPaymentMethod("WOMPI", { pricingType: "NEGOTIABLE", priceCOP: null }, "1000"),
    false,
  );
  assert.equal(
    canUseExternalPaymentMethod("MERCADOPAGO", { pricingType: "NEGOTIABLE", priceCOP: null }, "1000"),
    true,
  );
  assert.equal(canUseExternalPaymentMethod("OTHER", null, null), false);
});

test("external payment host can be displayed without accepting non-HTTPS URLs", () => {
  assert.equal(getExternalPaymentHost("https://checkout.wompi.co/l/abc"), "checkout.wompi.co");
  assert.equal(getExternalPaymentHost("javascript:alert(1)"), null);
  assert.equal(getExternalPaymentHost(null), null);
});

test("payment configuration is limited to the owning seller and link visibility to order participants", () => {
  assert.equal(
    canManageExternalPayment(
      { userId: "seller-1", roles: ["PRODUCER"] },
      { producerId: "seller-1", status: "ACCEPTED" },
    ),
    true,
  );
  assert.equal(
    canManageExternalPayment(
      { userId: "seller-2", roles: ["PRODUCER"] },
      { producerId: "seller-1", status: "ACCEPTED" },
    ),
    false,
  );
  assert.equal(
    canManageExternalPayment(
      { userId: "seller-1", roles: ["PRODUCER"] },
      { producerId: "seller-1", status: "PENDING" },
    ),
    false,
  );
  assert.equal(
    canManageExternalPayment(
      { userId: "buyer-1", roles: ["BUYER"] },
      { producerId: "seller-1", status: "ACCEPTED" },
    ),
    false,
  );
  const order = { buyerId: "buyer-1", producerId: "seller-1" };
  assert.equal(canViewExternalPayment("buyer-1", order), true);
  assert.equal(canViewExternalPayment("seller-1", order), true);
  assert.equal(canViewExternalPayment("stranger", order), false);
});

test("payment history labels all providers and safely falls back for unknown legacy values", () => {
  assert.equal(getPaymentLabel("WOMPI"), "Enlace Wompi");
  assert.equal(getPaymentLabel("MERCADOPAGO"), "Enlace de Mercado Pago");
  assert.equal(getPaymentLabel("OTHER"), "Otro enlace externo");
  assert.equal(getPaymentLabel("UNRECOGNIZED"), "Pago acordado directamente");
});
