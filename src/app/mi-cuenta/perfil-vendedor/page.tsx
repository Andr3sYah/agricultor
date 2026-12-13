import { PhotoSlot } from "@/features/products/product-photo-uploader";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SellerProfileForm } from "@/features/sellers/seller-profile-form";
import { getSellerProfileHref, isSellerProfileAvailable, isSellerProfileCompleteForSales } from "@/features/sellers/seller-profile";
import { getCurrentIdentity } from "@/lib/auth/server";
import { prisma } from "@/lib/db";

export default async function SellerProfileSettings({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/iniciar-sesion");
  if (!identity.roles.includes("PRODUCER")) redirect("/mi-cuenta");
  const returnTo =
    params.returnTo === "/mi-cuenta/productos?intent=sell"
      ? params.returnTo
      : "";
  const available = await isSellerProfileAvailable();
  const profile = available
    ? await prisma.sellerProfile.findUnique({ where: { ownerId: identity.userId } })
    : null;

  if (returnTo && isSellerProfileCompleteForSales(profile)) redirect(returnTo);

  return (
    <main className="mx-auto w-full max-w-3xl space-y-4 px-4 py-8">
      <Link className="inline-flex min-h-11 items-center font-semibold text-emerald-900 underline" href="/mi-cuenta">
        Volver a mi cuenta
      </Link>
      <header className="campo space-y-3 rounded-3xl p-5 sm:p-7">
        <p className="text-sm font-bold text-primary">{profile?.published ? "Perfil público" : "Perfil privado"}</p>
        <h1 className="text-3xl font-bold">{profile ? "Editar mi perfil de vendedor" : "Crear mi perfil de vendedor"}</h1>
        {profile?.published && <Link className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 font-semibold text-white" href={getSellerProfileHref(profile.id)}>Ver mi perfil público</Link>}
      </header>
      {profile?.published ? (
        <PhotoSlot key={profile.avatar ?? "empty"} slot="avatar" productId={profile.id} productName={profile.name}
          category="Perfil" photoUrl={profile.avatar} photoUploadEnabled />
      ) : (
        <p className="rounded-xl bg-surface-accent p-4">Foto de perfil opcional. Guarda el perfil con «Mostrar mi perfil en el catálogo» para subir o cambiar una foto pública.</p>
      )}
      {available ? (
        <SellerProfileForm profile={profile} returnTo={returnTo} />
      ) : <p>Esta opción todavía no está disponible.</p>}
    </main>
  );
}
