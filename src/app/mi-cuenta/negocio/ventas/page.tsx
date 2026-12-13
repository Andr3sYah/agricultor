import Link from "next/link";
import { redirect } from "next/navigation";
import { canManageProducts } from "@/features/products/product-access";
import { getCurrentIdentity } from "@/lib/auth/server";
import { prisma } from "@/lib/db";
import { amountLabel, money } from "@/features/business/quote";
import { PaymentForm, VoidButton } from "@/features/business/sale-form";

const path = "/mi-cuenta/negocio/ventas";
export default async function History({ searchParams }: { searchParams: Promise<{ pagina?: string; cliente?: string }> }) {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/iniciar-sesion");
  if (!canManageProducts(identity.roles)) redirect("/mi-cuenta");
  const page = Number((await searchParams).pagina || 1);
  if (!Number.isInteger(page) || page < 1 || page > 100000) redirect(path);
  const customerId = String((await searchParams).cliente || "") || undefined;
  const paging = path + "?" + (customerId ? "cliente=" + encodeURIComponent(customerId) + "&" : "") + "pagina=";
  const sales = await prisma.externalSale.findMany({
    where: { ownerId: identity.userId, customerId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 11, skip: (page - 1) * 10,
    select: {
      id: true, soldOn: true, channel: true, method: true, customer: true, customerId: true,
      total: true, received: true, freight: true, discount: true, voidedAt: true,
      lines: { select: { productId: true, name: true, quantity: true, unit: true, priceCOP: true } },
      account: { select: { phone: true, ownerId: true } },
      payments: { orderBy: { createdAt: "desc" }, select: { id: true, amount: true, method: true, createdAt: true } },
    },
  });
  return <main className="mx-auto w-full max-w-3xl space-y-5 px-4 py-8">
    <Link prefetch={false} href="/mi-cuenta/negocio" className="font-bold text-primary underline">Volver a Mi negocio</Link>
    <h1 className="text-3xl font-bold">Ventas externas</h1>
    <Link prefetch={false} className="underline" href="/mi-cuenta/negocio/clientes">Clientes y fiados</Link>
    {!sales.length && <p>No hay ventas en esta página.</p>}
    {sales.slice(0,10).map(sale => <article key={sale.id} className="space-y-2 rounded-2xl border border-border bg-surface p-5 wrap-anywhere">
      <p>{sale.soldOn.toLocaleDateString("es-CO", { timeZone: "UTC" })} · {sale.channel} · {sale.method}</p>
      <h2 className="text-xl font-bold">{sale.customer || "Venta de contado"} · {money(sale.total)} COP</h2>
      <ul>{sale.lines.map(line => <li key={line.productId}>{line.name} · {amountLabel(line.quantity.toString(), line.unit)} × {money(line.priceCOP)}</li>)}</ul>
      <p>Transporte {money(sale.freight)} · Descuento {money(sale.discount)}</p>
      {sale.voidedAt ? <p className="font-bold">Venta anulada · Existencias devueltas</p> : <>
        {sale.customerId && <>
          <p>Pago inicial {money(sale.received - sale.payments.reduce((sum,p) => sum + p.amount, BigInt(0)))}</p>
          {sale.payments.map(p => <p key={p.id}>Abono {money(p.amount)} · {p.method} · {p.createdAt.toLocaleString("es-CO", { timeZone: "America/Bogota" })}</p>)}
          <p className="text-lg font-bold">Saldo pendiente {money(sale.total - sale.received)} COP</p>
          {sale.total > sale.received && <>
            <PaymentForm saleId={sale.id} />
            {sale.account?.ownerId === identity.userId && sale.account.phone &&
              <a className="block py-3 font-bold text-primary underline" target="_blank" rel="noreferrer"
                href={"https://wa.me/57" + sale.account.phone + "?" + new URLSearchParams({ text: "Hola, " + sale.customer + ". Te recuerdo el saldo pendiente de " + money(sale.total - sale.received) + " COP por la compra del " + sale.soldOn.toLocaleDateString("es-CO", { timeZone: "UTC" }) + ". Gracias." })}>
                Preparar recordatorio por WhatsApp
              </a>}
          </>}
        </>}
        {!sale.payments.length ? <VoidButton id={sale.id} /> : <p>Esta venta tiene abonos y requiere revisión antes de anular.</p>}
      </>}
    </article>)}
    <nav className="flex gap-6 font-semibold underline">
      {page > 1 && <Link prefetch={false} href={paging + (page - 1)}>Más recientes</Link>}
      {sales.length > 10 && <Link prefetch={false} href={paging + (page + 1)}>Más antiguas</Link>}
    </nav>
  </main>;
}
