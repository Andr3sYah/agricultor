import type { Quote } from "./quote";

export const channels = ["Finca", "Plaza", "WhatsApp", "Otro"];
export const methods = ["Efectivo", "Transferencia", "Tarjeta", "Otro"];
export type SaleInput = Quote & {
  operation: string;
  customerId?: string;
  customer: string;
  channel: string;
  method: string;
  date: string;
  received: string;
};

export function today() {
  return new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
}
