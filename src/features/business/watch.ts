"use server";

import { revalidatePath } from "next/cache";
import { getCurrentIdentity } from "@/lib/auth/server";
import { prisma } from "@/lib/db";
import { canManageProducts } from "../products/product-access";
import { parseProductQuantity } from "../products/product-validation";

export async function changeWatch(data: FormData) {
  const identity = await getCurrentIdentity();
  if (!identity || !canManageProducts(identity.roles)) return;
  const ownerId = identity.userId;
  const productId = String(data.get("productId"));
  const mode = data.get("mode");
  await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId} AND "ownerId" = ${ownerId} FOR UPDATE`;
    const item = await tx.product.findFirst({
      where: { id: productId, ownerId },
      select: { availableQuantity: true, unit: true, stockWatch: true },
    });
    if (!item) return;
    if (mode === "dismiss") {
      if (item.stockWatch?.triggeredAt?.toISOString() === data.get("triggeredAt")) {
        await tx.stockWatch.update({ where: { productId }, data: { dismissed: true } });
      }
      return;
    }
    if (item.unit !== data.get("unit")) return;
    if (mode === "remove") {
      await tx.stockWatch.deleteMany({ where: { productId } });
      return;
    }
    const minimum = parseProductQuantity(data.get("minimum"));
    if (!minimum || item.stockWatch?.minimum.equals(minimum)) return;
    const values = { minimum, dismissed: false, triggeredAt: item.availableQuantity.lte(minimum) ? new Date() : null };
    await tx.stockWatch.upsert({ where: { productId }, create: { productId, ...values }, update: values });
  });
  revalidatePath("/mi-cuenta/negocio");
  revalidatePath("/mi-cuenta/avisos");
}
