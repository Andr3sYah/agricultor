import { createHash } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { parseProductPrice, parseProductQuantity } from "../products/product-validation";
import { calculateQuote } from "./quote";
import { channels, methods, today, type SaleInput } from "./sale";

export class SaleError extends Error {}
const changed = "El producto cambió o faltan existencias. Actualiza el inventario y revisa la venta.";

export async function recordSale(db: PrismaClient, ownerId: string, input: SaleInput) {
  const { customerId, operation, customer, channel, method, date, received, freight, discount, lines } = input;
  if (!/^[a-f0-9-]{36}$/.test(operation) || typeof customer !== "string" || customer.length > 80 ||
      !channels.includes(channel) || !methods.includes(method) || !/^\d{4}-\d\d-\d\d$/.test(date) ||
      date < "2000-01-01" || date > today() || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0,10) !== date || !/^\d{1,18}$/.test(received) ||
      !Array.isArray(lines) || !lines.length || lines.length > 100 ||
      typeof freight !== "string" || typeof discount !== "string") {
    throw new SaleError("Revisa los datos de la venta. Admite hasta 100 productos.");
  }
  const rows = lines.map(({ item, quantity, price }) => ({
    productId: item.id, name: item.name, unit: item.unit, quantity, price,
  })).sort((a,b) => a.productId < b.productId ? -1 : a.productId > b.productId ? 1 : 0);
  const fingerprint = createHash("sha256").update(JSON.stringify({
    customerId, customer, channel, method, date, received, freight, discount, rows,
  })).digest("hex");

  return db.$transaction(async tx => {
    // Serialize retries before checking stock, even when the first sale depleted it.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${ownerId + operation}, 0))`;
    const existing = await tx.externalSale.findUnique({ where: { ownerId_operation: { ownerId, operation } } });
    if (existing) {
      if (existing.fingerprint !== fingerprint || existing.voidedAt) throw new SaleError("Esta operación ya se procesó. Revisa el historial.");
      return existing.id;
    }
    const products = await tx.product.findMany({
      where: { ownerId, id: { in: rows.map(row => row.productId) } },
      select: { id: true, name: true, unit: true, availableQuantity: true, priceCOP: true },
    });
    const checked = rows.map(row => {
      const product = products.find(p => p.id === row.productId);
      if (!product || product.unit !== row.unit || product.name !== row.name) throw new SaleError(changed);
      return { item: { ...product, stock: product.availableQuantity.toString() }, quantity: row.quantity, price: row.price };
    });
    const result = calculateQuote({ lines: checked, freight, discount });
    if ("error" in result) throw new SaleError(result.error);
    const paid = BigInt(received);
    if (!result.total || paid > result.total) throw new SaleError("Revisa el valor recibido.");
    const account = typeof customerId === "string" && customerId
      ? await tx.businessCustomer.findFirst({ where: { id: customerId, ownerId, archived: false } })
      : null;
    if ((customerId || paid < result.total) && !account) throw new SaleError("Selecciona un cliente activo para el fiado.");
    const snapshots = rows.map(row => ({
      productId: row.productId, unit: row.unit, name: row.name,
      quantity: parseProductQuantity(row.quantity)!, priceCOP: parseProductPrice(row.price)!,
    }));
    for (const line of snapshots) {
      const updated = await tx.product.updateMany({
        where: { ownerId, id: line.productId, unit: line.unit, name: line.name, availableQuantity: { gte: line.quantity } },
        data: { availableQuantity: { decrement: line.quantity } },
      });
      if (!updated.count) throw new SaleError(changed);
    }
    const sale = await tx.externalSale.create({ data: {
      ownerId, operation, fingerprint, customerId: account?.id, customer: account?.name || customer.trim() || null, channel, method,
      soldOn: new Date(date), received: paid, total: result.total,
      freight: result.shipping, discount: result.reduction, lines: { create: snapshots },
    } });
    return sale.id;
  });
}

export async function voidSale(db: PrismaClient, ownerId: string, id: string) {
  return db.$transaction(async tx => {
    const updated = await tx.externalSale.updateMany({
      where: { id, ownerId, voidedAt: null }, data: { voidedAt: new Date() },
    });
    if (!updated.count) throw new SaleError("La venta ya fue anulada o no está disponible.");
    const sale = await tx.externalSale.findUniqueOrThrow({ where: { id }, include: { lines: { orderBy: { productId: "asc" } } } });
    if (await tx.salePayment.count({ where: { saleId: id } })) throw new SaleError("Revisa los abonos antes de anular.");
    for (const line of sale.lines) {
      const restored = await tx.product.updateMany({
        where: { id: line.productId, ownerId, unit: line.unit, availableQuantity: { lte: line.quantity.negated().plus("999999999.999") } },
        data: { availableQuantity: { increment: line.quantity } },
      });
      if (!restored.count) throw new SaleError("Revisa el producto, la unidad y la capacidad del inventario antes de anular.");
    }
  });
}

export type Payment = { saleId: string; reference: string; amount: string; method: string };

export async function applyPayment(db: PrismaClient, ownerId: string, payment: Payment) {
  const { saleId, reference, amount, method } = payment;
  if (typeof saleId !== "string" || !saleId || typeof reference !== "string" ||
      !/^[a-f0-9-]{36}$/.test(reference) || typeof amount !== "string" ||
      !/^[1-9]\d{0,17}$/.test(amount) || !methods.includes(method)) throw new SaleError("Revisa el abono en pesos enteros.");
  const value = BigInt(amount);
  return db.$transaction(async tx => {
    // Lock the sale across retries, competing payments and reversals.
    await tx.$queryRaw`SELECT id FROM "ExternalSale" WHERE id = ${saleId} AND "ownerId" = ${ownerId} FOR UPDATE`;
    const sale = await tx.externalSale.findFirst({ where: { id: saleId, ownerId, voidedAt: null } });
    if (!sale?.customerId) throw new SaleError("Venta no disponible.");
    const prior = await tx.salePayment.findUnique({ where: { saleId_reference: { saleId, reference } } });
    if (prior) {
      if (prior.amount !== value || prior.method !== method) throw new SaleError("Referencia ya utilizada. Consulta el historial.");
      return prior.id;
    }
    if (sale.received + value > sale.total) throw new SaleError("El abono supera el saldo pendiente.");
    const entry = await tx.salePayment.create({ data: { saleId, reference, amount: value, method } });
    await tx.externalSale.update({ where: { id: saleId }, data: { received: { increment: value } } });
    return entry.id;
  });
}
