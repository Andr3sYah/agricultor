"use client";

import { PRODUCT_UNITS } from "../products/product-validation";
import { useState, type FormEvent } from "react";
import {
  calculateAgriculturalCosts,
  COST_CATEGORIES,
  type CalculatorField,
  type CalculatorResult,
  type CalculatorValues,
} from "@/features/calculator/agricultural-costs";

const initialValues: CalculatorValues = {
  productionQuantity: "",
  lossPercentage: "0",
  salePricePerUnit: "",
  seeds: "",
  supplies: "",
  labor: "",
  transport: "",
  postHarvest: "",
  other: "",
};

const copFormatter = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 2,
});
const percentFormatter = new Intl.NumberFormat("es-CO", {
  maximumFractionDigits: 1,
});
const quantityFormatter = new Intl.NumberFormat("es-CO", {
  maximumFractionDigits: 3,
});

function ResultSummary({ result }: { result: CalculatorResult }) {
  const items: { label: string; value: string; emphasis?: boolean }[] = [
    { label: "Costo total", value: copFormatter.format(result.totalCost) },
    {
      label: "Cantidad vendible (misma unidad)",
      value: quantityFormatter.format(result.sellableQuantity),
    },
    {
      label: "Pérdida estimada (misma unidad)",
      value: quantityFormatter.format(result.lossQuantity),
    },
    {
      label: "Costo por unidad vendible",
      value: copFormatter.format(result.unitCost),
    },
  ];
  if (result.expectedRevenue !== null && result.profit !== null) {
    items.push(
      { label: "Ingreso esperado", value: copFormatter.format(result.expectedRevenue) },
      {
        label: "Ganancia o pérdida",
        value: copFormatter.format(result.profit),
        emphasis: true,
      },
    );
  }

  return (
    <section
      aria-live="polite"
      aria-labelledby="results-title"
      className="rounded-2xl bg-emerald-50 p-5 sm:p-6"
    >
      <h2 className="text-xl font-semibold text-emerald-950" id="results-title">
        Resultado estimado
      </h2>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        {items.map(({ label, value, emphasis }) => (
          <div
            className={`rounded-xl p-4 ${emphasis ? "bg-emerald-900 text-white" : "bg-white text-slate-900"}`}
            key={label}
          >
            <dt className="text-sm font-medium">{label}</dt>
            <dd className="mt-1 text-xl font-semibold wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 rounded-xl border border-emerald-200 bg-white p-4 text-emerald-950">
        <p className="text-sm font-medium">Precio de equilibrio por unidad vendible</p>
        <p className="mt-1 text-xl font-semibold wrap-anywhere">
          {copFormatter.format(result.breakEvenUnitPrice)}
        </p>
        <p className="mt-2 text-sm">
          Redondeado hacia arriba a pesos enteros. La ganancia estimada no
          incluye impuestos ni otros cargos que no hayas registrado.
        </p>
      </div>
      {result.expectedRevenue === null ? (
        <p className="mt-4 text-sm text-emerald-950">
          Ingresa un precio de venta si quieres estimar tu ganancia.
        </p>
      ) : (
        <p className="mt-4 text-sm text-emerald-950">
          Margen sobre ingresos:{" "}
          <strong>
            {result.marginPercent === null
              ? "No calculable porque el ingreso esperado es $0."
              : `${percentFormatter.format(result.marginPercent)}%`}
          </strong>
        </p>
      )}
    </section>
  );
}

export function AgriculturalCostCalculator() {
  const [unit, setUnit] = useState("KG");
  const [base, setBase] = useState<{ values: CalculatorValues; result: CalculatorResult } | null>(null);
  const [values, setValues] = useState(initialValues);
  const [result, setResult] = useState<CalculatorResult | null>(null);
  const [errors, setErrors] = useState<
    Partial<Record<CalculatorField, string>>
  >({});
  const [submitted, setSubmitted] = useState(false);

  function updateValue(field: CalculatorField, value: string) {
    const updatedValues = { ...values, [field]: value };
    setValues(updatedValues);

    if (submitted) {
      const calculation = calculateAgriculturalCosts(updatedValues);
      setErrors(calculation.errors);
      setResult(calculation.result);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    const calculation = calculateAgriculturalCosts(values);
    setErrors(calculation.errors);
    setResult(calculation.result);
  }

  function amountField(
    field: CalculatorField,
    label: string,
    hint: string,
  ) {
    const error = submitted ? errors[field] : undefined;
    const inputId = `calculator-${field}`;
    const errorId = `${inputId}-error`;

    return (
      <div>
        <label className="block font-medium text-slate-900 sm:min-h-12" htmlFor={inputId}>
          {label}
        </label>
        <div className="mt-2 flex min-h-12 overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:ring-2 focus-within:ring-emerald-800">
          {field !== "lossPercentage" && (
            <span
              aria-hidden="true"
              className="flex items-center border-r border-slate-200 px-3 text-slate-600"
            >
              {field === "productionQuantity" ? "unid." : "$"}
            </span>
          )}
          <input
            aria-describedby={`${inputId}-hint${error ? ` ${errorId}` : ""}`}
            aria-invalid={Boolean(error)}
            className="min-w-0 flex-1 px-3 py-2 text-slate-950 outline-none"
            id={inputId}
            inputMode="decimal"
            onChange={(event) => updateValue(field, event.target.value)}
            type="text"
            maxLength={24}
            value={values[field]}
          />
          {field === "lossPercentage" && (
            <span
              aria-hidden="true"
              className="flex items-center border-l border-slate-200 px-3 text-slate-600"
            >
              %
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-slate-600" id={`${inputId}-hint`}>
          {hint}
        </p>
        {error && (
          <p className="mt-1 text-sm font-medium text-rose-800" id={errorId}>
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <form className="mt-6 space-y-8" noValidate onSubmit={handleSubmit}>
      <fieldset className="space-y-5">
        <legend className="text-lg font-semibold">Producción y venta</legend>
        <label className="block">Unidad para ambos escenarios<select className="mt-2 block w-full rounded-xl border p-3" value={unit} disabled={!!base} onChange={e => setUnit(e.target.value)}>{PRODUCT_UNITS.map(u => <option key={u.value} value={u.value}>{u.label}</option>)}</select></label>
        <p className="text-sm text-slate-700">
          Anota la cantidad cosechada y descuenta una pérdida estimada para
          calcular solo lo que podrías vender. Puedes dejar el precio pendiente.
        </p>
        <div className="grid gap-5 sm:grid-cols-2">
          {amountField(
            "productionQuantity",
            "Cantidad cosechada",
            "Usa la misma medida en toda la cuenta. Por ejemplo, 2,5 kilos.",
          )}
          {amountField(
            "lossPercentage",
            "Pérdida estimada",
            "Porcentaje que no podrás vender por selección, daño u otras mermas. Deja 0 si no aplica.",
          )}
          {amountField(
            "salePricePerUnit",
            "Precio de venta por unidad en pesos (opcional)",
            "Por ejemplo, 2.000 por cada kilo vendible.",
          )}
        </div>
      </fieldset>

      <fieldset className="space-y-5">
        <legend className="text-lg font-semibold">Costos de producción y venta</legend>
        <p className="text-sm text-slate-700">
          Escribe el costo total de esta cosecha en pesos. Incluye los gastos
          variables que correspondan; si un costo no aplica, déjalo vacío.
        </p>
        <div className="grid gap-5 sm:grid-cols-2">
          {COST_CATEGORIES.map(({ key, label }) => (
            <div key={key}>
              {amountField(key, label, "Costo total estimado en COP.")}
            </div>
          ))}
        </div>
      </fieldset>

      <button
        className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-800 px-5 py-3 font-semibold text-white hover:bg-emerald-900 sm:w-auto"
        type="submit"
      >
        Calcular costos y margen
      </button>

      {result && <ResultSummary result={result} />}
      {result && !base && <button type="button" className="min-h-12 font-bold underline" onClick={() => setBase({ values, result })}>Fijar escenario A y comparar</button>}
      {base && <section className="space-y-3 rounded-2xl border p-4" aria-label="Comparación de escenarios">
        <h2 className="text-xl font-bold">Comparación de escenarios</h2>
        <p>Ajusta los campos de arriba para cambiar B. Ambos usan {PRODUCT_UNITS.find(u => u.value === unit)?.label.toLowerCase()}.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[base, { values, result }].map(({ values: v, result: r },i) => <div key={i} className="rounded-xl bg-emerald-50 p-3 wrap-anywhere">
            <h3 className="font-bold">Escenario {i ? "B" : "A"}</h3>
            <p>Producción {v.productionQuantity} · Merma {v.lossPercentage || "0"} %</p>
            <p>Transporte {v.transport || "0"} COP</p>
            <p>Precio {v.salePricePerUnit || "pendiente"}</p>
            {r && <>
              <p>Vendible {quantityFormatter.format(r.sellableQuantity)}</p>
              <p>Costo unitario {copFormatter.format(r.unitCost)}</p>
              <p>Equilibrio {copFormatter.format(r.breakEvenUnitPrice)}</p>
              <p>Margen {r.marginPercent === null ? "pendiente" : percentFormatter.format(r.marginPercent) + "%"}</p>
              <p>Ganancia {r.profit === null ? "pendiente" : copFormatter.format(r.profit)}</p>
            </>}
          </div>)}
        </div>
        {result?.profit != null && base.result.profit !== null && <p className="font-bold">Cambio en ganancia de A a B {copFormatter.format(result.profit - base.result.profit)}</p>}
        <button type="button" className="min-h-11 underline" onClick={() => setBase(null)}>Terminar comparación</button>
      </section>}
      {submitted && Object.keys(errors).length > 0 && (
        <p className="text-sm font-medium text-rose-800" role="status">
          Revisa los campos marcados para obtener el resultado.
        </p>
      )}
    </form>
  );
}
