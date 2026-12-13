import assert from "node:assert/strict";
import { it } from "node:test";
import { calculateQuote, lowStock, quoteText, type QuoteLine } from "./quote";

function line(name: string, unit: string, quantity: string, price: string): QuoteLine {
  return { item: { id: name, name, unit, stock: "100", priceCOP: null }, quantity, price };
}

const potato = line("Papa Capira", "BULTO", "3", "80.000");
const tomato = line("Tomate", "CANASTILLA", "2", "45000");
const onion = line("Cebolla", "KG", "10", "2500");
const quote = { lines: [potato, tomato, onion], freight: "20.000", discount: "" };

it("conserva cada presentación y aplica el flete y el descuento una vez", () => {
  assert.equal(calculateQuote(quote).total, BigInt(375000));
  assert.equal(calculateQuote({ ...quote, discount: "5.000" }).total, BigInt(370000));
  const text = quoteText(quote, "Mi tienda", "Don José", 48, new Date("2026-12-13T03:00:00Z"))!;
  assert.match(text, /Papa Capira · 3 bultos/);
  assert.match(text, /12\/12\/2026/);
  assert.match(text, /14\/12\/2026/);
  assert.match(text, /375\.000 COP/);
  assert.doesNotMatch(text, /Disponible|existencias|100 kg/);
});

it("redondea por producto al peso y admite cantidades con coma", () => {
  const lines = [line("A", "KG", "0,125", "1004"), line("B", "KG", "0.125", "1004")];
  assert.equal(calculateQuote({ lines, freight: "", discount: "" }).total, BigInt(252));
});

it("rechaza duplicados, inventario insuficiente, precios pendientes y valores inválidos", () => {
  for (const change of [
    { lines: [] }, { lines: [potato, potato] }, { lines: [{ ...onion, price: "" }] },
    { lines: [{ ...onion, quantity: "100,001" }] }, { lines: [{ ...onion, quantity: "0" }] },
    { lines: [{ ...onion, quantity: "1,0001" }] }, { lines: [{ ...onion, price: "-2" }] },
    { freight: "-1" }, { discount: "356000" },
  ]) {
    assert.ok(calculateQuote({ ...quote, ...change }).error);
    assert.equal(quoteText({ ...quote, ...change }, "Tienda", "", 24, new Date()), null);
  }
});

it("filtra el mínimo por unidad e incluye agotados y el límite exacto", () => {
  const items = [{ ...onion.item, stock: "0" }, { ...potato.item, stock: "1" },
    { ...onion.item, stock: "1.25" }, { ...onion.item, stock: "1.251" }];
  assert.deepEqual(lowStock(items, "KG", "1,25"), [items[0], items[2]]);
  assert.equal(lowStock(items, "KG", "-1"), null);
});
