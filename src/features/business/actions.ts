"use server";

import { revalidatePath } from "next/cache";
import { getCurrentIdentity } from "@/lib/auth/server";
import { prisma } from "@/lib/db";
import { canManageProducts } from "../products/product-access";
import { recordSale, SaleError, voidSale } from "./sale-service";
import type { SaleInput } from "./sale";

export async function saveSale(input: SaleInput | { cancel: string }) {
  const identity = await getCurrentIdentity();
  if (!identity || !canManageProducts(identity.roles)) return "Inicia sesión como productor.";
  try {
    if ("cancel" in input) {
      if (typeof input.cancel !== "string" || !input.cancel) return "Venta inválida.";
      await voidSale(prisma, identity.userId, input.cancel);
    } else {
      await recordSale(prisma, identity.userId, input);
    }
    revalidatePath("/mi-cuenta/negocio");
    revalidatePath("/mi-cuenta/productos");
    revalidatePath("/catalogo");
    return "";
  } catch (error) {
    return error instanceof SaleError ? error.message : "No se pudo confirmar. Revisa el historial antes de repetir la venta.";
  }
}
