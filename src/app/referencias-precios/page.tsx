import { unstable_cache } from "next/cache";
import { marketMedian, formatSipsaPrice } from "@/features/sipsa/sipsa-prices";
import Link from "next/link";
import {
  getSipsaReferenceOptions,
  listSipsaReferences,
  type SipsaReferenceFilters,
} from "@/features/sipsa/sipsa-queries";
import { SipsaPriceTable } from "@/features/sipsa/sipsa-price-table";

type SearchParams = Record<string, string | string[] | undefined>;

function oneParam(params: SearchParams, key: string): string {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 120) ?? "";
}

function parseDateFilter(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? date
    : null;
}

// Only public filter labels are shared. Prices and freshness always come from the current query.
const publicOptions = unstable_cache(getSipsaReferenceOptions, ["sipsa-options-v1"], { revalidate: 3600 });

export const dynamic = "force-dynamic";

export default async function SipsaReferencesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const product = oneParam(params, "producto");
  const variety = oneParam(params, "variedad");
  const presentation = oneParam(params, "presentacion");
  const market = oneParam(params, "mercado");
  const fromValue = oneParam(params, "desde");
  const throughValue = oneParam(params, "hasta");
  const freshnessValue = oneParam(params, "actualidad");
  const freshness: SipsaReferenceFilters["freshness"] =
    freshnessValue === "reciente"
      ? "recent"
      : freshnessValue === "antiguo"
        ? "stale"
        : "all";
  const from = fromValue ? parseDateFilter(fromValue) : null;
  const through = throughValue ? parseDateFilter(throughValue) : null;
  const dateFilterError =
    Boolean(fromValue && !from) ||
    Boolean(throughValue && !through) ||
    Boolean(from && through && from > through);
  const filters: SipsaReferenceFilters = {
    product,
    variety,
    presentation,
    market,
    from: dateFilterError ? null : from,
    through: dateFilterError ? null : through,
    freshness,
  };
  const pageValue = Number(oneParam(params, "pagina"));
  const requestedPage = Number.isSafeInteger(pageValue) && pageValue > 0
    ? pageValue
    : 1;
  const [options, result] = await Promise.all([
    publicOptions(),
    listSipsaReferences({ filters, page: requestedPage }),
  ]);
  const median = product && result.totalPages === 1 ? marketMedian(result.rows) : null;
  const queryForPage = (page: number) => {
    const query = new URLSearchParams();
    if (product) query.set("producto", product);
    if (variety) query.set("variedad", variety);
    if (presentation) query.set("presentacion", presentation);
    if (market) query.set("mercado", market);
    if (fromValue) query.set("desde", fromValue);
    if (throughValue) query.set("hasta", throughValue);
    if (freshnessValue) query.set("actualidad", freshnessValue);
    if (page > 1) query.set("pagina", String(page));
    const queryString = query.toString();
    return queryString ? `/referencias-precios?${queryString}` : "/referencias-precios";
  };

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
      <Link
        className="inline-flex min-h-11 items-center font-semibold text-emerald-900 underline"
        href="/"
      >
        Volver al inicio
      </Link>
      <header className="max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-800">
          Referencias SIPSA · DANE
        </p>
        <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">
          Precios mayoristas de referencia
        </h1>
        <p className="mt-3 text-slate-700">
          Compara la última observación publicada para cada producto, variedad o
          presentación exacta y mercado. Conservamos la unidad informada por la
          fuente; no convertimos bultos ni suponemos equivalencias.
        </p>
        <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
          Son datos orientativos, no una cotización garantizada ni necesariamente
          actual. El precio de tu oferta sigue siendo el que tú escribes y
          confirmas; consultar esta página no lo modifica.
        </p>
      </header>

      <section aria-labelledby="filters-title" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <h2 className="text-xl font-semibold" id="filters-title">Filtrar observaciones</h2>
        <form action="/referencias-precios" className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" method="get">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium" htmlFor="producto">
              Producto, variedad o presentación
            </label>
            <input
              autoComplete="off"
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3"
              defaultValue={product}
              id="producto"
              list="sipsa-productos"
              maxLength={120}
              name="producto"
              placeholder="Escribe o elige el nombre publicado"
            />
            <datalist id="sipsa-productos">
              {options.products.map((name) => <option key={name} value={name} />)}
            </datalist>
          </div>
          <div>
            <label className="block text-sm font-medium" htmlFor="variedad">Variedad (si está separada)</label>
            <input
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3"
              defaultValue={variety}
              id="variedad"
              maxLength={120}
              name="variedad"
            />
          </div>
          <div>
            <label className="block text-sm font-medium" htmlFor="presentacion">Presentación (si está separada)</label>
            <input
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3"
              defaultValue={presentation}
              id="presentacion"
              maxLength={120}
              name="presentacion"
            />
          </div>
          <div>
            <label className="block text-sm font-medium" htmlFor="mercado">Mercado</label>
            <select
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
              defaultValue={market}
              id="mercado"
              name="mercado"
            >
              <option value="">Todos los mercados</option>
              {options.markets.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium" htmlFor="desde">Fecha desde</label>
            <input
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3"
              defaultValue={fromValue}
              id="desde"
              name="desde"
              type="date"
            />
          </div>
          <div>
            <label className="block text-sm font-medium" htmlFor="hasta">Fecha hasta</label>
            <input
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3"
              defaultValue={throughValue}
              id="hasta"
              name="hasta"
              type="date"
            />
          </div>
          <div>
            <label className="block text-sm font-medium" htmlFor="actualidad">Actualidad del dato</label>
            <select
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
              defaultValue={freshnessValue}
              id="actualidad"
              name="actualidad"
            >
              <option value="">Cualquier fecha</option>
              <option value="reciente">Reciente (hasta 48 horas)</option>
              <option value="antiguo">Dato antiguo (más de 48 horas)</option>
            </select>
          </div>
          <div className="flex items-end gap-3 sm:col-span-2 lg:col-span-4">
            <button className="min-h-11 rounded-xl bg-emerald-800 px-5 font-semibold text-white hover:bg-emerald-900" type="submit">
              Aplicar filtros
            </button>
            <Link prefetch={false} className="inline-flex min-h-11 items-center font-semibold text-emerald-900 underline" href="/referencias-precios">
              Limpiar filtros
            </Link>
          </div>
        </form>
        {dateFilterError && (
          <p className="mt-3 text-sm text-red-800" role="alert">
            Revisa las fechas: usa fechas válidas y la fecha inicial debe ser anterior a la final.
          </p>
        )}
      </section>

      <section aria-labelledby="results-title" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-semibold" id="results-title">Recomendaciones por mercado</h2>
          {result.total > 0 && (
            <p className="text-sm text-slate-700">
              {result.total.toLocaleString("es-CO")} combinaciones · página {result.currentPage} de {result.totalPages}
            </p>
          )}
        </div>
        {result.rows.length ? (
          <>
            {median && <p className="rounded-xl bg-surface-accent p-4 text-primary">
              Mediana de {median.count} mercados para {result.rows[0].productName} · <strong>{formatSipsaPrice({ ...median, minPriceCOP: null, maxPriceCOP: null })} por {median.unit}</strong>. Solo incluye precios individuales recientes del mismo día.
            </p>}
            <SipsaPriceTable rows={result.rows} />
            {result.totalPages > 1 && (
              <nav aria-label="Paginación de precios" className="flex justify-between">
                {result.currentPage > 1 ? (
                  <Link
                    className="inline-flex min-h-11 items-center font-semibold text-emerald-900 underline"
                    href={queryForPage(result.currentPage - 1)}
                  >
                    Página anterior
                  </Link>
                ) : <span />}
                {result.currentPage < result.totalPages && (
                  <Link
                    className="inline-flex min-h-11 items-center font-semibold text-emerald-900 underline"
                    href={queryForPage(result.currentPage + 1)}
                  >
                    Página siguiente
                  </Link>
                )}
              </nav>
            )}
          </>
        ) : options.products.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-700">
            Aún no hay observaciones cargadas. No mostramos precios de ejemplo:
            cada registro debe provenir de un anexo oficial importado por un operador.
          </p>
        ) : (
          <p className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-700">
            No encontramos observaciones para estos filtros. SIPSA puede omitir
            días sin publicación. Prueba otro mercado, producto o fecha.
            {product.includes(" ") && <Link prefetch={false} className="block py-3 font-bold text-primary underline" href={`/referencias-precios?producto=${encodeURIComponent(product.split(" ")[0])}`}>
              Consultar otras variedades de {product.split(" ")[0]} en todos los mercados
            </Link>}
          </p>
        )}
      </section>

      <section aria-labelledby="source-title" className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold" id="source-title">Fuente y contexto</h2>
        <p className="mt-2 text-sm text-slate-700">
          El DANE publica boletines diarios SIPSA, aunque su calendario indica
          que algunos sábados, domingos y festivos no hay publicación. La actualización está programada de lunes a viernes y depende de la disponibilidad del anexo oficial. La fecha mostrada es la fecha observada y
          los datos de más de 48 horas se marcan como antiguos.
        </p>
        <a
          className="mt-3 inline-flex min-h-11 items-center font-semibold text-emerald-900 underline"
          href="https://www.dane.gov.co/index.php/estadisticas-por-tema/agropecuario/sistema-de-informacion-de-precios-sipsa/componente-precios-mayoristas"
          rel="noreferrer"
          target="_blank"
        >
          Consultar boletines oficiales SIPSA del DANE
        </a>
        <p className="mt-2 text-sm text-slate-600">
          El precio de referencia no predice el precio de tu cosecha ni considera
          calidad, transporte, volumen o negociación entre las partes.
        </p>
      </section>
    </main>
  );
}
