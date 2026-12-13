import { createHash } from "node:crypto";
import ExcelJS from "exceljs";

export const SIPSA_SOURCE = "DANE - SIPSA";

export type SipsaPriceRow = {
  fingerprint: string;
  productName: string;
  sourceCategory: string | null;
  variety: string | null;
  presentation: string | null;
  market: string;
  unit: string;
  priceCOP: number | null;
  minPriceCOP: number | null;
  maxPriceCOP: number | null;
  source: string;
  sourceUrl: string;
  observedAt: Date;
};

export type SipsaRejectedRow = {
  rowNumber: number;
  detail: string;
};

export type SipsaWorkbookImport = {
  accepted: SipsaPriceRow[];
  rejected: SipsaRejectedRow[];
  duplicates: number;
};

export type SipsaImportPlan = {
  toCreate: SipsaPriceRow[];
  toUpdate: SipsaPriceRow[];
  unchanged: number;
};

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

function normalized(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es-CO")
    .replace(/\s+/g, " ");
}

function cellValue(cell: ExcelJS.Cell): unknown {
  const value = cell.value;
  if (value && typeof value === "object" && "result" in value) {
    return value.result;
  }
  if (value && typeof value === "object" && "richText" in value) {
    return value.richText.map((part) => part.text).join("");
  }
  if (value && typeof value === "object" && "text" in value) {
    return value.text;
  }
  return value;
}

function cellText(cell: ExcelJS.Cell): string {
  const value = cellValue(cell);
  return value === null || value === undefined ? "" : String(value).trim();
}

function parseDate(value: unknown, now: Date): Date | null {
  const maximum = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    const date = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
    return date.getTime() <= maximum ? date : null;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.round(value * 86_400_000));
    if (Number.isFinite(date.getTime())) {
      const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
      return day.getTime() <= maximum ? day : null;
    }
  }

  if (typeof value !== "string") return null;
  const text = normalized(value);
  const spanishDate = text.match(/(?:\p{L}+\s+)?(\d{1,2})\s+de\s+(\p{L}+)\s+de\s+(\d{4})/u);
  if (spanishDate) {
    const month = MONTHS.indexOf(spanishDate[2]);
    if (month >= 0) {
      const date = new Date(Date.UTC(Number(spanishDate[3]), month, Number(spanishDate[1])));
      if (
        date.getUTCFullYear() === Number(spanishDate[3]) &&
        date.getUTCMonth() === month &&
        date.getUTCDate() === Number(spanishDate[1]) &&
        date.getTime() <= maximum
      ) {
        return date;
      }
    }
    return null;
  }

  const isoDate = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dayFirstDate = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const parts = isoDate
    ? [Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3])]
    : dayFirstDate
      ? [Number(dayFirstDate[3]), Number(dayFirstDate[2]) - 1, Number(dayFirstDate[1])]
      : null;
  if (!parts) return null;
  const date = new Date(Date.UTC(parts[0], parts[1], parts[2]));
  if (
    date.getUTCFullYear() !== parts[0] ||
    date.getUTCMonth() !== parts[1] ||
    date.getUTCDate() !== parts[2] ||
    date.getTime() > maximum
  ) {
    return null;
  }
  return date;
}

function parsePrice(value: unknown): number | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0 ? value : "invalid";
  }
  if (typeof value !== "string") return "invalid";

  const text = value.trim();
  if (!text || normalized(text) === "n.d." || normalized(text) === "nd") return null;
  if (text.includes("-")) return "invalid";
  const numeric = text
    .replace(/^COP\s*\$?\s*/i, "")
    .replace(/^\$\s*/, "")
    .replace(/\s*COP$/i, "")
    .trim();
  const integer = /^\d+$/;
  const groupedInteger = /^\d{1,3}(?:[.,\s]\d{3})+$/;
  if (!integer.test(numeric) && !groupedInteger.test(numeric)) return "invalid";
  const amount = Number(numeric.replace(/[.,\s]/g, ""));
  return Number.isSafeInteger(amount) && amount > 0 ? amount : "invalid";
}

function makeFingerprint(row: Omit<SipsaPriceRow, "fingerprint">): string {
  const identity = [
    normalized(row.source),
    normalized(row.productName),
    normalized(row.variety ?? ""),
    normalized(row.presentation ?? ""),
    normalized(row.market),
    normalized(row.unit),
    row.observedAt.toISOString().slice(0, 10),
  ].join("\u001f");
  return createHash("sha256").update(identity).digest("hex");
}

function buildRow(
  input: Omit<SipsaPriceRow, "fingerprint">,
): SipsaPriceRow {
  return { ...input, fingerprint: makeFingerprint(input) };
}

function validFields(
  productName: string,
  market: string,
  unit: string,
  sourceCategory: string | null,
  variety: string | null,
  presentation: string | null,
): string | null {
  if (!productName || productName.length > 120) return "Producto vacío o demasiado largo.";
  if (!market || market.length > 120) return "Mercado vacío o demasiado largo.";
  if (!unit || unit.length > 30) return "Unidad vacía o demasiado larga.";
  if (sourceCategory && sourceCategory.length > 100) return "Categoría demasiado larga.";
  if (variety && variety.length > 120) return "Variedad demasiado larga.";
  if (presentation && presentation.length > 120) return "Presentación demasiado larga.";
  return null;
}

function sourceDate(worksheet: ExcelJS.Worksheet, headerRow: number, now: Date): Date | null {
  for (let rowNumber = headerRow; rowNumber >= 1; rowNumber -= 1) {
    const date = parseDate(cellValue(worksheet.getRow(rowNumber).getCell(1)), now);
    if (date) return date;
  }
  return null;
}

function parseWideSipsaSheet(
  worksheet: ExcelJS.Worksheet,
  sourceUrl: string,
  now: Date,
): SipsaWorkbookImport | null {
  let headerRow = 0;
  let priceHeaderRow = 0;
  for (let rowNumber = 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const label = normalized(cellText(worksheet.getRow(rowNumber).getCell(1)));
    if (label.includes("precio") && label.includes("kg")) {
      const next = worksheet.getRow(rowNumber + 1);
      if (Array.from({ length: next.cellCount }, (_, index) => next.getCell(index + 1))
        .some((cell) => normalized(cellText(cell)) === "precio")) {
        headerRow = rowNumber;
        priceHeaderRow = rowNumber + 1;
        break;
      }
    }
  }
  if (!headerRow) return null;

  const date = sourceDate(worksheet, headerRow, now);
  const priceColumns: Array<{ index: number; market: string }> = [];
  const marketHeader = worksheet.getRow(headerRow);
  const priceHeader = worksheet.getRow(priceHeaderRow);
  for (let column = 2; column <= marketHeader.cellCount; column += 1) {
    const market = cellText(marketHeader.getCell(column));
    if (market && normalized(cellText(priceHeader.getCell(column))) === "precio") {
      priceColumns.push({ index: column, market });
    }
  }
  if (!priceColumns.length || !date) {
    return {
      accepted: [],
      rejected: [{ rowNumber: headerRow, detail: "No se encontró fecha o mercado en la cabecera SIPSA." }],
      duplicates: 0,
    };
  }

  const unitHeader = normalized(cellText(marketHeader.getCell(1)));
  const unitMatch = unitHeader.match(/(?:\/|por)\s*([a-záéíóúñ]+)/i);
  const unit = unitMatch?.[1]?.toLocaleLowerCase("es-CO") ?? "";
  const accepted: SipsaPriceRow[] = [];
  const rejected: SipsaRejectedRow[] = [];
  let duplicates = 0;
  let sourceCategory: string | null = null;
  const seen = new Map<string, SipsaPriceRow>();

  for (let rowNumber = priceHeaderRow + 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const productName = cellText(row.getCell(1));
    if (!productName) continue;

    const cells = priceColumns.map(({ index, market }) => ({
      market,
      result: parsePrice(cellValue(row.getCell(index))),
      hasSourceValue: cellText(row.getCell(index)) !== "",
    }));
    const hasAnySourceValue = cells.some(({ hasSourceValue }) => hasSourceValue);
    if (!hasAnySourceValue) {
      sourceCategory = productName;
      continue;
    }
    if (!unit) {
      rejected.push({ rowNumber, detail: "No se pudo leer la unidad del encabezado SIPSA." });
      continue;
    }

    for (const { market, result } of cells) {
      if (result === null) continue;
      if (result === "invalid") {
        rejected.push({ rowNumber, detail: `Precio inválido para ${market}.` });
        continue;
      }
      const error = validFields(productName, market, unit, sourceCategory, null, null);
      if (error) {
        rejected.push({ rowNumber, detail: error });
        continue;
      }
      const rowData = buildRow({
        productName,
        sourceCategory,
        variety: null,
        presentation: null,
        market,
        unit,
        priceCOP: result,
        minPriceCOP: null,
        maxPriceCOP: null,
        source: SIPSA_SOURCE,
        sourceUrl,
        observedAt: date,
      });
      const existing = seen.get(rowData.fingerprint);
      if (existing) {
        if (sameObservation(existing, rowData)) duplicates += 1;
        else rejected.push({ rowNumber, detail: `Observación duplicada con valores distintos para ${market}.` });
        continue;
      }
      seen.set(rowData.fingerprint, rowData);
      accepted.push(rowData);
    }
  }

  return { accepted, rejected, duplicates };
}

function headerIndex(
  headers: string[],
  alternatives: string[],
): number | undefined {
  const index = headers.findIndex((header) => alternatives.includes(normalized(header)));
  return index < 0 ? undefined : index;
}

function parseColumnarSheet(
  worksheet: ExcelJS.Worksheet,
  sourceUrl: string,
  now: Date,
): SipsaWorkbookImport | null {
  for (let headerRow = 1; headerRow <= Math.min(worksheet.rowCount, 10); headerRow += 1) {
    const header = worksheet.getRow(headerRow);
    const headers = Array.from(
      { length: header.cellCount },
      (_, index) => cellText(header.getCell(index + 1)),
    );
    const productColumn = headerIndex(headers, [
      "producto",
      "nombre del producto",
      "producto/variedad",
      "producto / variedad",
    ]);
    const marketColumn = headerIndex(headers, ["mercado", "mercado mayorista", "plaza", "ciudad"]);
    const dateColumn = headerIndex(headers, ["fecha", "fecha de observacion", "fecha de publicacion"]);
    const unitColumn = headerIndex(headers, ["unidad", "unidad de medida"]);
    const priceColumn = headerIndex(headers, ["precio", "precio cop", "valor", "precio promedio"]);
    const minColumn = headerIndex(headers, ["precio minimo", "minimo", "valor minimo"]);
    const maxColumn = headerIndex(headers, ["precio maximo", "maximo", "valor maximo"]);
    if (
      productColumn === undefined ||
      marketColumn === undefined ||
      dateColumn === undefined ||
      unitColumn === undefined ||
      (priceColumn === undefined && (minColumn === undefined || maxColumn === undefined))
    ) {
      continue;
    }

    const categoryColumn = headerIndex(headers, ["categoria", "grupo"]);
    const varietyColumn = headerIndex(headers, ["variedad"]);
    const presentationColumn = headerIndex(headers, ["presentacion", "empaque"]);
    const accepted: SipsaPriceRow[] = [];
    const rejected: SipsaRejectedRow[] = [];
    let duplicates = 0;
    const seen = new Map<string, SipsaPriceRow>();

    for (let rowNumber = headerRow + 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
      const row = worksheet.getRow(rowNumber);
      const field = (index: number | undefined) =>
        index === undefined ? "" : cellText(row.getCell(index + 1));
      const productName = field(productColumn);
      const market = field(marketColumn);
      const unit = field(unitColumn);
      const sourceCategory = field(categoryColumn) || null;
      const variety = field(varietyColumn) || null;
      const presentation = field(presentationColumn) || null;
      const observedAt = parseDate(cellValue(row.getCell(dateColumn + 1)), now);
      const price = priceColumn === undefined ? null : parsePrice(cellValue(row.getCell(priceColumn + 1)));
      const minimum = minColumn === undefined ? null : parsePrice(cellValue(row.getCell(minColumn + 1)));
      const maximum = maxColumn === undefined ? null : parsePrice(cellValue(row.getCell(maxColumn + 1)));

      if (!productName && !market && !unit) continue;
      const fieldError = validFields(productName, market, unit, sourceCategory, variety, presentation);
      if (fieldError) {
        rejected.push({ rowNumber, detail: fieldError });
        continue;
      }
      if (!observedAt) {
        rejected.push({ rowNumber, detail: "Fecha inválida o posterior a hoy." });
        continue;
      }
      if (price === "invalid" || minimum === "invalid" || maximum === "invalid") {
        rejected.push({ rowNumber, detail: "Precio inválido; usa pesos enteros positivos." });
        continue;
      }
      const isSinglePrice = price !== null && minimum === null && maximum === null;
      const isRange = price === null && minimum !== null && maximum !== null;
      if (!isSinglePrice && !isRange) {
        rejected.push({ rowNumber, detail: "Indica un precio o un rango mínimo y máximo completo." });
        continue;
      }
      if (isRange && (minimum as number) > (maximum as number)) {
        rejected.push({ rowNumber, detail: "El precio mínimo no puede superar el máximo." });
        continue;
      }

      const rowData = buildRow({
        productName,
        sourceCategory,
        variety,
        presentation,
        market,
        unit,
        priceCOP: isSinglePrice ? price as number : null,
        minPriceCOP: isRange ? minimum as number : null,
        maxPriceCOP: isRange ? maximum as number : null,
        source: SIPSA_SOURCE,
        sourceUrl,
        observedAt,
      });
      const existing = seen.get(rowData.fingerprint);
      if (existing) {
        if (sameObservation(existing, rowData)) duplicates += 1;
        else rejected.push({ rowNumber, detail: "Observación duplicada con valores distintos." });
        continue;
      }
      seen.set(rowData.fingerprint, rowData);
      accepted.push(rowData);
    }

    return { accepted, rejected, duplicates };
  }
  return null;
}

function sameObservation(left: SipsaPriceRow, right: SipsaPriceRow): boolean {
  return left.productName === right.productName &&
    left.sourceCategory === right.sourceCategory &&
    left.variety === right.variety &&
    left.presentation === right.presentation &&
    left.market === right.market &&
    left.unit === right.unit &&
    left.priceCOP === right.priceCOP &&
    left.minPriceCOP === right.minPriceCOP &&
    left.maxPriceCOP === right.maxPriceCOP &&
    left.sourceUrl === right.sourceUrl &&
    left.observedAt.getTime() === right.observedAt.getTime();
}

export async function parseSipsaWorkbook(
  buffer: Buffer,
  sourceUrl: string,
  now = new Date(),
): Promise<SipsaWorkbookImport> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(sourceUrl);
  } catch {
    throw new Error("Indica la URL oficial del anexo SIPSA.");
  }
  if (
    parsedUrl.protocol !== "https:" ||
    parsedUrl.hostname !== "www.dane.gov.co" ||
    !parsedUrl.pathname.includes("/files/operaciones/SIPSA/")
  ) {
    throw new Error("La fuente debe ser un anexo publicado en dane.gov.co/files/operaciones/SIPSA/.");
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(new Uint8Array(buffer).buffer);
  const seen = new Map<string, SipsaPriceRow>();
  const rejected: SipsaRejectedRow[] = [];
  let duplicates = 0;
  let compatible = false;
  for (const worksheet of workbook.worksheets) {
    if (worksheet.state !== "visible") continue;
    const parsed = parseWideSipsaSheet(worksheet, sourceUrl, now)
      ?? parseColumnarSheet(worksheet, sourceUrl, now);
    if (!parsed) continue;
    compatible = true;
    duplicates += parsed.duplicates;
    for (const error of parsed.rejected) rejected.push(error);
    for (const row of parsed.accepted) {
      const previous = seen.get(row.fingerprint);
      if (!previous) seen.set(row.fingerprint, row);
      else if (sameObservation(previous, row)) duplicates++;
      else throw new Error(`Precios incompatibles entre hojas para ${row.productName} en ${row.market}.`);
    }
  }
  if (compatible) return { accepted: [...seen.values()], rejected, duplicates };
  throw new Error("El archivo no contiene una hoja con el formato diario SIPSA ni columnas compatibles.");
}

export function planSipsaImport(
  incoming: SipsaPriceRow[],
  existing: SipsaPriceRow[],
): SipsaImportPlan {
  const existingByFingerprint = new Map(existing.map((row) => [row.fingerprint, row]));
  const toCreate: SipsaPriceRow[] = [];
  const toUpdate: SipsaPriceRow[] = [];
  let unchanged = 0;

  for (const row of incoming) {
    const previous = existingByFingerprint.get(row.fingerprint);
    if (!previous) {
      toCreate.push(row);
    } else if (sameObservation(previous, row)) {
      unchanged += 1;
    } else {
      toUpdate.push(row);
    }
  }
  return { toCreate, toUpdate, unchanged };
}

export type SipsaImportDatabase = {
  findExisting(fingerprints: string[]): Promise<SipsaPriceRow[]>;
  createMany(rows: SipsaPriceRow[]): Promise<number>;
  update(row: SipsaPriceRow): Promise<void>;
};

export async function persistSipsaPrices(
  parsed: SipsaWorkbookImport,
  database: SipsaImportDatabase,
): Promise<SipsaWorkbookImport & { imported: number }> {
  if (parsed.accepted.length === 0) {
    return { ...parsed, imported: 0 };
  }
  const existing = await database.findExisting(parsed.accepted.map(({ fingerprint }) => fingerprint));
  const plan = planSipsaImport(parsed.accepted, existing);
  const created = plan.toCreate.length
    ? await database.createMany(plan.toCreate)
    : 0;
  for (const row of plan.toUpdate) {
    await database.update(row);
  }

  const imported = created + plan.toUpdate.length;
  return {
    accepted: parsed.accepted,
    rejected: parsed.rejected,
    duplicates:
      parsed.duplicates +
      plan.unchanged +
      plan.toCreate.length -
      created,
    imported,
  };
}
