"use client";

import Link from "next/link";
import { useState } from "react";
import { useApi } from "@/lib/hooks";
import { CashClosingSection } from "@/components/CashClosing";
import { formatDayLong, formatMoney, formatTime, gymToday, methodLabel, shiftDay } from "@/lib/format";
import type { CashDay, PaymentMethod } from "@/lib/types";
import {
  Button,
  card,
  EmptyState,
  ErrorNote,
  Field,
  Input,
  Loading,
  PageHeader,
  SectionTitle,
  SuccessNote,
  TableWrap,
  td,
  th,
  tr,
} from "@/components/ui";
import { IconCash, IconChevronLeft, IconChevronRight, IconClock } from "@/components/icons";

const METHODS: PaymentMethod[] = ["CASH", "CARD", "TRANSFER"];

const movementLabel: Record<CashDay["movements"][number]["type"], string> = {
  FEE: "Cuota",
  SALE: "Venta",
  RETURN: "Devolución", // importe en negativo: se devolvió dinero
};

// Caja de un día: lo ingresado por forma de pago (con el mismo cálculo que el
// gráfico de Pagos y el "cobrado este mes" de Hoy), los movimientos, el
// efectivo del cajón y el cierre.
export default function CajaPage() {
  const today = gymToday();
  const [day, setDay] = useState(today);
  const { data, error, reload } = useApi<CashDay>(`/cash/day?date=${day}`);
  const [notice, setNotice] = useState<string | null>(null);
  const isToday = day === today;

  return (
    <>
      <PageHeader title="Caja" subtitle="Lo ingresado cada día, el efectivo del cajón y el cierre." icon={<IconCash />} />

      {notice && (
        <div className="mb-4">
          <SuccessNote message={notice} onClose={() => setNotice(null)} />
        </div>
      )}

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
        {isToday && (
          <span className="ml-2 text-base font-normal text-tinta-suave">{data?.closing ? "(hoy, caja cerrada)" : "(hoy, en curso)"}</span>
        )}
      </h2>

      {error ? (
        <ErrorNote message={error} />
      ) : !data || data.date !== day ? (
        <Loading />
      ) : (
        <>
          {/* En el móvil no caben las cuatro columnas: cada forma de pago va en su fila con el desglose debajo */}
          <ul className={`${card} divide-y divide-linea sm:hidden`} aria-label="Total del día por forma de pago">
            {METHODS.map((method) => {
              const row = data.totals.byMethod[method];
              return (
                <li key={method} className="px-4 py-3">
                  <p className="flex justify-between gap-3 font-medium">
                    <span>{methodLabel[method]}</span>
                    <span>{formatMoney(row.total)}</span>
                  </p>
                  <p className="text-sm text-tinta-suave">
                    Cuotas {formatMoney(row.fees)} · Productos {formatMoney(row.products)}
                  </p>
                </li>
              );
            })}
            <li className="bg-tiza/60 px-4 py-3">
              <p className="flex items-baseline justify-between gap-3 font-semibold">
                <span>Total del día</span>
                <span className="font-display text-2xl">{formatMoney(data.totals.total)}</span>
              </p>
              <p className="text-sm text-tinta-suave">
                Cuotas {formatMoney(data.totals.fees)} · Productos {formatMoney(data.totals.products)}
              </p>
            </li>
          </ul>

          <div className="hidden sm:block">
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
          </div>

          <CashClosingSection
            data={data}
            isToday={isToday}
            onChanged={(message) => {
              setNotice(message);
              reload();
            }}
          />

          <section className="mt-10">
            <SectionTitle icon={<IconClock />} className="mb-3">
              Movimientos del día
            </SectionTitle>
            {data.movements.length === 0 ? (
              <EmptyState title="Sin movimientos" icon={<IconCash />}>
                {isToday ? "Hoy aún no se ha cobrado ninguna cuota ni se ha vendido nada." : "Este día no se cobró nada."}
              </EmptyState>
            ) : (
              <>
                <ul className={`${card} divide-y divide-linea md:hidden`}>
                  {data.movements.map((movement) => (
                    <li key={`${movement.type}-${movement.id}`} className="px-4 py-3">
                      <p className="flex justify-between gap-3">
                        <span>
                          <span className="font-medium">{formatTime(movement.date)}</span> ·{" "}
                          {movementLabel[movement.type]} · {methodLabel[movement.method]}
                        </span>
                        <span className={`font-medium ${movement.amount < 0 ? "text-rojo-tinta" : ""}`}>{formatMoney(movement.amount)}</span>
                      </p>
                      <p>{movement.description}</p>
                      {movement.client && <p className="text-sm">{clientName(movement.client)}</p>}
                    </li>
                  ))}
                </ul>
                <div className="hidden md:block">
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
                          <td className={td}>{movementLabel[movement.type]}</td>
                          <td className={td}>{movement.description}</td>
                          <td className={td}>
                            {movement.client ? clientName(movement.client) : <span className="text-tinta-suave">—</span>}
                          </td>
                          <td className={td}>{methodLabel[movement.method]}</td>
                          <td className={`${td} text-right font-medium ${movement.amount < 0 ? "text-rojo-tinta" : ""}`}>{formatMoney(movement.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </TableWrap>
                </div>
              </>
            )}
            <p className="mt-3 text-sm text-tinta-suave">
              Las devoluciones restan el día en que se hacen, aunque la venta sea de otro día. Los pagos pendientes aparecen el día en que se cobran.
            </p>
          </section>
        </>
      )}
    </>
  );
}

// Enlace a la ficha del cliente, o aviso si sus datos se borraron (RGPD)
function clientName(client: NonNullable<CashDay["movements"][number]["client"]>) {
  if (client.anonymizedAt) return <span className="italic text-tinta-suave">Cliente eliminado (RGPD)</span>;
  return (
    <Link href={`/clientes/${client.id}`} className="font-medium hover:text-hierro hover:underline">
      {client.lastName}, {client.firstName}
    </Link>
  );
}
