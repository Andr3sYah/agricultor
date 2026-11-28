import "dotenv/config";
import { stat, readFile } from "node:fs/promises";
import path from "node:path";
import { getPrismaClient } from "../src/lib/db";
import {
  parseSipsaWorkbook,
  persistSipsaPrices,
} from "../src/features/sipsa/sipsa-import";

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const usage =
  "Uso: npm run precios:importar -- <archivo.xlsx> --url <URL oficial del anexo SIPSA>";

async function main() {
  const [fileArgument, urlFlag, sourceUrl] = process.argv.slice(2);
  if (
    !fileArgument ||
    urlFlag !== "--url" ||
    !sourceUrl ||
    path.extname(fileArgument).toLocaleLowerCase("es-CO") !== ".xlsx"
  ) {
    throw new Error(usage);
  }

  const filePath = path.resolve(fileArgument);
  const fileStats = await stat(filePath);
  if (!fileStats.isFile() || fileStats.size <= 0 || fileStats.size > MAX_FILE_BYTES) {
    throw new Error("El archivo debe ser un XLSX no vacío de hasta 25 MB.");
  }

  const parsed = await parseSipsaWorkbook(await readFile(filePath), sourceUrl);
  const database = getPrismaClient();
  try {
    const result = await persistSipsaPrices(parsed, {
      findExisting: (fingerprints) =>
        database.sipsaPriceReference.findMany({
          where: { fingerprint: { in: fingerprints } },
        }),
      createMany: async (rows) => {
        const inserted = await database.sipsaPriceReference.createMany({
          data: rows,
          skipDuplicates: true,
        });
        return inserted.count;
      },
      update: async (row) => {
        await database.sipsaPriceReference.update({
          where: { fingerprint: row.fingerprint },
          data: { ...row, importedAt: new Date() },
        });
      },
    });

    console.log(JSON.stringify({
      archivo: path.basename(filePath),
      importados: result.imported,
      duplicados: result.duplicates,
      rechazados: result.rejected.length,
      detalleRechazos: result.rejected,
    }, null, 2));
    if (result.rejected.length > 0) process.exitCode = 1;
    if (result.accepted.length === 0 && result.rejected.length === 0) {
      throw new Error("El archivo no contiene observaciones de precio para importar.");
    }
  } finally {
    await database.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "No se pudo importar el archivo SIPSA.");
  process.exitCode = 1;
});
