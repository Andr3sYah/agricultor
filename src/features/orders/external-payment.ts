import { prisma } from "@/lib/db";

export const paymentLabels = {
  TRANSFER: "Transferencia directa",
  ON_DELIVERY: "Pago contra entrega",
  WOMPI: "Enlace Wompi",
  MERCADOPAGO: "Enlace de Mercado Pago",
  OTHER: "Otro enlace externo",
} as const;

export type ExternalPaymentMethod = "WOMPI" | "MERCADOPAGO" | "OTHER";

export function getPaymentLabel(method: string) {
  switch (method) {
    case "TRANSFER":
    case "ON_DELIVERY":
    case "WOMPI":
    case "MERCADOPAGO":
    case "OTHER":
      return paymentLabels[method];
    default:
      return "Pago acordado directamente";
  }
}

export function canManageExternalPayment(
  actor: { userId: string; roles: readonly string[] } | null,
  order: { producerId: string; status: string } | null,
) {
  return Boolean(
    actor?.roles.includes("PRODUCER") &&
      order?.producerId === actor.userId &&
      order.status === "ACCEPTED",
  );
}

export function canViewExternalPayment(
  actorUserId: string,
  order: { buyerId: string; producerId: string },
) {
  return actorUserId === order.buyerId || actorUserId === order.producerId;
}

const mercadoPagoHosts = new Set(["link.mercadopago.com.co", "mpago.la"]);
const maxSafeAmountCOP = BigInt(Number.MAX_SAFE_INTEGER);

export function parseExternalPaymentLink(
  method: ExternalPaymentMethod,
  value: FormDataEntryValue | null,
) {
  if (typeof value !== "string") return null;
  const link = value.trim();
  if (!link || link.length > 2048) return null;
  if (
    method === "WOMPI" &&
    /^https:\/\/checkout\.wompi\.co\/l\/[A-Za-z0-9_-]{1,200}$/.test(link)
  ) {
    return link;
  }

  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (
    url.protocol !== "https:" ||
    !url.hostname ||
    url.username ||
    url.password
  ) {
    return null;
  }

  if (
    method === "MERCADOPAGO" &&
    (!mercadoPagoHosts.has(url.hostname) || url.pathname === "/")
  ) {
    return null;
  }
  if (
    method === "WOMPI" &&
    (url.hostname !== "checkout.wompi.co" ||
      url.port !== "" ||
      url.search !== "" ||
      url.hash !== "" ||
      !/^\/l\/[A-Za-z0-9_-]{1,200}$/.test(url.pathname))
  ) {
    return null;
  }
  return url.toString();
}

export function getExternalPaymentHost(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.hostname : null;
  } catch {
    return null;
  }
}

export function isKnownExternalPaymentAmount(value: string | null) {
  if (!value || !/^\d{1,16}$/.test(value)) return false;
  const amount = BigInt(value);
  return amount > 0 && amount <= maxSafeAmountCOP;
}

export function canUseExternalPaymentMethod(
  method: ExternalPaymentMethod,
  product: { pricingType: string; priceCOP: number | null } | null,
  amountCOP: string | null,
): boolean {
  return isKnownExternalPaymentAmount(amountCOP) &&
    (method !== "WOMPI" || canUseWompiForProduct(product));
}

export function canUseWompiForProduct(
  product: { pricingType: string; priceCOP: number | null } | null,
): boolean {
  return Boolean(
    product &&
      product.pricingType === "FIXED" &&
      product.priceCOP !== null &&
      Number.isSafeInteger(product.priceCOP) &&
      product.priceCOP > 0,
  );
}

export function parsePaymentReference(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return null;
  const reference = value.trim();
  return reference && reference.length <= 120 && /^[A-Za-z0-9._:/-]+$/.test(reference)
    ? reference
    : null;
}

export async function isExternalPaymentAvailable() {
  const [schema] = await prisma.$queryRaw<{ available: boolean }[]>`
    SELECT to_regclass('"OrderExternalPayment"') IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'OrderExternalPayment'
          AND column_name = 'externalUrl'
      ) AS available
  `;
  return schema.available;
}

export async function isPaymentReceiptAvailable() {
  const [schema] = await prisma.$queryRaw<{ available: boolean }[]>`
    SELECT to_regclass('"OrderPaymentReceipt"') IS NOT NULL AS available
  `;
  return schema.available;
}

export async function isPaymentEventAvailable() {
  const [schema] = await prisma.$queryRaw<{ available: boolean }[]>`
    SELECT to_regclass('"OrderPaymentEvent"') IS NOT NULL AS available
  `;
  return schema.available;
}

export async function hasPaymentReceipt(orderId: string) {
  return await isPaymentReceiptAvailable() && Boolean(await prisma.orderPaymentReceipt.findUnique({
    where: { orderId },
    select: { orderId: true },
  }));
}
