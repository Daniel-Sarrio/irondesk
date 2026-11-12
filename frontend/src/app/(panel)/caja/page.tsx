"use client";

import Link from "next/link";
import { useState } from "react";
import { useApi } from "@/lib/hooks";
import { formatDayLong, formatMoney, formatTime, gymToday, methodLabel, shiftDay } from "@/lib/format";
import type { CashDay, PaymentMethod } from "@/lib/types";
import {
  Button,
  EmptyState,
  ErrorNote,
  Field,
  Input,
  Loading,
  PageHeader,
  SectionTitle,
  TableWrap,
  td,
  th,
  tr,
} from "@/components/ui";
import { IconCash, IconChevronLeft, IconChevronRight, IconClock } from "@/components/icons";

const METHODS: PaymentMethod[] = ["CASH", "CARD", "TRANSFER"];

// Caja del día, solo lectura por ahora (el cierre de caja llegará más adelante).
// Los totales salen del mismo cálculo que el gráfico de Pagos y el "cobrado este mes" de Hoy.
export default function CajaPage() {
  const today = gymToday();
  const [day, setDay] = useState(today);
  const { data, error } = useApi<CashDay>(`/cash/day?date=${day}`);
  const isToday = day === today;

  return (
    <>
      <PageHeader title="Caja" subtitle="Lo ingresado cada día, por forma de pago." icon={<IconCash />} />

      <section aria-label="Elegir día" className="mb-6 flex flex-wrap items-end gap-2">
        <Button variant="secondary" icon={<IconChevronLeft />} onClick={() => setDay(shiftDay(day, -1))}>
          Día anterior
        </Button>
        <div className="w-44">
          <Field label="Día">
            <Input type="date" value={day} max={today} required onChange={(e) => e.target.value && setDay(e.target.value)} />
          </Field>
        </div>
        <Button variant="secondary" onClick={() => setDay(shiftDay(day, 1))} disabled={isToday}>
          Día siguiente
          <IconChevronRight />
        </Button>
        {!isToday && <Button onClick={() => setDay(today)}>Hoy</Button>}
      </section>

      <h2 className="mb-3 font-display text-2xl font-semibold" aria-live="polite">
        {formatDayLong(day)}
        {isToday && <span className="ml-2 text-base font-normal text-tinta-suave">(hoy, en curso)</span>}
      </h2>

      {error ? (
        <ErrorNote message={error} />
      ) : !data || data.date !== day ? (
        <Loading />
      ) : (
        <>
          <TableWrap>
            <caption className="sr-only">Total del día por forma de pago, separando cuotas y productos</caption>
            <thead>
              <tr>
                <th className={th}>Forma de pago</th>
                <th className={`${th} text-right`}>Cuotas</th>
                <th className={`${th} text-right`}>Productos</th>
                <th className={`${th} text-right`}>Total</th>
              </tr>
            </thead>
            <tbody>
              {METHODS.map((method) => {
                const row = data.totals.byMethod[method];
                return (
                  <tr key={method} className={tr}>
                    <th scope="row" className={`${td} text-left font-medium`}>
                      {methodLabel[method]}
                    </th>
                    <td className={`${td} text-right`}>{formatMoney(row.fees)}</td>
                    <td className={`${td} text-right`}>{formatMoney(row.products)}</td>
                    <td className={`${td} text-right font-medium`}>{formatMoney(row.total)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-tinta/20 bg-tiza/60">
                <th scope="row" className={`${td} text-left font-semibold`}>
                  Total del día
                </th>
                <td className={`${td} text-right font-medium`}>{formatMoney(data.totals.fees)}</td>
                <td className={`${td} text-right font-medium`}>{formatMoney(data.totals.products)}</td>
                <td className={`${td} text-right font-display text-xl font-semibold`}>{formatMoney(data.totals.total)}</td>
              </tr>
            </tfoot>
          </TableWrap>

          <section className="mt-10">
            <SectionTitle icon={<IconClock />} className="mb-3">
              Movimientos del día
            </SectionTitle>
            {data.movements.length === 0 ? (
              <EmptyState title="Sin movimientos" icon={<IconCash />}>
                {isToday ? "Hoy aún no se ha cobrado ninguna cuota ni se ha vendido nada." : "Este día no se cobró nada."}
              </EmptyState>
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <th className={th}>Hora</th>
                    <th className={th}>Tipo</th>
                    <th className={th}>Descripción</th>
                    <th className={th}>Cliente</th>
                    <th className={th}>Método</th>
                    <th className={`${th} text-right`}>Importe</th>
                  </tr>
                </thead>
                <tbody>
                  {data.movements.map((movement) => (
                    <tr key={`${movement.type}-${movement.id}`} className={tr}>
                      <td className={td}>{formatTime(movement.date)}</td>
                      <td className={td}>{movement.type === "FEE" ? "Cuota" : "Venta"}</td>
                      <td className={td}>{movement.description}</td>
                      <td className={td}>
                        {!movement.client ? (
                          <span className="text-tinta-suave">—</span>
                        ) : movement.client.anonymizedAt ? (
                          <span className="italic text-tinta-suave">Cliente eliminado (RGPD)</span>
                        ) : (
                          <Link href={`/clientes/${movement.client.id}`} className="font-medium hover:text-hierro hover:underline">
                            {movement.client.lastName}, {movement.client.firstName}
                          </Link>
                        )}
                      </td>
                      <td className={td}>{methodLabel[movement.method]}</td>
                      <td className={`${td} text-right font-medium`}>{formatMoney(movement.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
            <p className="mt-3 text-sm text-tinta-suave">
              Las ventas anuladas no cuentan. Los pagos pendientes aparecen el día en que se cobran.
            </p>
          </section>
        </>
      )}
    </>
  );
}
