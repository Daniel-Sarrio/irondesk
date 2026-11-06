// Pruebas de la renovación automática de cuotas (src/utils/renewals.ts).
// Igual que money-rules.test.ts: cada prueba crea su propio plan y cliente y se
// borran al terminar. La renovación se limita a esos clientes, así que no toca
// tus datos aunque tengas planes recurrentes.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import { app } from "../src/app";
import { config } from "../src/config";
import { prisma } from "../src/prisma";
import { addDays, addMonths, startOfToday } from "../src/utils/dates";
import { renewMemberships } from "../src/utils/renewals";

let server: Server;
let baseUrl: string;
let cookie: string;
const createdClients: number[] = [];
const createdPlans: number[] = [];
const today = startOfToday();

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: { Cookie: cookie, ...(body !== undefined && { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

// Plan de 30 días a 30 € (recurrente o no) y un cliente nuevo
async function setup(autoRenew: boolean) {
  const plan = (await call("POST", "/plans", { name: "Plan de prueba", price: 30, duration: 30, durationUnit: "DAYS", autoRenew })).data;
  const client = (await call("POST", "/clients", { firstName: "Prueba", lastName: "Renovación" })).data;
  createdPlans.push(plan.id);
  createdClients.push(client.id);
  return { plan, client };
}

// Asigna el plan empezando hace "daysAgo" días
async function assign(clientId: number, planId: number, daysAgo: number, status: "PAID" | "PENDING" = "PAID") {
  const startDate = addDays(today, -daysAgo).toISOString().slice(0, 10);
  return (await call("POST", "/memberships", { clientId, planId, startDate, payment: { method: "CARD", status } })).data;
}

const renew = (clientId: number) => renewMemberships({ clientIds: [clientId] });

const lastMembership = (clientId: number) =>
  prisma.membership.findFirstOrThrow({ where: { clientId }, orderBy: { endDate: "desc" }, include: { payments: true } });

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
  const admin = await prisma.admin.findFirstOrThrow();
  cookie = `token=${jwt.sign({ adminId: admin.id }, config.JWT_SECRET, { expiresIn: "10m" })}`;
});

after(async () => {
  await prisma.client.deleteMany({ where: { id: { in: createdClients } } });
  await prisma.plan.deleteMany({ where: { id: { in: createdPlans } } });
  await prisma.$disconnect();
  server.close();
});

describe("renovación automática", () => {
  test("al terminar, empieza el periodo siguiente con su pago pendiente", async () => {
    const { plan, client } = await setup(true);
    await assign(client.id, plan.id, 30); // terminó ayer

    assert.equal(await renew(client.id), 1);
    const next = await lastMembership(client.id);
    assert.deepEqual(next.startDate, today);
    assert.deepEqual(next.endDate, addDays(today, 29));
    assert.equal(next.payments[0].status, "PENDING");
    assert.equal(Number(next.payments[0].amount), 30);
    assert.equal(next.payments[0].method, "CARD"); // como el periodo anterior
  });

  test("ejecutarla dos veces no duplica periodos", async () => {
    const { plan, client } = await setup(true);
    await assign(client.id, plan.id, 30);

    assert.equal(await renew(client.id), 1);
    assert.equal(await renew(client.id), 0);
  });

  test("un plan normal no se renueva", async () => {
    const { plan, client } = await setup(false);
    await assign(client.id, plan.id, 30);

    assert.equal(await renew(client.id), 0);
    assert.equal((await call("GET", `/clients/${client.id}`)).data.state, "expired");
  });

  test("se pone al día, pero se para al deber 2 cuotas y sale en Impagos", async () => {
    const { plan, client } = await setup(true);
    await assign(client.id, plan.id, 100); // pagado; harían falta 3 periodos más para llegar a hoy

    assert.equal(await renew(client.id), 2); // crea 2 y se para: el tercero no llega
    assert.equal((await call("GET", `/clients/${client.id}`)).data.state, "expired");

    const unpaid = (await call("GET", "/dashboard")).data.unpaid.find((c: { id: number }) => c.id === client.id);
    assert.equal(unpaid.count, 2);
    assert.equal(unpaid.amount, 60);
  });
});

describe("baja y reactivación", () => {
  test("la baja corta la renovación, pero mantiene el acceso hasta fin de periodo", async () => {
    const { plan, client } = await setup(true);
    await assign(client.id, plan.id, 10);
    await call("PATCH", `/clients/${client.id}/status`, { status: "INACTIVE" });

    assert.equal((await call("GET", `/clients/${client.id}`)).data.state, "leaving");
    // Ni siquiera cuando el periodo ya haya terminado
    assert.equal(await renewMemberships({ clientIds: [client.id], today: addDays(today, 30) }), 0);
  });

  test("al reactivarlo empieza un periodo nuevo ese mismo día", async () => {
    const { plan, client } = await setup(true);
    await assign(client.id, plan.id, 40);
    await call("PATCH", `/clients/${client.id}/status`, { status: "INACTIVE" });

    await call("PATCH", `/clients/${client.id}/status`, { status: "ACTIVE" });
    const next = await lastMembership(client.id);
    assert.deepEqual(next.startDate, today);
    assert.equal(next.payments[0].status, "PENDING");
  });
});

describe("quitar periodos y cambiar el plan", () => {
  test("quitar el último periodo no hace que se vuelva a crear", async () => {
    const { plan, client } = await setup(true);
    await assign(client.id, plan.id, 30);
    await renew(client.id);
    const created = await lastMembership(client.id);

    assert.equal((await call("DELETE", `/memberships/${created.id}`)).status, 204);
    assert.equal(await renew(client.id), 0);
  });

  test("activar la renovación en un plan afecta a los periodos vigentes, no a los caducados", async () => {
    const { plan, client } = await setup(false);
    const other = (await call("POST", "/clients", { firstName: "Prueba", lastName: "Caducado" })).data;
    createdClients.push(other.id);
    const current = await assign(client.id, plan.id, 5);
    const old = await assign(other.id, plan.id, 40);

    await call("PUT", `/plans/${plan.id}`, { name: plan.name, description: "", price: 30, duration: 30, durationUnit: "DAYS", autoRenew: true });
    assert.equal((await prisma.membership.findUniqueOrThrow({ where: { id: current.id } })).autoRenew, true);
    assert.equal((await prisma.membership.findUniqueOrThrow({ where: { id: old.id } })).autoRenew, false);
  });

  test("una cuota recurrente nunca sale como «por caducar»", async () => {
    const recurring = await setup(true);
    const normal = await setup(false);
    await assign(recurring.client.id, recurring.plan.id, 25); // termina dentro de 4 días
    await assign(normal.client.id, normal.plan.id, 25);

    assert.equal((await call("GET", `/clients/${recurring.client.id}`)).data.state, "active");
    assert.equal((await call("GET", `/clients/${normal.client.id}`)).data.state, "expiring");

    const expiring = (await call("GET", "/dashboard")).data.expiringSoon.map((c: { id: number }) => c.id);
    assert.ok(!expiring.includes(recurring.client.id));
    assert.ok(expiring.includes(normal.client.id));
  });
});

describe("planes en meses de calendario", () => {
  test("un plan mensual se renueva por meses, no cada 30 días", async () => {
    const plan = (
      await call("POST", "/plans", { name: "Plan de prueba", price: 30, duration: 1, durationUnit: "MONTHS", autoRenew: true })
    ).data;
    const client = (await call("POST", "/clients", { firstName: "Prueba", lastName: "Renovación" })).data;
    createdPlans.push(plan.id);
    createdClients.push(client.id);

    // Empieza el día 1 del mes pasado: cubre ese mes entero
    const firstOfLastMonth = addMonths(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)), -1);
    await call("POST", "/memberships", {
      clientId: client.id,
      planId: plan.id,
      startDate: firstOfLastMonth.toISOString().slice(0, 10),
      payment: { method: "CASH", status: "PAID" },
    });

    assert.equal(await renew(client.id), 1);
    const next = await lastMembership(client.id);
    const firstOfThisMonth = addMonths(firstOfLastMonth, 1);
    assert.deepEqual(next.startDate, firstOfThisMonth);
    assert.deepEqual(next.endDate, addDays(addMonths(firstOfThisMonth, 1), -1)); // último día de este mes
  });
});
