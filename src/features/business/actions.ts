"use server";

import { revalidatePath } from "next/cache";
import { getCurrentIdentity } from "@/lib/auth/server";
import { prisma } from "@/lib/db";
import { canManageProducts } from "../products/product-access";
import { applyPayment, type Payment, recordSale, SaleError, voidSale } from "./sale-service";
import type { SaleInput } from "./sale";

export async function saveSale(input: SaleInput | { cancel: string } | { payment: Payment }) {
  const identity = await getCurrentIdentity();
  if (!identity || !canManageProducts(identity.roles)) return "Inicia sesión como productor.";
  try {
    if ("payment" in input) {
      await applyPayment(prisma, identity.userId, input.payment);
    } else if ("cancel" in input) {
      if (typeof input.cancel !== "string" || !input.cancel) return "Venta inválida.";
      await voidSale(prisma, identity.userId, input.cancel);
    } else {
      await recordSale(prisma, identity.userId, input);
    }
    revalidatePath("/mi-cuenta/negocio", "layout");
    revalidatePath("/mi-cuenta/productos");
    revalidatePath("/catalogo");
    return "";
  } catch (error) {
    return error instanceof SaleError ? error.message : "No se pudo confirmar. Revisa el historial antes de repetir la venta.";
  }
}

async function producer() {
  const identity = await getCurrentIdentity();
  if (!identity || !canManageProducts(identity.roles)) throw new Error("Acceso restringido");
  return identity.userId;
}

export async function findCustomers(search: string) {
  const ownerId = await producer();
  return prisma.businessCustomer.findMany({
    where: { ownerId, archived: false, name: { contains: search.slice(0,80), mode: "insensitive" } },
    select: { id: true, name: true, phone: true }, take: 25, orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

export async function editCustomer(data: FormData) {
  const ownerId = await producer();
  const id = String(data.get("id") || "");
  if (id) {
    await prisma.businessCustomer.updateMany({ where: { ownerId, id }, data: { archived: data.get("archive") === "yes" } });
  } else {
    const name = String(data.get("name") || "").trim();
    const phone = String(data.get("phone") || "").trim();
    if (!name || name.length > 80 || (phone && !/^3\d{9}$/.test(phone))) return;
    await prisma.businessCustomer.create({ data: { ownerId, name, phone: phone || null } });
  }
  revalidatePath("/mi-cuenta/negocio/clientes");
}
