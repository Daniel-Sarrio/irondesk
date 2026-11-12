// Las fechas de las membresías son "días de calendario" (sin hora).
// Se guardan siempre a las 00:00 UTC para que no dependan de la zona
// horaria del servidor.

// Zona horaria del gimnasio. Se usa para los momentos concretos (cuándo se
// cobró un pago), no para los días de calendario de las membresías.
export const GYM_TIME_ZONE = "Europe/Madrid";

const gymClock = new Intl.DateTimeFormat("en-US", {
  timeZone: GYM_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
});

// Cuánto va adelantada la hora del gimnasio respecto a UTC en un momento dado
// (1 hora en invierno y 2 en verano en Madrid), en milisegundos.
function gymOffsetMs(date: Date): number {
  const part = (type: string) => Number(gymClock.formatToParts(date).find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * Momento en que empieza un día de calendario en la hora del gimnasio.
 * "2026-11-01" -> 2026-10-31T23:00:00Z (las 00:00 del 1 de noviembre en Madrid).
 * Sirve para filtrar pagos por día: un cobro a las 00:30 es de ese día.
 */
export function startOfDayInGym(day: Date): Date {
  const utcMidnight = toDateOnly(day);
  return new Date(utcMidnight.getTime() - gymOffsetMs(utcMidnight));
}

const gymDay = new Intl.DateTimeFormat("en-CA", { timeZone: GYM_TIME_ZONE }); // en-CA da "2026-11-12"

// Día de calendario en la hora del gimnasio, como texto: "2026-11-12".
// A las 00:30 del día 13 en Madrid ya es "2026-11-13", aunque en UTC aún sea el 12.
export function gymDayKey(date: Date = new Date()): string {
  return gymDay.format(date);
}

export function startOfToday(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

// Convierte cualquier fecha en su día a las 00:00 UTC
export function toDateOnly(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export function startOfMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

// Suma meses de calendario conservando el día: 5 de enero + 1 mes = 5 de febrero.
// Si ese día no existe en el mes de destino, se queda en el último día del mes
// (31 de enero + 1 mes = 28 de febrero).
export function addMonths(date: Date, months: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months; // Date.UTC ya pasa de año si hace falta
  const lastDayOfMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDayOfMonth)));
}
