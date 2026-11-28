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
