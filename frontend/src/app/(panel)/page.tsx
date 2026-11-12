"use client";

import Link from "next/link";
import { useApi } from "@/lib/hooks";
import { describeRemaining, formatDate, formatMoney, formatTimestamp, methodLabel, todayLong } from "@/lib/format";
import type { ReactNode } from "react";
import type { DashboardData, PaymentPage } from "@/lib/types";
import {
  buttonClass,
  card,
  EmptyState,
  ErrorNote,
  Loading,
  PageHeader,
  SectionTitle,
  Status,
  TableWrap,
  td,
  th,
  tr,
} from "@/components/ui";
import { stockInfo } from "@/lib/products";
import {
  IconAlert,
  IconBell,
  IconBox,
  IconCheck,
  IconClock,
  IconPayments,
  IconPhone,
  IconRenew,
  IconToday,
  IconUserCheck,
  IconUserPlus,
} from "@/components/icons";

export default function HoyPage() {
  const { data, error } = useApi<DashboardData>("/dashboard");
  // Solo se muestran los 8 más recientes; el total sale del resumen
  const pending = useApi<PaymentPage>("/payments?status=PENDING&pageSize=8");

  if (error) return <ErrorNote message={error} />;
  if (!data) return <Loading />;

  const pendingPayments = pending.data?.items ?? [];

  return (
    <>
      <PageHeader title="Hoy" subtitle={todayLong()} icon={<IconToday />} />

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <Summary label="Con plan vigente" value={String(data.clients.active)} icon={<IconUserCheck />} tone="verde" />
        <Summary label="Con el plan caducado" value={String(data.clients.expired)} icon={<IconClock />} tone="rojo" />
        <Summary label="Altas este mes" value={String(data.clients.newThisMonth)} icon={<IconUserPlus />} tone="hierro" />
        <Summary
          label="Cobrado este mes"
          value={formatMoney(data.payments.incomeThisMonth)}
          icon={<IconPayments />}
          tone="amarillo"
        />
      </dl>

      {data.unpaid.length > 0 && (
        <section className="mt-10">
          <SectionTitle icon={<IconAlert />} className="text-rojo-tinta">
            Impagos
          </SectionTitle>
          <p className="mb-3 text-tinta-suave">
            Deben {data.maxUnpaid} cuotas o más y su renovación automática está detenida. Cóbrales, dales de baja o
            quita los periodos que no correspondan.
          </p>
          <TableWrap>
            <thead>
              <tr>
                <th className={th}>Cliente</th>
                <th className={th}>Teléfono</th>
                <th className={`${th} text-right`}>Cuotas sin pagar</th>
                <th className={`${th} text-right`}>Debe</th>
                <th className={th}>
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.unpaid.map((client) => (
                <tr key={client.id} className={tr}>
                  <td className={td}>
                    <Link href={`/clientes/${client.id}`} className="font-medium hover:text-hierro hover:underline">
                      {client.lastName}, {client.firstName}
                    </Link>
                  </td>
                  <td className={td}>
                    {client.phone ? (
                      <a href={`tel:${client.phone}`} className="inline-flex items-center gap-1.5 text-hierro hover:underline">
                        <IconPhone className="size-4" />
                        {client.phone}
                      </a>
                    ) : (
                      <span className="text-tinta-suave">Sin teléfono</span>
                    )}
                  </td>
                  <td className={`${td} text-right`}>{client.count}</td>
                  <td className={`${td} text-right font-medium text-rojo-tinta`}>{formatMoney(client.amount)}</td>
                  <td className={`${td} text-right`}>
                    <Link href={`/clientes/${client.id}`} className={buttonClass("secondary", "sm")}>
                      Ver ficha
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </section>
      )}

      <section className="mt-10">
        <SectionTitle icon={<IconBell />}>Caducan en los próximos {data.expiringDays} días</SectionTitle>
        <p className="mb-3 text-tinta-suave">
          Planes que no se renuevan solos o clientes que se han dado de baja. Conviene avisarles.
        </p>

        {data.expiringSoon.length === 0 ? (
          <EmptyState title="Nadie caduca esta semana" icon={<IconUserCheck />}>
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
                <tr key={client.id} className={tr}>
                  <td className={td}>
                    <Link href={`/clientes/${client.id}`} className="font-medium hover:text-hierro hover:underline">
                      {client.lastName}, {client.firstName}
                    </Link>
                  </td>
                  <td className={td}>
                    {client.phone ? (
                      <a href={`tel:${client.phone}`} className="inline-flex items-center gap-1.5 text-hierro hover:underline">
                        <IconPhone className="size-4" />
                        {client.phone}
                      </a>
                    ) : (
                      <span className="text-tinta-suave">Sin teléfono</span>
                    )}
                  </td>
                  <td className={td}>
                    {client.planName}
                    {client.leaving && <span className="ml-2 text-sm text-amarillo-tinta">Se da de baja</span>}
                  </td>
                  <td className={td}>
                    <Status tone="warn">
                      {formatDate(client.endDate)}
                      <span className="ml-1 text-tinta-suave">{describeRemaining(client.endDate)}</span>
                    </Status>
                  </td>
                  <td className={`${td} text-right`}>
                    <Link href={`/clientes/${client.id}`} className={buttonClass("secondary", "sm")}>
                      <IconRenew />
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
            <SectionTitle icon={<IconPayments />}>Cobros pendientes</SectionTitle>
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
          <EmptyState title="No hay cobros pendientes" icon={<IconCheck />}>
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
              {pendingPayments.map((payment) => (
                <tr key={payment.id} className={tr}>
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

      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <SectionTitle icon={<IconBox />}>Stock bajo</SectionTitle>
            <p className="mb-3 text-tinta-suave">Artículos agotados o con las unidades del aviso o menos.</p>
          </div>
          {data.lowStock.length > 0 && (
            <Link href="/productos" className={`${buttonClass("link")} mb-3`}>
              Ver todos los productos
            </Link>
          )}
        </div>

        {data.lowStock.length === 0 ? (
          <EmptyState title="Todo el stock está bien" icon={<IconCheck />}>
            Cuando a un artículo le queden pocas unidades, aparecerá aquí.
          </EmptyState>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th className={th}>Artículo</th>
                <th className={`${th} text-right`}>Quedan</th>
                <th className={`${th} text-right`}>Aviso con</th>
                <th className={th}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {data.lowStock.map((variant) => {
                const info = stockInfo[variant.state];
                return (
                  <tr key={variant.id} className={tr}>
                    <td className={td}>
                      <Link href={`/productos/${variant.productId}`} className="font-medium hover:text-hierro hover:underline">
                        {variant.displayName}
                      </Link>
                    </td>
                    <td className={`${td} text-right font-medium`}>{variant.stock}</td>
                    <td className={`${td} text-right`}>{variant.minStock}</td>
                    <td className={td}>
                      <Status tone={info.tone}>{info.label}</Status>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      </section>
    </>
  );
}

// Colores de cada tarjeta de resumen: fondo suave y el icono en el tono fuerte
const summaryTones = {
  verde: "bg-verde-suave text-verde-tinta",
  rojo: "bg-rojo-suave text-rojo-tinta",
  amarillo: "bg-amarillo-suave text-amarillo-tinta",
  hierro: "bg-hierro/10 text-hierro",
};

function Summary({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: string;
  icon: ReactNode;
  tone: keyof typeof summaryTones;
}) {
  return (
    // En el móvil el icono va encima del texto (no cabe al lado de importes largos)
    <div
      className={`${card} flex flex-col-reverse items-start gap-2 px-5 py-4 transition-shadow duration-150 hover:shadow-hoja-alta sm:flex-row sm:justify-between sm:gap-3`}
    >
      <div>
        <dt className="text-sm text-tinta-suave">{label}</dt>
        <dd className="font-display text-3xl font-semibold leading-tight">{value}</dd>
      </div>
      <span className={`grid size-10 flex-none place-items-center rounded-lg ${summaryTones[tone]}`}>{icon}</span>
    </div>
  );
}
