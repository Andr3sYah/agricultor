import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it } from "node:test";
import { ProductPriceDate } from "./product-price-date";

describe("fecha del precio de una oferta", () => {
  it("explica cuando la fecha no está disponible", () => {
    const markup = renderToStaticMarkup(createElement(ProductPriceDate, {}));

    assert.match(markup, /Fecha del precio no disponible/);
    assert.doesNotMatch(markup, /<time\b/);
  });

  it("muestra la fecha confirmada en un elemento time", () => {
    const markup = renderToStaticMarkup(
      createElement(ProductPriceDate, {
        date: new Date("2026-11-28T15:00:00.000Z"),
      }),
    );

    assert.match(markup, /Precio actualizado el/);
    assert.match(markup, /<time dateTime="2026-11-28T15:00:00.000Z">/);
  });
});
