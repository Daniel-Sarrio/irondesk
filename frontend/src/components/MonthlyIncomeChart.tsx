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
import { incomeChange, summarizeIncome } from "@/lib/income";
import type { MonthlyIncome } from "@/lib/types";
import { Button, EmptyState, ErrorNote, Loading, SectionTitle, card, td, th, tr } from "./ui";
import { IconPayments } from "./icons";

const ranges = [6, 12];

interface Props {
  // La página lo aumenta cada vez que se cobra, registra o borra un pago,
  // y entonces el gráfico vuelve a pedir los datos.
  refreshKey: number;
  // Meses que se ven. Los guarda la página para que "Exportar a Excel"
  // descargue exactamente los mismos.
  months: number;
  onMonthsChange: (months: number) => void;
}

// Gráfico de barras apiladas (cuotas y productos) con lo ingresado cada mes
// y un resumen en texto al lado. El resumen usa el total de cada mes.
export function MonthlyIncomeChart({ refreshKey, months, onMonthsChange: setMonths }: Props) {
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

// Las dos partes de cada barra. Productos en el verde oscuro del suelo, para
// que se distinga del verde de las cuotas también en escala de grises.
const SERIES = {
  fees: { label: "Cuotas", color: "var(--color-verde)" },
  products: { label: "Productos", color: "var(--color-suelo-claro)" },
};

const Y_AXIS_WIDTH = 64; // px, sitio para "1800 €"

// ---------- Gráfico + resumen + tabla ----------

function ChartAndSummary({ rows }: { rows: MonthlyIncome[] }) {
  // Los cálculos están en lib/income.ts (y tienen sus tests)
  const { current, counted, best, worst, average, last, previous } = summarizeIncome(rows);

  // En pantallas estrechas cada mes tiene muy poco sitio: se muestra un mes de
  // cada dos en el eje y las etiquetas de las barras van más pequeñas.
  const [chartWidth, setChartWidth] = useState(0);
  const compact = chartWidth > 0 && (chartWidth - Y_AXIS_WIDTH) / rows.length < 30;
  const tickStep = compact ? 2 : 1;

  function tagOf(row: MonthlyIncome): Tag | null {
    if (row === current) return "en curso";
    if (row === best) return "mejor";
    if (row === worst) return "peor";
    return null;
  }

  const range = `de ${formatMonthLong(rows[0].month)} a ${formatMonthLong(current.month)}`;
  const ariaLabel = [
    `Gráfico de barras apiladas con lo ingresado cada mes por cuotas y por productos, ${range}.`,
    best && `Mejor mes: ${formatMonthLong(best.month)}, ${formatMoney(best.total)}.`,
    worst && `Peor mes: ${formatMonthLong(worst.month)}, ${formatMoney(worst.total)}.`,
    `${capitalize(formatMonthLong(current.month))} está en curso: ${formatMoney(current.total)} hasta hoy.`,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      {/* Leyenda en texto: el color nunca va solo */}
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-label="Leyenda">
        {Object.values(SERIES).map((serie) => (
          <li key={serie.label} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-3 rounded-sm" style={{ backgroundColor: serie.color }} />
            {serie.label}
          </li>
        ))}
        <li className="text-tinta-suave">El mes en curso, más claro</li>
      </ul>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div role="figure" aria-label={ariaLabel} className="h-72 min-w-0">
          <ResponsiveContainer width="100%" height="100%" onResize={(width) => setChartWidth(width)}>
            <BarChart data={rows} margin={{ top: compact ? 30 : 22, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--color-linea)" />
              <XAxis
                dataKey="month"
                interval={0}
                tickLine={false}
                axisLine={{ stroke: "var(--color-linea)" }}
                height={40}
                tick={(props) => renderMonthTick(props, rows, tickStep)}
              />
              <YAxis
                width={Y_AXIS_WIDTH}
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
              {/* Barras apiladas: abajo las cuotas y encima los productos. El mes en curso, más claro */}
              <Bar dataKey="fees" name="Cuotas" stackId="ingresos" maxBarSize={40} isAnimationActive={false}>
                {rows.map((row) => (
                  <Cell key={row.month} fill={SERIES.fees.color} fillOpacity={row === current ? 0.4 : 1} />
                ))}
              </Bar>
              <Bar
                dataKey="products"
                name="Productos"
                stackId="ingresos"
                radius={[4, 4, 0, 0]}
                maxBarSize={40}
                isAnimationActive={false}
              >
                {rows.map((row) => (
                  <Cell key={row.month} fill={SERIES.products.color} fillOpacity={row === current ? 0.4 : 1} />
                ))}
                {/* La etiqueta va en la barra de arriba, así queda encima del total */}
                <LabelList
                  dataKey="month"
                  content={(props) => renderTag(props, rows, tagOf, compact)}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <Summary
          current={current}
          countedMonths={counted.length}
          best={best}
          worst={worst}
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
            <caption className="sr-only">Lo ingresado cada mes por cuotas y por productos, {range}</caption>
            <thead>
              <tr>
                <th className={th}>Mes</th>
                <th className={`${th} text-right`}>Cuotas</th>
                <th className={`${th} text-right`}>Productos</th>
                <th className={`${th} text-right`}>Total</th>
                <th className={`${th} text-right`}>Cobros y ventas</th>
                <th className={th}>Nota</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.month} className={tr}>
                  <td className={td}>{capitalize(formatMonthLong(row.month))}</td>
                  <td className={`${td} text-right`}>{formatMoney(row.fees)}</td>
                  <td className={`${td} text-right`}>{formatMoney(row.products)}</td>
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

  const change = previous ? incomeChange(last, previous) : null;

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
          ) : change === null ? (
            <>
              {formatMoney(last.total)} <span className="text-tinta-suave">(el mes anterior fue 0 €)</span>
            </>
          ) : (
            <>
              {formatPercentChange(change)}{" "}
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
      <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-4">
        <dt>{SERIES.fees.label}</dt>
        <dd className="text-right">{formatMoney(row.fees)}</dd>
        <dt>{SERIES.products.label}</dt>
        <dd className="text-right">{formatMoney(row.products)}</dd>
        <dt className="font-medium">Total</dt>
        <dd className="text-right font-medium">{formatMoney(row.total)}</dd>
      </dl>
      <p className="text-tinta-suave">{row.count === 1 ? "1 cobro o venta" : `${row.count} cobros y ventas`}</p>
    </div>
  );
}

// ---------- Piezas del SVG ----------

// Etiqueta del eje X: "nov" y, debajo, el año en el primer mes y cuando cambia
function renderMonthTick(
  { x, y, payload }: { x: number | string; y: number | string; payload: { value: string; index: number } },
  rows: MonthlyIncome[],
  step: number, // 1: todos los meses; 2: uno de cada dos
) {
  // Se cuenta desde el final para que el mes actual siempre tenga su nombre
  const index = payload.index;
  if ((rows.length - 1 - index) % step !== 0) return <g />;

  const month = payload.value;
  const previous = rows[index - step]; // el mes anterior que tiene nombre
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
// Recharts pasa en "value" el mes de la barra (el dataKey de la LabelList).
function renderTag(
  { x, y, width, value }: { x?: number | string; y?: number | string; width?: number | string; value?: unknown },
  rows: MonthlyIncome[],
  tagOf: (row: MonthlyIncome) => Tag | null,
  compact: boolean,
) {
  const row = rows.find((item) => item.month === value);
  const tag = row ? tagOf(row) : null;
  if (!row || !tag) return null;
  const isLast = row === rows[rows.length - 1];
  const textX = isLast ? Number(x) + Number(width) : Number(x) + Number(width) / 2;
  // En pantallas estrechas, "en curso" va en dos líneas para no montarse en la barra de al lado
  const lines = compact ? tag.split(" ") : [tag];

  return (
    <text
      x={textX}
      y={Number(y) - 6}
      textAnchor={isLast ? "end" : "middle"}
      fill="var(--color-tinta)"
      fontSize={compact ? 10 : 11}
      fontWeight={600}
    >
      {lines.map((line, i) => (
        // Las líneas se colocan hacia arriba: la última queda pegada a la barra
        <tspan key={line} x={textX} dy={i === 0 ? `${-(lines.length - 1) * 1.1}em` : "1.1em"}>
          {line}
        </tspan>
      ))}
    </text>
  );
}
