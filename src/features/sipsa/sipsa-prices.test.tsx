import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it } from "node:test";
import { SipsaPriceTable } from "./sipsa-price-table";
import {
  formatSipsaPrice,
  marketMedian,
  getSipsaPriceFreshness,
} from "./sipsa-prices";

const now = new Date("2026-11-28T15:00:00.000Z");

describe("referencias de precios SIPSA", () => {
  it("muestra un precio único o el rango publicado sin convertir la unidad", () => {
    assert.equal(
      formatSipsaPrice({ priceCOP: 2347, minPriceCOP: null, maxPriceCOP: null }),
      "$ 2.347",
    );
    assert.equal(
      formatSipsaPrice({ priceCOP: null, minPriceCOP: 2100, maxPriceCOP: 2500 }),
      "$ 2.100–$ 2.500",
    );
  });

  it("identifica referencias ausentes, recientes, antiguas y futuras", () => {
    assert.equal(getSipsaPriceFreshness(null, now), "sin-dato");
    assert.equal(
      getSipsaPriceFreshness(new Date("2026-11-27T00:00:00.000Z"), now),
      "reciente",
    );
    assert.equal(
      getSipsaPriceFreshness(new Date("2026-11-25T00:00:00.000Z"), now),
      "antiguo",
    );
    assert.equal(
      getSipsaPriceFreshness(new Date("2026-11-29T00:00:00.000Z"), now),
      "antiguo",
    );
  });

  it("presenta producto, mercado, precio, unidad, fecha real y fuente", () => {
    const markup = renderToStaticMarkup(
      createElement(SipsaPriceTable, {
        now,
        rows: [{
          id: "fixture-sintetico",
          productName: "Papa criolla",
          sourceCategory: null,
          variety: "Criolla",
          presentation: "Suelta",
          market: "Bogotá, Corabastos",
          unit: "kg",
          priceCOP: 5200,
          minPriceCOP: null,
          maxPriceCOP: null,
          source: "DANE - SIPSA",
          sourceUrl: "https://www.dane.gov.co/files/operaciones/SIPSA/anex-SIPSADiario-27nov2026.xlsx",
          observedAt: new Date("2026-11-27T00:00:00.000Z"),
        }],
      }),
    );

    assert.match(markup, /Papa criolla/);
    assert.match(markup, /Bogotá, Corabastos/);
    assert.match(markup, /COP\/kg/);
    assert.match(markup, /dateTime="2026-11-27"/);
    assert.match(markup, /DANE - SIPSA/);
    assert.match(markup, /Reciente/);
  });
});

it("calcula una mediana reciente sin mezclar variedades, unidades ni fechas", () => {
  const row = { productName: "Papa", variety: "Capira", unit: "kg", presentation: null,
    priceCOP: 1200, minPriceCOP: null, maxPriceCOP: null, observedAt: now };
  assert.equal(marketMedian([row, { ...row, priceCOP: 1800 }], now)?.priceCOP, 1500);
  for (const change of [{ unit: "bulto" }, { variety: "Criolla" }, { observedAt: new Date(0) }]) {
    assert.equal(marketMedian([row, { ...row, ...change }], now), null);
  }
});
