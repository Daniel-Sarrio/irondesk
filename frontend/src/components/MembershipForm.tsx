"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { formatDuration, formatMoney, methodLabel } from "@/lib/format";
import type { Plan, PaymentMethod } from "@/lib/types";
import { Button, Choice, ErrorNote, Field, Input, Loading, Select } from "./ui";

interface Props {
  clientId: number;
  renewing: boolean; // true si el cliente ya ha tenido algún plan
  onSaved: () => void;
  onCancel: () => void;
}

type PaymentChoice = "PAID" | "PENDING" | "NONE";

export function MembershipForm({ clientId, renewing, onSaved, onCancel }: Props) {
  const { data: plans, error: plansError } = useApi<Plan[]>("/plans");
  const [planId, setPlanId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [payment, setPayment] = useState<PaymentChoice>("PAID");
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (plansError) return <ErrorNote message={plansError} />;
  if (!plans) return <Loading />;

  const activePlans = plans.filter((plan) => plan.active);
  if (activePlans.length === 0) {
    return (
      <div className="space-y-4">
        <ErrorNote message="No hay ningún plan activo. Crea uno en la sección Planes." />
        <div className="flex justify-end">
          <Button variant="secondary" onClick={onCancel}>
            Cerrar
          </Button>
        </div>
      </div>
    );
  }

  const selectedId = planId || String(activePlans[0].id);
  const selected = activePlans.find((plan) => String(plan.id) === selectedId) ?? activePlans[0];

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    try {
      await api.post("/memberships", {
        clientId,
        planId: Number(selectedId),
        startDate, // vacío = el backend lo calcula
        payment: payment === "NONE" ? undefined : { method, status: payment },
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Plan">
        <Select value={selectedId} onChange={(e) => setPlanId(e.target.value)} autoFocus>
          {activePlans.map((plan) => (
            <option key={plan.id} value={plan.id}>
              {plan.name} — {formatMoney(plan.price)}, {formatDuration(plan)}
            </option>
          ))}
        </Select>
      </Field>

      <Field
        label="Fecha de inicio (opcional)"
        hint="Si la dejas vacía, empieza hoy o cuando termine el plan que tenga ahora."
      >
        <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
      </Field>

      {selected.autoRenew && (
        <p className="rounded-md bg-verde-suave px-3 py-2 text-sm text-verde-tinta">
          Cuota recurrente: cada {formatDuration(selected)} empezará un periodo nuevo con su pago pendiente, hasta
          que el cliente se dé de baja.
        </p>
      )}

      <fieldset>
        <legend className="mb-1 text-sm font-medium">Cobro de {formatMoney(selected.price)}</legend>
        <div className="space-y-1">
          <Choice
            name="payment"
            label="Cobrado ahora"
            checked={payment === "PAID"}
            onChange={() => setPayment("PAID")}
          />
          <Choice
            name="payment"
            label="Pendiente de pago"
            checked={payment === "PENDING"}
            onChange={() => setPayment("PENDING")}
          />
          <Choice
            name="payment"
            label="No registrar el pago"
            checked={payment === "NONE"}
            onChange={() => setPayment("NONE")}
          />
        </div>
      </fieldset>

      {payment !== "NONE" && (
        <Field label={payment === "PAID" ? "Forma de pago" : "Forma de pago prevista"}>
          <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {(Object.keys(methodLabel) as PaymentMethod[]).map((key) => (
              <option key={key} value={key}>
                {methodLabel[key]}
              </option>
            ))}
          </Select>
        </Field>
      )}

      {error && <ErrorNote message={error} />}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Guardando…" : renewing ? "Renovar plan" : "Asignar plan"}
        </Button>
      </div>
    </form>
  );
}
