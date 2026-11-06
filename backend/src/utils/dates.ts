// Las fechas de las membresías son "días de calendario" (sin hora).
// Se guardan siempre a las 00:00 UTC para que no dependan de la zona
// horaria del servidor.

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
