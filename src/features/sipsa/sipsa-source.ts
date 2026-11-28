export const SIPSA_OFFICIAL_PAGE =
  "https://www.dane.gov.co/index.php/estadisticas-por-tema/agropecuario/sistema-de-informacion-de-precios-sipsa/componente-precios-mayoristas";
export const SIPSA_MAX_WORKBOOK_BYTES = 25 * 1024 * 1024;
const SIPSA_ORIGIN = "https://www.dane.gov.co";
const MONTHS: Record<string, number> = {
  ene: 0,
  feb: 1,
  mar: 2,
  abr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  ago: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dic: 11,
};

export type SipsaAnnex = {
  url: string;
  publishedAt: Date;
};

type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

function annexDate(url: URL): Date | null {
  const filename = url.pathname.split("/").pop() ?? "";
  const match = filename.match(
    /^anex-SIPSADiario-(\d{1,2})(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)(\d{4})\.xlsx$/i,
  );
  if (!match) return null;

  const month = MONTHS[match[2].toLocaleLowerCase("es-CO")];
  if (month === undefined) return null;
  const day = Number(match[1]);
  const year = Number(match[3]);
  const date = new Date(Date.UTC(year, month, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function hrefsFromHtml(html: string): string[] {
  const hrefs: string[] = [];
  const anchor = /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))[^>]*>/giu;
  for (const match of html.matchAll(anchor)) {
    const href = match[1] ?? match[2] ?? match[3];
    if (href) hrefs.push(href.replace(/&amp;/gi, "&"));
  }
  return hrefs;
}

export function findLatestSipsaAnnex(html: string): SipsaAnnex {
  const annexes = hrefsFromHtml(html).flatMap((href) => {
    let url: URL;
    try {
      url = new URL(href, SIPSA_ORIGIN);
    } catch {
      return [];
    }

    if (
      url.origin !== SIPSA_ORIGIN ||
      url.search ||
      url.hash ||
      !url.pathname.startsWith("/files/operaciones/SIPSA/")
    ) {
      return [];
    }

    const publishedAt = annexDate(url);
    return publishedAt ? [{ url: url.toString(), publishedAt }] : [];
  });

  annexes.sort(
    (left, right) =>
      right.publishedAt.getTime() - left.publishedAt.getTime() ||
      left.url.localeCompare(right.url),
  );
  const latest = annexes[0];
  if (!latest) {
    throw new Error(
      "No se encontró un anexo XLSX diario válido en la página oficial del DANE.",
    );
  }
  return latest;
}

function assertOfficialAnnexUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("La URL del anexo SIPSA no es válida.");
  }
  if (
    url.origin !== SIPSA_ORIGIN ||
    url.search ||
    url.hash ||
    !url.pathname.startsWith("/files/operaciones/SIPSA/") ||
    !annexDate(url)
  ) {
    throw new Error("El anexo debe ser un XLSX diario publicado por el DANE.");
  }
  return url;
}

function assertDaneResponseUrl(response: Response): void {
  if (response.url && new URL(response.url).origin !== SIPSA_ORIGIN) {
    throw new Error("La respuesta del DANE redirigió fuera del dominio oficial.");
  }
}

export async function discoverLatestSipsaAnnex(
  fetchImpl: FetchLike = fetch,
): Promise<SipsaAnnex> {
  const response = await fetchImpl(SIPSA_OFFICIAL_PAGE, {
    headers: { accept: "text/html" },
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`La página oficial del DANE respondió HTTP ${response.status}.`);
  }
  assertDaneResponseUrl(response);
  const html = await response.text();
  return findLatestSipsaAnnex(html);
}

export async function downloadSipsaAnnex(
  value: string,
  fetchImpl: FetchLike = fetch,
): Promise<Buffer> {
  const url = assertOfficialAnnexUrl(value);
  const response = await fetchImpl(url, {
    headers: {
      accept: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`El anexo oficial respondió HTTP ${response.status}.`);
  }
  assertDaneResponseUrl(response);

  const contentLength = response.headers.get("content-length");
  if (contentLength && Number(contentLength) > SIPSA_MAX_WORKBOOK_BYTES) {
    throw new Error("El anexo SIPSA supera el límite de 25 MB.");
  }
  if (!response.body) {
    throw new Error("La respuesta del DANE no contiene el archivo XLSX.");
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value: chunk } = await reader.read();
      if (done) break;
      size += chunk.byteLength;
      if (size > SIPSA_MAX_WORKBOOK_BYTES) {
        await reader.cancel();
        throw new Error("El anexo SIPSA supera el límite de 25 MB.");
      }
      chunks.push(chunk);
    }
  } finally {
    reader.releaseLock();
  }

  const workbook = Buffer.concat(chunks);
  if (workbook.length < 4 || workbook[0] !== 0x50 || workbook[1] !== 0x4b) {
    throw new Error("La respuesta oficial no es un archivo XLSX válido.");
  }
  return workbook;
}
