import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it } from "node:test";
import { QuickProductFieldForm } from "./quick-product-field-form";
import type { ProductFormState } from "./product-actions";

const saveAction = async (): Promise<ProductFormState> => ({});

describe("quick product field form", () => {
  it("offers a one-step way to stop new orders without changing reservations", () => {
    const markup = renderToStaticMarkup(
      createElement(QuickProductFieldForm, {
        field: "availableQuantity",
        label: "Cantidad disponible en Kilogramo (kg)",
        productId: "product-1",
        saveAction,
        value: "12",
      }),
    );

    assert.match(markup, /Marcar agotado/);
    assert.match(markup, /name="availableQuantity"[^>]*value="0"/);
    assert.match(markup, /las reservas pendientes se conservan/);
    assert.match(markup, /Cambiar cantidad disponible/);
  });

  it("does not offer the sold-out action on the price form", () => {
    const markup = renderToStaticMarkup(
      createElement(QuickProductFieldForm, {
        field: "priceCOP",
        label: "Precio en pesos por Kilogramo (kg)",
        productId: "product-1",
        saveAction,
        value: "2500",
      }),
    );

    assert.doesNotMatch(markup, /Marcar agotado/);
    assert.match(markup, /Cambiar precio/);
  });
});
