"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { formatDateTime, formatMoney, methodLabel } from "@/lib/format";
import { itemName, linesTotal } from "@/lib/products";
import { remainingQuantity, returnedQuantity } from "@/lib/returns";
import type { Sale } from "@/lib/types";
import { Button, ErrorNote, Field, Input, Modal } from "./ui";
import { IconUndo } from "./icons";

/**
 * Devolver artículos de una venta: algunos (devolución parcial) o todos (anular).
 * El dinero se devuelve con la misma forma de pago y resta en la caja de hoy,
 * no en la del día de la venta.
 */
export function ReturnModal({
  sale,
  onClose,
  onDone,
}: {
  sale: Sale;
  onClose: () => void;
  onDone: (message: string, returnId: number) => void;
}) {
  // Unidades a devolver de cada línea; empieza en 0
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | undefined>();

  const lines = sale.items.map((item) => ({ item, left: remainingQuantity(sale, item), chosen: quantities[item.id] ?? 0 }));
  const chosen = lines.filter((line) => line.chosen > 0);
  const amount = linesTotal(chosen.map((line) => ({ price: line.item.unitPrice, quantity: line.chosen })));
  const returnsEverything = lines.every((line) => line.chosen === line.left);

  function returnAll() {
    setQuantities(Object.fromEntries(lines.map((line) => [line.item.id, line.left])));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setReasonError(undefined);
    try {
      const updated = await api.post<Sale>(`/sales/${sale.id}/returns`, {
        items: chosen.map((line) => ({ saleItemId: line.item.id, quantity: line.chosen })),
        reason,
      });
      onDone(
        returnsEverything
          ? `Venta ${sale.ticketNumber} anulada: se devuelven ${formatMoney(amount)} (${methodLabel[sale.method].toLowerCase()}) y el stock ha vuelto.`
          : `Devolución registrada: ${formatMoney(amount)} (${methodLabel[sale.method].toLowerCase()}). El stock ha vuelto.`,
        updated.returns[updated.returns.length - 1].id, // la devolución recién creada (para su ticket)
      );
    } catch (err) {
      if (err instanceof ApiError && err.details.some((d) => d.field === "reason")) {
        setReasonError(err.details.find((d) => d.field === "reason")?.message);
      } else {
        setError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
      }
      setSaving(false);
    }
  }

  return (
    <Modal title={`Devolver artículos de la venta ${sale.ticketNumber}`} onClose={onClose} wide>
      <form onSubmit={onSubmit} className="space-y-4">
        <p className="text-tinta-suave">
          Vendida el {formatDateTime(sale.createdAt)} · {methodLabel[sale.method]} · {formatMoney(sale.total)}
        </p>

        <fieldset>
          <legend className="mb-2 flex w-full flex-wrap items-center justify-between gap-2 text-sm font-medium">
            ¿Qué se devuelve?
            <Button variant="secondary" onClick={returnAll}>
              Devolver todo
            </Button>
          </legend>
          <ul className="divide-y divide-linea rounded-lg border border-linea">
            {lines.map(({ item, left, chosen: value }) => (
              <li key={item.id} className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-40 flex-1">
                  <p className="font-medium">{itemName(item.productName, item.variantName)}</p>
                  <p className="text-sm text-tinta-suave">
                    {formatMoney(item.unitPrice)} · vendidas {item.quantity}
                    {returnedQuantity(sale, item) > 0 && ` · ya devueltas ${returnedQuantity(sale, item)}`}
                  </p>
                </div>
                {left === 0 ? (
                  <p className="text-sm text-tinta-suave">Ya devuelto</p>
                ) : (
                  <label className="flex items-center gap-2">
                    <span className="text-sm">Devolver</span>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={left}
                      step={1}
                      value={value}
                      onChange={(e) => {
                        const next = Math.min(left, Math.max(0, Math.floor(Number(e.target.value) || 0)));
                        setQuantities((current) => ({ ...current, [item.id]: next }));
                      }}
                      className="h-10 w-20 text-center"
                    />
                    <span className="whitespace-nowrap text-sm text-tinta-suave">de {left}</span>
                  </label>
                )}
              </li>
            ))}
          </ul>
        </fieldset>

        <Field label="Motivo" hint="Por ejemplo: bote abierto, error al cobrar, el cliente se ha arrepentido." error={reasonError}>
          <Input required minLength={3} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>

        <ul className="list-disc space-y-1 pl-5 text-sm text-tinta-suave">
          <li>Las unidades vuelven al stock.</li>
          <li>
            El dinero se devuelve en {methodLabel[sale.method].toLowerCase()} y se resta de la caja de hoy. La caja del día
            de la venta no cambia.
          </li>
          {returnsEverything && chosen.length > 0 && <li>Al devolverlo todo, la venta queda anulada.</li>}
        </ul>

        {error && <ErrorNote message={error} />}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linea pt-4">
          <p className="text-lg">
            A devolver: <strong className="font-display text-3xl font-semibold">{formatMoney(amount)}</strong>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="danger" icon={<IconUndo />} disabled={saving || chosen.length === 0}>
              {saving ? "Guardando…" : returnsEverything ? "Anular venta" : "Registrar devolución"}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
