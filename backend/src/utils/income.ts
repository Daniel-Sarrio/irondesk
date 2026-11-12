import type { Prisma } from "@prisma/client";
import { GYM_TIME_ZONE } from "./dates";

// Ingresos agrupados por mes.
// Los meses se cuentan en la hora del gimnasio (Europe/Madrid), no en UTC:
// un cobro a las 00:30 del día 1 es de ese mes, aunque en UTC aún sea el anterior.

const yearMonth = new Intl.DateTimeFormat("en-US", {
  timeZone: GYM_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
});

// Mes de una fecha en Madrid, como texto: "2026-11"
export function monthKey(date: Date): string {
  const parts = yearMonth.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return `${year}-${month}`;
}

// Día 1 de un mes a las 00:00 UTC: "2026-11" -> 2026-11-01T00:00:00Z
export function monthStartUtc(key: string): Date {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1));
}

// Los últimos `count` meses, del más antiguo al actual (incluido):
// lastMonthKeys(3) en noviembre de 2026 -> ["2026-09", "2026-10", "2026-11"]
export function lastMonthKeys(count: number, now: Date = new Date()): string[] {
  const current = monthStartUtc(monthKey(now));
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    // Date.UTC pasa de año solo si el mes es negativo o mayor que 11
    const date = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - i, 1));
    keys.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return keys;
}

// Un ingreso cualquiera: hoy son pagos de cuotas; más adelante, también ventas de artículos
export interface Income {
  amount: Prisma.Decimal | number;
  date: Date;
}

export interface MonthlyIncome {
  month: string; // "2026-11"
  total: number; // euros, con 2 decimales como mucho
  count: number; // nº de cobros
}

/**
 * Suma los ingresos de cada mes de `months`. Los meses sin ingresos salen con 0
 * y los ingresos fuera de esos meses se ignoran.
 * Se suma en céntimos (números enteros) para que no aparezcan decimales raros
 * como 0.1 + 0.2 = 0.30000000000000004.
 */
export function sumByMonth(incomes: Income[], months: string[]): MonthlyIncome[] {
  const totals = new Map(months.map((month) => [month, { cents: 0, count: 0 }]));

  for (const income of incomes) {
    const entry = totals.get(monthKey(income.date));
    if (!entry) continue; // fuera del rango
    entry.cents += Math.round(Number(income.amount) * 100);
    entry.count += 1;
  }

  return months.map((month) => {
    const { cents, count } = totals.get(month)!;
    return { month, total: cents / 100, count };
  });
}
