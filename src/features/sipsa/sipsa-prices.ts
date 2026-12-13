export type SipsaPriceAmount = {
  priceCOP: number | null;
  minPriceCOP: number | null;
  maxPriceCOP: number | null;
};

export type SipsaPriceFreshness = "reciente" | "antiguo";

export const SIPSA_PRICE_FRESHNESS_HOURS = 48;

const copFormatter = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

export function formatSipsaPrice(amount: SipsaPriceAmount): string {
  if (amount.priceCOP !== null) return copFormatter.format(amount.priceCOP);
  if (amount.minPriceCOP !== null && amount.maxPriceCOP !== null) {
    return `${copFormatter.format(amount.minPriceCOP)}–${copFormatter.format(amount.maxPriceCOP)}`;
  }
  return "Sin precio publicado";
}

export function getSipsaPriceFreshness(
  observedAt: Date | null,
  now = new Date(),
  maxAgeHours = SIPSA_PRICE_FRESHNESS_HOURS,
): SipsaPriceFreshness | "sin-dato" {
  if (!observedAt || !Number.isFinite(observedAt.getTime())) return "sin-dato";
  const age = now.getTime() - observedAt.getTime();
  return age >= 0 && age <= maxAgeHours * 60 * 60 * 1000
    ? "reciente"
    : "antiguo";
}

export function formatSipsaDate(date: Date): string {
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

// Solo compara precios puntuales de una misma presentación y fecha.
export function marketMedian(rows: Array<SipsaPriceAmount & {
  productName: string;
  variety: string | null;
  presentation: string | null;
  unit: string;
  observedAt: Date;
}>, now = new Date()) {
  const first = rows[0];
  if (!first || getSipsaPriceFreshness(first.observedAt, now) !== "reciente") return null;
  if (rows.some(row => row.productName !== first.productName ||
    row.variety !== first.variety || row.presentation !== first.presentation ||
    row.unit !== first.unit || row.observedAt.getTime() !== first.observedAt.getTime())) return null;
  const prices = rows.flatMap(row => row.priceCOP === null ? [] : [row.priceCOP]).sort((a,b) => a-b);
  if (prices.length < 2) return null;
  const middle = Math.floor(prices.length / 2);
  const priceCOP = (prices[middle] + prices[Math.floor((prices.length - 1) / 2)]) / 2;
  return { priceCOP, count: prices.length, unit: first.unit };
}
