"use client";

import Link from "next/link";
import { useApi } from "@/lib/hooks";
import { describeRemaining, formatDate, formatMoney, formatTimestamp, methodLabel, todayLong } from "@/lib/format";
import type { DashboardData, Payment } from "@/lib/types";
import {
  buttonClass,
  EmptyState,
  ErrorNote,
  Loading,
  PageHeader,
  sectionTitle,
  Status,
  TableWrap,
  td,
  th,
} from "@/components/ui";

export default function HoyPage() {
  const { data, error } = useApi<DashboardData>("/dashboard");
  const pending = useApi<Payment[]>("/payments?status=PENDING");

  if (error) return <ErrorNote message={error} />;
  if (!data) return <Loading />;

  const pendingPayments = pending.data ?? [];

  return (
    <>
      <PageHeader title="Hoy" subtitle={todayLong()} />

      <dl className="grid grid-cols-2 divide-x divide-y divide-linea rounded-[4px] border border-linea bg-papel sm:grid-cols-4 sm:divide-y-0">
        <Summary label="Con plan vigente" value={String(data.clients.active)} />
        <Summary label="Con el plan caducado" value={String(data.clients.expired)} />
        <Summary label="Altas este mes" value={String(data.clients.newThisMonth)} />
        <Summary label="Cobrado este mes" value={formatMoney(data.payments.incomeThisMonth)} />
      </dl>

      <section className="mt-10">
        <h2 className={sectionTitle}>Caducan en los próximos {data.expiringDays} días</h2>
        <p className="mb-3 text-tinta-suave">Clientes a los que conviene avisar para que renueven.</p>

        {data.expiringSoon.length === 0 ? (
          <EmptyState title="Nadie caduca esta semana">
            Cuando un plan esté a punto de terminar, el cliente aparecerá aquí con su teléfono.
          </EmptyState>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th className={th}>Cliente</th>
                <th className={th}>Teléfono</th>
                <th className={th}>Plan</th>
                <th className={th}>Caduca</th>
                <th className={th}>
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.expiringSoon.map((client) => (
                <tr key={client.id} className="border-t border-linea hover:bg-tiza/60">
                  <td className={td}>
                    <Link href={`/clientes/${client.id}`} className="font-medium hover:text-hierro hover:underline">
                      {client.lastName}, {client.firstName}
                    </Link>
                  </td>
                  <td className={td}>
                    {client.phone ? (
                      <a href={`tel:${client.phone}`} className="text-hierro hover:underline">
                        {client.phone}
                      </a>
                    ) : (
                      <span className="text-tinta-suave">Sin teléfono</span>
                    )}
                  </td>
                  <td className={td}>{client.planName}</td>
                  <td className={td}>
                    <Status tone="warn">
                      {formatDate(client.endDate)}
                      <span className="ml-1 text-tinta-suave">{describeRemaining(client.endDate)}</span>
                    </Status>
                  </td>
                  <td className={`${td} text-right`}>
                    <Link href={`/clientes/${client.id}`} className={buttonClass("secondary", "sm")}>
                      Renovar
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </section>

      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className={sectionTitle}>Cobros pendientes</h2>
            {data.payments.pendingCount > 0 && (
              <p className="mb-3 text-tinta-suave">
                {data.payments.pendingCount === 1
                  ? "1 pago sin cobrar"
                  : `${data.payments.pendingCount} pagos sin cobrar`}{" "}
                por {formatMoney(data.payments.pendingAmount)}.
              </p>
            )}
          </div>
          {data.payments.pendingCount > 0 && (
            <Link href="/pagos" className={`${buttonClass("link")} mb-3`}>
              Ver todos los pagos
            </Link>
          )}
        </div>

        {pending.error ? (
          <ErrorNote message={pending.error} />
        ) : pendingPayments.length === 0 ? (
          <EmptyState title="No hay cobros pendientes">
            Los pagos que registres como pendientes aparecerán aquí hasta que los cobres.
          </EmptyState>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th className={th}>Cliente</th>
                <th className={th}>Concepto</th>
                <th className={th}>Registrado</th>
                <th className={`${th} text-right`}>Importe</th>
              </tr>
            </thead>
            <tbody>
              {pendingPayments.slice(0, 8).map((payment) => (
                <tr key={payment.id} className="border-t border-linea hover:bg-tiza/60">
                  <td className={td}>
                    <Link
                      href={`/clientes/${payment.clientId}`}
                      className="font-medium hover:text-hierro hover:underline"
                    >
                      {payment.client?.lastName}, {payment.client?.firstName}
                    </Link>
                  </td>
                  <td className={td}>
                    {payment.concept ?? "Pago"}
                    <span className="ml-2 text-tinta-suave">{methodLabel[payment.method]}</span>
                  </td>
                  <td className={td}>{formatTimestamp(payment.createdAt)}</td>
                  <td className={`${td} text-right font-medium`}>{formatMoney(payment.amount)}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </section>
    </>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-5 py-4">
      <dt className="text-sm text-tinta-suave">{label}</dt>
      <dd className="font-display text-3xl font-semibold leading-tight">{value}</dd>
    </div>
  );
}
