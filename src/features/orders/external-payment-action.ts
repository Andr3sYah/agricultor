"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { Prisma, type OrderDeliveryDetails } from "@/generated/prisma/client";
import { getCurrentIdentity } from "@/lib/auth/server";
import { prisma } from "@/lib/db";
import { calculateUnitPriceTotal } from "@/features/unit-converter/agricultural-units";
import { canManageExternalPayment, canUseExternalPaymentMethod, hasPaymentReceipt, isExternalPaymentAvailable, isKnownExternalPaymentAmount, isPaymentEventAvailable, isPaymentReceiptAvailable, parseExternalPaymentLink, parsePaymentReference } from "./external-payment";

type PaymentState = { message: string; ok?: boolean };

export async function saveExternalPayment(delivery: OrderDeliveryDetails, _previous: PaymentState, form: FormData): Promise<PaymentState> {
  const orderId = delivery.orderId;
  const actor = await getCurrentIdentity();
  if (!actor?.roles.includes("PRODUCER")) return { message: "Necesitas el perfil de vendedor." };
  if (!await isExternalPaymentAvailable()) return { message: "Esta opción todavía no está disponible." };
  const order = await prisma.order.findFirst({
    where: { id: orderId, producerId: actor.userId, status: "ACCEPTED" },
    select: {
      id: true,
      producerId: true,
      status: true,
      sellerContact: { select: { orderId: true } },
      product: { select: { pricingType: true, priceCOP: true } },
      requestedQuantity: true,
      priceCOP: true,
    },
  });
  if (!order || !canManageExternalPayment(actor, order)) {
    return { message: "No encontramos ese pedido aceptado en tu cuenta." };
  }
  if (await hasPaymentReceipt(orderId)) return { message: "El pago ya está confirmado." };
  if (form.get("operation") === "remove") {
    await prisma.orderExternalPayment.deleteMany({ where: { orderId } });
    revalidatePath("/mi-cuenta/pedidos");
    return { ok: true, message: "Retiramos las instrucciones de pago." };
  }
  if (!order.sellerContact) return { message: "Comparte primero tu teléfono de contacto con el comprador para atender dudas sobre el pago." };
  const method = form.get("method");
  if (method !== "TRANSFER" && method !== "ON_DELIVERY" && method !== "WOMPI" &&
      method !== "MERCADOPAGO" && method !== "OTHER") {
    return { message: "Elige cómo se acordó pagar." };
  }
  const externalMethod = method === "WOMPI" || method === "MERCADOPAGO" || method === "OTHER"
    ? method
    : null;
  const itemAmount = calculateUnitPriceTotal(
    order.requestedQuantity.toString(),
    String(order.priceCOP),
  ).value;
  if (!Number.isSafeInteger(delivery.costCOP) || delivery.costCOP < 0) {
    return { message: "El costo de entrega no es válido. Revisa los datos confirmados." };
  }
  const totalAmount = itemAmount === null
    ? null
    : (BigInt(itemAmount) + BigInt(delivery.costCOP)).toString();
  if (externalMethod && !canUseExternalPaymentMethod(externalMethod, order.product, totalAmount)) {
    if (externalMethod === "WOMPI") {
      return {
        message: "Wompi solo está disponible para ofertas con precio fijo y un total acordado.",
      };
    }
    return {
      message: "No se puede habilitar el enlace porque el pedido no tiene un total acordado y válido.",
    };
  }
  const paymentUrl = externalMethod ? parseExternalPaymentLink(externalMethod, form.get("paymentUrl")) : null;
  if (externalMethod && (!paymentUrl || form.get("paymentChecked") !== "on")) {
    const provider = externalMethod === "MERCADOPAGO" ? "Mercado Pago"
      : externalMethod === "WOMPI" ? "Wompi" : "HTTPS";
    return { message: `Pega un enlace válido de ${provider} y confirma que cobra el total mostrado para este pedido.` };
  }
  try {
    const saved = await prisma.$executeRaw`
      WITH agreed AS (
        SELECT d."orderId"
        FROM "OrderDeliveryDetails" d
        JOIN "OrderDeliveryConfirmation" c ON c."orderId" = d."orderId"
        JOIN "Order" o ON o."id" = d."orderId"
        LEFT JOIN "Product" product ON product."id" = o."productId"
        WHERE d."orderId" = ${orderId} AND d."method" = ${delivery.method}
          AND d."when" = ${delivery.when} AND d."place" = ${delivery.place}
          AND d."costCOP" = ${delivery.costCOP}
          AND o."priceCOP" > 0
          AND round(o."requestedQuantity" * o."priceCOP") + d."costCOP" > 0
          AND round(o."requestedQuantity" * o."priceCOP") + d."costCOP" <= 9007199254740991
          AND (${method} <> 'WOMPI' OR
            (product."pricingType" = 'FIXED' AND product."priceCOP" > 0))
        FOR UPDATE OF d
      )
      INSERT INTO "OrderExternalPayment" ("orderId", "method", "wompiUrl", "externalUrl")
      SELECT "orderId", ${method},
        ${method === "WOMPI" ? paymentUrl : null}, ${paymentUrl}
      FROM agreed
      ON CONFLICT ("orderId") DO UPDATE SET
        "method" = EXCLUDED."method",
        "wompiUrl" = EXCLUDED."wompiUrl",
        "externalUrl" = EXCLUDED."externalUrl"
    `;
    if (!saved) return { message: "Los datos de entrega cambiaron o aún no están confirmados." };
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError)) throw error;
    if (error.code === "P2010" && error.meta?.code === "23505") return { message: "Ese enlace ya está vinculado a otro pedido. Genera uno nuevo." };
    if (error.code === "P2010" && error.meta?.code === "23503") return { message: "La entrega cambió. Espera la confirmación del comprador." };
    throw error;
  }
  revalidatePath("/mi-cuenta/pedidos");
  return { ok: true, message: "Guardamos las instrucciones de pago." };
}

export async function confirmExternalPayment(
  orderId: string,
  method: string,
  paymentUrl: string | null,
  expectedAmountCOP: string,
  _previous: PaymentState,
  form: FormData,
): Promise<PaymentState> {
  const actor = await getCurrentIdentity();
  if (!actor?.roles.includes("PRODUCER")) return { message: "Necesitas el perfil de vendedor." };
  const [paymentSchemaAvailable, receiptAvailable, eventAvailable] = await Promise.all([
    isExternalPaymentAvailable(),
    isPaymentReceiptAvailable(),
    isPaymentEventAvailable(),
  ]);
  if (!receiptAvailable || !eventAvailable) return { message: "Esta opción todavía no está disponible." };
  if (!isKnownExternalPaymentAmount(expectedAmountCOP)) {
    return { message: "No hay un importe válido para confirmar. Revisa el acuerdo del pedido." };
  }
  const paymentReference = parsePaymentReference(form.get("paymentReference"));
  if (form.get("paymentReference") && !paymentReference) {
    return { message: "La referencia debe tener hasta 120 caracteres (letras, números, punto, guion, dos puntos, barra o guion bajo)." };
  }
  const provider = method === "WOMPI" || method === "MERCADOPAGO" || method === "OTHER"
    ? method
    : "MANUAL";
  const [result] = await prisma.$queryRaw<{ eligible: boolean }[]>`
    WITH agreed AS (
      SELECT p."orderId", p."method",
        (round(o."requestedQuantity" * o."priceCOP") + d."costCOP")::bigint AS amount
      FROM "OrderExternalPayment" p
      JOIN "OrderDeliveryDetails" d ON d."orderId" = p."orderId"
      JOIN "Order" o ON o."id" = p."orderId"
      LEFT JOIN "Product" product ON product."id" = o."productId"
      WHERE p."orderId" = ${orderId} AND o."producerId" = ${actor.userId} AND o."status" = 'ACCEPTED'
        AND p."method" = ${method}
        AND ${paymentSchemaAvailable ? Prisma.sql`COALESCE(p."externalUrl", p."wompiUrl")` : Prisma.sql`p."wompiUrl"`}
          IS NOT DISTINCT FROM ${paymentUrl}::text
        AND (${method} <> 'WOMPI' OR
          (product."pricingType" = 'FIXED' AND product."priceCOP" > 0))
        AND round(o."requestedQuantity" * o."priceCOP") + d."costCOP" = ${expectedAmountCOP}::numeric
        AND round(o."requestedQuantity" * o."priceCOP") + d."costCOP" > 0
        AND round(o."requestedQuantity" * o."priceCOP") + d."costCOP" <= 9007199254740991
      FOR UPDATE OF d, p
    ), recorded AS (
      INSERT INTO "OrderPaymentReceipt" ("orderId", "method", "amountCOP")
      SELECT "orderId", "method", amount FROM agreed
      ON CONFLICT ("orderId") DO NOTHING
      RETURNING "orderId", "method", "amountCOP", "confirmedAt"
    ), audited AS (
      INSERT INTO "OrderPaymentEvent" (
        "id", "orderId", "actorId", "provider", "method", "externalReference",
        "amountCOP", "currency", "status", "idempotencyKey", "createdAt"
      )
      SELECT ${randomUUID()}, recorded."orderId", ${actor.userId}, ${provider},
        recorded."method", ${paymentReference}, recorded."amountCOP", 'COP',
        'CONFIRMED', 'manual-confirm:' || recorded."orderId", recorded."confirmedAt"
      FROM recorded
      ON CONFLICT ("orderId", "idempotencyKey") DO NOTHING
      RETURNING "orderId"
    )
    SELECT EXISTS (SELECT 1 FROM audited) AS eligible
  `;
  revalidatePath("/mi-cuenta/pedidos");
  return result.eligible
    ? { ok: true, message: "Registramos tu confirmación del pago." }
    : { message: "El acuerdo cambió o el pedido no está disponible. Revisa el importe antes de confirmar." };
}
