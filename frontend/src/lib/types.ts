// Formas de los datos que devuelve el backend.

export type Tone = "ok" | "warn" | "bad" | "neutral";
// leaving: dado de baja, pero con acceso hasta que termine lo que pagó
export type ClientState = "active" | "expiring" | "expired" | "none" | "inactive" | "leaving";
export type PaymentMethod = "CASH" | "CARD" | "TRANSFER";
export type PaymentStatus = "PAID" | "PENDING";
export type DurationUnit = "DAYS" | "MONTHS"; // los meses son de calendario

export interface Admin {
  id: number;
  name: string;
  email: string;
}

export interface Plan {
  id: number;
  name: string;
  description: string | null;
  price: string; // Prisma envía los Decimal como texto: "30.00"
  duration: number; // con durationUnit: 1 mes, 3 meses, 10 días...
  durationUnit: DurationUnit;
  active: boolean;
  autoRenew: boolean; // cuota recurrente: se renueva sola al terminar cada periodo
  _count?: { memberships: number };
}

export interface Membership {
  id: number;
  clientId: number;
  planId: number;
  startDate: string;
  endDate: string;
  autoRenew: boolean;
  plan: Plan;
}

export interface Payment {
  id: number;
  clientId: number;
  membershipId: number | null;
  amount: string;
  method: PaymentMethod;
  status: PaymentStatus;
  concept: string | null;
  createdAt: string;
  paidAt: string | null;
  // anonymizedAt: sus datos se borraron (RGPD); el pago se conserva para la contabilidad
  client?: { id: number; firstName: string; lastName: string; memberNumber: number; anonymizedAt: string | null };
}

// Una página de la lista de pagos (GET /api/payments)
export interface PaymentPage {
  items: Payment[];
  total: number; // pagos que cumplen el filtro, en todas las páginas
  page: number;
  pageSize: number;
  totals: { paid: number; pending: number }; // euros, de todos los resultados
}

// Lo cobrado en un mes (GET /api/payments/monthly). Vienen todos los meses
// del rango, también los de 0 €, del más antiguo al actual (que va el último).
export interface MonthlyIncome {
  month: string; // "2026-11"
  total: number; // euros, ya como número: 1234.5
  count: number; // nº de pagos cobrados
}

export interface Client {
  id: number;
  memberNumber: number;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  dni: string | null;
  birthDate: string | null;
  status: "ACTIVE" | "INACTIVE";
  joinedAt: string;
  notes: string | null;
  consentGivenAt: string | null;
  state: ClientState;
  renews: boolean; // su plan actual se renovará solo al terminar
  memberships: Membership[]; // en la lista solo viene la última
}

export interface ClientDetail extends Client {
  payments: Payment[];
}

export interface DashboardData {
  clients: { active: number; expired: number; newThisMonth: number };
  payments: { incomeThisMonth: number; pendingCount: number; pendingAmount: number };
  expiringDays: number;
  expiringSoon: {
    id: number;
    memberNumber: number;
    firstName: string;
    lastName: string;
    phone: string | null;
    leaving: boolean; // se ha dado de baja y su plan no seguirá
    planName: string;
    endDate: string;
  }[];
  maxUnpaid: number;
  // Clientes con maxUnpaid cuotas sin pagar o más: su renovación está detenida
  unpaid: {
    id: number;
    memberNumber: number;
    firstName: string;
    lastName: string;
    phone: string | null;
    count: number;
    amount: number;
  }[];
}
