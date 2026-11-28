import {
  formatSipsaDate,
  formatSipsaPrice,
  getSipsaPriceFreshness,
} from "./sipsa-prices";

export type SipsaPriceTableRow = {
  id: string;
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

export function SipsaPriceTable({
  rows,
  now,
}: {
  rows: SipsaPriceTableRow[];
  now?: Date;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200">
      <table className="w-full min-w-[54rem] border-collapse text-left text-sm">
        <caption className="sr-only">
          Último precio SIPSA por producto, variedad, presentación y mercado.
        </caption>
        <thead className="bg-slate-50 text-slate-700">
          <tr>
            <th className="px-4 py-3 font-semibold" scope="col">Producto, variedad o presentación</th>
            <th className="px-4 py-3 font-semibold" scope="col">Mercado</th>
            <th className="px-4 py-3 font-semibold" scope="col">Referencia</th>
            <th className="px-4 py-3 font-semibold" scope="col">Unidad fuente</th>
            <th className="px-4 py-3 font-semibold" scope="col">Fecha</th>
            <th className="px-4 py-3 font-semibold" scope="col">Actualidad</th>
            <th className="px-4 py-3 font-semibold" scope="col">Fuente</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {rows.map((row) => {
            const freshness = getSipsaPriceFreshness(row.observedAt, now);
            return (
              <tr key={row.id} className="align-top">
                <td className="px-4 py-3">
                  <span className="font-semibold">{row.productName}</span>
                  {row.variety && <span className="block text-slate-700">Variedad: {row.variety}</span>}
                  {row.presentation && <span className="block text-slate-700">Presentación: {row.presentation}</span>}
                  {row.sourceCategory && <span className="block text-xs text-slate-500">{row.sourceCategory}</span>}
                </td>
                <td className="px-4 py-3">{row.market}</td>
                <td className="whitespace-nowrap px-4 py-3 font-semibold">
                  {formatSipsaPrice(row)}
                </td>
                <td className="whitespace-nowrap px-4 py-3">COP/{row.unit}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  <time dateTime={row.observedAt.toISOString().slice(0, 10)}>
                    {formatSipsaDate(row.observedAt)}
                  </time>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={
                      freshness === "reciente"
                        ? "rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-900"
                        : "rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-950"
                    }
                  >
                    {freshness === "reciente" ? "Reciente" : "Dato antiguo"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <a
                    className="font-semibold text-emerald-900 underline"
                    href={row.sourceUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {row.source}
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="px-4 py-2 text-xs text-slate-600 sm:hidden">
        Desliza la tabla horizontalmente para consultar todas las columnas.
      </p>
    </div>
  );
}
