// Pruebas de las ventas: stock, totales, anulación y ventas a la vez.
// Se ejecutan con "npm test" contra la base de datos de desarrollo (necesita
// "docker compose up -d"). Cada prueba crea su propio producto y lo borra al
// terminar, junto con sus ventas, así que no toca tus datos.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import { app } from "../src/app";
import { config } from "../src/config";
import { prisma } from "../src/prisma";
import { resetTicketCounters } from "./ticket-counters";

let server: Server;
let baseUrl: string;
let cookie: string;
const createdProducts: number[] = [];

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: { Cookie: cookie, ...(body !== undefined && { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

// Un producto con dos variaciones: A (12,35 €, 3 unidades) y B (7,10 €, 1 unidad)
async function setup() {
  const { data } = await call("POST", "/products", {
    name: "Producto de prueba",
    variants: [
      { name: "A", price: 12.35, stock: 3 },
      { name: "B", price: 7.1, stock: 1 },
    ],
  });
  createdProducts.push(data.id);
  return { productId: data.id as number, a: data.variants[0].id as number, b: data.variants[1].id as number };
}

const stockOf = async (variantId: number) =>
  (await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })).stock;

const sell = (items: { variantId: number; quantity: number }[], method = "CASH") =>
  call("POST", "/sales", { items, method });

// Lo ingresado según las tres pantallas: caja de hoy, gráfico mensual y Hoy
async function totals() {
  const [cash, monthly, dashboard] = await Promise.all([
    call("GET", "/cash/day"),
    call("GET", "/payments/monthly?months=1"),
    call("GET", "/dashboard"),
  ]);
  return {
    cash: cash.data.totals.total as number,
    monthly: monthly.data[0].total as number,
    dashboard: dashboard.data.payments.incomeThisMonth as number,
  };
}

const round = (value: number) => Math.round(value * 100) / 100;

before(async () => {
  server = app.listen(0); // puerto libre cualquiera
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;

  // Sesión de prueba firmada igual que en el login
  const admin = await prisma.admin.findFirstOrThrow();
  cookie = `token=${jwt.sign({ adminId: admin.id }, config.JWT_SECRET, { expiresIn: "10m" })}`;
});

after(async () => {
  // Las ventas no se borran desde la app; aquí sí, porque son de prueba.
  // Al borrar la venta se borran sus líneas; después ya se puede borrar el producto.
  const variants = { variant: { productId: { in: createdProducts } } };
  const sales = await prisma.saleItem.findMany({ where: variants, select: { saleId: true } });
  await prisma.stockMovement.deleteMany({ where: variants });
  await prisma.sale.deleteMany({ where: { id: { in: sales.map((item) => item.saleId) } } });
  await prisma.product.deleteMany({ where: { id: { in: createdProducts } } });
  await resetTicketCounters(); // sin huecos en la numeración por culpa de las pruebas
  await prisma.$disconnect();
  server.close();
});

describe("vender", () => {
  test("baja el stock, guarda el movimiento y suma lo mismo en caja, gráfico y Hoy", async () => {
    const { a } = await setup();
    const before = await totals();

    const sale = await sell([{ variantId: a, quantity: 2 }], "CARD");
    assert.equal(sale.status, 201);
    assert.equal(Number(sale.data.total), 24.7);
    assert.equal(await stockOf(a), 1);

    const movement = await prisma.stockMovement.findFirstOrThrow({ where: { saleId: sale.data.id } });
    assert.equal(movement.reason, "SALE");
    assert.equal(movement.change, -2);

    const after = await totals();
    assert.equal(round(after.cash - before.cash), 24.7);
    assert.equal(round(after.monthly - before.monthly), 24.7);
    assert.equal(round(after.dashboard - before.dashboard), 24.7);
  });

  test("el precio sale de la base de datos y las líneas repetidas se juntan", async () => {
    const { a } = await setup();
    const sale = await call("POST", "/sales", {
      items: [
        { variantId: a, quantity: 1, unitPrice: 0.01 }, // un precio enviado se ignora
        { variantId: a, quantity: 1 },
      ],
      method: "CASH",
    });
    assert.equal(sale.status, 201);
    assert.equal(sale.data.items.length, 1);
    assert.equal(sale.data.items[0].quantity, 2);
    assert.equal(Number(sale.data.total), 24.7);
  });

  test("guarda una copia del nombre: renombrar el producto no cambia la venta", async () => {
    const { productId, a } = await setup();
    const sale = await sell([{ variantId: a, quantity: 1 }]);
    await call("PUT", `/products/${productId}`, { name: "Nombre nuevo" });

    const item = await prisma.saleItem.findFirstOrThrow({ where: { saleId: sale.data.id } });
    assert.equal(item.productName, "Producto de prueba");
    assert.equal(item.variantName, "A");
  });

  test("más cantidad que stock: 409 y el stock no cambia", async () => {
    const { a } = await setup();
    const res = await sell([{ variantId: a, quantity: 5 }]);
    assert.equal(res.status, 409);
    assert.match(res.data.error, /Solo quedan 3/);
    assert.equal(await stockOf(a), 3);
  });

  test("si una línea falla no se guarda nada (tampoco las demás líneas)", async () => {
    const { a, b } = await setup();
    const res = await sell([
      { variantId: a, quantity: 1 },
      { variantId: b, quantity: 2 },
    ]);
    assert.equal(res.status, 409);
    assert.equal(await stockOf(a), 3);
    assert.equal(await prisma.saleItem.count({ where: { variantId: a } }), 0);
  });

  test("dos ventas a la vez de la última unidad: solo una se confirma", async () => {
    const { b } = await setup();
    const results = await Promise.all([sell([{ variantId: b, quantity: 1 }]), sell([{ variantId: b, quantity: 1 }])]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    assert.equal(await stockOf(b), 0);
  });

  test("no se vende un producto desactivado", async () => {
    const { productId, a } = await setup();
    await call("PUT", `/products/${productId}`, { name: "Producto de prueba", active: false });
    const res = await sell([{ variantId: a, quantity: 1 }]);
    assert.equal(res.status, 409);
    assert.equal(await stockOf(a), 3);
  });

  test("cantidades no enteras o menores que 1 no se aceptan", async () => {
    const { a } = await setup();
    assert.equal((await sell([{ variantId: a, quantity: 0 }])).status, 400);
    assert.equal((await sell([{ variantId: a, quantity: 1.5 }])).status, 400);
  });
});

const voidSale = (saleId: number, reason = "Error al cobrar") => call("PATCH", `/sales/${saleId}/void`, { reason });

describe("anular una venta (devolver todo)", () => {
  test("el mismo día: devuelve el stock y los tres totales vuelven al valor anterior", async () => {
    const { a } = await setup();
    const before = await totals();
    const sale = await sell([{ variantId: a, quantity: 2 }]);

    const voided = await voidSale(sale.data.id);
    assert.equal(voided.status, 200);
    assert.equal(voided.data.status, "VOIDED");
    assert.equal(await stockOf(a), 3);
    assert.deepEqual(await totals(), before);

    const movement = await prisma.stockMovement.findFirstOrThrow({ where: { saleId: sale.data.id, reason: "RETURN" } });
    assert.equal(movement.change, 2);
    assert.equal(movement.note, "Error al cobrar");
  });

  test("guarda quién y por qué", async () => {
    const { a } = await setup();
    const sale = await sell([{ variantId: a, quantity: 1 }]);
    const voided = await voidSale(sale.data.id, "El cliente se ha arrepentido");
    assert.equal(voided.data.returns.length, 1);
    assert.equal(voided.data.returns[0].reason, "El cliente se ha arrepentido");
    assert.ok(voided.data.returns[0].admin?.name);
  });

  test("sin motivo no se puede anular", async () => {
    const { a } = await setup();
    const sale = await sell([{ variantId: a, quantity: 1 }]);
    assert.equal((await call("PATCH", `/sales/${sale.data.id}/void`, {})).status, 400);
    assert.equal(await stockOf(a), 2);
  });

  test("no se puede anular dos veces", async () => {
    const { a } = await setup();
    const sale = await sell([{ variantId: a, quantity: 1 }]);
    await voidSale(sale.data.id);
    const again = await voidSale(sale.data.id);
    assert.equal(again.status, 409);
    assert.equal(await stockOf(a), 3); // el stock no vuelve dos veces
  });
});

describe("devoluciones parciales", () => {
  test("devolver 1 de 2: vuelve 1 al stock y la caja de hoy baja solo ese importe", async () => {
    const { a } = await setup();
    const sale = await sell([{ variantId: a, quantity: 2 }]);
    const before = await totals();

    const res = await call("POST", `/sales/${sale.data.id}/returns`, {
      items: [{ saleItemId: sale.data.items[0].id, quantity: 1 }],
      reason: "Bote abierto",
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.status, "ACTIVE"); // aún queda 1 sin devolver
    assert.equal(Number(res.data.returns[0].amount), 12.35);
    assert.equal(await stockOf(a), 2);

    const after = await totals();
    assert.equal(round(before.cash - after.cash), 12.35);
    assert.equal(round(before.monthly - after.monthly), 12.35);
    assert.equal(round(before.dashboard - after.dashboard), 12.35);
  });

  test("al devolver lo último, la venta queda anulada", async () => {
    const { a } = await setup();
    const sale = await sell([{ variantId: a, quantity: 2 }]);
    const line = sale.data.items[0].id;
    await call("POST", `/sales/${sale.data.id}/returns`, { items: [{ saleItemId: line, quantity: 1 }], reason: "Primera" });
    const second = await call("POST", `/sales/${sale.data.id}/returns`, { items: [{ saleItemId: line, quantity: 1 }], reason: "Segunda" });
    assert.equal(second.data.status, "VOIDED");
    assert.equal(second.data.returns.length, 2);
  });

  test("no se puede devolver más de lo que queda", async () => {
    const { a } = await setup();
    const sale = await sell([{ variantId: a, quantity: 2 }]);
    const line = sale.data.items[0].id;
    await call("POST", `/sales/${sale.data.id}/returns`, { items: [{ saleItemId: line, quantity: 1 }], reason: "Primera" });
    const res = await call("POST", `/sales/${sale.data.id}/returns`, { items: [{ saleItemId: line, quantity: 2 }], reason: "Demasiado" });
    assert.equal(res.status, 409);
    assert.match(res.data.error, /solo se pueden devolver 1/);
    assert.equal(await stockOf(a), 2);
  });

  test("dos devoluciones a la vez de la última unidad: solo una se hace", async () => {
    const { a } = await setup();
    const sale = await sell([{ variantId: a, quantity: 1 }]);
    const line = sale.data.items[0].id;
    const results = await Promise.all([
      call("POST", `/sales/${sale.data.id}/returns`, { items: [{ saleItemId: line, quantity: 1 }], reason: "A la vez 1" }),
      call("POST", `/sales/${sale.data.id}/returns`, { items: [{ saleItemId: line, quantity: 1 }], reason: "A la vez 2" }),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    assert.equal(await stockOf(a), 3);
  });

  test("una línea de otra venta se rechaza", async () => {
    const { a, b } = await setup();
    const first = await sell([{ variantId: a, quantity: 1 }]);
    const second = await sell([{ variantId: b, quantity: 1 }]);
    const res = await call("POST", `/sales/${first.data.id}/returns`, {
      items: [{ saleItemId: second.data.items[0].id, quantity: 1 }],
      reason: "Equivocado",
    });
    assert.equal(res.status, 400);
  });

  test("devolver una venta de otro mes resta hoy y no cambia aquel mes", async () => {
    const { a } = await setup();
    // Una venta hecha hace dos meses (se crea directamente en la base de datos)
    const sale = await sell([{ variantId: a, quantity: 1 }]);
    const past = new Date(Date.now() - 60 * 86_400_000);
    await prisma.sale.update({ where: { id: sale.data.id }, data: { createdAt: past } });

    const monthsBefore = (await call("GET", "/payments/monthly?months=4")).data;
    const cashBefore = await totals();
    await voidSale(sale.data.id);
    const monthsAfter = (await call("GET", "/payments/monthly?months=4")).data;
    const cashAfter = await totals();

    // El mes de la venta no cambia; el de hoy baja lo devuelto
    const pastKey = monthsBefore.findIndex((m: { total: number }, i: number) => m.total !== monthsAfter[i].total);
    assert.equal(pastKey, monthsBefore.length - 1, "solo cambia el mes en curso");
    assert.equal(round(cashBefore.cash - cashAfter.cash), 12.35);
  });
});

describe("tickets", () => {
  test("cada venta tiene su número, correlativo y sin repetir aunque lleguen a la vez", async () => {
    const { a } = await setup();
    const results = await Promise.all([sell([{ variantId: a, quantity: 1 }]), sell([{ variantId: a, quantity: 1 }])]);
    const numbers = results.map((r) => r.data.ticketNumber as string).sort();
    assert.match(numbers[0], /^T\d{4}-\d{6}$/);
    assert.equal(Number(numbers[1].slice(-6)) - Number(numbers[0].slice(-6)), 1);
  });

  test("el ticket desglosa el IVA del producto (copiado al vender)", async () => {
    const { data } = await call("POST", "/products", {
      name: "Producto de prueba",
      taxRate: 10,
      variants: [{ price: 12.35, stock: 5 }],
    });
    createdProducts.push(data.id);
    const sale = await sell([{ variantId: data.variants[0].id, quantity: 2 }]);

    // Cambiar luego el IVA del producto no cambia el ticket de una venta hecha
    await call("PUT", `/products/${data.id}`, { name: "Producto de prueba", taxRate: 21 });

    const ticket = (await call("GET", `/sales/${sale.data.id}/ticket`)).data;
    assert.equal(ticket.number, sale.data.ticketNumber);
    assert.equal(ticket.total, 24.7);
    assert.deepEqual(ticket.taxes, [{ rate: 10, base: 22.45, tax: 2.25, total: 24.7 }]);
    assert.deepEqual(ticket.items[0], { name: "Producto de prueba", quantity: 2, unitPrice: 12.35, taxRate: 10, total: 24.7 });
  });

  test("una devolución tiene su ticket rectificativo, que dice a qué ticket corrige", async () => {
    const { a } = await setup();
    const sale = await sell([{ variantId: a, quantity: 2 }]);
    const returned = await call("POST", `/sales/${sale.data.id}/returns`, {
      items: [{ saleItemId: sale.data.items[0].id, quantity: 1 }],
      reason: "Bote abierto",
    });
    const returnId = returned.data.returns[0].id;
    assert.match(returned.data.returns[0].ticketNumber, /^R\d{4}-\d{6}$/);

    const ticket = (await call("GET", `/sales/returns/${returnId}/ticket`)).data;
    assert.equal(ticket.kind, "RETURN");
    assert.equal(ticket.rectifies.number, sale.data.ticketNumber);
    assert.equal(ticket.reason, "Bote abierto");
    assert.equal(ticket.total, 12.35);
  });

  test("un IVA que no existe se rechaza", async () => {
    const res = await call("POST", "/products", { name: "Producto de prueba", taxRate: 15, variants: [{ price: 1 }] });
    assert.equal(res.status, 400);
  });
});

describe("datos del gimnasio", () => {
  test("el NIF se guarda en mayúsculas y sin espacios; uno mal escrito se rechaza", async () => {
    const before = (await call("GET", "/settings")).data;
    try {
      const bad = await call("PUT", "/settings", { name: before.name, taxId: "123" });
      assert.equal(bad.status, 400);
      const good = await call("PUT", "/settings", { ...before, taxId: "b-1234 5678" });
      assert.equal(good.status, 200);
      assert.equal(good.data.taxId, "B12345678");
    } finally {
      // Deja los datos como estaban
      const { id: _id, currency: _currency, ...original } = before;
      await call("PUT", "/settings", original);
    }
  });
});

describe("borrar productos", () => {
  test("un producto con ventas no se borra: hay que desactivarlo", async () => {
    const { productId, a } = await setup();
    await sell([{ variantId: a, quantity: 1 }]);
    const res = await call("DELETE", `/products/${productId}`);
    assert.equal(res.status, 409);
    assert.match(res.data.error, /Desactívalo/);
  });
});
