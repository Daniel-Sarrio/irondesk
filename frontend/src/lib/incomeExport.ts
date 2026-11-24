// Hoja de cálculo con lo que muestra el gráfico "Cobrado por mes" de Pagos:
// la tabla de cada mes (cuotas, productos, total, cobros y nota) y el resumen
// (mejor mes, peor mes y media). Aquí solo se preparan las filas; quien llama
// genera el .xlsx con write-excel-file. Así se puede probar sin navegador.

import type { Cell, Row, SheetData, SheetOptions } from "write-excel-file/universal";
import { capitalize, formatMonthLong } from "./format";
import { summarizeIncome } from "./income";
import type { MonthlyIncome } from "./types";

// Euros con dos decimales. Excel pone los separadores del idioma del ordenador
// (en español: 1.234,50 €) y el valor sigue siendo un número con el que se puede operar.
const EUROS = '#,##0.00 "€"';

const money = (value: number, isBold = false): Cell => ({
  value,
  type: Number,
  format: EUROS,
  ...(isBold && { fontWeight: "bold" as const }),
});
const bold = (value: string): Cell => ({ value, type: String, fontWeight: "bold" });
const monthName = (month: string) => capitalize(formatMonthLong(month)); // "Noviembre de 2026"

// Anchos de columna, en caracteres
export const incomeColumns: NonNullable<SheetOptions<Blob>["columns"]> = [{ width: 24 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 16 }, { width: 12 }];

// "ingresos-por-mes-2025-12-a-2026-11.xlsx"
export function incomeFileName(rows: MonthlyIncome[]): string {
  return `ingresos-por-mes-${rows[0].month}-a-${rows[rows.length - 1].month}.xlsx`;
}

// Suma en céntimos para que no salgan decimales raros
function sum(rows: MonthlyIncome[], key: "fees" | "products" | "total"): number {
  return rows.reduce((cents, row) => cents + Math.round(row[key] * 100), 0) / 100;
}

/**
 * Filas de la hoja. `now` es el momento de la exportación (se escribe en la
 * cabecera); se puede pasar para que las pruebas den siempre lo mismo.
 */
export function buildIncomeSheet(rows: MonthlyIncome[], now: Date = new Date()): SheetData {
  const { current, counted, best, worst, average } = summarizeIncome(rows);
  const first = rows[0];

  function note(row: MonthlyIncome): string {
    if (row === current) return "En curso";
    if (row === best) return "Mejor mes";
    if (row === worst) return "Peor mes";
    return "";
  }

  const exportedAt = new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(now); // "24/11/2026, 16:12"

  const sheet: Row[] = [
    [bold("Ingresos por mes")],
    [`De ${formatMonthLong(first.month)} a ${formatMonthLong(current.month)}. Exportado el ${exportedAt}.`],
    [],
    [bold("Mes"), bold("Cuotas"), bold("Productos"), bold("Total"), bold("Cobros y ventas"), bold("Nota")],
    ...rows.map((row): Row => [monthName(row.month), money(row.fees), money(row.products), money(row.total), row.count, note(row)]),
    [
      bold("Total del periodo"),
      money(sum(rows, "fees"), true),
      money(sum(rows, "products"), true),
      money(sum(rows, "total"), true),
      { value: rows.reduce((total, row) => total + row.count, 0), type: Number, fontWeight: "bold" },
      null,
    ],
    [],
    [bold("Resumen")],
  ];

  if (!best) {
    sheet.push(["Aún no hay ningún mes completo con cobros."]);
  } else {
    sheet.push(["Mejor mes", monthName(best.month), money(best.total)]);
    if (worst) sheet.push(["Peor mes", monthName(worst.month), money(worst.total)]);
    sheet.push(["Media mensual", counted.length === 1 ? "1 mes completo" : `${counted.length} meses completos`, money(Math.round(average * 100) / 100)]);
  }
  sheet.push(["Mes en curso", monthName(current.month), money(current.total)]);
  sheet.push([]);
  sheet.push(["El mes en curso no cuenta en el resumen. Total = cuotas + productos. Las ventas anuladas no cuentan."]);

  return sheet;
}
