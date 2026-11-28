"use client";

import { useActionState, useId, useState } from "react";
import type { OrderDeliveryDetails, OrderExternalPayment } from "@/generated/prisma/client";
import { formatAgriculturalValue } from "@/features/unit-converter/agricultural-units";
import { saveExternalPayment } from "./external-payment-action";

export function ExternalPaymentForm({
  delivery,
  payment,
  amountCOP,
}: {
  delivery: OrderDeliveryDetails;
  payment?: Pick<OrderExternalPayment, "method" | "wompiUrl" | "externalUrl">;
  amountCOP: string | null;
}) {
  const [method, setMethod] = useState(payment?.method ?? "");
  const methodId = useId();
  const [state, action, pending] = useActionState(saveExternalPayment.bind(null, delivery), { message: "" });
  const paymentUrl = payment?.externalUrl ?? payment?.wompiUrl ?? "";
  const externalMethod = method === "WOMPI" || method === "MERCADOPAGO" || method === "OTHER";
  const providerName = method === "WOMPI" ? "Wompi"
    : method === "MERCADOPAGO" ? "Mercado Pago"
      : "otro proveedor HTTPS";
  return (
    <details className="mt-3 rounded-xl border border-slate-200 px-3">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">Configurar pago del pedido</summary>
      <form action={action} className="space-y-3 pb-3" onReset={(event) => event.preventDefault()}>
        <p className="text-sm text-slate-700">
          Total acordado del pedido: {amountCOP === null ? "no disponible" : `$ ${formatAgriculturalValue(amountCOP)} COP`}.
          El enlace debe cobrar exactamente ese importe.
        </p>
        <div>
          <label className="block text-sm font-medium" htmlFor={methodId}>Forma de pago</label>
          <select className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3" id={methodId} name="method" onChange={(event) => setMethod(event.target.value)} value={method}>
            <option value="">Elige una opción</option>
            <option value="TRANSFER">Transferencia directa</option>
            <option value="ON_DELIVERY">Pago contra entrega</option>
            <option value="WOMPI">Enlace Wompi</option>
            <option value="MERCADOPAGO">Enlace de Mercado Pago</option>
            <option value="OTHER">Otro enlace HTTPS</option>
          </select>
        </div>
        {externalMethod && (
          <>
            <label className="block text-sm font-medium">Enlace de pago de {providerName}
              <input className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3" defaultValue={paymentUrl} maxLength={2048} name="paymentUrl" required type="url" />
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input className="mt-0.5 size-5" key={method} name="paymentChecked" required type="checkbox" />
              Confirmo que el enlace es de mi comercio y cobra el total mostrado para este pedido.
            </label>
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <button className="min-h-11 rounded-lg bg-emerald-800 px-3 font-semibold text-white" disabled={pending || (externalMethod && amountCOP === null)} type="submit">Guardar forma de pago</button>
          {payment && <button className="min-h-11 rounded-lg border border-slate-300 px-3 font-semibold" disabled={pending} formNoValidate name="operation" type="submit" value="remove">Retirar forma de pago</button>}
        </div>
        {state.message && <p role={state.ok ? "status" : "alert"}>{state.message}</p>}
      </form>
    </details>
  );
}
