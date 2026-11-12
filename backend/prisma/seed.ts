// Datos iniciales.
//   npm run db:seed        -> crea el administrador, los datos del gimnasio y planes de ejemplo
//   npm run db:seed:demo   -> además, añade 40 clientes FALSOS con pagos de los últimos 12 meses
//
// Se puede ejecutar varias veces sin duplicar nada.

import bcrypt from "bcryptjs";
import { prisma } from "../src/prisma";
import { addDays, addMonths, startOfMonth, startOfToday } from "../src/utils/dates";
import { calculateMembershipDates } from "../src/utils/memberships";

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

async function main() {
  await seedBase();
  if (process.argv.includes("--demo")) await seedDemo();
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
