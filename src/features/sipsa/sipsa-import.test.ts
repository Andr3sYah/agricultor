import assert from "node:assert/strict";
import { describe, it } from "node:test";
import ExcelJS from "exceljs";
import {
  parseSipsaWorkbook,
  persistSipsaPrices,
  type SipsaPriceRow,
} from "./sipsa-import";

const sourceUrl =
  "https://www.dane.gov.co/files/operaciones/SIPSA/anex-SIPSADiario-27nov2026.xlsx";
const now = new Date("2026-11-28T15:00:00.000Z");

async function workbookBuffer(
  rows: Array<Array<string | number | null>>,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Fixture sintético");
  for (const row of rows) worksheet.addRow(row);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

async function wideWorkbook(
  products: Array<Array<string | number | null>>,
): Promise<Buffer> {
  return workbookBuffer([
    ["", "Fixture sintético; no contiene cotizaciones reales"],
    ["Viernes 27 de noviembre de 2026"],
    ["Precio $/Kg", "Bogotá, Corabastos", null, "Medellín, CMA", null],
    ["", "Precio", "Var %", "Precio", "Var %"],
    ["Verduras y hortalizas"],
    ...products,
  ]);
}

describe("importador de archivos SIPSA con fixtures sintéticos", () => {
  it("lee observaciones, unidad, mercado y fecha desde el formato oficial de matriz", async () => {
    const parsed = await parseSipsaWorkbook(
      await wideWorkbook([["Cebolla cabezona blanca", 2347, 0, 2250, 0.02]]),
      sourceUrl,
      now,
    );

    assert.equal(parsed.accepted.length, 2);
    assert.equal(parsed.accepted[0].productName, "Cebolla cabezona blanca");
    assert.equal(parsed.accepted[0].unit, "kg");
    assert.equal(parsed.accepted[0].market, "Bogotá, Corabastos");
    assert.equal(parsed.accepted[0].priceCOP, 2347);
    assert.equal(parsed.accepted[0].observedAt.toISOString(), "2026-11-27T00:00:00.000Z");
  });

  it("rechaza valores de precio inválidos por fila y mercado", async () => {
    const parsed = await parseSipsaWorkbook(
      await wideWorkbook([
        ["Tomate*", "1.25", 0, 2500, 0],
        ["Yuca*", "-1950", 0, null, null],
      ]),
      sourceUrl,
      now,
    );

    assert.equal(parsed.accepted.length, 1);
    assert.equal(parsed.accepted[0].market, "Medellín, CMA");
    assert.equal(parsed.rejected.length, 2);
    assert.match(parsed.rejected[0].detail, /Bogotá/);
  });

  it("conserva variedades distintas sin asignar equivalencias", async () => {
    const parsed = await parseSipsaWorkbook(
      await wideWorkbook([
        ["Papa negra*", 2200, 0, null, null],
        ["Papa  criolla", 5200, 0, null, null],
      ]),
      sourceUrl,
      now,
    );

    assert.deepEqual(
      parsed.accepted.map((row) => row.productName),
      ["Papa negra*", "Papa  criolla"],
    );
    assert.notEqual(parsed.accepted[0].fingerprint, parsed.accepted[1].fingerprint);
  });

  it("cuenta repeticiones dentro del archivo y al repetir la importación", async () => {
    const parsed = await parseSipsaWorkbook(
      await wideWorkbook([
        ["Yuca*", 1950, 0, null, null],
        ["Yuca*", 1950, 0, null, null],
      ]),
      sourceUrl,
      now,
    );
    assert.equal(parsed.accepted.length, 1);
    assert.equal(parsed.duplicates, 1);

    const stored = new Map<string, SipsaPriceRow>();
    const database = {
      async findExisting(fingerprints: string[]) {
        return fingerprints.flatMap((fingerprint) => {
          const row = stored.get(fingerprint);
          return row ? [row] : [];
        });
      },
      async createMany(rows: SipsaPriceRow[]) {
        let count = 0;
        for (const row of rows) {
          if (!stored.has(row.fingerprint)) {
            stored.set(row.fingerprint, row);
            count += 1;
          }
        }
        return count;
      },
      async update(row: SipsaPriceRow) {
        stored.set(row.fingerprint, row);
      },
    };

    const first = await persistSipsaPrices(parsed, database);
    const second = await persistSipsaPrices(parsed, database);
    assert.equal(first.imported, 1);
    assert.equal(second.imported, 0);
    assert.equal(second.duplicates, 2);
  });

  it("acepta rangos mínimos y máximos y precios únicos en columnas", async () => {
    const parsed = await parseSipsaWorkbook(
      await workbookBuffer([
        ["Producto", "Variedad", "Presentación", "Mercado", "Unidad", "Fecha", "Precio", "Precio mínimo", "Precio máximo"],
        ["Tomate", "Chonto", "Caja", "Bogotá", "kg", "2026-11-27", null, "2.100", "2.500"],
        ["Papa", "Criolla", "", "Medellín", "kg", "2026-11-27", 5200, null, null],
      ]),
      sourceUrl,
      now,
    );

    assert.equal(parsed.rejected.length, 0);
    assert.equal(parsed.accepted[0].variety, "Chonto");
    assert.equal(parsed.accepted[0].presentation, "Caja");
    assert.equal(parsed.accepted[0].minPriceCOP, 2100);
    assert.equal(parsed.accepted[0].maxPriceCOP, 2500);
    assert.equal(parsed.accepted[1].priceCOP, 5200);
  });

  it("rechaza una fecha posterior al día de la consulta", async () => {
    const parsed = await parseSipsaWorkbook(
      await workbookBuffer([
        ["Producto", "Mercado", "Unidad", "Fecha", "Precio"],
        ["Zanahoria", "Bogotá", "kg", "2026-11-29", 1800],
      ]),
      sourceUrl,
      now,
    );
    assert.equal(parsed.accepted.length, 0);
    assert.match(parsed.rejected[0].detail, /Fecha/);
  });

  it("rechaza URL de origen distinta del dominio oficial DANE", async () => {
    await assert.rejects(
      parseSipsaWorkbook(
        await wideWorkbook([["Yuca*", 1950, 0, null, null]]),
        "https://example.com/archivo.xlsx",
        now,
      ),
      /dane.gov.co/,
    );
  });
});

it("incluye variedades de otras hojas visibles y evita duplicados entre hojas", async () => {
  const book = new ExcelJS.Workbook();
  for (const name of ["Plaza", "Tubérculos", "Borrador"]) {
    const sheet = book.addWorksheet(name);
    if (name === "Borrador") sheet.state = "hidden";
    sheet.addRows([
      ["Viernes 27 de noviembre de 2026"],
      ["Precio $/Kg", "Medellín, CMA", null],
      ["", "Precio", "Var %"],
      ["Yuca", 1800, 0],
    ]);
    if (name === "Tubérculos") sheet.addRow(["Papa Capira", 2100, 0]);
    if (name === "Borrador") sheet.addRow(["No publicar", 1200, 0]);
  }
  const parsed = await parseSipsaWorkbook(Buffer.from(await book.xlsx.writeBuffer()), sourceUrl, now);
  assert.deepEqual(parsed.accepted.map(row => row.productName), ["Yuca", "Papa Capira"]);
  assert.equal(parsed.duplicates, 1);
});
