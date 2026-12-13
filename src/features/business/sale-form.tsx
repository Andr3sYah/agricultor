"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { calculateQuote, money, type Quote } from "./quote";
import { channels, methods, today } from "./sale";
import { findCustomers, saveSale } from "./actions";

const field = "mt-1 block w-full min-w-0 rounded-xl bg-white border border-control-border p-3";
const button = "rounded-xl bg-primary text-white p-3 font-semibold disabled:opacity-50";

export function SaleForm({ quote, customer, done }: { quote: Quote; customer: string; done: () => void }) {
  const [operation, setOperation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [credit, setCredit] = useState(false);
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState<Awaited<ReturnType<typeof findCustomers>>>([]);
  const [initial, setInitial] = useState("0");
  const result = calculateQuote(quote);
  if ("error" in result || !result.total) return null;
  if (!operation) return <button className={button + " print:hidden"} onClick={() => setOperation(crypto.randomUUID())}>Convertir en venta</button>;
  return <form className="space-y-4 rounded-xl bg-surface-accent p-4 print:hidden" onSubmit={async event => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const message = await saveSale({ ...quote, customer, operation, received: credit ? initial : result.total.toString(),
        customerId: credit ? String(data.get("customerId")) : undefined,
        date: String(data.get("date")), channel: String(data.get("channel")), method: String(data.get("method")) });
      if (message) setError(message);
      else done();
    } catch {
      setError("Conexión interrumpida. Reintenta aquí sin recargar para evitar duplicados.");
    } finally {
      setBusy(false);
    }
  }}>
    <h3 className="text-xl font-bold">Venta externa</h3>
    <p>Usa esta opción para ventas fuera de Agricultor. Los pedidos de la plataforma ya descuentan existencias.</p>
    <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
      <label className="sm:col-span-2"><input type="checkbox" checked={credit} onChange={e => setCredit(e.target.checked)} /> Vender fiado</label>
      {credit && <>
        <div className="sm:col-span-2">
          <label>Buscar cliente<input className={field} value={search} onChange={e => setSearch(e.target.value)} /></label>
          <button type="button" className="min-h-11 underline" onClick={async () => {
            setBusy(true);
            try {
              const found = await findCustomers(search);
              setMatches(found);
              setError(found.length ? "" : "Sin resultados. Registra al cliente en Clientes y fiados.");
            } catch { setError("No se pudo buscar. Intenta de nuevo."); }
            finally { setBusy(false); }
          }}>Buscar en el directorio</button>
          <a className="ml-2 underline" href="/mi-cuenta/negocio/clientes" target="_blank" rel="noreferrer">Crear cliente en otra pestaña</a>
          <label className="block">Cliente del fiado<select name="customerId" required className={field}>
            <option value="">Selecciona el cliente</option>
            {matches.map(c => <option key={c.id} value={c.id}>{c.name} {c.phone}</option>)}
          </select></label>
        </div>
        <label>Pago inicial (COP)<input className={field} required pattern="[0-9]+" maxLength={18} inputMode="numeric" value={initial} onChange={e => setInitial(e.target.value)} /></label>
        <p className="font-bold">{/^[0-9]+$/.test(initial) && BigInt(initial) < result.total ? "Saldo " + money(result.total - BigInt(initial)) : "El pago inicial debe ser menor que el total."}</p>
      </>}
      <label>Canal de venta<select name="channel" className={field}>{channels.map(v => <option key={v}>{v}</option>)}</select></label>
      <label>Medio de pago<select name="method" className={field}>{methods.map(v => <option key={v}>{v}</option>)}</select></label>
      <label>Fecha de venta<input className={field} name="date" required type="date" min="2000-01-01" max={today()} defaultValue={today()} /></label>
      <label className="flex items-center gap-2"><input required type="checkbox" className="size-5 shrink-0" />{credit ? "Confirmo el cliente y el pago inicial" : "Recibí " + money(result.total) + " COP"} y autorizo descontar los productos del inventario.</label>
    </fieldset>
    {error && <p role="alert">{error}</p>}
    <button className={button} disabled={busy || (credit && (!/^[0-9]+$/.test(initial) || BigInt(initial) >= result.total))}>{busy ? "Registrando…" : "Confirmar venta"}</button>
  </form>;
}

export function VoidButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <>
    <button className="min-h-11 font-semibold text-red-800 underline" disabled={busy} onClick={async () => {
      if (!confirm("¿Anular esta venta y devolver las cantidades al inventario? La devolución del dinero se gestiona por separado.")) return;
      setBusy(true);
      try {
        const message = await saveSale({ cancel: id });
        setError(message);
        if (!message) router.refresh();
      } catch {
        setError("Revisa el historial para confirmar si la venta se anuló.");
      } finally {
        setBusy(false);
      }
    }}>Anular venta</button>
    {error && <p role="alert">{error}</p>}
  </>;
}

export function PaymentForm({ saleId }: { saleId: string }) {
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!reference) return <button className={button} onClick={() => setReference(crypto.randomUUID())}>Registrar abono</button>;
  return <form className="grid gap-3 rounded-xl bg-surface-accent p-3" onSubmit={async e => {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    setBusy(true);
    try {
      const message = await saveSale({ payment: { saleId, reference, amount: String(data.get("amount")), method: String(data.get("method")) } });
      setError(message);
      if (!message) setReference("");
    } catch { setError("Reintenta sin recargar para conservar la referencia del abono."); }
    finally { setBusy(false); }
  }}>
    <label>Valor del abono (COP)<input name="amount" className={field} inputMode="numeric" required pattern="[1-9][0-9]*" maxLength={18} /></label>
    <label>Medio del abono<select name="method" className={field}>{methods.map(m => <option key={m}>{m}</option>)}</select></label>
    {error && <p role="alert">{error}</p>}
    <button disabled={busy} className={button}>Confirmar dinero recibido</button>
  </form>;
}
