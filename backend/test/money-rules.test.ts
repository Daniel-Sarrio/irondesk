// Pruebas de las reglas del dinero: que lo que deben los clientes y los totales
// cuadren siempre. Se ejecutan con "npm test" contra la base de datos de
// desarrollo (necesita "docker compose up -d"). Cada prueba crea su propio plan
// y su propio cliente y los borra al terminar, así que no toca tus datos.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import { app } from "../src/app";
import { config } from "../src/config";
import { prisma } from "../src/prisma";

let server: Server;
let baseUrl: string;
let cookie: string;
const createdClients: number[] = [];
const createdPlans: number[] = [];

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: { Cookie: cookie, ...(body !== undefined && { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

// Un plan de 30 € y un cliente nuevos para cada prueba
async function setup() {
  const plan = (await call("POST", "/plans", { name: "Plan de prueba", price: 30, durationDays: 30 })).data;
  const client = (await call("POST", "/clients", { firstName: "Prueba", lastName: "Automática" })).data;
  createdPlans.push(plan.id);
  createdClients.push(client.id);
  return { plan, client };
}

async function assignPlan(clientId: number, planId: number, status: "PAID" | "PENDING") {
  const membership = (await call("POST", "/memberships", { clientId, planId, payment: { method: "CASH", status } })).data;
  const payment = await prisma.payment.findFirstOrThrow({ where: { membershipId: membership.id } });
  return { membership, payment };
}

function setPrice(plan: { id: number; name: string }, price: number) {
  return call("PUT", `/plans/${plan.id}`, { name: plan.name, description: "", price, durationDays: 30, active: true });
}

async function amountOf(paymentId: number) {
  const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
  return Number(payment.amount);
}

before(async () => {
  server = app.listen(0); // puerto libre cualquiera
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;

  // Sesión de prueba firmada igual que en el login
  const admin = await prisma.admin.findFirstOrThrow();
  cookie = `token=${jwt.sign({ adminId: admin.id }, config.JWT_SECRET, { expiresIn: "10m" })}`;
});

after(async () => {
  // Al borrar el cliente se borran sus membresías y pagos; después ya se puede borrar el plan
  await prisma.client.deleteMany({ where: { id: { in: createdClients } } });
  await prisma.plan.deleteMany({ where: { id: { in: createdPlans } } });
  await prisma.$disconnect();
  server.close();
});

describe("cambiar el precio de un plan", () => {
  test("los pagos pendientes pasan al precio nuevo", async () => {
    const { plan, client } = await setup();
    const { payment } = await assignPlan(client.id, plan.id, "PENDING");

    await setPrice(plan, 35);
    assert.equal(await amountOf(payment.id), 35);
  });

  test("los pagos cobrados y los cobros sueltos no cambian", async () => {
    const { plan, client } = await setup();
    const { payment: paid } = await assignPlan(client.id, plan.id, "PAID");
    const loose = (await call("POST", "/payments", { clientId: client.id, amount: 10, method: "CASH", status: "PENDING" })).data;

    await setPrice(plan, 35);
    assert.equal(await amountOf(paid.id), 30);
    assert.equal(await amountOf(loose.id), 10);
  });
});

describe("cobrar y deshacer un cobro", () => {
  test("al cobrar se guarda la forma de pago elegida", async () => {
    const { plan, client } = await setup();
    const { payment } = await assignPlan(client.id, plan.id, "PENDING");

    const res = await call("PATCH", `/payments/${payment.id}/pay`, { method: "CARD" });
    assert.equal(res.data.status, "PAID");
    assert.equal(res.data.method, "CARD");
  });

  test("deshacer un cobro lo deja pendiente al precio actual del plan", async () => {
    const { plan, client } = await setup();
    const { payment } = await assignPlan(client.id, plan.id, "PAID");
    await setPrice(plan, 40);

    const res = await call("PATCH", `/payments/${payment.id}/unpay`);
    assert.equal(res.data.status, "PENDING");
    assert.equal(res.data.paidAt, null);
    assert.equal(Number(res.data.amount), 40);
  });
});

describe("borrar pagos", () => {
  test("el pago de un plan no se puede borrar", async () => {
    const { plan, client } = await setup();
    const { payment } = await assignPlan(client.id, plan.id, "PENDING");

    assert.equal((await call("DELETE", `/payments/${payment.id}`)).status, 409);
    assert.ok(await prisma.payment.findUnique({ where: { id: payment.id } }));
  });

  test("un cobro suelto sí se puede borrar", async () => {
    const { client } = await setup();
    const loose = (await call("POST", "/payments", { clientId: client.id, amount: 10, method: "CASH" })).data;

    assert.equal((await call("DELETE", `/payments/${loose.id}`)).status, 204);
  });
});

describe("quitar un plan asignado por error", () => {
  test("se borra junto con su pago pendiente", async () => {
    const { plan, client } = await setup();
    const { membership, payment } = await assignPlan(client.id, plan.id, "PENDING");

    assert.equal((await call("DELETE", `/memberships/${membership.id}`)).status, 204);
    assert.equal(await prisma.payment.findUnique({ where: { id: payment.id } }), null);
  });

  test("si el pago ya está cobrado, no se puede quitar", async () => {
    const { plan, client } = await setup();
    const { membership } = await assignPlan(client.id, plan.id, "PAID");

    assert.equal((await call("DELETE", `/memberships/${membership.id}`)).status, 409);
    assert.ok(await prisma.membership.findUnique({ where: { id: membership.id } }));
  });
});
