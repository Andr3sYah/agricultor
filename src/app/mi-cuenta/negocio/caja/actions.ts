"use server";

import { revalidatePath } from "next/cache";
import { getCurrentIdentity } from "@/lib/auth/server";
import { prisma } from "@/lib/db";
import { canManageProducts } from "@/features/products/product-access";
import { period } from "@/features/business/cash";

export async function changeEntry(form: FormData) {
  const user = await getCurrentIdentity();
  if (!user || !canManageProducts(user.roles)) throw new Error("Acceso restringido");
  const ownerId = user.userId;
  const read = (key: string) => String(form.get(key) ?? "").trim();
  const id = read("cancel");
  if (id) {
    await prisma.cashEntry.updateMany({ where: { id, ownerId, voidedAt: null }, data: { voidedAt: new Date() } });
  } else {
    const operation = read("operation"), amount = read("amount"), category = read("category"), crop = read("crop");
    const day = read("day"), kind = read("kind");
    if (!period(day,day) || !/^[1-9][0-9]{0,17}$/.test(amount) || !/^[a-f0-9-]{36}$/.test(operation) ||
        !category || category.length > 80 || crop.length > 80 || !["income","expense"].includes(kind)) throw new Error("Movimiento inválido");
    await prisma.cashEntry.createMany({ skipDuplicates: true, data: [{
      ownerId, operation, day: new Date(day), income: kind === "income", amount: BigInt(amount), category, crop: crop || null,
    }] });
  }
  revalidatePath("/mi-cuenta/negocio/caja");
}
