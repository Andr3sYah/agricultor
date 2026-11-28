import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it } from "node:test";
import { ProductForm } from "./product-form";

describe("product reference lookup", () => {
  it("adds a read-only reference link beside the existing price field", () => {
    const markup = renderToStaticMarkup(
      createElement(ProductForm, {
        product: {
          id: "product-1",
          name: "Papa",
          category: "TUBERS",
          availableQuantity: "10",
          unit: "KG",
          pricingType: "FIXED",
          priceCOP: "4200",
          municipality: "Tunja",
        },
      }),
    );

    assert.match(markup, /Consultar precio de referencia/);
    assert.match(markup, /href="\/referencias-precios\?producto=Papa"/);
    assert.match(markup, /name="priceCOP"[^>]*value="4200"/);
    assert.doesNotMatch(markup, /type="checkbox"/);
  });
});
