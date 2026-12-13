"use client";

import { changeWatch } from "./watch";
import { SaleForm } from "./sale-form";
import Link from "next/link";
import { useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import {
  amountLabel, calculateQuote, lowStock, money, quantityLabel, quoteText, unitName,
  type QuoteLine, type StockItem,
} from "./quote";

const field = "mt-1 block w-full min-w-0 rounded-xl border border-control-border bg-white px-3 py-3 font-normal";
const panel = "min-w-0 space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-6";
const button = "inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-4 py-3 text-center font-bold text-white hover:bg-primary-hover disabled:opacity-50";
const secondary = "inline-flex min-h-11 items-center justify-center rounded-xl border border-control-border px-4 py-2 text-center font-semibold text-primary";

function Inventory({ items }: { items: StockItem[] }) {
  const units = [...new Set(items.map(item => item.unit))];
  const [unit, setUnit] = useState(units[0]);
  const [threshold, setThreshold] = useState("5");
  const matches = lowStock(items, unit, threshold);
  const [selected, setSelected] = useState("");
  const watched = items.find(p => p.id === selected) ?? items[0];
  return (
    <section className={panel}>
      <h2 className="text-2xl font-bold">Existencias bajas</h2>
      <details className="border-t border-border pt-3">
        <summary className="cursor-pointer font-bold">Alertas por producto</summary>
        <p className="my-3 text-sm">Recibirás un aviso interno al llegar al mínimo. Usa 0 para avisar solo al agotarse. Si cambias de unidad, configura el mínimo de nuevo.</p>
        <label>Producto para alertas
          <select className={field} value={watched.id} onChange={e => setSelected(e.target.value)}>
            {items.map(p => <option value={p.id} key={p.id}>{p.name} · {unitName(p.unit)} {p.minimum && "✓"}</option>)}
          </select>
        </label>
        <form key={watched.id + ":" + watched.minimum} action={changeWatch} className="my-3 space-y-2">
          <input type="hidden" name="productId" value={watched.id} />
          <input type="hidden" name="unit" value={watched.unit} />
          <label className="block">Mínimo en {unitName(watched.unit).toLowerCase()}
            <input className={field} name="minimum" defaultValue={watched.minimum} required inputMode="decimal" pattern="[0-9]{1,9}([.,][0-9]{1,3})?" />
          </label>
          <button className={button} name="mode" value="save">Guardar alerta</button>
          {watched.minimum && <><p role="status">Alerta activa en {amountLabel(watched.minimum, watched.unit)}</p>
            <button className={secondary} name="mode" value="remove" formNoValidate>Quitar alerta</button></>}
        </form>
        <Link prefetch={false} href="/mi-cuenta/avisos" className="font-bold underline">Consultar avisos</Link>
      </details>
      <p className="text-sm">Revisa qué productos están en el mínimo o por debajo. El límite solo se usa en esta consulta.</p>
      <label className="block font-semibold">Unidad de inventario
        <select className={field} value={unit} onChange={e => setUnit(e.target.value)}>
          {units.map(value => <option key={value} value={value}>{unitName(value)}</option>)}
        </select>
      </label>
      <label className="block font-semibold">Cantidad mínima
        <input className={field} inputMode="decimal" maxLength={13} value={threshold} onChange={e => setThreshold(e.target.value)} />
      </label>
      <div aria-live="polite">
        {!matches ? <p>Usa una cantidad válida con hasta tres decimales.</p> : !matches.length ?
          <p>Todos superan el mínimo en esta unidad.</p> :
          <ul className="divide-y divide-border">
            {matches.map(item => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link prefetch={false} className="min-w-0 py-2 font-semibold text-primary underline wrap-anywhere" href={`/mi-cuenta/productos/${encodeURIComponent(item.id)}/editar`}>{item.name}</Link>
                <strong className="rounded-lg bg-amber-100 px-2 py-1 text-sm text-amber-950">{Number(item.stock) ? quantityLabel(item.stock) : "Agotado"}</strong>
              </li>
            ))}
          </ul>}
      </div>
    </section>
  );
}

function StoreCode({ url }: { url: string | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  function download() {
    if (!canvas.current) return;
    const link = document.createElement("a");
    link.href = canvas.current.toDataURL("image/png");
    link.download = "mi-tienda-agricultor.png";
    link.click();
  }
  return (
    <section className={panel}>
      <h2 className="text-2xl font-bold">QR de mi tienda</h2>
      {url ? <>
        <p className="text-sm">Tus compradores pueden escanearlo para ver el perfil y las ofertas públicas.</p>
        <QRCodeCanvas ref={canvas} value={url} size={512} marginSize={4} level="M"
          title="Código QR de mi tienda" className="mx-auto" style={{ width: "100%", maxWidth: 224, height: "auto" }} />
        <button className={secondary + " w-full"} onClick={download}>Descargar QR</button>
        <a href={url} target="_blank" rel="noreferrer" className="block py-2 text-center text-primary underline">Ver destino del QR</a>
      </> : <p>El código estará disponible cuando publiques tu perfil de vendedor desde Mi cuenta.</p>}
    </section>
  );
}

export function BusinessTools({ items, shop, profileUrl }: {
  items: StockItem[]; shop: string; profileUrl: string | null;
}) {
  const [saved, setSaved] = useState(false);
  const [lines, setLines] = useState<QuoteLine[]>([]);
  const [buyer, setBuyer] = useState("");
  const [hours, setHours] = useState(48);
  const [freight, setFreight] = useState("");
  const [discount, setDiscount] = useState("");
  const [preview, setPreview] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const quote = { lines, freight, discount };
  const result = calculateQuote(quote);
  const available = items.filter(item => Number(item.stock) > 0 && !lines.some(line => line.item.id === item.id));
  function add(id: string) {
    const item = available.find(option => option.id === id);
    if (!item) return;
    setSaved(false);
    setLines([...lines, { item, quantity: Number(item.stock) < 1 ? item.stock : "1", price: item.priceCOP?.toString() ?? "" }]);
  }
  function update(id: string, values: Partial<Pick<QuoteLine, "price" | "quantity">>) {
    setLines(lines.map(line => line.item.id === id ? { ...line, ...values } : line));
  }
  function show(text: string) {
    setPreview(text);
    setCopyStatus("");
    heading.current?.focus();
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(preview);
      setCopyStatus("Cotización copiada.");
    } catch {
      setCopyStatus("Selecciona el texto de la cotización para copiarlo.");
    }
  }
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] print:block">
      <section className={panel + " print:border-0 print:p-0"}>
        <h2 className="text-3xl font-bold print:hidden" tabIndex={-1} ref={heading}>{preview ? "Revisar cotización" : "Nueva cotización"}</h2>
        <Link prefetch={false} className="block font-semibold text-primary underline print:hidden" href="/mi-cuenta/negocio/ventas">Historial de ventas externas</Link>
        <Link prefetch={false} className="block font-semibold text-primary underline print:hidden" href="/mi-cuenta/negocio/clientes">Clientes y fiados</Link>
        <Link prefetch={false} className="block font-semibold text-primary underline print:hidden" href="/mi-cuenta/negocio/caja">Caja y reportes</Link>
        <div className="flex flex-wrap gap-4 font-semibold text-primary underline print:hidden"><Link prefetch={false} href="/mi-cuenta/agenda#cosechas">Calendario de cosechas</Link><Link prefetch={false} href="/mi-cuenta/calculadora">Comparar rentabilidad</Link></div>
        {saved && !lines.length && <p role="status" className="rounded-xl bg-surface-accent p-4">Venta registrada. Actualizamos las existencias.</p>}
        {preview ? <>
          <p className="rounded-xl bg-surface-accent p-4 leading-7 whitespace-pre-wrap wrap-anywhere print:p-0">{preview}</p>
          <div className="flex flex-wrap gap-3 print:hidden">
            <a className={button} target="_blank" rel="noreferrer" href={`https://wa.me/?${new URLSearchParams({ text: preview })}`}>Compartir por WhatsApp</a>
            <button className={secondary} onClick={() => window.print()}>Imprimir o guardar PDF</button>
            <button className={secondary} onClick={copy}>Copiar texto</button>
            <button className={secondary} onClick={() => show("")}>Editar cotización</button>
          </div>
          <SaleForm quote={quote} customer={buyer} done={() => {
            setSaved(true);
            setLines([]);
            setBuyer("");
            setFreight("");
            setDiscount("");
            show("");
          }} />
          <p className="print:hidden" role="status">{copyStatus}</p>
        </> : <>
          <p className="text-sm">Los cambios se quedan en esta pestaña hasta que recargues o salgas. Para registrar una venta externa, prepara la cotización y elige «Convertir en venta». Cotizar no cambia precios ni reserva inventario.</p>
          <label className="block font-semibold">Cliente (opcional)
            <input className={field} maxLength={80} value={buyer} placeholder="Nombre del cliente o negocio" onChange={e => setBuyer(e.target.value)} />
          </label>
          <label className="block font-semibold">Agregar producto
            <select className={field} value="" onChange={e => add(e.target.value)} disabled={!available.length}>
              <option value="">{available.length ? "Elige de tu inventario" : "Sin más productos disponibles"}</option>
              {available.map(item => <option key={item.id} value={item.id}>{item.name} · {amountLabel(item.stock, item.unit)}</option>)}
            </select>
          </label>
          {!available.length && !lines.length && <Link prefetch={false} className={secondary} href="/mi-cuenta/productos">Gestionar inventario</Link>}
          {lines.map(({ item, quantity, price }, index) => (
            <fieldset key={item.id} className="min-w-0 rounded-xl border border-border bg-background p-3">
              <legend className="max-w-full px-1 font-bold wrap-anywhere">{item.name}</legend>
              <p className="text-sm">Disponible: {amountLabel(item.stock, item.unit)}</p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <label className="min-w-0 font-semibold">Cantidad
                  <input className={field} inputMode="decimal" maxLength={13} value={quantity} onChange={e => update(item.id, { quantity: e.target.value })} />
                </label>
                <label className="min-w-0 font-semibold">Precio por {unitName(item.unit).toLowerCase()} (COP)
                  <input className={field} placeholder="Precio acordado" inputMode="numeric" maxLength={16} value={price} onChange={e => update(item.id, { price: e.target.value })} />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button className="min-h-11 text-red-800 underline" aria-label={`Quitar ${item.name}`} onClick={() => setLines(lines.filter(line => line.item.id !== item.id))}>Quitar</button>
                {result.amounts && <strong>{money(result.amounts[index])}</strong>}
              </div>
            </fieldset>
          ))}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="min-w-0 font-semibold">Transporte (COP)
              <input className={field} placeholder="0" inputMode="numeric" maxLength={16} value={freight} onChange={e => setFreight(e.target.value)} />
            </label>
            <label className="min-w-0 font-semibold">Descuento (COP)
              <input className={field} placeholder="0" inputMode="numeric" maxLength={16} value={discount} onChange={e => setDiscount(e.target.value)} />
            </label>
          </div>
          <label className="block font-semibold">Vigencia
            <select className={field} value={hours} onChange={e => setHours(Number(e.target.value))}>
              {[24,48,72].map(h => <option key={h} value={h}>{h} horas</option>)}
            </select>
          </label>
          <div aria-live="polite" className="rounded-xl bg-surface-accent p-4 wrap-anywhere">
            {"error" in result ? <p>{result.error}</p> : <>
              <p>Subtotal {money(result.subtotal)}</p>
              <p className="text-xl font-bold">Total {money(result.total)} COP</p>
            </>}
          </div>
          <button className={button + " w-full"} disabled={"error" in result} onClick={() => show(quoteText(quote, shop, buyer, hours, new Date()) ?? "")}>Preparar cotización</button>
        </>}
      </section>
      <aside className="min-w-0 space-y-5 print:hidden">
        {items.length > 0 && <Inventory items={items} />}
        <StoreCode url={profileUrl} />
      </aside>
    </div>
  );
}
