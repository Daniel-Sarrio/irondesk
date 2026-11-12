// Pruebas del derecho de supresión (RGPD): al borrar un cliente se borran sus
// datos personales, pero sus pagos cobrados se conservan para la contabilidad.
// Igual que las demás: cada prueba crea sus datos y se borran al terminar.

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

// Un cliente con datos personales, un plan cobrado y un cobro suelto pendiente
async function setup() {
  const plan = (await call("POST", "/plans", { name: "Plan de prueba", price: 30, duration: 30, durationUnit: "DAYS", autoRenew: true })).data;
  const client = (
    await call("POST", "/clients", {
      firstName: "Prueba",
      lastName: "Supresión",
      email: "prueba@example.com",
      phone: "600111222",
      dni: "12345678Z",
      notes: "Lesión de rodilla",
      consentGiven: true,
    })
  ).data;
  createdPlans.push(plan.id);
  createdClients.push(client.id);

  const membership = (
    await call("POST", "/memberships", { clientId: client.id, planId: plan.id, payment: { method: "CASH", status: "PAID" } })
  ).data;
  const paid = await prisma.payment.findFirstOrThrow({ where: { membershipId: membership.id } });
  const pending = (await call("POST", "/payments", { clientId: client.id, amount: 10, method: "CASH", status: "PENDING" })).data;
  await prisma.routine.create({ data: { clientId: client.id, name: "Rutina de prueba" } });
  await prisma.bodyMeasurement.create({ data: { clientId: client.id, weightKg: 80 } });

  return { plan, client, membership, paid, pending };
}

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

describe("borrar los datos personales de un cliente", () => {
  test("se borran sus datos personales y lo que no sirve sin la persona", async () => {
    const { client, membership, pending } = await setup();

    assert.equal((await call("DELETE", `/clients/${client.id}`)).status, 204);

    const erased = await prisma.client.findUniqueOrThrow({ where: { id: client.id } });
    assert.equal(erased.firstName, "Cliente");
    assert.equal(erased.lastName, "eliminado");
    assert.equal(erased.email, null);
    assert.equal(erased.phone, null);
    assert.equal(erased.dni, null);
    assert.equal(erased.notes, null);
    assert.equal(erased.consentGivenAt, null);
    assert.equal(erased.status, "INACTIVE");
    assert.ok(erased.anonymizedAt);

    assert.equal(await prisma.payment.findUnique({ where: { id: pending.id } }), null);
    assert.equal(await prisma.routine.count({ where: { clientId: client.id } }), 0);
    assert.equal(await prisma.bodyMeasurement.count({ where: { clientId: client.id } }), 0);
    // Su historial de planes se conserva, pero ya no se renueva
    assert.equal((await prisma.membership.findUniqueOrThrow({ where: { id: membership.id } })).autoRenew, false);
  });

  test("sus pagos cobrados se conservan y los ingresos no cambian", async () => {
    const { client, paid } = await setup();
    const before = (await call("GET", "/dashboard")).data.payments;

    await call("DELETE", `/clients/${client.id}`);

    assert.ok(await prisma.payment.findUnique({ where: { id: paid.id } }));
    const after = (await call("GET", "/dashboard")).data.payments;
    assert.equal(after.incomeThisMonth, before.incomeThisMonth);
    assert.equal(before.pendingAmount - after.pendingAmount, 10); // su cobro suelto pendiente ya no cuenta

    const listed = (await call("GET", `/payments?clientId=${client.id}`)).data.items;
    assert.equal(listed.length, 1);
    assert.ok(listed[0].client.anonymizedAt);
  });
});

describe("un cliente borrado ya no se puede usar", () => {
  test("no aparece en la lista, no se abre y no se puede reactivar", async () => {
    const { client } = await setup();
    await call("DELETE", `/clients/${client.id}`);

    const ids = (await call("GET", "/clients")).data.map((c: { id: number }) => c.id);
    assert.ok(!ids.includes(client.id));
    assert.equal((await call("GET", `/clients/${client.id}`)).status, 404);
    assert.equal((await call("PATCH", `/clients/${client.id}/status`, { status: "ACTIVE" })).status, 404);
    assert.equal((await call("DELETE", `/clients/${client.id}`)).status, 404);
  });

  test("no se le pueden asignar planes, registrar pagos ni deshacer sus cobros", async () => {
    const { plan, client, paid } = await setup();
    // Un periodo sin pago, para probar «Registrar cobro»
    const withoutPayment = (await call("POST", "/memberships", { clientId: client.id, planId: plan.id })).data;
    await call("DELETE", `/clients/${client.id}`);

    assert.equal((await call("POST", "/memberships", { clientId: client.id, planId: plan.id })).status, 404);
    assert.equal((await call("POST", "/payments", { clientId: client.id, amount: 10, method: "CASH" })).status, 400);
    const register = await call("POST", `/memberships/${withoutPayment.id}/payment`, { method: "CASH", status: "PAID" });
    assert.equal(register.status, 404);
    assert.equal((await call("PATCH", `/payments/${paid.id}/unpay`)).status, 409);
  });
});
