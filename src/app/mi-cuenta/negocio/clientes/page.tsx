import Link from "next/link";
import { redirect } from "next/navigation";
import { canManageProducts } from "@/features/products/product-access";
import { getCurrentIdentity } from "@/lib/auth/server";
import { prisma } from "@/lib/db";
import { editCustomer } from "@/features/business/actions";
import { money } from "@/features/business/quote";

const field = "block w-full rounded-xl border border-control-border bg-white p-3";
const button = "rounded-xl bg-primary p-3 font-bold text-white";
const path = "/mi-cuenta/negocio/clientes";

export default async function Customers({ searchParams }: { searchParams: Promise<{ q?: string; pagina?: string }> }) {
  const user = await getCurrentIdentity();
  if (!user) redirect("/iniciar-sesion");
  if (!canManageProducts(user.roles)) redirect("/mi-cuenta");
  const params = await searchParams;
  const q = String(params.q || "").slice(0,80);
  const page = Number(params.pagina || 1);
  if (!Number.isInteger(page) || page < 1 || page > 100000) redirect(path);
  const ownerId = user.userId;
  const customers = await prisma.businessCustomer.findMany({
    where: { ownerId, name: { contains: q, mode: "insensitive" } },
    orderBy: [{ archived: "asc" }, { name: "asc" }, { id: "asc" }], take: 21, skip: (page - 1) * 20,
  });
  const balances = await prisma.externalSale.groupBy({
    by: ["customerId"], where: { ownerId, voidedAt: null, customerId: { in: customers.map(c => c.id) } },
    _sum: { total: true, received: true },
  });
  const href = path + "?q=" + encodeURIComponent(q) + "&pagina=";
  return <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
    <Link prefetch={false} href="/mi-cuenta/negocio" className="font-bold underline">Volver a Mi negocio</Link>
    <h1 className="text-3xl font-bold">Clientes y fiados</h1>
    <p>Directorio privado. Archivar conserva los saldos y permite seguir registrando abonos.</p>
    <form action={editCustomer} className="grid gap-3 rounded-2xl bg-surface-accent p-4 sm:grid-cols-2">
      <label>Nombre del cliente<input required pattern=".*\S.*" maxLength={80} name="name" className={field} /></label>
      <label>Celular colombiano (opcional)<input type="tel" placeholder="3XXXXXXXXX" pattern="3[0-9]{9}" name="phone" className={field} /></label>
      <button className={button}>Guardar cliente</button>
    </form>
    <form className="flex gap-2"><input name="q" aria-label="Buscar por nombre" placeholder="Buscar por nombre" className={field + " min-w-0"} defaultValue={q} /><button className={button}>Buscar</button></form>
    {!customers.length && <p>No hay clientes para mostrar.</p>}
    {customers.slice(0,20).map(c => {
      const sum = balances.find(b => b.customerId === c.id)?._sum;
      const balance = (sum?.total ?? BigInt(0)) - (sum?.received ?? BigInt(0));
      return <article key={c.id} className="rounded-2xl border border-border p-4 wrap-anywhere">
        <h2 className="text-xl font-bold">{c.name}{c.archived && " · Archivado"}</h2>
        <p>{c.phone}</p><p className="font-semibold">Por cobrar {money(balance)} COP</p>
        <Link prefetch={false} className="inline-block py-3 underline" href={"/mi-cuenta/negocio/ventas?cliente=" + c.id}>Ver ventas y abonos</Link>
        <form action={editCustomer}>
          <input type="hidden" name="id" value={c.id} />
          <button name="archive" value={c.archived ? "no" : "yes"} className="min-h-11 underline">{c.archived ? "Reactivar" : "Archivar"}</button>
        </form>
      </article>;
    })}
    <nav className="flex gap-6 underline">
      {page > 1 && <Link prefetch={false} href={href + (page - 1)}>Anterior</Link>}
      {customers.length > 20 && <Link prefetch={false} href={href + (page + 1)}>Siguiente</Link>}
    </nav>
  </main>;
}
