import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  downloadSipsaAnnex,
  findLatestSipsaAnnex,
  SIPSA_MAX_WORKBOOK_BYTES,
} from "./sipsa-source";

describe("descubrimiento y descarga del anexo oficial SIPSA", () => {
  it("elige la fecha más reciente entre anexos oficiales publicados", () => {
    const latest = findLatestSipsaAnnex(`
      <a href="/files/operaciones/SIPSA/anex-SIPSADiario-09nov2026.xlsx">Anexo</a>
      <a href="https://www.dane.gov.co/files/operaciones/SIPSA/anex-SIPSADiario-27nov2026.xlsx">Anexo</a>
      <a href="/files/operaciones/SIPSA/bol-SIPSADiario-28nov2026.pdf">Boletín</a>
      <a href="https://example.com/files/operaciones/SIPSA/anex-SIPSADiario-30nov2026.xlsx">No oficial</a>
      <a href="/files/operaciones/SIPSA/anex-SIPSADiario-29nov2026.xlsx?download=1">Con query</a>
    `);

    assert.equal(
      latest.url,
      "https://www.dane.gov.co/files/operaciones/SIPSA/anex-SIPSADiario-27nov2026.xlsx",
    );
    assert.equal(latest.publishedAt.toISOString(), "2026-11-27T00:00:00.000Z");
  });

  it("falla explícitamente si la página no publica un anexo XLSX reconocido", () => {
    assert.throws(
      () => findLatestSipsaAnnex('<a href="/files/operaciones/SIPSA/boletin.pdf">PDF</a>'),
      /No se encontró un anexo XLSX/,
    );
    assert.throws(
      () => findLatestSipsaAnnex(
        '<a href="/files/operaciones/SIPSA/anex-SIPSADiario-31feb2026.xlsx">Anexo</a>',
      ),
      /No se encontró un anexo XLSX/,
    );
  });

  it("descarga solo un XLSX oficial y lo limita a 25 MB", async () => {
    let requestedUrl = "";
    let requestedRedirectMode = "";
    const workbook = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2]);
    const result = await downloadSipsaAnnex(
      "https://www.dane.gov.co/files/operaciones/SIPSA/anex-SIPSADiario-27nov2026.xlsx",
      async (input, init) => {
        requestedUrl = String(input);
        requestedRedirectMode = init?.redirect ?? "";
        return new Response(workbook, { status: 200 });
      },
    );

    assert.equal(requestedUrl, "https://www.dane.gov.co/files/operaciones/SIPSA/anex-SIPSADiario-27nov2026.xlsx");
    assert.equal(requestedRedirectMode, "error");
    assert.deepEqual(result, Buffer.from(workbook));
    assert.equal(SIPSA_MAX_WORKBOOK_BYTES, 25 * 1024 * 1024);
  });

  it("rechaza páginas HTML y archivos por encima del límite", async () => {
    const url = "https://www.dane.gov.co/files/operaciones/SIPSA/anex-SIPSADiario-27nov2026.xlsx";
    await assert.rejects(
      downloadSipsaAnnex(url, async () => new Response("<html>error</html>")),
      /no es un archivo XLSX/,
    );
    await assert.rejects(
      downloadSipsaAnnex(url, async () => new Response(null, {
        headers: { "content-length": String(SIPSA_MAX_WORKBOOK_BYTES + 1) },
      })),
      /supera el límite/,
    );
    await assert.rejects(
      downloadSipsaAnnex("https://example.com/archivo.xlsx", async () => new Response()),
      /XLSX diario publicado por el DANE/,
    );
  });
});
