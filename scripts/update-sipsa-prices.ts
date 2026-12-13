import "dotenv/config";
import { getPrismaClient } from "../src/lib/db";
import {
  downloadSipsaAnnex,
  discoverLatestSipsaAnnex,
} from "../src/features/sipsa/sipsa-source";
import {
  parseSipsaWorkbook,
  persistSipsaPrices,
} from "../src/features/sipsa/sipsa-import";

const dryRun = process.argv.slice(2).includes("--dry-run");
const args = process.argv.slice(2);

async function main() {
  if (args.some((argument) => argument !== "--dry-run") || args.length > 1) {
    throw new Error("Uso: npm run precios:actualizar [-- --dry-run]");
  }
  if (!dryRun && !process.env.DATABASE_URL) {
    throw new Error("Configura el secret SIPSA_DATABASE_URL en GitHub Actions.");
  }

  const annex = await discoverLatestSipsaAnnex();
  const date = annex.publishedAt.toISOString().slice(0, 10);
  if (dryRun) {
    const workbook = await downloadSipsaAnnex(annex.url);
    const parsed = await parseSipsaWorkbook(workbook, annex.url);
    if (parsed.accepted.length === 0) {
      throw new Error(
        `El anexo no contiene observaciones válidas (${parsed.rejected.length} filas rechazadas).`,
      );
    }
    console.log(JSON.stringify({
      estado: "simulacion",
      fecha: date,
      fuente: "DANE - SIPSA",
      url: annex.url,
      observacionesValidas: parsed.accepted.length,
      productosYVariedades: new Set(parsed.accepted.map(row => JSON.stringify([row.productName, row.variety]))).size,
      mercados: new Set(parsed.accepted.map(row => row.market)).size,
      observacionesPapaCapira: parsed.accepted.filter(row => {
        const label = [row.productName, row.variety, row.presentation].join(" ");
        return /\bpapa\b/i.test(label) && /\bcapira\b/i.test(label);
      }).length,
      rechazadas: parsed.rejected,
    }, null, 2));
    return;
  }

  const database = getPrismaClient();
  try {
    const alreadyImported = await database.sipsaPriceReference.findFirst({
      where: { sourceUrl: annex.url },
      select: { fingerprint: true },
    });
    if (alreadyImported) {
      console.log(JSON.stringify({
        estado: "sin_cambios",
        fecha: date,
        fuente: "DANE - SIPSA",
        url: annex.url,
      }));
      return;
    }

    const workbook = await downloadSipsaAnnex(annex.url);
    const parsed = await parseSipsaWorkbook(workbook, annex.url);
    if (parsed.accepted.length === 0) {
      throw new Error(
        `El anexo no contiene observaciones válidas (${parsed.rejected.length} filas rechazadas).`,
      );
    }
    const result = await database.$transaction((transaction) =>
      persistSipsaPrices(parsed, {
        findExisting: (fingerprints) =>
          transaction.sipsaPriceReference.findMany({
            where: { fingerprint: { in: fingerprints } },
          }),
        createMany: async (rows) => {
          const inserted = await transaction.sipsaPriceReference.createMany({
            data: rows,
            skipDuplicates: true,
          });
          return inserted.count;
        },
        update: async (row) => {
          await transaction.sipsaPriceReference.update({
            where: { fingerprint: row.fingerprint },
            data: { ...row, importedAt: new Date() },
          });
        },
      }),
    );

    console.log(JSON.stringify({
      estado: result.rejected.length ? "importado_con_rechazos" : "importado",
      fecha: date,
      fuente: "DANE - SIPSA",
      url: annex.url,
      importados: result.imported,
      duplicados: result.duplicates,
      rechazados: result.rejected,
    }, null, 2));
  } finally {
    await database.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "No se pudo actualizar SIPSA.");
  process.exitCode = 1;
});
