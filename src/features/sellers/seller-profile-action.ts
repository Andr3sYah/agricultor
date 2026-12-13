"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentIdentity } from "@/lib/auth/server";
import { prisma } from "@/lib/db";
import {
  getSellerProfileHref,
  getSellerContactVisibility,
  getSellerExactLocationVisibility,
  isSellerProfileAvailable,
  normalizeSellerExactLocation,
  normalizeSellerPhone,
  normalizeSellerEmail,
  normalizeSellerNeighborhood,
} from "./seller-profile";
import { resolveColombianLocation } from "./colombian-location";

type ProfileState = { message: string; ok?: boolean };

export async function saveSellerProfile(_previous: ProfileState, form: FormData): Promise<ProfileState> {
  const identity = await getCurrentIdentity();
  if (!identity?.roles.includes("PRODUCER")) return { message: "Necesitas el perfil de vendedor." };
  if (!await isSellerProfileAvailable()) return { message: "Esta opción todavía no está disponible." };
  const fields = ["name", "description", "title"] as const;
  const values = Object.fromEntries(fields.map((field) => {
    const value = form.get(field);
    return [field, typeof value === "string" ? value.trim() : ""];
  })) as Record<(typeof fields)[number], string>;
  if (
    values.name.length === 1 || values.name.length > 80 ||
    values.title.length > 80 || values.description.length > 600 ||
    fields.some((field) => values[field].includes("\0"))
  ) {
    return { message: "Escribe un nombre válido para tu perfil." };
  }
  const location = resolveColombianLocation(
    form.get("department"),
    form.get("municipality"),
  );
  if (!location) {
    return { message: "Elige un departamento y un municipio de la lista." };
  }
  const phone = normalizeSellerPhone(form.get("phone"));
  const email = normalizeSellerEmail(form.get("email"));
  const neighborhood = normalizeSellerNeighborhood(form.get("neighborhood"));
  const publishContacts = form.get("publishContacts") === "on";
  const hasValue = (field: string) => Boolean(String(form.get(field) ?? "").trim());
  if ((hasValue("phone") && !phone) || (hasValue("email") && !email) ||
      (hasValue("neighborhood") && !neighborhood)) {
    return { message: "Revisa el celular, el correo y el barrio o vereda." };
  }
  if (publishContacts && (!phone || !email)) {
    return { message: "Para recibir consultas agrega un celular y un correo válidos." };
  }
  if (!publishContacts && form.get("returnTo") === "/mi-cuenta/productos?intent=sell") {
    return { message: "Para vender debes aceptar compartir tu teléfono y correo." };
  }
  const rawExactLocation = form.get("exactLocation");
  const exactLocation = normalizeSellerExactLocation(rawExactLocation);
  const publishExactLocation =
    form.get("publishExactLocation") === "on";
  if (
    (typeof rawExactLocation === "string" &&
      rawExactLocation.trim().length > 240) ||
    (publishExactLocation && !exactLocation)
  ) {
    return {
      message: "Escribe una ubicación exacta válida antes de aceptar que sea pública.",
    };
  }
  const exactLocationPublic = getSellerExactLocationVisibility(
    form,
    exactLocation,
  );
  const published = form.get("published") === "on";
  const visibility = getSellerContactVisibility(form, {
    phone,
    email,
  });
  const data = {
    ...values,
    name: values.name || "Productor local",
    department: location.department,
    municipality: location.municipality,
    published,
    showProfileLocation: true,
    neighborhood,
    exactLocation,
    exactLocationPublic,
    exactLocationConsentAt:
      exactLocationPublic ? new Date() : null,
    ...visibility,
    phone,
    email,
    publicContactConsentAt: publishContacts ? new Date() : null,
  };
  const profile = await prisma.$transaction(async (transaction) => {
    const savedProfile = await transaction.sellerProfile.upsert({
      where: { ownerId: identity.userId },
      create: { ownerId: identity.userId, ...data },
      update: data,
      select: { id: true },
    });
    if (!publishContacts) {
      await transaction.product.updateMany({
        where: { ownerId: identity.userId, isPublished: true },
        data: { isPublished: false },
      });
    }
    return savedProfile;
  });
  revalidatePath("/mi-cuenta/perfil-vendedor");
  revalidatePath(getSellerProfileHref(profile.id));
  revalidatePath("/catalogo");
  revalidatePath("/catalogo/[productId]", "page");
  revalidatePath("/catalogo/[productId]/pedido", "page");
  const returnTo = form.get("returnTo");
  if (
    publishContacts &&
    returnTo === "/mi-cuenta/productos?intent=sell"
  ) {
    redirect(returnTo);
  }
  return {
    ok: true,
    message: published
      ? publishContacts ? "Tu perfil está publicado." : "Perfil público sin datos de contacto. Tus ofertas están ocultas."
      : "Guardamos tu perfil como privado.",
  };
}
