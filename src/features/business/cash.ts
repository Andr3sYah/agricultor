import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getDispatchDateFilter } from "../orders/dispatch-report";
import { calculateUnitPriceTotal } from "../unit-converter/agricultural-units";
import { today } from "./sale";
import { unitName } from "./quote";

export function period(from: string, to: string) {
  const range = getDispatchDateFilter(from, to);
  if (!range?.gte || !range.lt || from < "2000-01-01" || to > today() ||
      range.lt.getTime() - range.gte.getTime() > 31 * 86400000) return null;
  return { from, to, range, dates: { gte: new Date(from), lte: new Date(to) } };
}
type Period = NonNullable<ReturnType<typeof period>>;
const zero = BigInt(0);
const dateOnly = (date: Date) => date.toISOString().slice(0,10);
const localDay = (date: Date) => dateOnly(new Date(date.getTime() - 5 * 3600000));

export async function cashReport(db: PrismaClient, ownerId: string, { from, to, dates, range }: Period) {
  const accepted = { producerId: ownerId, status: "ACCEPTED" as const };
  const active = { ownerId, voidedAt: null };
  const [orders, receipts, sales, payments, entries] = await db.$transaction([
    db.order.findMany({ where: { ...accepted, decidedAt: range }, select: {
      decidedAt: true, requestedQuantity: true, unit: true, productName: true, priceCOP: true,
      deliveryDetails: { select: { costCOP: true } }, paymentReceipt: { select: { amountCOP: true } },
    } }),
    db.orderPaymentReceipt.findMany({ where: { confirmedAt: range, order: accepted }, select: { amountCOP: true, confirmedAt: true } }),
    db.externalSale.findMany({ where: { ...active, soldOn: dates }, select: {
      soldOn: true, total: true, received: true, payments: { select: { amount: true } },
      lines: { select: { name: true, unit: true, quantity: true } },
    } }),
    db.salePayment.findMany({ where: { createdAt: range, sale: active }, select: { amount: true, createdAt: true } }),
    db.cashEntry.findMany({ where: { ownerId, day: dates }, orderBy: [{ day: "desc" }, { createdAt: "desc" }],
      select: { id: true, category: true, crop: true, day: true, income: true, amount: true, voidedAt: true } }),
  ], { isolationLevel: "RepeatableRead" });
  const products = new Map<string, { name: string; unit: string; quantity: Prisma.Decimal }>();
  function add(name: string, unit: string, quantity: Prisma.Decimal) {
    const key = JSON.stringify([name, unit]);
    const previous = products.get(key);
    products.set(key, { name, unit, quantity: previous ? previous.quantity.plus(quantity) : quantity });
  }
  const daily = new Map<string, { sales: bigint; cash: bigint; expenses: bigint }>();
  function day(key: string) {
    const row = daily.get(key) ?? { sales: zero, cash: zero, expenses: zero };
    daily.set(key, row);
    return row;
  }
  let outstanding = zero, orderSales = zero, externalSales = zero, initial = zero;
  let orderCash = zero, installments = zero, other = zero, expenses = zero;
  for (const order of orders) {
    const base = calculateUnitPriceTotal(order.requestedQuantity.toString(), String(order.priceCOP));
    const total = BigInt(base.value!) + BigInt(order.deliveryDetails?.costCOP ?? 0);
    orderSales += total;
    day(localDay(order.decidedAt!)).sales += total;
    const due = total - (order.paymentReceipt?.amountCOP ?? zero);
    if (due > zero) outstanding += due;
    add(order.productName, order.unit, order.requestedQuantity);
  }
  for (const receipt of receipts) {
    orderCash += receipt.amountCOP;
    day(localDay(receipt.confirmedAt)).cash += receipt.amountCOP;
  }
  for (const sale of sales) {
    const upfront = sale.received - sale.payments.reduce((sum, payment) => sum + payment.amount, zero);
    initial += upfront;
    externalSales += sale.total;
    outstanding += sale.total - sale.received;
    const row = day(dateOnly(sale.soldOn));
    row.cash += upfront;
    row.sales += sale.total;
    for (const line of sale.lines) add(line.name, line.unit, line.quantity);
  }
  for (const payment of payments) {
    installments += payment.amount;
    day(localDay(payment.createdAt)).cash += payment.amount;
  }
  for (const entry of entries) {
    if (entry.voidedAt) continue;
    const row = day(dateOnly(entry.day));
    if (entry.income) {
      row.cash += entry.amount;
      other += entry.amount;
    } else {
      row.expenses += entry.amount;
      expenses += entry.amount;
    }
  }
  const income = orderCash + initial + installments + other;
  const summary = {
    "Ventas totales": orderSales + externalSales, "Entradas de dinero": income, "Gastos": expenses,
    "Flujo neto": income - expenses, "Por cobrar hoy de estas ventas": outstanding,
    "Pedidos aceptados": orderSales, "Ventas externas": externalSales, "Pedidos cobrados": orderCash,
    "Contado y pagos iniciales": initial, "Abonos recibidos": installments, "Otros ingresos": other,
  };
  return { from, to, summary, entries, products: [...products.values()],
    days: [...daily].sort(([a],[b]) => b.localeCompare(a)) };
}

function cell(value: string | bigint) {
  if (typeof value === "bigint") return value.toString();
  const clean = value.replace(/[\r\n\t]/g, " ");
  return '"' + (/^\s*[=+@-]/.test(clean) ? "'" : "") + clean.replaceAll('"','""') + '"';
}

export function cashCsv(report: Awaited<ReturnType<typeof cashReport>>) {
  return "\uFEFF" + [
    ["Desde", report.from, "Hasta", report.to],
    ["Concepto", "COP"], ...Object.entries(report.summary),
    [], ["Fecha","Ventas","Entradas","Gastos","Flujo neto"],
    ...report.days.map(([date,d]) => [date,d.sales,d.cash,d.expenses,d.cash-d.expenses]),
    [], ["Producto","Unidad","Cantidad"],
    ...report.products.map(p => [p.name,unitName(p.unit),p.quantity.toString().replace(".",",")]),
    [], ["Fecha","Movimiento","Categoría","Cultivo","COP","Estado"],
    ...report.entries.map(e => [dateOnly(e.day),e.income ? "Ingreso" : "Gasto",e.category,e.crop ?? "",e.amount,e.voidedAt ? "Anulado" : "Activo"]),
  ].map(row => row.map(cell).join(";")).join("\r\n");
}
