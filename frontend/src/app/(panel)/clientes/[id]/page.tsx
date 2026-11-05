"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import {
  describeRemaining,
  formatDate,
  formatMoney,
  formatTimestamp,
  methodLabel,
  stateInfo,
} from "@/lib/format";
import type { ClientDetail, Membership, PaymentMethod, PaymentStatus } from "@/lib/types";
import { ClientForm } from "@/components/ClientForm";
import { MembershipForm } from "@/components/MembershipForm";
import { PaymentActions } from "@/components/PaymentActions";
import {
  Button,
  buttonClass,
  Choice,
  EmptyState,
  ErrorNote,
  Field,
  Loading,
  Modal,
  SectionTitle,
  Select,
  card,
  Status,
  TableWrap,
  td,
  th,
  tr,
} from "@/components/ui";
import {
  IconArrowLeft,
  IconCheck,
  IconClock,
  IconEdit,
  IconIdCard,
  IconPayments,
  IconPlans,
  IconPlus,
  IconPower,
  IconRenew,
  IconShield,
  IconTrash,
} from "@/components/icons";

export default function ClienteDetallePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: client, error, reload } = useApi<ClientDetail>(`/clients/${id}`);
  const [modal, setModal] = useState<"edit" | "plan" | null>(null);
  const [payingFor, setPayingFor] = useState<Membership | null>(null); // plan al que se registra el cobro
  const [actionError, setActionError] = useState<string | null>(null);

  if (error) {
    return (
      <div className="space-y-4">
        <ErrorNote message={error} />
        <Link href="/clientes" className={buttonClass("link")}>
          <IconArrowLeft />
          Volver a clientes
        </Link>
      </div>
    );
  }
  if (!client) return <Loading />;

  const current = client.memberships[0];
  const state = stateInfo[client.state];

  // Un plan asignado con "No registrar el pago" no tiene ningún pago ligado
  const hasPayment = (membership: Membership) =>
    client.payments.some((payment) => payment.membershipId === membership.id);

  // Ejecuta una acción y recarga la ficha; si falla, muestra el motivo
  async function run(action: () => Promise<unknown>) {
    setActionError(null);
    try {
      await action();
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
    }
  }

  function removeMembership(membership: Membership) {
    const sure = window.confirm(
      `¿Quitar el plan ${membership.plan.name} del ${formatDate(membership.startDate)} al ${formatDate(membership.endDate)}?\n\nÚsalo solo si se asignó por error. Su pago pendiente también se borrará y, si es el último periodo de una cuota recurrente, dejará de renovarse.`,
    );
    if (!sure) return;
    return run(() => api.delete(`/memberships/${membership.id}`));
  }

  async function remove() {
    const sure = window.confirm(
      `¿Borrar los datos personales de ${client!.firstName} ${client!.lastName}?\n\nSe borran su nombre, contacto, DNI, notas y sus pagos pendientes. Sus pagos cobrados se conservan de forma anónima para la contabilidad.\n\nNo se puede deshacer. Si solo quiere dejar el gimnasio, es mejor darle de baja.`,
    );
    if (!sure) return;
    setActionError(null);
    try {
      await api.delete(`/clients/${client!.id}`);
      router.replace("/clientes");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
    }
  }

  return (
    <>
      <Link href="/clientes" className={`${buttonClass("link")} mb-4`}>
        <IconArrowLeft />
        Volver a clientes
      </Link>

      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight">
            {client.firstName} {client.lastName}
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-4 text-tinta-suave">
            <span>Socio nº {client.memberNumber}</span>
            <Status tone={state.tone}>
              <span className="text-tinta">{state.label}</span>
            </Status>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setModal("edit")} icon={<IconEdit />}>
            Editar datos
          </Button>
          <Button onClick={() => setModal("plan")} icon={current ? <IconRenew /> : <IconPlus />}>
            {current ? "Renovar plan" : "Asignar plan"}
          </Button>
        </div>
      </header>

      {actionError && (
        <div className="mb-6">
          <ErrorNote message={actionError} />
        </div>
      )}

      <section>
        <SectionTitle icon={<IconPlans />}>Plan actual</SectionTitle>
        {current ? (
          <div className={`${card} mt-2 flex flex-wrap items-start justify-between gap-4 border-l-4 border-l-suelo px-5 py-4`}>
            <div>
              <p className="font-display text-3xl font-semibold leading-tight">{current.plan.name}</p>
              <p className="mt-1">
                Válido del {formatDate(current.startDate)} al {formatDate(current.endDate)}.{" "}
                <span className="font-medium">{describeRemaining(current.endDate)}.</span>
              </p>
              {client.state === "leaving" ? (
                <p className="mt-1 text-amarillo-tinta">Se ha dado de baja: tiene acceso hasta el final y no se renovará.</p>
              ) : (
                client.renews && (
                  <p className="mt-1 flex items-center gap-1.5 text-verde-tinta">
                    <IconRenew className="size-4" />
                    Se renueva solo el {formatDate(nextDay(current.endDate))}, con su pago pendiente.
                  </p>
                )
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {!hasPayment(current) && (
                <Button size="sm" variant="secondary" onClick={() => setPayingFor(current)} icon={<IconPayments />}>
                  Registrar cobro
                </Button>
              )}
              <Button size="sm" variant="danger" onClick={() => removeMembership(current)} icon={<IconTrash />}>
                Quitar plan
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-2">
            <EmptyState
              title="Todavía no tiene ningún plan"
              icon={<IconPlans />}
              action={
                <Button onClick={() => setModal("plan")} icon={<IconPlus />}>
                  Asignar plan
                </Button>
              }
            >
              Asígnale un plan para que empiece a contar su fecha de caducidad.
            </EmptyState>
          </div>
        )}
      </section>

      <section className="mt-10">
        <SectionTitle icon={<IconIdCard />}>Datos</SectionTitle>
        <dl className={`${card} mt-3 grid gap-x-8 gap-y-4 px-5 py-4 sm:grid-cols-2 lg:grid-cols-3`}>
          <Detail label="Teléfono" value={client.phone} />
          <Detail label="Email" value={client.email} />
          <Detail label="DNI o NIE" value={client.dni} />
          <Detail label="Fecha de nacimiento" value={client.birthDate ? formatDate(client.birthDate) : null} />
          <Detail label="Alta en el gimnasio" value={formatTimestamp(client.joinedAt)} />
          <Detail
            label="Protección de datos"
            value={client.consentGivenAt ? `Consentimiento firmado el ${formatTimestamp(client.consentGivenAt)}` : "Falta el consentimiento firmado"}
          />
          <div className="sm:col-span-2 lg:col-span-3">
            <Detail label="Notas" value={client.notes} />
          </div>
        </dl>
      </section>

      <section className="mt-10">
        <SectionTitle icon={<IconPayments />} className="mb-3">
          Pagos
        </SectionTitle>
        {client.payments.length === 0 ? (
          <EmptyState title="Sin pagos registrados" icon={<IconPayments />}>
            Al asignar un plan puedes registrar el cobro en el mismo paso.
          </EmptyState>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th className={th}>Fecha</th>
                <th className={th}>Concepto</th>
                <th className={th}>Método</th>
                <th className={th}>Estado</th>
                <th className={`${th} text-right`}>Importe</th>
                <th className={th}>
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {client.payments.map((payment) => (
                <tr key={payment.id} className={tr}>
                  <td className={td}>{formatTimestamp(payment.paidAt ?? payment.createdAt)}</td>
                  <td className={td}>{payment.concept ?? "Pago"}</td>
                  <td className={td}>{methodLabel[payment.method]}</td>
                  <td className={td}>
                    <Status tone={payment.status === "PAID" ? "ok" : "warn"}>
                      {payment.status === "PAID" ? "Cobrado" : "Pendiente"}
                    </Status>
                  </td>
                  <td className={`${td} text-right font-medium`}>{formatMoney(payment.amount)}</td>
                  <td className={`${td} text-right`}>
                    <PaymentActions
                      payment={payment}
                      onDone={() => {
                        setActionError(null);
                        reload();
                      }}
                      onError={setActionError}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </section>

      {client.memberships.length > 1 && (
        <section className="mt-10">
          <SectionTitle icon={<IconClock />} className="mb-3">
            Historial de planes
          </SectionTitle>
          <TableWrap>
            <thead>
              <tr>
                <th className={th}>Plan</th>
                <th className={th}>Desde</th>
                <th className={th}>Hasta</th>
                <th className={th}>
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {client.memberships.map((membership) => (
                <tr key={membership.id} className={tr}>
                  <td className={td}>{membership.plan.name}</td>
                  <td className={td}>{formatDate(membership.startDate)}</td>
                  <td className={td}>{formatDate(membership.endDate)}</td>
                  <td className={`${td} text-right`}>
                    <div className="flex justify-end gap-2">
                      {!hasPayment(membership) && (
                        <Button size="sm" variant="secondary" onClick={() => setPayingFor(membership)} icon={<IconPayments />}>
                          Registrar cobro
                        </Button>
                      )}
                      <Button size="sm" variant="danger" onClick={() => removeMembership(membership)} icon={<IconTrash />}>
                        Quitar
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </section>
      )}

      <section className="mt-12 border-t border-linea pt-6">
        <SectionTitle icon={<IconShield />}>Baja y borrado</SectionTitle>
        <p className="mb-3 mt-1 max-w-prose text-tinta-suave">
          Dar de baja conserva el historial: el plan deja de renovarse, pero el cliente mantiene el acceso hasta el
          final del periodo que ya pagó. Borrar sus datos es para cuando pide que se supriman (RGPD): se borran
          para siempre sus datos personales, y sus pagos cobrados se conservan de forma anónima para la contabilidad.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            icon={<IconPower />}
            onClick={() =>
              run(() => api.patch(`/clients/${client.id}/status`, { status: client.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" }))
            }
          >
            {client.status === "ACTIVE" ? "Dar de baja" : "Reactivar cliente"}
          </Button>
          <Button variant="danger" onClick={remove} icon={<IconTrash />}>
            Borrar datos personales
          </Button>
        </div>
      </section>

      {modal === "edit" && (
        <Modal title="Editar datos" onClose={() => setModal(null)}>
          <ClientForm
            client={client}
            onCancel={() => setModal(null)}
            onSaved={() => {
              setModal(null);
              reload();
            }}
          />
        </Modal>
      )}

      {modal === "plan" && (
        <Modal title={current ? "Renovar plan" : "Asignar plan"} onClose={() => setModal(null)}>
          <MembershipForm
            clientId={client.id}
            renewing={Boolean(current)}
            onCancel={() => setModal(null)}
            onSaved={() => {
              setModal(null);
              reload();
            }}
          />
        </Modal>
      )}

      {payingFor && (
        <Modal title="Registrar cobro del plan" onClose={() => setPayingFor(null)}>
          <MembershipPaymentForm
            membership={payingFor}
            onCancel={() => setPayingFor(null)}
            onSaved={() => {
              setPayingFor(null);
              reload();
            }}
          />
        </Modal>
      )}
    </>
  );
}

// Registra el pago de un plan que se asignó sin pago. El importe es el precio
// actual del plan (lo pone el backend).
function MembershipPaymentForm({
  membership,
  onSaved,
  onCancel,
}: {
  membership: Membership;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [status, setStatus] = useState<PaymentStatus>("PAID");
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post(`/memberships/${membership.id}/payment`, { method, status });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <p>
        Plan {membership.plan.name} del {formatDate(membership.startDate)} al {formatDate(membership.endDate)}:{" "}
        <span className="font-medium">{formatMoney(membership.plan.price)}</span>
      </p>

      <fieldset>
        <legend className="mb-1 text-sm font-medium">Estado</legend>
        <div className="space-y-1">
          <Choice name="status" label="Cobrado ahora" checked={status === "PAID"} onChange={() => setStatus("PAID")} />
          <Choice
            name="status"
            label="Pendiente de pago"
            checked={status === "PENDING"}
            onChange={() => setStatus("PENDING")}
          />
        </div>
      </fieldset>

      <Field label={status === "PAID" ? "Forma de pago" : "Forma de pago prevista"}>
        <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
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
        <Button type="submit" disabled={saving} icon={<IconCheck />}>
          {saving ? "Guardando…" : "Registrar cobro"}
        </Button>
      </div>
    </form>
  );
}

// Día siguiente a una fecha de calendario ("2026-11-30T00:00:00Z" -> 1 de diciembre)
function nextDay(iso: string) {
  return new Date(new Date(iso).getTime() + 86_400_000).toISOString();
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-sm text-tinta-suave">{label}</dt>
      <dd>{value || <span className="text-tinta-suave">—</span>}</dd>
    </div>
  );
}
