import Link from "next/link";
import { redirect } from "next/navigation";
import { canManageProducts } from "@/features/products/product-access";
import { getCurrentIdentity } from "@/lib/auth/server";
import { prisma } from "@/lib/db";
import { amountLabel, money } from "@/features/business/quote";
import { VoidButton } from "@/features/business/sale-form";

const path = "/mi-cuenta/negocio/ventas";
export default async function History({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/iniciar-sesion");
  if (!canManageProducts(identity.roles)) redirect("/mi-cuenta");
  const page = Number((await searchParams).pagina || 1);
  if (!Number.isInteger(page) || page < 1 || page > 100000) redirect(path);
  const sales = await prisma.externalSale.findMany({
    where: { ownerId: identity.userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 11, skip: (page - 1) * 10,
    include: { lines: true },
  });
  return <main className="mx-auto w-full max-w-3xl space-y-5 px-4 py-8">
    <Link href="/mi-cuenta/negocio" className="font-bold text-primary underline">Volver a Mi negocio</Link>
    <h1 className="text-3xl font-bold">Ventas externas</h1>
    {!sales.length && <p>No hay ventas en esta página.</p>}
    {sales.slice(0,10).map(sale => <article key={sale.id} className="space-y-2 rounded-2xl border border-border bg-surface p-5 wrap-anywhere">
      <p>{sale.soldOn.toLocaleDateString("es-CO", { timeZone: "UTC" })} · {sale.channel} · {sale.method}</p>
      <h2 className="text-xl font-bold">{sale.customer || "Venta de contado"} · {money(sale.total)} COP</h2>
      <ul>{sale.lines.map(line => <li key={line.productId}>{line.name} · {amountLabel(line.quantity.toString(), line.unit)} × {money(line.priceCOP)}</li>)}</ul>
      <p>Transporte {money(sale.freight)} · Descuento {money(sale.discount)}</p>
      {sale.voidedAt ? <p className="font-bold">Venta anulada · Existencias devueltas</p> : <VoidButton id={sale.id} />}
    </article>)}
    <nav className="flex gap-6 font-semibold underline">
      {page > 1 && <Link href={path + "?pagina=" + (page - 1)}>Más recientes</Link>}
      {sales.length > 10 && <Link href={path + "?pagina=" + (page + 1)}>Más antiguas</Link>}
    </nav>
  </main>;
}
