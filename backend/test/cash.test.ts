// Pruebas del cierre de caja: efectivo esperado, fondo del día siguiente y
// qué se bloquea con un día cerrado. Se ejecutan con "npm test" contra la base
// de datos de desarrollo. Usan un día de 2020 (sin movimientos reales) y, para
// probar "hoy cerrado", cierran hoy un momento y lo reabren enseguida.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import { app } from "../src/app";
import { config } from "../src/config";
import { prisma } from "../src/prisma";
import { resetTicketCounters } from "./ticket-counters";
import { gymDayKey } from "../src/utils/dates";
import { dayToDate } from "../src/utils/cash";

let server: Server;
let baseUrl: string;
let cookie: string;
const createdClients: number[] = [];
const createdProducts: number[] = [];
const createdEntries: number[] = [];

const DAY = "2020-01-15"; // un día de prueba, cerrado y reabierto en estas pruebas
const NEXT_DAY = "2020-01-16";
const AT_NOON = new Date("2020-01-15T11:00:00Z"); // las 12:00 en Madrid

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: { Cookie: cookie, ...(body !== undefined && { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

// Un cliente con un cobro de 30 € en efectivo hecho el día de prueba
async function paymentOnTestDay() {
  const client = (await call("POST", "/clients", { firstName: "Prueba", lastName: "Caja" })).data;
  createdClients.push(client.id);
  const payment = (await call("POST", "/payments", { clientId: client.id, amount: 30, method: "CASH", status: "PAID" })).data;
  await prisma.payment.update({ where: { id: payment.id }, data: { paidAt: AT_NOON } });
  return payment.id as number;
}

// Una entrada o salida de efectivo hecha el día de prueba
async function entryOnTestDay(type: "IN" | "OUT", amount: number) {
  const entry = await prisma.cashEntry.create({ data: { type, amount, reason: "Prueba", createdAt: AT_NOON } });
  createdEntries.push(entry.id);
}

const close = (date: string, data: Record<string, unknown> = {}) =>
  call("POST", "/cash/closings", { date, openingCash: 50, countedCash: 84, leftCash: 50, ...data });

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
  const admin = await prisma.admin.findFirstOrThrow();
  cookie = `token=${jwt.sign({ adminId: admin.id }, config.JWT_SECRET, { expiresIn: "10m" })}`;
});

after(async () => {
  // Por si alguna prueba falló a medias: ningún día queda cerrado por las pruebas
  await prisma.cashClosing.deleteMany({ where: { date: { in: [dayToDate(DAY), dayToDate(gymDayKey())] } } });
  await prisma.cashEntry.deleteMany({ where: { id: { in: createdEntries } } });
  const variants = { variant: { productId: { in: createdProducts } } };
  const sales = await prisma.saleItem.findMany({ where: variants, select: { saleId: true } });
  await prisma.stockMovement.deleteMany({ where: variants });
  await prisma.sale.deleteMany({ where: { id: { in: sales.map((item) => item.saleId) } } });
  await prisma.product.deleteMany({ where: { id: { in: createdProducts } } });
  await prisma.client.deleteMany({ where: { id: { in: createdClients } } });
  await resetTicketCounters(); // sin huecos en la numeración por culpa de las pruebas
  await prisma.$disconnect();
  server.close();
});

describe("cierre de caja de un día", () => {
  test("efectivo esperado = fondo + cobrado en efectivo + entradas − salidas", async () => {
    const paymentId = await paymentOnTestDay(); // +30
    await entryOnTestDay("IN", 10); // +10
    await entryOnTestDay("OUT", 5); // −5

    const res = await close(DAY); // fondo 50, contado 84, deja 50
    assert.equal(res.status, 201);
    assert.equal(Number(res.data.expectedCash), 85); // 50 + 30 + 10 − 5
    assert.equal(Number(res.data.countedCash), 84); // falta 1 €
    assert.equal(Number(res.data.cashIn), 10);
    assert.equal(Number(res.data.cashOut), 5);

    // El día siguiente empieza con lo que se dejó en caja
    const next = await call("GET", `/cash/day?date=${NEXT_DAY}`);
    assert.equal(next.data.cash.openingCash, 50);

    // Con el día cerrado, su cobro no se puede deshacer ni borrar
    const unpay = await call("PATCH", `/payments/${paymentId}/unpay`);
    assert.equal(unpay.status, 409);
    assert.match(unpay.data.error, /15\/01\/2020 está cerrada/);
    assert.equal((await call("DELETE", `/payments/${paymentId}`)).status, 409);

    // Al reabrir, ya se puede
    assert.equal((await call("DELETE", `/cash/closings/${DAY}`)).status, 204);
    assert.equal((await call("PATCH", `/payments/${paymentId}/unpay`)).status, 200);
  });

  test("no se puede cerrar dos veces el mismo día", async () => {
    assert.equal((await close(DAY)).status, 201);
    const again = await close(DAY);
    assert.equal(again.status, 409);
    assert.match(again.data.error, /ya está cerrada/);
    await call("DELETE", `/cash/closings/${DAY}`);
  });

  test("no se puede cerrar un día futuro ni dejar más de lo contado", async () => {
    assert.equal((await close("2999-01-01")).status, 400);
    const tooMuch = await close(DAY, { countedCash: 40, leftCash: 50 });
    assert.equal(tooMuch.status, 400);
    assert.equal(await prisma.cashClosing.count({ where: { date: dayToDate(DAY) } }), 0);
  });

  test("reabrir un día que no está cerrado da 404", async () => {
    assert.equal((await call("DELETE", `/cash/closings/${DAY}`)).status, 404);
  });
});

describe("con la caja de hoy cerrada", () => {
  test("no se vende, ni se devuelve, ni se cobra, ni se mete efectivo; al reabrir, sí", async () => {
    const today = gymDayKey();
    // Preparación con la caja abierta: un producto y una venta
    const product = (await call("POST", "/products", { name: "Producto de prueba", variants: [{ price: 5, stock: 5 }] })).data;
    createdProducts.push(product.id);
    const variantId = product.variants[0].id;
    const sale = (await call("POST", "/sales", { items: [{ variantId, quantity: 1 }], method: "CASH" })).data;
    const client = (await call("POST", "/clients", { firstName: "Prueba", lastName: "Caja" })).data;
    createdClients.push(client.id);

    assert.equal((await close(today, { countedCash: 0, leftCash: 0, openingCash: 0 })).status, 201);
    try {
      const sell = await call("POST", "/sales", { items: [{ variantId, quantity: 1 }], method: "CASH" });
      assert.equal(sell.status, 409);
      assert.match(sell.data.error, /caja de hoy ya está cerrada/);
      assert.equal(sell.data.code, "DAY_CLOSED"); // la pantalla lo usa para no hablar de stock
      assert.equal((await call("PATCH", `/sales/${sale.id}/void`, { reason: "Prueba" })).status, 409);
      const pay = await call("POST", "/payments", { clientId: client.id, amount: 10, method: "CASH", status: "PAID" });
      assert.equal(pay.status, 409);
      assert.equal((await call("POST", "/cash/entries", { type: "IN", amount: 20, reason: "Cambio" })).status, 409);
      // Un pago pendiente sí se puede registrar: no mueve dinero hoy
      const pending = await call("POST", "/payments", { clientId: client.id, amount: 10, method: "CASH", status: "PENDING" });
      assert.equal(pending.status, 201);
      assert.equal((await call("PATCH", `/payments/${pending.data.id}/pay`)).status, 409);
      // El stock no ha cambiado
      assert.equal((await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })).stock, 4);
    } finally {
      await call("DELETE", `/cash/closings/${today}`);
    }

    assert.equal((await call("POST", "/sales", { items: [{ variantId, quantity: 1 }], method: "CASH" })).status, 201);
  });
});

describe("entradas y salidas de efectivo", () => {
  test("cuentan en el efectivo esperado pero no en los ingresos", async () => {
    const today = gymDayKey();
    const before = (await call("GET", `/cash/day?date=${today}`)).data;
    const entry = await call("POST", "/cash/entries", { type: "OUT", amount: 12.5, reason: "Pago al repartidor" });
    assert.equal(entry.status, 201);
    createdEntries.push(entry.data.id);

    const after = (await call("GET", `/cash/day?date=${today}`)).data;
    assert.equal(after.totals.total, before.totals.total); // los ingresos no cambian
    assert.equal(Math.round((before.cash.expectedCash - after.cash.expectedCash) * 100) / 100, 12.5);

    assert.equal((await call("DELETE", `/cash/entries/${entry.data.id}`)).status, 204);
  });

  test("sin motivo no se acepta", async () => {
    assert.equal((await call("POST", "/cash/entries", { type: "IN", amount: 5, reason: "" })).status, 400);
  });
});
