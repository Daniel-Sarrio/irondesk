import type { MonthlyIncome } from "./types";

export interface IncomeSummary {
  current: MonthlyIncome; // el mes en curso (el último de la lista)
  counted: MonthlyIncome[]; // los meses que cuentan para el resumen
  best: MonthlyIncome | null;
  worst: MonthlyIncome | null; // null si coincidiría con el mejor
  average: number;
  last: MonthlyIncome | null; // último mes completo
  previous: MonthlyIncome | null; // el anterior a ese
}

/**
 * Resumen de lo cobrado por mes: mejor y peor mes, media y los dos últimos
 * meses completos para compararlos.
 * - El mes en curso (el último de la lista) no cuenta: está a medias.
 * - Los meses anteriores al primer cobro tampoco, para que el peor mes no sea
 *   siempre un 0 de antes de empezar a usar la app.
 * - Si hay empate, gana el mes más antiguo.
 */
export function summarizeIncome(rows: MonthlyIncome[]): IncomeSummary {
  const current = rows[rows.length - 1];
  const complete = rows.slice(0, -1);
  const firstWithPayments = complete.findIndex((row) => row.count > 0);
  const counted = firstWithPayments === -1 ? [] : complete.slice(firstWithPayments);

  if (counted.length === 0) {
    return { current, counted, best: null, worst: null, average: 0, last: null, previous: null };
  }

  const best = counted.reduce((a, b) => (b.total > a.total ? b : a));
  const worst = counted.reduce((a, b) => (b.total < a.total ? b : a));
  const average = counted.reduce((sum, row) => sum + row.total, 0) / counted.length;

  return {
    current,
    counted,
    best,
    // Con un solo mes, o si todos suman lo mismo, el peor sería el mismo que el mejor
    worst: worst !== best ? worst : null,
    average,
    last: counted[counted.length - 1],
    previous: counted.length >= 2 ? counted[counted.length - 2] : null,
  };
}

// Variación de un mes respecto al anterior (0.12 = +12 %). null si el anterior fue 0 €.
export function incomeChange(last: MonthlyIncome, previous: MonthlyIncome): number | null {
  if (previous.total === 0) return null;
  return (last.total - previous.total) / previous.total;
}
