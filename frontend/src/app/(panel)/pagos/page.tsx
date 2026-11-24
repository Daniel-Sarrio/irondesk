"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { useApi, useDebounce } from "@/lib/hooks";
import { formatMoney, formatTimestamp, methodLabel } from "@/lib/format";
import { pageInfo } from "@/lib/pagination";
import type { Client, PaymentMethod, PaymentPage } from "@/lib/types";
import { ExportIncomeButton } from "@/components/ExportIncomeButton";
import { MonthlyIncomeChart } from "@/components/MonthlyIncomeChart";
import { PaymentActions } from "@/components/PaymentActions";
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
  Pagination,
  Select,
  Status,
  TableWrap,
  td,
  th,
  tr,
} from "@/components/ui";
import { IconPayments, IconPlus } from "@/components/icons";

const filters = [
  { value: "", label: "Todos" },
  { value: "PAID", label: "Cobrados" },
  { value: "PENDING", label: "Pendientes" },
];

const PAGE_SIZE = 25;

export default function PagosPage() {
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState(""); // "2026-11-01", o vacío si no hay filtro
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  // Sube cada vez que cambian los pagos, para que el gráfico se recargue
  const [chartKey, setChartKey] = useState(0);
  const [chartMonths, setChartMonths] = useState(12); // meses del gráfico (y de la exportación)

  // Se busca cuando el usuario deja de escribir, no con cada letra
  const debouncedSearch = useDebounce(search.trim());
  const hasFilters = Boolean(status || search.trim() || from || to);

  const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (status) query.set("status", status);
  if (debouncedSearch) query.set("q", debouncedSearch);
  if (from) query.set("from", from);
  if (to) query.set("to", to);

  const { data, error, reload: reloadList } = useApi<PaymentPage>(`/payments?${query}`);
  const payments = data?.items;

  // Si se borra el último pago de la última página, esa página ya no existe:
  // se pasa a la anterior. (Se corrige aquí, al pintar, como recomienda React
  // para ajustar un estado a partir de los datos.)
  const { pages } = pageInfo(page, PAGE_SIZE, data?.total ?? 0);
  if (data && page > pages) setPage(pages);

  // Cualquier cambio de filtro vuelve a la primera página
  function changeFilter(update: () => void) {
    update();
    setPage(1);
  }

  function clearFilters() {
    changeFilter(() => {
      setStatus("");
      setSearch("");
      setFrom("");
      setTo("");
    });
  }

  function reload() {
    reloadList();
    setChartKey((key) => key + 1);
  }

  return (
    <>
      <PageHeader
        title="Pagos"
        subtitle="Cobros de planes y otros pagos de los clientes."
        icon={<IconPayments />}
        actions={
          <>
            <ExportIncomeButton months={chartMonths} onError={setExportError} />
            <Button onClick={() => setCreating(true)} icon={<IconPlus />}>
              Registrar pago
            </Button>
          </>
        }
      />

      {exportError && (
        <div className="mb-4">
          <ErrorNote message={exportError} />
        </div>
      )}

      <MonthlyIncomeChart refreshKey={chartKey} months={chartMonths} onMonthsChange={setChartMonths} />

      <section aria-label="Filtros" className="mb-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-2">
            {filters.map((filter) => (
              <Button
                key={filter.value}
                size="sm"
                variant={status === filter.value ? "primary" : "secondary"}
                aria-pressed={status === filter.value}
                onClick={() => changeFilter(() => setStatus(filter.value))}
              >
                {filter.label}
              </Button>
            ))}
          </div>
          {hasFilters && (
            <Button size="sm" variant="link" onClick={clearFilters}>
              Quitar filtros
            </Button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_11rem_11rem]">
          <div className="sm:col-span-2 lg:col-span-1">
            <Field label="Buscar cliente">
              <Input
                type="search"
                placeholder="Nombre, teléfono, DNI o nº de socio"
                value={search}
                onChange={(e) => changeFilter(() => setSearch(e.target.value))}
              />
            </Field>
          </div>
          <Field label="Desde">
            <Input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => changeFilter(() => setFrom(e.target.value))}
            />
          </Field>
          <Field label="Hasta">
            <Input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => changeFilter(() => setTo(e.target.value))}
            />
          </Field>
        </div>
      </section>

      {actionError && (
        <div className="mb-4">
          <ErrorNote message={actionError} />
        </div>
      )}

      {error ? (
        <ErrorNote message={error} />
      ) : !data || !payments ? (
        <Loading />
      ) : payments.length === 0 ? (
        <EmptyState
          title={hasFilters ? "No hay pagos con estos filtros" : "Aún no hay pagos"}
          icon={<IconPayments />}
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={clearFilters}>
                Quitar filtros
              </Button>
            ) : (
              <Button onClick={() => setCreating(true)}>Registrar el primero</Button>
            )
          }
        >
          {hasFilters
            ? "Prueba con otros filtros o con un rango de fechas más amplio."
            : "Los cobros de planes aparecen aquí al asignarlos a un cliente."}
        </EmptyState>
      ) : (
        <>
          <p className="mb-3 text-tinta-suave" aria-live="polite">
            {data.total === 1 ? "1 pago" : `${data.total} pagos`}: {formatMoney(data.totals.paid)} cobrados y{" "}
            {formatMoney(data.totals.pending)} pendientes.
          </p>
          <TableWrap>
            <thead>
              <tr>
                <th className={th}>Fecha</th>
                <th className={th}>Cliente</th>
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
              {payments.map((payment) => (
                <tr key={payment.id} className={tr}>
                  <td className={td}>{formatTimestamp(payment.paidAt ?? payment.createdAt)}</td>
                  <td className={td}>
                    {payment.client?.anonymizedAt ? (
                      <span className="italic text-tinta-suave">Cliente eliminado (RGPD)</span>
                    ) : (
                      <Link
                        href={`/clientes/${payment.clientId}`}
                        className="font-medium hover:text-hierro hover:underline"
                      >
                        {payment.client?.lastName}, {payment.client?.firstName}
                      </Link>
                    )}
                  </td>
                  <td className={td}>{payment.concept ?? "Pago"}</td>
                  <td className={td}>{methodLabel[payment.method]}</td>
                  <td className={td}>
                    <Status tone={payment.status === "PAID" ? "ok" : "warn"}>
                      {payment.status === "PAID" ? "Cobrado" : "Pendiente"}
                    </Status>
                  </td>
                  <td className={`${td} text-right font-medium`}>{formatMoney(payment.amount)}</td>
                  <td className={`${td} text-right`}>
                    {/* El pago de un cliente eliminado ya es solo un registro contable */}
                    {!payment.client?.anonymizedAt && (
                      <PaymentActions
                        payment={payment}
                        onDone={() => {
                          setActionError(null);
                          reload();
                        }}
                        onError={setActionError}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onChange={setPage} />
        </>
      )}

      {creating && (
        <Modal title="Registrar pago" onClose={() => setCreating(false)}>
          <PaymentForm
            onCancel={() => setCreating(false)}
            onSaved={() => {
              setCreating(false);
              reload();
            }}
          />
        </Modal>
      )}
    </>
  );
}

function PaymentForm({ onSaved, onCancel }: { onSaved: () => void; onCancel: () => void }) {
  const { data: clients, error: clientsError } = useApi<Client[]>("/clients");
  const [clientId, setClientId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [status, setStatus] = useState<"PAID" | "PENDING">("PAID");
  const [concept, setConcept] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  if (clientsError) return <ErrorNote message={clientsError} />;
  if (!clients) return <Loading />;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});

    try {
      await api.post("/payments", {
        clientId: Number(clientId),
        amount: Number(amount),
        method,
        status,
        concept,
      });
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
      <Field label="Cliente">
        <Select required autoFocus value={clientId} onChange={(e) => setClientId(e.target.value)}>
          <option value="" disabled>
            Elige un cliente
          </option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.lastName}, {client.firstName} (nº {client.memberNumber})
            </option>
          ))}
        </Select>
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Importe (€)" error={fieldErrors.amount}>
          <Input
            type="number"
            required
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field label="Forma de pago">
          <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {(Object.keys(methodLabel) as PaymentMethod[]).map((key) => (
              <option key={key} value={key}>
                {methodLabel[key]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="Concepto (opcional)" hint="Por ejemplo: bote de proteína, taquilla, camiseta.">
        <Input value={concept} onChange={(e) => setConcept(e.target.value)} />
      </Field>

      <fieldset>
        <legend className="mb-1 text-sm font-medium">Estado</legend>
        <div className="space-y-1">
          <Choice name="status" label="Cobrado" checked={status === "PAID"} onChange={() => setStatus("PAID")} />
          <Choice
            name="status"
            label="Pendiente de cobro"
            checked={status === "PENDING"}
            onChange={() => setStatus("PENDING")}
          />
        </div>
      </fieldset>

      {error && <ErrorNote message={error} />}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Guardando…" : "Registrar pago"}
        </Button>
      </div>
    </form>
  );
}
