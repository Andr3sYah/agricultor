import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AgriculturalCostCalculator } from "@/features/calculator/agricultural-cost-calculator";

test("renders labeled calculator fields in a responsive, accessible layout", () => {
  const markup = renderToStaticMarkup(
    createElement(AgriculturalCostCalculator),
  );

  assert.match(markup, /Cantidad cosechada/);
  assert.match(markup, /Pérdida estimada/);
  assert.match(markup, /Empaque y poscosecha/);
  assert.match(markup, /aria-describedby=/);
  assert.match(markup, /aria-invalid="false"/);
  assert.match(markup, /grid gap-5 sm:grid-cols-2/);
  assert.match(markup, /min-h-12 w-full/);
});
