import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getDispatchDateFilter } from "../orders/dispatch-report";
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
type Daily = { date: string; kind: string; sold: string; collected: string; due: string };
type ProductTotal = { name: string; unit: string; quantity: Prisma.Decimal };

export async function cashReport(db: PrismaClient, ownerId: string, { from, to, dates, range }: Period, page?: number) {
  // PostgreSQL stores Prisma timestamps in UTC. Keep the indexed predicates in UTC
  // and convert only the grouping keys to Colombian calendar days.
  const orders = Prisma.sql`o."producerId" = ${ownerId} AND o.status = 'ACCEPTED'`;
  const sold = Prisma.sql`s."ownerId" = ${ownerId} AND s."voidedAt" IS NULL`;
  const orderPeriod = Prisma.sql`${orders} AND o."decidedAt" >= ${range.gte} AND o."decidedAt" < ${range.lt}`;
  const salePeriod = Prisma.sql`${sold} AND s."soldOn" BETWEEN ${from}::date AND ${to}::date`;
  // ROUND on positive numeric values matches the per-order whole-peso rule.
  const amount = Prisma.sql`(ROUND(o."requestedQuantity" * o."priceCOP") + COALESCE(d."costCOP", 0))`;
  const [totals, products, entries] = await db.$transaction([
    db.$queryRaw<Daily[]>`
      WITH movements(day,kind,sold,collected,due) AS (
        SELECT (o."decidedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Bogota')::date,
          'order', ${amount}, 0, GREATEST(0, ${amount} - COALESCE(r."amountCOP",0))
        FROM "Order" o LEFT JOIN "OrderDeliveryDetails" d ON d."orderId" = o.id
          LEFT JOIN "OrderPaymentReceipt" r ON r."orderId" = o.id
        WHERE ${orderPeriod}
        UNION ALL
        SELECT (r."confirmedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Bogota')::date,
          'receipt', 0, r."amountCOP", 0
        FROM "OrderPaymentReceipt" r JOIN "Order" o ON o.id = r."orderId"
        WHERE ${orders} AND r."confirmedAt" >= ${range.gte} AND r."confirmedAt" < ${range.lt}
        UNION ALL
        SELECT s."soldOn", 'sale', s.total,
          s.received - COALESCE((SELECT SUM(p.amount) FROM "SalePayment" p WHERE p."saleId" = s.id),0),
          s.total - s.received
        FROM "ExternalSale" s WHERE ${salePeriod}
        UNION ALL
        SELECT (p."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Bogota')::date,
          'payment', 0, p.amount, 0
        FROM "SalePayment" p JOIN "ExternalSale" s ON s.id = p."saleId"
        WHERE ${sold} AND p."createdAt" >= ${range.gte} AND p."createdAt" < ${range.lt}
        UNION ALL
        SELECT day, CASE WHEN income THEN 'other' ELSE 'expense' END, 0, amount, 0
        FROM "CashEntry" WHERE "ownerId" = ${ownerId} AND "voidedAt" IS NULL
          AND day BETWEEN ${from}::date AND ${to}::date
      )
      SELECT to_char(day,'YYYY-MM-DD') AS date, kind, SUM(sold)::text AS sold,
        SUM(collected)::text AS collected, SUM(due)::text AS due
      FROM movements GROUP BY day, kind
    `,
    db.$queryRaw<ProductTotal[]>`
      SELECT name, unit, SUM(quantity) AS quantity FROM (
        SELECT o."productName" AS name, o.unit, o."requestedQuantity" AS quantity
        FROM "Order" o WHERE ${orderPeriod}
        UNION ALL
        SELECT l.name, l.unit, l.quantity FROM "ExternalSaleLine" l
        JOIN "ExternalSale" s ON s.id = l."saleId" WHERE ${salePeriod}
      ) AS items GROUP BY name, unit ORDER BY name, unit
    `,
    db.cashEntry.findMany({ where: { ownerId, day: dates }, orderBy: [{ day: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      ...(page ? { skip: (page - 1) * 20, take: 21 } : {}),
      select: { id: true, category: true, crop: true, day: true, income: true, amount: true, voidedAt: true } }),
  ], { isolationLevel: "RepeatableRead" });
  const daily = new Map<string, { sales: bigint; cash: bigint; expenses: bigint }>();
  let outstanding = zero, orderSales = zero, externalSales = zero, initial = zero;
  let orderCash = zero, installments = zero, other = zero, expenses = zero;
  for (const t of totals) {
    const row = daily.get(t.date) ?? { sales: zero, cash: zero, expenses: zero };
    const collected = BigInt(t.collected);
    const soldAmount = BigInt(t.sold);
    outstanding += BigInt(t.due);
    row.sales += soldAmount;
    if (t.kind === "expense") {
      row.expenses += collected;
      expenses += collected;
    } else {
      row.cash += collected;
      if (t.kind === "order") orderSales += soldAmount;
      if (t.kind === "sale") { externalSales += soldAmount; initial += collected; }
      if (t.kind === "receipt") orderCash += collected;
      if (t.kind === "payment") installments += collected;
      if (t.kind === "other") other += collected;
    }
    daily.set(t.date, row);
  }
  const income = orderCash + initial + installments + other;
  const summary = {
    "Ventas totales": orderSales + externalSales, "Entradas de dinero": income, "Gastos": expenses,
    "Flujo neto": income - expenses, "Por cobrar hoy de estas ventas": outstanding,
    "Pedidos aceptados": orderSales, "Ventas externas": externalSales, "Pedidos cobrados": orderCash,
    "Contado y pagos iniciales": initial, "Abonos recibidos": installments, "Otros ingresos": other,
  };
  return { from, to, summary, entries, products,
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
