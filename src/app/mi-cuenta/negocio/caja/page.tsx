import { randomUUID } from "node:crypto";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentIdentity } from "@/lib/auth/server";
import { prisma } from "@/lib/db";
import { canManageProducts } from "@/features/products/product-access";
import { amountLabel, money } from "@/features/business/quote";
import { today } from "@/features/business/sale";
import { cashReport, period } from "@/features/business/cash";
import { changeEntry } from "./actions";

const field = "mt-1 w-full min-w-0 rounded-xl border border-control-border bg-white p-3";
const button = "rounded-xl bg-primary p-3 font-bold text-white";
const panel = "space-y-3 rounded-2xl border border-border bg-surface p-4";
const path = "/mi-cuenta/negocio/caja";

export default async function Cash({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string; pagina?: string }> }) {
  const user = await getCurrentIdentity();
  if (!user) redirect("/iniciar-sesion");
  if (!canManageProducts(user.roles)) redirect("/mi-cuenta");
  const params = await searchParams;
  const now = today();
  const from = String(params.desde ?? now.slice(0,7) + "-01");
  const to = String(params.hasta ?? now);
  const dates = period(from, to);
  const query = "?" + new URLSearchParams({ desde: from, hasta: to });
  const page = Number(params.pagina || 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) redirect(path);
  const report = dates && await cashReport(prisma, user.userId, dates, page);
  const operation = randomUUID();
  return <main className="mx-auto w-full max-w-5xl space-y-5 px-4 py-8 wrap-anywhere">
    <Link prefetch={false} href="/mi-cuenta/negocio" className="font-bold underline">Volver a Mi negocio</Link>
    <h1 className="text-3xl font-bold">Caja y reportes</h1>
    <form className="grid items-end gap-3 sm:grid-cols-3">
      <label className="min-w-0">Desde<input className={field} type="date" name="desde" defaultValue={from} required max={now} /></label>
      <label className="min-w-0">Hasta<input className={field} type="date" name="hasta" defaultValue={to} required max={now} /></label>
      <button className={button}>Consultar</button>
    </form>
    <nav className="flex flex-wrap gap-4 font-semibold underline">
      <Link prefetch={false} href={path + "?desde=" + now + "&hasta=" + now}>Hoy</Link>
      <Link prefetch={false} href={path}>Este mes</Link>
      {report && <a href={path + "/csv" + query}>Descargar CSV</a>}
      <Link prefetch={false} href={"/mi-cuenta/pedidos/despacho" + (report ? query : "")}>Ver despachos</Link>
    </nav>
    {!report ? <p role="alert">Selecciona hasta 31 días consecutivos, sin fechas futuras.</p> : <>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Object.entries(report.summary).map(([label,value],index) =>
          <div key={label} className={"rounded-xl p-4 " + (index < 4 ? "bg-surface-accent" : "border border-border")}>
            <p>{label}</p><strong className="text-xl">{money(value)}</strong>
          </div>)}
      </section>
      <p className="text-sm">Valores en COP y fechas de Colombia. Los pedidos cuentan como ventas al aceptarse y como cobros al confirmar el pago. El saldo de las ventas del período se actualiza con los abonos posteriores. Las anulaciones se excluyen del período original.</p>
      <section className={panel}>
        <h2 className="text-xl font-bold">Nuevo movimiento</h2>
        <p>Registra gastos y otros ingresos. Las ventas, los pedidos y los abonos se incluyen automáticamente.</p>
        <form key={operation} action={changeEntry} className="grid items-end gap-3 sm:grid-cols-3">
          <input type="hidden" name="operation" value={operation} />
          <label>Tipo<select className={field} name="kind"><option value="expense">Gasto</option><option value="income">Otro ingreso</option></select></label>
          <label>Valor en pesos<input className={field} name="amount" inputMode="numeric" pattern="[1-9][0-9]*" required maxLength={18} /></label>
          <label className="min-w-0">Fecha del movimiento<input className={field} name="day" type="date" defaultValue={to} min={from} max={to} required /></label>
          <label>Categoría<input className={field} name="category" required pattern=".*\S.*" placeholder="Ej. Transporte" maxLength={80} /></label>
          <label>Cultivo (opcional)<input className={field} name="crop" placeholder="Ej. Papa capira" maxLength={80} /></label>
          <button className={button}>Guardar movimiento</button>
        </form>
      </section>
      <section className={panel}>
        <h2 className="text-xl font-bold">Movimientos manuales</h2>
        {!report.entries.length && <p>Sin movimientos manuales en estas fechas.</p>}
        {report.entries.slice(0,20).map(e => <div key={e.id} className="border-t border-border pt-3">
          <p>{e.day.toISOString().slice(0,10)} · {e.category} {e.crop && "· " + e.crop}</p>
          <strong>{e.income ? "Ingreso" : "Gasto"} {money(e.amount)}</strong>
          {e.voidedAt ? <span> · Anulado</span> : <details><summary className="cursor-pointer py-2 underline">Anular movimiento</summary>
            <form action={changeEntry}><button name="cancel" value={e.id} className="py-3 font-bold text-red-800">Confirmar anulación</button></form>
          </details>}
        </div>)}
        <nav className="flex gap-4 underline">
          {page > 1 && <Link prefetch={false} href={path + query + "&pagina=" + (page-1)}>Anterior</Link>}
          {report.entries.length > 20 && <Link prefetch={false} href={path + query + "&pagina=" + (page+1)}>Siguiente</Link>}
        </nav>
      </section>
      <section className={panel}>
        <h2 className="text-xl font-bold">Resumen diario</h2>
        {!report.days.length && <p>Sin actividad en este período.</p>}
        {report.days.map(([date,d]) => <div key={date} className="grid gap-1 border-t border-border pt-2 sm:grid-cols-5">
          <strong>{date}</strong><span>Ventas {money(d.sales)}</span><span>Entradas {money(d.cash)}</span>
          <span>Gastos {money(d.expenses)}</span><span>Neto {money(d.cash-d.expenses)}</span>
        </div>)}
      </section>
      <section className={panel}>
        <h2 className="text-xl font-bold">Productos vendidos</h2>
        {!report.products.length && <p>Sin ventas en este período.</p>}
        {report.products.map(p => <p key={JSON.stringify([p.name,p.unit])}>{p.name} · {amountLabel(p.quantity.toString(),p.unit)}</p>)}
      </section>
    </>}
  </main>;
}
