// Formas de los datos que devuelve el backend.

export type Tone = "ok" | "warn" | "bad" | "neutral";
export type ClientState = "active" | "expiring" | "expired" | "none" | "inactive";
export type PaymentMethod = "CASH" | "CARD" | "TRANSFER";
export type PaymentStatus = "PAID" | "PENDING";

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
  durationDays: number;
  active: boolean;
  _count?: { memberships: number };
}

export interface Membership {
  id: number;
  clientId: number;
  planId: number;
  startDate: string;
  endDate: string;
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
  client?: { id: number; firstName: string; lastName: string; memberNumber: number };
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
    planName: string;
    endDate: string;
  }[];
}
