"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useApi } from "@/lib/hooks";
import {
  capitalize,
  formatMoney,
  formatMoneyRounded,
  formatMonthLong,
  formatMonthShort,
  formatPercentChange,
  monthYear,
} from "@/lib/format";
import type { MonthlyIncome } from "@/lib/types";
import { Button, EmptyState, ErrorNote, Loading, SectionTitle, card, td, th, tr } from "./ui";
import { IconPayments } from "./icons";

const ranges = [6, 12];

interface Props {
  // La página lo aumenta cada vez que se cobra, registra o borra un pago,
  // y entonces el gráfico vuelve a pedir los datos.
  refreshKey: number;
}

// Gráfico de barras con lo cobrado cada mes y un resumen en texto al lado
export function MonthlyIncomeChart({ refreshKey }: Props) {
  const [months, setMonths] = useState(12);
  const { data, error, reload } = useApi<MonthlyIncome[]>(`/payments/monthly?months=${months}`);

  useEffect(() => {
    if (refreshKey > 0) reload();
  }, [refreshKey, reload]);

  return (
    <section aria-labelledby="cobrado-por-mes" className={`${card} mb-8 animate-rise p-4 sm:p-6`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SectionTitle icon={<IconPayments />}>
          <span id="cobrado-por-mes">Cobrado por mes</span>
        </SectionTitle>
        <div role="group" aria-label="Meses que se muestran" className="flex gap-2">
          {ranges.map((range) => (
            <Button
              key={range}
              size="sm"
              variant={months === range ? "primary" : "secondary"}
              aria-pressed={months === range}
              onClick={() => setMonths(range)}
            >
              {range} meses
            </Button>
          ))}
        </div>
      </div>

      {error ? (
        <ErrorNote message={error} />
      ) : !data ? (
        <Loading />
      ) : data.every((row) => row.count === 0) ? (
        <EmptyState title="Sin cobros en estos meses" icon={<IconPayments />}>
          Cuando cobres algún pago, aquí verás lo ingresado cada mes.
        </EmptyState>
      ) : (
        <ChartAndSummary rows={data} />
      )}
    </section>
  );
}

// ---------- Cálculos del resumen ----------

type Tag = "mejor" | "peor" | "en curso";

/**
 * Mejor mes, peor mes, media y variación del último mes completo.
 * - El mes en curso (el último de la lista) no cuenta: está a medias.
 * - Los meses anteriores al primer cobro tampoco, para que el peor mes
 *   no sea siempre un 0 de antes de empezar a usar la app.
 */
function summarize(rows: MonthlyIncome[]) {
  const current = rows[rows.length - 1];
  const complete = rows.slice(0, -1);
  const firstWithPayments = complete.findIndex((row) => row.count > 0);
  const counted = firstWithPayments === -1 ? [] : complete.slice(firstWithPayments);

  if (counted.length === 0) return { current, counted, best: null, worst: null, average: 0, last: null, previous: null };

  // Si hay empate, se queda el primero
  const best = counted.reduce((a, b) => (b.total > a.total ? b : a));
  const worst = counted.reduce((a, b) => (b.total < a.total ? b : a));
  const average = counted.reduce((sum, row) => sum + row.total, 0) / counted.length;
  const last = counted[counted.length - 1];
  const previous = counted.length >= 2 ? counted[counted.length - 2] : null;

  return { current, counted, best, worst, average, last, previous };
}

// ---------- Gráfico + resumen + tabla ----------

function ChartAndSummary({ rows }: { rows: MonthlyIncome[] }) {
  const { current, counted, best, worst, average, last, previous } = summarize(rows);
  // Con un solo mes completo, mejor y peor serían el mismo: no se marca el peor
  const showWorst = worst !== null && worst !== best;

  function tagOf(row: MonthlyIncome): Tag | null {
    if (row === current) return "en curso";
    if (row === best) return "mejor";
    if (showWorst && row === worst) return "peor";
    return null;
  }

  const range = `de ${formatMonthLong(rows[0].month)} a ${formatMonthLong(current.month)}`;
  const ariaLabel = [
    `Gráfico de barras con lo cobrado cada mes, ${range}.`,
    best && `Mejor mes: ${formatMonthLong(best.month)}, ${formatMoney(best.total)}.`,
    showWorst && `Peor mes: ${formatMonthLong(worst.month)}, ${formatMoney(worst.total)}.`,
    `${capitalize(formatMonthLong(current.month))} está en curso: ${formatMoney(current.total)} hasta hoy.`,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div role="figure" aria-label={ariaLabel} className="h-72 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 22, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--color-linea)" />
              <XAxis
                dataKey="month"
                interval={0}
                tickLine={false}
                axisLine={{ stroke: "var(--color-linea)" }}
                height={40}
                tick={(props) => renderMonthTick(props, rows)}
              />
              <YAxis
                width={64}
                tickLine={false}
                axisLine={false}
                tickFormatter={formatMoneyRounded}
                tick={{ fill: "var(--color-tinta-suave)", fontSize: 13 }}
              />
              <Tooltip
                cursor={{ fill: "var(--color-tiza)" }}
                content={({ active, payload }) =>
                  active && payload?.[0] ? <IncomeTooltip row={payload[0].payload} current={current} /> : null
                }
              />
              <Bar dataKey="total" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false}>
                {rows.map((row) => (
                  // El mes en curso, en un verde más claro
                  <Cell key={row.month} fill="var(--color-verde)" fillOpacity={row === current ? 0.4 : 1} />
                ))}
                <LabelList
                  dataKey="month"
                  content={(props) => renderTag(props, rows.length, tagOf(rows[Number(props.index)]))}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <Summary
          current={current}
          countedMonths={counted.length}
          best={best}
          worst={showWorst ? worst : null}
          average={average}
          last={last}
          previous={previous}
        />
      </div>

      <details className="mt-4">
        <summary className="cursor-pointer rounded-sm text-sm font-medium text-hierro hover:underline">
          Ver datos en tabla
        </summary>
        <div className="mt-3 overflow-x-auto rounded-lg border border-linea">
          <table className="w-full">
            <caption className="sr-only">Lo cobrado cada mes, {range}</caption>
            <thead>
              <tr>
                <th className={th}>Mes</th>
                <th className={`${th} text-right`}>Cobrado</th>
                <th className={`${th} text-right`}>Pagos</th>
                <th className={th}>Nota</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.month} className={tr}>
                  <td className={td}>{capitalize(formatMonthLong(row.month))}</td>
                  <td className={`${td} text-right font-medium`}>{formatMoney(row.total)}</td>
                  <td className={`${td} text-right`}>{row.count}</td>
                  <td className={`${td} text-tinta-suave`}>{capitalize(tagOf(row) ?? "")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

function Summary({
  current,
  countedMonths,
  best,
  worst,
  average,
  last,
  previous,
}: {
  current: MonthlyIncome;
  countedMonths: number;
  best: MonthlyIncome | null;
  worst: MonthlyIncome | null;
  average: number;
  last: MonthlyIncome | null;
  previous: MonthlyIncome | null;
}) {
  const currentName = capitalize(formatMonthLong(current.month));

  if (!best || !last) {
    return (
      <p className="text-tinta-suave">
        Aún no hay ningún mes completo con cobros. {currentName} va por {formatMoney(current.total)}.
      </p>
    );
  }

  return (
    <div className="space-y-3 text-sm">
      <dl className="space-y-3">
        <SummaryItem label="Mejor mes">
          {capitalize(formatMonthLong(best.month))}: {formatMoney(best.total)}
        </SummaryItem>
        {worst && (
          <SummaryItem label="Peor mes">
            {capitalize(formatMonthLong(worst.month))}: {formatMoney(worst.total)}
          </SummaryItem>
        )}
        <SummaryItem label="Media mensual">
          {formatMoney(average)}
          <span className="text-tinta-suave">
            {" "}
            ({countedMonths === 1 ? "1 mes completo" : `${countedMonths} meses completos`})
          </span>
        </SummaryItem>
        <SummaryItem label={`${capitalize(formatMonthLong(last.month))} frente al mes anterior`}>
          {!previous ? (
            "Sin mes anterior para comparar"
          ) : previous.total === 0 ? (
            <>
              {formatMoney(last.total)} <span className="text-tinta-suave">(el mes anterior fue 0 €)</span>
            </>
          ) : (
            <>
              {formatPercentChange((last.total - previous.total) / previous.total)}{" "}
              <span className="text-tinta-suave">
                ({formatMoney(last.total)} frente a {formatMoney(previous.total)})
              </span>
            </>
          )}
        </SummaryItem>
      </dl>
      <p className="text-tinta-suave">
        {currentName} está en curso ({formatMoney(current.total)} hasta hoy) y no cuenta en el resumen.
      </p>
    </div>
  );
}

function SummaryItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-tinta-suave">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function IncomeTooltip({ row, current }: { row: MonthlyIncome; current: MonthlyIncome }) {
  return (
    <div className="rounded-md border border-linea bg-papel px-3 py-2 text-sm shadow-hoja">
      <p className="font-medium">
        {capitalize(formatMonthLong(row.month))}
        {row.month === current.month && <span className="font-normal text-tinta-suave"> (en curso)</span>}
      </p>
      <p>{formatMoney(row.total)}</p>
      <p className="text-tinta-suave">{row.count === 1 ? "1 pago" : `${row.count} pagos`}</p>
    </div>
  );
}

// ---------- Piezas del SVG ----------

// Etiqueta del eje X: "nov" y, debajo, el año en el primer mes y cuando cambia
function renderMonthTick(
  { x, y, payload }: { x: number | string; y: number | string; payload: { value: string; index: number } },
  rows: MonthlyIncome[],
) {
  const month = payload.value;
  const previous = rows[payload.index - 1];
  const showYear = !previous || monthYear(previous.month) !== monthYear(month);

  return (
    <text x={Number(x)} y={Number(y)} textAnchor="middle" fill="var(--color-tinta-suave)" fontSize={13}>
      <tspan x={Number(x)} dy="0.9em">
        {formatMonthShort(month)}
      </tspan>
      {showYear && (
        <tspan x={Number(x)} dy="1.2em" fontSize={11}>
          {monthYear(month)}
        </tspan>
      )}
    </text>
  );
}

// Texto encima de la barra: "mejor", "peor" o "en curso".
// El del último mes se alinea a la derecha para que no se salga del gráfico.
function renderTag(
  { x, y, width, index }: { x?: number | string; y?: number | string; width?: number | string; index?: number },
  count: number,
  tag: Tag | null,
) {
  if (!tag) return null;
  const isLast = index === count - 1;
  const left = Number(x);
  const barWidth = Number(width);

  return (
    <text
      x={isLast ? left + barWidth : left + barWidth / 2}
      y={Number(y) - 6}
      textAnchor={isLast ? "end" : "middle"}
      fill="var(--color-tinta)"
      fontSize={11}
      fontWeight={600}
    >
      {tag}
    </text>
  );
}
