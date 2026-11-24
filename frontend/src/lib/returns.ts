import type { Sale, SaleItem, Tone } from "./types";

// Unidades de una línea que ya se han devuelto (sumando todas las devoluciones)
export function returnedQuantity(sale: Sale, item: SaleItem): number {
  return sale.returns.reduce(
    (sum, saleReturn) =>
      sum + saleReturn.items.filter((line) => line.saleItemId === item.id).reduce((total, line) => total + line.quantity, 0),
    0,
  );
}

// Unidades que aún se pueden devolver de una línea
export function remainingQuantity(sale: Sale, item: SaleItem): number {
  return item.quantity - returnedQuantity(sale, item);
}

// Euros devueltos en total, sumados en céntimos
export function returnedAmount(sale: Sale): number {
  return sale.returns.reduce((cents, saleReturn) => cents + Math.round(Number(saleReturn.amount) * 100), 0) / 100;
}

export type SaleState = "PAID" | "PARTIAL" | "VOIDED";

// Cobrada, devuelta en parte o anulada (devuelta entera)
export function saleState(sale: Sale): SaleState {
  if (sale.status === "VOIDED") return "VOIDED";
  return sale.returns.length > 0 ? "PARTIAL" : "PAID";
}

export const saleStateInfo: Record<SaleState, { label: string; tone: Tone }> = {
  PAID: { label: "Cobrada", tone: "ok" },
  PARTIAL: { label: "Devuelta en parte", tone: "warn" },
  VOIDED: { label: "Anulada", tone: "neutral" },
};
