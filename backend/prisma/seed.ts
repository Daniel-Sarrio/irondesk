// Datos iniciales.
//   npm run db:seed        -> crea el administrador, los datos del gimnasio y planes de ejemplo
//   npm run db:seed:demo   -> además, añade 40 clientes FALSOS con pagos de los últimos 12 meses
//                             y 3 productos con unas ventas de ejemplo (si aún no hay productos)
//
// Se puede ejecutar varias veces sin duplicar nada.

import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { prisma } from "../src/prisma";
import { addDays, addMonths, startOfMonth, startOfToday } from "../src/utils/dates";
import { calculateMembershipDates } from "../src/utils/memberships";
import { nextTicketNumber } from "../src/utils/tickets";

const firstNames = ["Lucía", "Marcos", "Carmen", "Javier", "Paula", "Sergio", "Marta", "Álvaro", "Elena", "Pablo", "Laura", "Adrián", "Irene", "Rubén", "Nuria", "Hugo", "Sara", "Iván", "Claudia", "Óscar"];
const lastNames = ["García", "Martínez", "López", "Sánchez", "Pérez", "Gómez", "Ruiz", "Hernández", "Díaz", "Moreno", "Muñoz", "Álvarez", "Romero", "Navarro", "Torres", "Domínguez", "Gil", "Serrano", "Blanco", "Molina"];
const methods = ["CASH", "CARD", "TRANSFER"] as const;

function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

async function seedBase() {
  const email = process.env.ADMIN_EMAIL?.toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME ?? "Administrador";

  if (!email || !password) {
    throw new Error("Define ADMIN_EMAIL y ADMIN_PASSWORD en el archivo .env");
  }

  await prisma.admin.upsert({
    where: { email },
    update: {},
    create: { name, email, passwordHash: await bcrypt.hash(password, 12) },
  });

  await prisma.gymSettings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1, name: "Mi gimnasio" },
  });

  // Planes de ejemplo (los precios son inventados; se editan desde la app)
  if ((await prisma.plan.count()) === 0) {
    await prisma.plan.createMany({
      data: [
        { name: "Mensual", description: "Cuota mensual: se renueva sola cada mes", price: 30, duration: 1, durationUnit: "MONTHS", autoRenew: true },
        { name: "Trimestral", description: "Acceso libre durante 3 meses", price: 80, duration: 3, durationUnit: "MONTHS" },
        { name: "Anual", description: "Acceso libre durante 12 meses", price: 280, duration: 12, durationUnit: "MONTHS" },
      ],
    });
  }

  console.log(`Administrador listo: ${email}`);
}

async function seedDemo() {
  if ((await prisma.client.count()) > 0) {
    console.log("Ya hay clientes en la base de datos: no se añade la demo.");
    return;
  }

  const plans = await prisma.plan.findMany({ where: { active: true } });
  const today = startOfToday();

  for (let i = 1; i <= 40; i++) {
    const plan = pick(plans);
    const joinedAt = randomJoinDate(today);
    // Uno de cada cinco deja el gimnasio a mitad: así también hay clientes caducados
    const leaves = Math.random() < 0.2;

    // Sus periodos, uno detrás de otro, desde que se apuntó hasta hoy
    const periods: { startDate: Date; endDate: Date }[] = [];
    let start = joinedAt;
    while (start <= today) {
      const { startDate, endDate } = calculateMembershipDates(plan, null, start);
      // En verano y en diciembre algunos no vienen ese periodo (nunca el primero ni el actual)
      const skips = periods.length > 0 && endDate < today && Math.random() < skipChance[startDate.getUTCMonth()];
      if (!skips) periods.push({ startDate, endDate });
      start = addDays(endDate, 1);
      if (leaves && Math.random() < 0.4) break;
    }

    const client = await prisma.client.create({
      data: {
        firstName: pick(firstNames),
        lastName: `${pick(lastNames)} ${pick(lastNames)}`,
        email: `demo${i}@example.com`,
        phone: `6000000${String(i).padStart(2, "0")}`,
        joinedAt,
        consentGivenAt: joinedAt,
      },
    });

    for (const [index, { startDate, endDate }] of periods.entries()) {
      const isLast = index === periods.length - 1;
      // Solo el periodo actual puede estar sin pagar; los anteriores ya se cobraron
      const isPaid = !isLast || Math.random() > 0.15;
      // Se cobra el día que empieza, a una hora cualquiera entre las 9 y las 21
      const paidAt = new Date(startDate.getTime() + (9 + Math.floor(Math.random() * 12)) * 3_600_000);

      const membership = await prisma.membership.create({
        data: {
          clientId: client.id,
          planId: plan.id,
          startDate,
          endDate,
          // Quien se va quita la renovación de su último periodo
          autoRenew: plan.autoRenew && !(isLast && leaves),
        },
      });

      await prisma.payment.create({
        data: {
          clientId: client.id,
          membershipId: membership.id,
          amount: plan.price,
          method: pick(methods),
          status: isPaid ? "PAID" : "PENDING",
          concept: `Cuota ${plan.name}`,
          createdAt: startDate,
          paidAt: isPaid ? paidAt : null,
        },
      });
    }
  }

  console.log("Añadidos 40 clientes de ejemplo con pagos de los últimos 12 meses.");
}

// Meses buenos y malos de un gimnasio (índice 0 = enero):
// en enero y septiembre se apunta mucha gente; en verano y en diciembre se viene menos.
const joinWeight = [4, 1, 1, 1, 1, 0.5, 0.3, 0.2, 4, 1.5, 1, 0.3];
const skipChance = [0, 0, 0, 0, 0, 0.15, 0.4, 0.6, 0, 0, 0, 0.3];

// Fecha de alta en los últimos 12 meses, con más altas en los meses fuertes
function randomJoinDate(today: Date): Date {
  const months = Array.from({ length: 12 }, (_, monthsAgo) => addMonths(startOfMonth(today), -monthsAgo));
  const weights = months.map((month) => joinWeight[month.getUTCMonth()]);
  let roll = Math.random() * weights.reduce((sum, weight) => sum + weight, 0);
  let index = 0;
  while (roll >= weights[index]) {
    roll -= weights[index];
    index++;
  }
  // Un día cualquiera de ese mes, sin pasar de hoy
  const date = addDays(months[index], Math.floor(Math.random() * 28));
  return date > today ? today : date;
}

// ---------- Productos y ventas de ejemplo ----------

// Stock que queda al final, después de las ventas de ejemplo.
// IVA de ejemplo: suplementos al 10 % y accesorios al 21 % (cada gimnasio debe
// confirmar con su gestoría el tipo de sus productos).
// Hay una variación con poco stock (Creatina 500 g) y otra agotada (vainilla).
const demoProducts = [
  {
    name: "Creatina",
    category: "Suplementos",
    taxRate: 10, // complementos alimenticios: confírmalo con tu gestoría
    description: "Creatina monohidrato en polvo.",
    variants: [
      { name: "1 kg", price: 29.9, stock: 6, minStock: 3 },
      { name: "500 g", price: 17.5, stock: 2, minStock: 3 },
    ],
  },
  {
    name: "Crema de arroz",
    category: "Suplementos",
    taxRate: 10,
    description: null,
    variants: [
      { name: "Vainilla", price: 14.9, stock: 0, minStock: 2 },
      { name: "Chocolate", price: 14.9, stock: 8, minStock: 2 },
    ],
  },
  // Producto simple: una sola variación sin nombre
  {
    name: "Shaker",
    category: "Accesorios",
    description: "Shaker de 700 ml.",
    taxRate: 21,
    variants: [{ name: null, price: 6, stock: 12, minStock: 4 }],
  },
];

// Ventas de ejemplo: [meses atrás, día, hora, método, artículos ("Producto|Variación": unidades)]
// La de 0 meses atrás es de hoy, dos horas antes de ejecutar el seed.
const demoSales: [number, number, number, (typeof methods)[number], Record<string, number>][] = [
  [5, 3, 11, "CASH", { "Creatina|1 kg": 1 }],
  [4, 10, 18, "CARD", { "Crema de arroz|Vainilla": 2, "Shaker|": 1 }],
  [4, 21, 19, "CASH", { "Creatina|500 g": 1 }],
  [3, 5, 10, "CASH", { "Shaker|": 2 }],
  [2, 14, 17, "TRANSFER", { "Creatina|1 kg": 2 }],
  [2, 27, 20, "CARD", { "Crema de arroz|Vainilla": 4, "Crema de arroz|Chocolate": 1 }],
  [1, 8, 12, "CASH", { "Creatina|500 g": 2, "Shaker|": 1 }],
  [0, 0, 0, "CASH", { "Crema de arroz|Chocolate": 1 }],
];

// Se crean solo si aún no hay ningún producto (haya o no clientes).
// El stock y su historial cuadran: entra el stock inicial hace 6 meses y
// cada venta lo va bajando hasta el stock final de demoProducts.
async function seedProducts() {
  if ((await prisma.product.count()) > 0) {
    console.log("Ya hay productos en la base de datos: no se añaden los de ejemplo.");
    return;
  }

  const today = startOfToday();
  const admin = await prisma.admin.findFirst();
  const someClient = await prisma.client.findFirst({ where: { anonymizedAt: null } });
  const saleDate = ([monthsAgo, day, hour]: (typeof demoSales)[number]) =>
    monthsAgo === 0
      ? new Date(Date.now() - 2 * 3_600_000)
      : new Date(addDays(addMonths(startOfMonth(today), -monthsAgo), day - 1).getTime() + hour * 3_600_000);

  // Unidades vendidas de cada variación, para calcular el stock inicial
  const sold = new Map<string, number>();
  for (const [, , , , items] of demoSales) {
    for (const [key, quantity] of Object.entries(items)) sold.set(key, (sold.get(key) ?? 0) + quantity);
  }

  const variantIds = new Map<
    string,
    { id: number; price: Prisma.Decimal; taxRate: number; productName: string; variantName: string | null }
  >();
  const stockSince = addMonths(startOfMonth(today), -6);

  for (const { variants, ...product } of demoProducts) {
    const created = await prisma.product.create({ data: { ...product, createdAt: stockSince } });
    for (const variant of variants) {
      const key = `${product.name}|${variant.name ?? ""}`;
      const { id, price } = await prisma.productVariant.create({
        data: {
          ...variant,
          productId: created.id,
          createdAt: stockSince,
          movements: {
            create: { change: variant.stock + (sold.get(key) ?? 0), reason: "RESTOCK", note: "Stock inicial", createdAt: stockSince },
          },
        },
      });
      variantIds.set(key, { id, price, taxRate: product.taxRate, productName: product.name, variantName: variant.name });
    }
  }

  // Las ventas van en orden de fecha, así sus números de ticket también
  for (const [index, sale] of demoSales.entries()) {
    const createdAt = saleDate(sale);
    const lines = Object.entries(sale[4]).map(([key, quantity]) => ({ ...variantIds.get(key)!, quantity }));
    const total = lines.reduce((sum, line) => sum.add(line.price.mul(line.quantity)), new Prisma.Decimal(0));

    await prisma.$transaction(async (tx) => {
      const created = await tx.sale.create({
        data: {
          method: sale[3],
          total,
          createdAt,
          ticketNumber: await nextTicketNumber(tx, "T", createdAt),
          adminId: admin?.id ?? null,
          clientId: index % 3 === 0 ? (someClient?.id ?? null) : null, // algunas, a un cliente
          items: {
            create: lines.map((line) => ({
              variantId: line.id,
              quantity: line.quantity,
              unitPrice: line.price,
              taxRate: line.taxRate,
              productName: line.productName,
              variantName: line.variantName,
            })),
          },
        },
      });
      await tx.stockMovement.createMany({
        data: lines.map((line) => ({ variantId: line.id, change: -line.quantity, reason: "SALE" as const, saleId: created.id, createdAt })),
      });
    });
  }

  console.log(`Añadidos ${demoProducts.length} productos de ejemplo y ${demoSales.length} ventas.`);
}

async function main() {
  await seedBase();
  if (process.argv.includes("--demo")) {
    await seedDemo();
    await seedProducts();
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
