import { parseProductPrice, parseProductQuantity, PRODUCT_UNITS } from "../products/product-validation";

export type StockItem = {
  minimum?: string;
  id: string;
  name: string;
  unit: string;
  stock: string;
  priceCOP: number | null;
};

export type QuoteLine = { item: StockItem; quantity: string; price: string };
export type Quote = { lines: QuoteLine[]; freight: string; discount: string };

const units = new Map<string, string>(PRODUCT_UNITS.map(({ value, label }) => [value, label]));
export function unitName(unit: string) {
  return units.get(unit) ?? unit;
}

const pesos = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
export function money(value: bigint | number) {
  return "$" + pesos.format(value);
}

export function quantityLabel(value: string) {
  return Number(value.replace(",", ".")).toLocaleString("es-CO", { maximumFractionDigits: 3 });
}

export function amountLabel(value: string, unit: string) {
  const plural = Number(value.replace(",", ".")) !== 1;
  const name = unit === "KG" ? "kg" : unitName(unit).toLowerCase() + (plural ? (unit === "UNIT" ? "es" : "s") : "");
  return quantityLabel(value) + " " + name;
}

function thousandths(value: string) {
  const parsed = parseProductQuantity(value);
  if (!parsed) return null;
  const [integer, fraction = ""] = parsed.split(".");
  return BigInt(integer + fraction.padEnd(3, "0"));
}

function optionalAmount(value: string) {
  if (!value.trim() || /^0+$/.test(value.trim())) return BigInt(0);
  const amount = parseProductPrice(value);
  return amount === null ? null : BigInt(amount);
}

export function lowStock(items: StockItem[], unit: string, threshold: string) {
  const limit = thousandths(threshold);
  if (limit === null) return null;
  return items.filter(item => item.unit === unit && thousandths(item.stock)! <= limit);
}

export function calculateQuote({ lines, freight, discount }: Quote) {
  const seen = new Set<string>();
  const amounts: bigint[] = [];
  let subtotal = BigInt(0);
  if (!lines.length) return { error: "Agrega al menos un producto." } as const;
  for (const { item, quantity, price } of lines) {
    if (seen.has(item.id)) return { error: "Ajusta la cantidad del producto repetido." } as const;
    seen.add(item.id);
    const count = thousandths(quantity);
    const available = thousandths(item.stock);
    const rate = parseProductPrice(price);
    if (!count) return { error: `Revisa la cantidad de ${item.name}. Usa hasta tres decimales.` } as const;
    if (available === null || count > available) return { error: `La cantidad de ${item.name} supera las existencias.` } as const;
    if (!rate) return { error: `Indica el precio por ${unitName(item.unit).toLowerCase()} de ${item.name} en pesos enteros.` } as const;
    // Redondeo al peso por renglón, sin perder precisión en el acumulado.
    const amount = (count * BigInt(rate) + BigInt(500)) / BigInt(1000);
    if (!amount) return { error: `El importe de ${item.name} debe alcanzar un peso.` } as const;
    amounts.push(amount);
    subtotal += amount;
  }
  const shipping = optionalAmount(freight);
  const reduction = optionalAmount(discount);
  if (shipping === null || reduction === null) return { error: "Usa pesos enteros sin signo en transporte y descuento." } as const;
  if (reduction > subtotal) return { error: "El descuento supera el subtotal de productos." } as const;
  return { amounts, subtotal, shipping, reduction, total: subtotal + shipping - reduction } as const;
}

const dateFormat = new Intl.DateTimeFormat("es-CO", {
  timeZone: "America/Bogota", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
});

export function quoteText(quote: Quote, shop: string, buyer: string, hours: number, issuedAt: Date) {
  const result = calculateQuote(quote);
  if ("error" in result) return null;
  const until = new Date(issuedAt.getTime() + hours * 3600000);
  return [
    "COTIZACIÓN · " + shop,
    buyer.trim() && "Para " + buyer.trim(),
    "Emitida el " + dateFormat.format(issuedAt),
    "Válida hasta el " + dateFormat.format(until) + " (Colombia)",
    ...quote.lines.map(({ item, quantity, price }, index) =>
      `• ${item.name} · ${amountLabel(quantity, item.unit)} × ${money(parseProductPrice(price)!)} = ${money(result.amounts[index])}`),
    "Subtotal " + money(result.subtotal),
    "Transporte " + money(result.shipping),
    "Descuento " + money(result.reduction),
    "TOTAL " + money(result.total) + " COP",
    "Sujeto a disponibilidad. Esta cotización no reserva productos.",
  ].filter(Boolean).join("\n");
}
