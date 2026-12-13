"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { calculateQuote, money, type Quote } from "./quote";
import { channels, methods, today } from "./sale";
import { saveSale } from "./actions";

const field = "mt-1 block w-full min-w-0 rounded-xl bg-white border border-control-border p-3";
const button = "rounded-xl bg-primary text-white p-3 font-semibold disabled:opacity-50";

export function SaleForm({ quote, customer, done }: { quote: Quote; customer: string; done: () => void }) {
  const [operation, setOperation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const result = calculateQuote(quote);
  if ("error" in result || !result.total) return null;
  if (!operation) return <button className={button + " print:hidden"} onClick={() => setOperation(crypto.randomUUID())}>Convertir en venta</button>;
  return <form className="space-y-4 rounded-xl bg-surface-accent p-4 print:hidden" onSubmit={async event => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const message = await saveSale({ ...quote, customer, operation, received: result.total.toString(),
        date: String(data.get("date")), channel: String(data.get("channel")), method: String(data.get("method")) });
      if (message) setError(message);
      else done();
    } catch {
      setError("Conexión interrumpida. Reintenta aquí sin recargar para evitar duplicados.");
    } finally {
      setBusy(false);
    }
  }}>
    <h3 className="text-xl font-bold">Venta externa de contado</h3>
    <p>Usa esta opción para ventas fuera de Agricultor. Los pedidos de la plataforma ya descuentan existencias.</p>
    <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
      <label>Canal de venta<select name="channel" className={field}>{channels.map(v => <option key={v}>{v}</option>)}</select></label>
      <label>Medio de pago<select name="method" className={field}>{methods.map(v => <option key={v}>{v}</option>)}</select></label>
      <label>Fecha de venta<input className={field} name="date" required type="date" min="2000-01-01" max={today()} defaultValue={today()} /></label>
      <label className="flex items-center gap-2"><input required type="checkbox" className="size-5 shrink-0" />Recibí {money(result.total)} COP y autorizo descontar los productos del inventario.</label>
    </fieldset>
    {error && <p role="alert">{error}</p>}
    <button className={button} disabled={busy}>{busy ? "Registrando…" : "Confirmar venta"}</button>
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
