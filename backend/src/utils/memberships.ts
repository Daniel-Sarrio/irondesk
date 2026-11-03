import { addDays, startOfToday } from "./dates";

// Días de antelación para avisar de que una membresía va a caducar
export const EXPIRING_DAYS = 7;

export type ClientState = "active" | "expiring" | "expired" | "none" | "inactive";

/**
 * Calcula cuándo empieza y cuándo termina una membresía nueva.
 *
 * Una membresía cubre [startDate, endDate] ambos incluidos, así que un plan de
 * 30 días que empieza el día 1 termina el día 30.
 *
 * - Si el administrador indica una fecha de inicio, se respeta.
 * - Si el cliente aún tiene una membresía vigente, la nueva empieza el día
 *   siguiente a que termine (así no pierde días al renovar antes de tiempo).
 * - En cualquier otro caso, empieza hoy.
 */
export function calculateMembershipDates(
  durationDays: number,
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
  const endDate = addDays(startDate, durationDays - 1);
  return { startDate, endDate };
}

/**
 * Estado de un cliente a partir de su última membresía.
 * "Caducado" no se guarda en la base de datos: se calcula siempre aquí.
 */
export function clientState(
  status: "ACTIVE" | "INACTIVE",
  lastEndDate: Date | null,
  today: Date = startOfToday(),
): ClientState {
  if (status === "INACTIVE") return "inactive";
  if (!lastEndDate) return "none";
  if (lastEndDate < today) return "expired";
  if (lastEndDate <= addDays(today, EXPIRING_DAYS)) return "expiring";
  return "active";
}
