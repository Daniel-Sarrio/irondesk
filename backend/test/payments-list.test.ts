// Pruebas de la lista de pagos: paginación, búsqueda por cliente y filtro por fechas.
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
let clientId: number;

async function get(path: string) {
  const res = await fetch(`${baseUrl}/api${path}`, { headers: { Cookie: cookie } });
  return { status: res.status, data: await res.json() };
}

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
  const admin = await prisma.admin.findFirstOrThrow();
  cookie = `token=${jwt.sign({ adminId: admin.id }, config.JWT_SECRET, { expiresIn: "10m" })}`;

  // Un cliente con un nombre que no tendrá nadie más y tres pagos:
  // - cobrado el 1 de noviembre a las 00:30 en Madrid (en UTC aún es 31 de octubre)
  // - cobrado el 15 de octubre
  // - pendiente, registrado el 2 de noviembre
  const client = await prisma.client.create({ data: { firstName: "Zuriñe", lastName: "Pruebalistapagos" } });
  clientId = client.id;
  const base = { clientId, method: "CASH" as const };
  await prisma.payment.createMany({
    data: [
      { ...base, amount: 30, status: "PAID", createdAt: new Date("2026-10-31T23:30:00Z"), paidAt: new Date("2026-10-31T23:30:00Z") },
      { ...base, amount: 20, status: "PAID", createdAt: new Date("2026-10-15T10:00:00Z"), paidAt: new Date("2026-10-15T10:00:00Z") },
      { ...base, amount: 10.5, status: "PENDING", createdAt: new Date("2026-11-02T10:00:00Z") },
    ],
  });
});

after(async () => {
  await prisma.client.deleteMany({ where: { id: clientId } }); // sus pagos se borran con él
  await prisma.$disconnect();
  server.close();
});

describe("paginación", () => {
  test("reparte los pagos en páginas sin repetir ninguno", async () => {
    const first = (await get(`/payments?clientId=${clientId}&pageSize=2&page=1`)).data;
    const second = (await get(`/payments?clientId=${clientId}&pageSize=2&page=2`)).data;

    assert.equal(first.total, 3);
    assert.equal(first.items.length, 2);
    assert.equal(second.items.length, 1);
    const ids = [...first.items, ...second.items].map((payment: { id: number }) => payment.id);
    assert.equal(new Set(ids).size, 3);
  });

  test("los totales suman todos los resultados, no solo la página", async () => {
    const { totals } = (await get(`/payments?clientId=${clientId}&pageSize=1`)).data;
    assert.deepEqual(totals, { paid: 50, pending: 10.5 });
  });

  test("una página que no existe sale vacía, pero con el total", async () => {
    const { data } = await get(`/payments?clientId=${clientId}&page=9`);
    assert.equal(data.items.length, 0);
    assert.equal(data.total, 3);
  });

  test("primero los pendientes y después los cobrados, por fecha de cobro", async () => {
    const { items } = (await get(`/payments?clientId=${clientId}`)).data;
    assert.deepEqual(
      items.map((payment: { amount: string }) => Number(payment.amount)),
      [10.5, 30, 20], // pendiente, cobrado el 1 de noviembre, cobrado el 15 de octubre
    );
  });

  test("rechaza páginas y tamaños no válidos", async () => {
    assert.equal((await get("/payments?page=0")).status, 400);
    assert.equal((await get("/payments?pageSize=101")).status, 400);
  });
});

describe("búsqueda por cliente", () => {
  test("encuentra sus pagos sin tener en cuenta tildes ni mayúsculas", async () => {
    const { data } = await get(`/payments?q=${encodeURIComponent("zurine PRUEBALISTAPAGOS")}`);
    assert.equal(data.total, 3);
    assert.ok(data.items.every((payment: { clientId: number }) => payment.clientId === clientId));
  });

  test("si no coincide ningún cliente, no hay pagos", async () => {
    assert.equal((await get("/payments?q=nadiesellamaasi")).data.total, 0);
  });
});

describe("filtro por fechas", () => {
  test("un cobro a las 00:30 en Madrid es de ese día, no del anterior", async () => {
    const nov1 = (await get(`/payments?clientId=${clientId}&from=2026-11-01&to=2026-11-01`)).data;
    assert.equal(nov1.total, 1);
    assert.equal(Number(nov1.items[0].amount), 30);

    const oct31 = (await get(`/payments?clientId=${clientId}&from=2026-10-31&to=2026-10-31`)).data;
    assert.equal(oct31.total, 0);
  });

  test("los pendientes se filtran por el día en que se registraron", async () => {
    const { data } = await get(`/payments?clientId=${clientId}&status=PENDING&from=2026-11-02&to=2026-11-02`);
    assert.equal(data.total, 1);
  });

  test("las fechas incluyen el primer y el último día", async () => {
    const { data } = await get(`/payments?clientId=${clientId}&from=2026-10-15&to=2026-11-02`);
    assert.equal(data.total, 3);
  });

  test("rechaza un rango al revés", async () => {
    assert.equal((await get("/payments?from=2026-11-30&to=2026-11-01")).status, 400);
  });
});
