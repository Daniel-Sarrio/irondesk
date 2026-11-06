"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { formatDuration, formatMoney } from "@/lib/format";
import type { DurationUnit, Plan } from "@/lib/types";
import {
  Button,
  Choice,
  EmptyState,
  ErrorNote,
  Field,
  Input,
  Loading,
  Modal,
  PageHeader,
  Select,
  Status,
  TableWrap,
  td,
  th,
  tr,
} from "@/components/ui";
import { IconEdit, IconPlans, IconPlus, IconPower, IconRenew, IconTrash } from "@/components/icons";

export default function PlanesPage() {
  const { data: plans, error, reload } = useApi<Plan[]>("/plans");
  // "new" = formulario vacío; un Plan = editar ese plan; null = cerrado
  const [editing, setEditing] = useState<Plan | "new" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setActionError(null);
    try {
      await action();
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
    }
  }

  function toggleActive(plan: Plan) {
    return run(() =>
      api.put(`/plans/${plan.id}`, {
        name: plan.name,
        description: plan.description ?? "",
        price: Number(plan.price),
        duration: plan.duration,
        durationUnit: plan.durationUnit,
        active: !plan.active,
      }),
    );
  }

  function remove(plan: Plan) {
    if (!window.confirm(`¿Borrar el plan ${plan.name}?`)) return;
    return run(() => api.delete(`/plans/${plan.id}`));
  }

  return (
    <>
      <PageHeader
        title="Planes"
        subtitle="Las cuotas que ofrece el gimnasio."
        icon={<IconPlans />}
        actions={
          <Button onClick={() => setEditing("new")} icon={<IconPlus />}>
            Crear plan
          </Button>
        }
      />

      {actionError && (
        <div className="mb-4">
          <ErrorNote message={actionError} />
        </div>
      )}

      {error ? (
        <ErrorNote message={error} />
      ) : !plans ? (
        <Loading />
      ) : plans.length === 0 ? (
        <EmptyState
          title="Aún no hay planes"
          icon={<IconPlans />}
          action={
            <Button onClick={() => setEditing("new")} icon={<IconPlus />}>
              Crear el primero
            </Button>
          }
        >
          Crea al menos un plan para poder asignárselo a tus clientes.
        </EmptyState>
      ) : (
        <TableWrap>
          <thead>
            <tr>
              <th className={th}>Plan</th>
              <th className={th}>Duración</th>
              <th className={`${th} text-right`}>Precio</th>
              <th className={`${th} text-right`}>Veces contratado</th>
              <th className={th}>Estado</th>
              <th className={th}>
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {plans.map((plan) => {
              const uses = plan._count?.memberships ?? 0;
              return (
                <tr key={plan.id} className={tr}>
                  <td className={td}>
                    <p className="font-medium">{plan.name}</p>
                    {plan.description && <p className="text-sm text-tinta-suave">{plan.description}</p>}
                  </td>
                  <td className={td}>
                    {formatDuration(plan)}
                    {plan.autoRenew && (
                      <span className="mt-0.5 flex items-center gap-1 text-sm text-verde-tinta">
                        <IconRenew className="size-3.5" />
                        Se renueva sola
                      </span>
                    )}
                  </td>
                  <td className={`${td} text-right font-medium`}>{formatMoney(plan.price)}</td>
                  <td className={`${td} text-right`}>{uses}</td>
                  <td className={td}>
                    <Status tone={plan.active ? "ok" : "neutral"}>{plan.active ? "Activo" : "Desactivado"}</Status>
                  </td>
                  <td className={`${td} text-right`}>
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="secondary" onClick={() => setEditing(plan)} icon={<IconEdit />}>
                        Editar
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => toggleActive(plan)} icon={<IconPower />}>
                        {plan.active ? "Desactivar" : "Activar"}
                      </Button>
                      {uses === 0 && (
                        <Button size="sm" variant="danger" onClick={() => remove(plan)} icon={<IconTrash />}>
                          Borrar
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
      )}

      {editing && (
        <Modal title={editing === "new" ? "Crear plan" : "Editar plan"} onClose={() => setEditing(null)}>
          <PlanForm
            plan={editing === "new" ? undefined : editing}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              reload();
            }}
          />
        </Modal>
      )}
    </>
  );
}

function PlanForm({ plan, onSaved, onCancel }: { plan?: Plan; onSaved: () => void; onCancel: () => void }) {
  const [form, setForm] = useState({
    name: plan?.name ?? "",
    description: plan?.description ?? "",
    price: plan ? String(Number(plan.price)) : "",
    duration: plan ? String(plan.duration) : "1",
    durationUnit: plan?.durationUnit ?? ("MONTHS" as DurationUnit),
    active: plan?.active ?? true,
    autoRenew: plan?.autoRenew ?? false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});

    const body = {
      name: form.name,
      description: form.description,
      price: Number(form.price),
      duration: Number(form.duration),
      durationUnit: form.durationUnit,
      active: form.active,
      autoRenew: form.autoRenew,
    };

    try {
      if (plan) await api.put(`/plans/${plan.id}`, body);
      else await api.post("/plans", body);
      onSaved();
    } catch (err) {
      if (err instanceof ApiError && err.details.length > 0) {
        setError("Revisa los campos marcados.");
        setFieldErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
      } else {
        setError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
      }
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Nombre" error={fieldErrors.name}>
        <Input autoFocus required value={form.name} onChange={(e) => set("name", e.target.value)} />
      </Field>
      <Field label="Descripción (opcional)" error={fieldErrors.description}>
        <Input value={form.description} onChange={(e) => set("description", e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Precio (€)"
          error={fieldErrors.price}
          hint={plan ? "Los pagos pendientes de este plan pasarán al precio nuevo." : undefined}
        >
          <Input
            type="number"
            required
            min="0"
            step="0.01"
            value={form.price}
            onChange={(e) => set("price", e.target.value)}
          />
        </Field>
        <Field
          label="Duración"
          error={fieldErrors.duration}
          hint="Meses de calendario: mensual = 1, trimestral = 3, anual = 12. Días para bonos."
        >
          <div className="flex gap-2">
            <Input
              type="number"
              required
              min="1"
              step="1"
              value={form.duration}
              onChange={(e) => set("duration", e.target.value)}
            />
            <Select
              aria-label="Unidad"
              className="w-auto"
              value={form.durationUnit}
              onChange={(e) => set("durationUnit", e.target.value as DurationUnit)}
            >
              <option value="MONTHS">meses</option>
              <option value="DAYS">días</option>
            </Select>
          </div>
        </Field>
      </div>

      <div className="space-y-1">
        <Choice
          type="checkbox"
          label="Cuota recurrente: se renueva sola al terminar cada periodo"
          checked={form.autoRenew}
          onChange={(e) => set("autoRenew", e.target.checked)}
        />
        <p className="ml-6 text-sm text-tinta-suave">
          Cada periodo nuevo deja su pago pendiente. Se para si el cliente se da de baja o debe 2 cuotas.
        </p>
      </div>

      <Choice
        type="checkbox"
        label="Plan activo (se puede asignar a clientes)"
        checked={form.active}
        onChange={(e) => set("active", e.target.checked)}
      />

      {error && <ErrorNote message={error} />}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Guardando…" : plan ? "Guardar cambios" : "Crear plan"}
        </Button>
      </div>
    </form>
  );
}
