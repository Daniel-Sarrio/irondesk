import { addDays, addMonths, startOfToday } from "./dates";

// Días de antelación para avisar de que una membresía va a caducar
export const EXPIRING_DAYS = 7;

// leaving: dado de baja, pero conserva el acceso hasta que termine lo que pagó
export type ClientState = "active" | "expiring" | "expired" | "none" | "inactive" | "leaving";

export type PlanDuration = { duration: number; durationUnit: "DAYS" | "MONTHS" };

/**
 * Último día (incluido) de un periodo que empieza en startDate.
 * Un plan de 30 días que empieza el 1 de noviembre termina el 30 de noviembre;
 * un plan de 1 mes que empieza el 5 de noviembre termina el 4 de diciembre, y
 * el siguiente periodo empieza el 5 de diciembre.
 */
export function periodEnd(startDate: Date, plan: PlanDuration): Date {
  const nextStart =
    plan.durationUnit === "MONTHS" ? addMonths(startDate, plan.duration) : addDays(startDate, plan.duration);
  return addDays(nextStart, -1);
}

/**
 * Calcula cuándo empieza y cuándo termina una membresía nueva.
 *
 * Una membresía cubre [startDate, endDate] ambos incluidos (ver periodEnd).
 *
 * - Si el administrador indica una fecha de inicio, se respeta.
 * - Si el cliente aún tiene una membresía vigente, la nueva empieza el día
 *   siguiente a que termine (así no pierde días al renovar antes de tiempo).
 * - En cualquier otro caso, empieza hoy.
 */
export function calculateMembershipDates(
  plan: PlanDuration,
  lastEndDate: Date | null,
  requestedStart?: Date,
  today: Date = startOfToday(),
) {
  let startDate: Date;
  if (requestedStart) {
    startDate = requestedStart;
  } else if (lastEndDate && lastEndDate >= today) {
    startDate = addDays(lastEndDate, 1);
  } else {
    startDate = today;
  }
  const endDate = periodEnd(startDate, plan);
  return { startDate, endDate };
}

/**
 * Estado de un cliente a partir de su última membresía.
 * "Caducado" no se guarda en la base de datos: se calcula siempre aquí.
 * Una cuota que se renueva sola nunca está "por caducar": al terminar sigue.
 */
export function clientState(
  status: "ACTIVE" | "INACTIVE",
  lastEndDate: Date | null,
  renewsAutomatically = false,
  today: Date = startOfToday(),
): ClientState {
  if (status === "INACTIVE") return lastEndDate && lastEndDate >= today ? "leaving" : "inactive";
  if (!lastEndDate) return "none";
  if (lastEndDate < today) return "expired";
  if (!renewsAutomatically && lastEndDate <= addDays(today, EXPIRING_DAYS)) return "expiring";
  return "active";
}
