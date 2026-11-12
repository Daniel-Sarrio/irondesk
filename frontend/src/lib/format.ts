import type { ClientState, DurationUnit, PaymentMethod, Tone } from "./types";

// Fechas de calendario (inicio y fin de membresías, nacimiento): se guardan
// a las 00:00 UTC, así que se muestran en UTC para que no cambien de día.
const calendarDate = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

// Momentos concretos (cuándo se registró un pago): en la hora local del navegador
const timestamp = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

export function formatDate(iso: string | null | undefined): string {
  return iso ? calendarDate.format(new Date(iso)) : "—";
}

export function formatTimestamp(iso: string | null | undefined): string {
  return iso ? timestamp.format(new Date(iso)) : "—";
}

// Fecha y hora de un momento concreto: "12/11/2026, 18:05"
const dateTime = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDateTime(iso: string | null | undefined): string {
  return iso ? dateTime.format(new Date(iso)) : "—";
}

// Solo la hora: "18:05"
const timeOnly = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" });

export function formatTime(iso: string): string {
  return timeOnly.format(new Date(iso));
}

// ---------- Días de caja ("2026-11-12") ----------
// El día lo marca la hora del gimnasio (Madrid), igual que en el backend.

const gymDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }); // en-CA da "2026-11-12"

export function gymToday(): string {
  return gymDay.format(new Date());
}

// shiftDay("2026-11-30", 1) -> "2026-12-01"
export function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// "2026-11-12" -> "Jueves, 12 de noviembre de 2026"
const dayLong = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function formatDayLong(day: string): string {
  return capitalize(dayLong.format(new Date(`${day}T00:00:00Z`)));
}

export function formatMoney(value: string | number): string {
  return money.format(Number(value));
}

// Euros sin céntimos, para el eje de un gráfico: "1600 €"
const moneyRounded = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

export function formatMoneyRounded(value: number): string {
  return moneyRounded.format(value);
}

// Variación en porcentaje con su signo: "+12 %", "−8 %"
const percentChange = new Intl.NumberFormat("es-ES", {
  style: "percent",
  maximumFractionDigits: 0,
  signDisplay: "exceptZero",
});

export function formatPercentChange(ratio: number): string {
  return percentChange.format(ratio);
}

// Meses que manda el backend como texto: "2026-11".
// Se convierten al día 1 a las 00:00 UTC y se formatean en UTC, así el mes
// nunca cambia por la zona horaria del navegador.
function monthToDate(month: string): Date {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber - 1, 1));
}

const monthShort = new Intl.DateTimeFormat("es-ES", { month: "short", timeZone: "UTC" });
const monthLong = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });

// "2026-11" -> "nov"
export function formatMonthShort(month: string): string {
  return monthShort.format(monthToDate(month)).replace(".", "");
}

// "2026-11" -> "noviembre de 2026"
export function formatMonthLong(month: string): string {
  return monthLong.format(monthToDate(month));
}

// "2026-11" -> "2026"
export function monthYear(month: string): string {
  return month.slice(0, 4);
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function todayLong(): string {
  const text = new Intl.DateTimeFormat("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Días que faltan para una fecha (negativo si ya pasó)
export function daysUntil(iso: string): number {
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((new Date(iso).getTime() - todayUtc) / 86_400_000);
}

export function describeRemaining(endDate: string): string {
  const days = daysUntil(endDate);
  if (days > 1) return `Quedan ${days} días`;
  if (days === 1) return "Queda 1 día";
  if (days === 0) return "Caduca hoy";
  if (days === -1) return "Caducó ayer";
  return `Caducó hace ${-days} días`;
}

// "1 mes", "3 meses", "1 día", "10 días"
export function formatDuration({ duration, durationUnit }: { duration: number; durationUnit: DurationUnit }): string {
  if (durationUnit === "MONTHS") return duration === 1 ? "1 mes" : `${duration} meses`;
  return duration === 1 ? "1 día" : `${duration} días`;
}

export const methodLabel: Record<PaymentMethod, string> = {
  CASH: "Efectivo",
  CARD: "Tarjeta",
  TRANSFER: "Transferencia",
};

export const stateInfo: Record<ClientState, { label: string; tone: Tone }> = {
  active: { label: "Activo", tone: "ok" },
  expiring: { label: "Por caducar", tone: "warn" },
  expired: { label: "Caducado", tone: "bad" },
  none: { label: "Sin plan", tone: "neutral" },
  inactive: { label: "De baja", tone: "neutral" },
  leaving: { label: "Baja al terminar", tone: "warn" },
};
