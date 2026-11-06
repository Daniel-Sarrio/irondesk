// Datos iniciales.
//   npm run db:seed        -> crea el administrador, los datos del gimnasio y planes de ejemplo
//   npm run db:seed:demo   -> además, añade 40 clientes FALSOS para probar la app
//
// Se puede ejecutar varias veces sin duplicar nada.

import bcrypt from "bcryptjs";
import { prisma } from "../src/prisma";
import { addDays, startOfToday } from "../src/utils/dates";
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
    // Empieza hace entre 0 y 120 días: sale una mezcla de activos, por caducar y caducados
    const start = addDays(today, -Math.floor(Math.random() * 120));
    const { startDate, endDate } = calculateMembershipDates(plan, null, start);
    const joinedAt = addDays(startDate, -Math.floor(Math.random() * 30));
    const isPaid = Math.random() > 0.15;

    const client = await prisma.client.create({
      data: {
        firstName: pick(firstNames),
        lastName: `${pick(lastNames)} ${pick(lastNames)}`,
        email: `demo${i}@example.com`,
        phone: `6000000${String(i).padStart(2, "0")}`,
        joinedAt,
        consentGivenAt: joinedAt,
        memberships: { create: { planId: plan.id, startDate, endDate, autoRenew: plan.autoRenew } },
      },
      include: { memberships: true },
    });

    await prisma.payment.create({
      data: {
        clientId: client.id,
        membershipId: client.memberships[0].id,
        amount: plan.price,
        method: pick(methods),
        status: isPaid ? "PAID" : "PENDING",
        concept: `Cuota ${plan.name}`,
        createdAt: startDate,
        paidAt: isPaid ? startDate : null,
      },
    });
  }

  console.log("Añadidos 40 clientes de ejemplo.");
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
