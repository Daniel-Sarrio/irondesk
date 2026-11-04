"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { api } from "@/lib/api";
import { formatMoney, methodLabel } from "@/lib/format";
import type { Payment, PaymentMethod } from "@/lib/types";
import { Button, ErrorNote, Field, Modal, Select } from "./ui";

interface Props {
  payment: Payment;
  onDone: () => void; // recargar la lista
  onError: (message: string) => void;
}

// Botones de un pago, iguales en la página de Pagos y en la ficha del cliente:
// - Pendiente: Cobrar (preguntando la forma de pago)
// - Cobrado: Deshacer cobro (vuelve a pendiente)
// - Borrar: solo los cobros sueltos; el pago de un plan nunca se borra
export function PaymentActions({ payment, onDone, onError }: Props) {
  const [charging, setCharging] = useState(false);

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
      onDone();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
    }
  }

  function unpay() {
    if (!window.confirm("¿Deshacer este cobro? El pago volverá a quedar pendiente.")) return;
    return run(() => api.patch(`/payments/${payment.id}/unpay`));
  }

  function remove() {
    if (!window.confirm("¿Borrar este pago? Úsalo solo para corregir un error de registro.")) return;
    return run(() => api.delete(`/payments/${payment.id}`));
  }

  return (
    <div className="flex justify-end gap-2">
      {payment.status === "PENDING" ? (
        <Button size="sm" variant="secondary" onClick={() => setCharging(true)}>
          Cobrar
        </Button>
      ) : (
        <Button size="sm" variant="secondary" onClick={unpay}>
          Deshacer cobro
        </Button>
      )}
      {!payment.membershipId && (
        <Button size="sm" variant="danger" onClick={remove}>
          Borrar
        </Button>
      )}

      {/* text-left: la ventana está dentro de una celda alineada a la derecha */}
      {charging && (
        <div className="text-left">
          <Modal title="Cobrar pago" onClose={() => setCharging(false)}>
            <ChargeForm
              payment={payment}
              onCancel={() => setCharging(false)}
              onSaved={() => {
                setCharging(false);
                onDone();
              }}
            />
          </Modal>
        </div>
      )}
    </div>
  );
}

function ChargeForm({ payment, onSaved, onCancel }: { payment: Payment; onSaved: () => void; onCancel: () => void }) {
  const [method, setMethod] = useState<PaymentMethod>(payment.method);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.patch(`/payments/${payment.id}/pay`, { method });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <p>
        {payment.concept ?? "Pago"}: <span className="font-medium">{formatMoney(payment.amount)}</span>
      </p>
      <Field label="Forma de pago">
        <Select autoFocus value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
          {(Object.keys(methodLabel) as PaymentMethod[]).map((key) => (
            <option key={key} value={key}>
              {methodLabel[key]}
            </option>
          ))}
        </Select>
      </Field>

      {error && <ErrorNote message={error} />}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Cobrando…" : "Cobrar"}
        </Button>
      </div>
    </form>
  );
}
