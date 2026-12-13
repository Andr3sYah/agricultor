import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSipsaReferenceWhere } from "./sipsa-queries";

function filters(product: string) {
  return {
    product,
    variety: "",
    presentation: "",
    market: "",
    from: null,
    through: null,
    freshness: "all" as const,
  };
}

describe("filtro de texto para referencias SIPSA", () => {
  it("busca el texto en producto, variedad y presentación", () => {
    const where = buildSipsaReferenceWhere(filters("criolla"));

    assert.match(where.sql, /"productName" ILIKE/);
    assert.match(where.sql, /"variety" ILIKE/);
    assert.match(where.sql, /"presentation" ILIKE/);
    assert.deepEqual(where.values, ["%criolla%", "%criolla%", "%criolla%"]);
  });

  it("trata los comodines escritos como texto literal", () => {
    const where = buildSipsaReferenceWhere(filters("Papa_%"));

    assert.deepEqual(where.values, [
      "%Papa\\_\\%%",
      "%Papa\\_\\%%",
      "%Papa\\_\\%%",
    ]);
  });
});

it("combina producto y variedad en una búsqueda de Papa Capira", () => {
  const where = buildSipsaReferenceWhere(filters("Papa  Capira"));
  assert.match(where.sql, / AND /);
  assert.deepEqual(where.values, ["%Papa%", "%Papa%", "%Papa%", "%Capira%", "%Capira%", "%Capira%"]);
});
