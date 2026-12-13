import Link from "next/link";
import { redirect } from "next/navigation";
import { BusinessTools } from "@/features/business/business-tools";
import { canManageProducts } from "@/features/products/product-access";
import { getSellerProfileHref } from "@/features/sellers/seller-profile";
import { getCurrentIdentity } from "@/lib/auth/server";
import { prisma } from "@/lib/db";

export default async function BusinessPage() {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/iniciar-sesion");
  if (!canManageProducts(identity.roles)) redirect("/mi-cuenta");

  const ownerId = identity.userId;
  const [products, profile] = await Promise.all([
    prisma.product.findMany({
      where: { ownerId },
      select: { id: true, name: true, unit: true, availableQuantity: true, priceCOP: true, stockWatch: { select: { minimum: true } } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    prisma.sellerProfile.findUnique({
      where: { ownerId },
      select: { id: true, name: true, published: true, department: true },
    }),
  ]);
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const origin = process.env.APP_URL?.trim() || (host ? `https://${host}` : "https://agricultor-blond.vercel.app");
  const profileUrl = profile?.published && profile.department
    ? new URL(getSellerProfileHref(profile.id), origin).href
    : null;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-5 px-4 py-6 sm:py-10 print:p-0">
      <Link href="/mi-cuenta" className="inline-flex min-h-11 items-center font-bold text-primary underline print:hidden">Volver a mi cuenta</Link>
      <header className="campo rounded-3xl p-5 sm:p-8 print:hidden">
        <h1 className="text-4xl font-bold">Mi negocio</h1>
        <p className="mt-2">Prepara una cotización, revisa tus existencias o comparte tu tienda.</p>
      </header>
      <BusinessTools
        items={products.map(({ availableQuantity, stockWatch, ...item }) => ({ ...item, minimum: stockWatch?.minimum.toString(), stock: availableQuantity.toString() }))}
        shop={profileUrl && profile?.name ? profile.name : "Productor local"}
        profileUrl={profileUrl}
      />
    </main>
  );
}
