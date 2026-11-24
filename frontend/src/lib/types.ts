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
  total: number; // euros, ya como número: 1234.5 (cuotas + productos)
  count: number; // nº de cobros y ventas
  fees: number; // cuotas
  products: number; // ventas de productos
}

// ---------- Productos y ventas ----------

export type StockState = "OUT" | "LOW" | "OK"; // agotado | poco stock | en stock

export interface ProductVariant {
  id: number;
  productId: number;
  name: string | null; // null si el producto no tiene variaciones
  price: string;
  stock: number;
  minStock: number;
  image: string | null; // si no tiene, se usa la del producto
  active: boolean;
  displayName: string; // "Creatina 1 kg", o "Shaker"
  state: StockState;
  salesCount: number;
}

export interface Product {
  id: number;
  name: string;
  description: string | null;
  category: string | null;
  image: string | null; // nombre del archivo
  taxRate: number; // IVA en %: 21, 10, 4 o 0 (los precios ya lo incluyen)
  active: boolean;
  createdAt: string;
  variants: ProductVariant[];
  // Calculado con las variaciones activas
  totalStock: number;
  state: StockState;
  minPrice: number | null;
  maxPrice: number | null;
  hasSales: boolean; // con ventas no se puede borrar, solo desactivar
}

export type StockReason = "SALE" | "RESTOCK" | "ADJUSTMENT" | "VOID" | "RETURN";

export interface StockMovement {
  id: number;
  variantId: number;
  change: number; // con signo
  reason: StockReason;
  note: string | null;
  saleId: number | null;
  createdAt: string;
  sale: { id: number; status: SaleStatus } | null;
}

export type SaleStatus = "ACTIVE" | "VOIDED";

export interface SaleItem {
  id: number;
  variantId: number;
  productName: string; // copia del momento de la venta
  variantName: string | null;
  quantity: number;
  unitPrice: string;
  taxRate: number; // IVA en el momento de la venta
}

export interface Sale {
  id: number;
  clientId: number | null;
  total: string;
  method: PaymentMethod;
  status: SaleStatus;
  ticketNumber: string; // "T2026-000123"
  voidedAt: string | null;
  createdAt: string;
  items: SaleItem[];
  client: { id: number; firstName: string; lastName: string; memberNumber: number; anonymizedAt: string | null } | null;
  admin: { id: number; name: string } | null;
  returns: SaleReturn[];
}

// Devolución de algunos artículos de una venta (o de todos: anulada)
export interface SaleReturn {
  id: number;
  saleId: number;
  amount: string; // importe devuelto, en positivo
  ticketNumber: string; // ticket rectificativo: "R2026-000001"
  reason: string;
  createdAt: string;
  admin: { id: number; name: string } | null;
  items: { id: number; saleItemId: number; quantity: number; amount: string }[];
}

// ---------- Caja ----------

export interface SourceTotals {
  fees: number; // cuotas
  products: number; // ventas de productos
  total: number;
}

export interface CashDay {
  date: string; // "2026-11-12"
  totals: SourceTotals & { byMethod: Record<PaymentMethod, SourceTotals> };
  movements: {
    type: "FEE" | "SALE" | "RETURN"; // cuota, venta o devolución (importe negativo)
    saleId: number | null; // en una devolución, la venta de la que viene
    id: number;
    date: string;
    description: string;
    client: { id: number; firstName: string; lastName: string; anonymizedAt: string | null } | null;
    method: PaymentMethod;
    amount: number;
  }[];
  // Entradas y salidas de efectivo que no son ingresos (cambio, pago a un proveedor...)
  cashEntries: CashEntry[];
  // Efectivo del cajón. Si el día está cerrado, el fondo es el que se usó al cerrar.
  cash: { openingCash: number; cashIncome: number; cashIn: number; cashOut: number; expectedCash: number };
  closing: CashClosing | null;
}

export interface CashEntry {
  id: number;
  type: "IN" | "OUT";
  amount: string; // siempre positivo
  reason: string;
  createdAt: string;
  admin: { id: number; name: string } | null;
}

// Foto de la caja en el momento de cerrarla (importes como texto: "85.00")
export interface CashClosing {
  id: number;
  date: string;
  openingCash: string;
  cashIn: string;
  cashOut: string;
  expectedCash: string;
  expectedCard: string;
  expectedTransfer: string;
  countedCash: string;
  leftCash: string;
  notes: string | null;
  closedAt: string;
  admin: { id: number; name: string } | null;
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
  // Variaciones a la venta con poco stock o agotadas (como mucho 8)
  lowStock: {
    id: number;
    productId: number;
    displayName: string;
    stock: number;
    minStock: number;
    state: StockState;
  }[];
}

// ---------- Datos del gimnasio y tickets ----------

export interface GymSettings {
  name: string; // nombre comercial
  legalName: string | null; // razón social o nombre del titular
  taxId: string | null; // NIF o CIF
  address: string | null;
  phone: string | null;
  email: string | null;
}

// Ticket de una venta (factura simplificada) o de una devolución (rectificativo)
export interface Ticket {
  kind: "SALE" | "RETURN";
  saleId: number;
  number: string;
  date: string;
  gym: { name: string; legalName: string | null; taxId: string | null; address: string | null; phone: string | null };
  method: PaymentMethod;
  client: string | null;
  items: { name: string; quantity: number; unitPrice: number; taxRate: number; total: number }[];
  total: number; // en una devolución, el importe devuelto (en positivo)
  taxes: { rate: number; base: number; tax: number; total: number }[];
  returns?: { id: number; ticketNumber: string }[]; // venta: sus tickets rectificativos
  rectifies?: { number: string; date: string }; // devolución: el ticket que corrige
  reason?: string; // devolución: el motivo
}
