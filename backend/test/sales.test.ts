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

// Un producto con dos versiones: A (12,35 €, 3 unidades) y B (7,10 €, 1 unidad)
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

describe("anular una venta", () => {
  test("devuelve el stock y los tres totales vuelven al valor anterior", async () => {
    const { a } = await setup();
    const before = await totals();
    const sale = await sell([{ variantId: a, quantity: 2 }]);

    const voided = await call("PATCH", `/sales/${sale.data.id}/void`);
    assert.equal(voided.status, 200);
    assert.equal(voided.data.status, "VOIDED");
    assert.equal(await stockOf(a), 3);
    assert.deepEqual(await totals(), before);

    const movement = await prisma.stockMovement.findFirstOrThrow({ where: { saleId: sale.data.id, reason: "VOID" } });
    assert.equal(movement.change, 2);
  });

  test("no se puede anular dos veces", async () => {
    const { a } = await setup();
    const sale = await sell([{ variantId: a, quantity: 1 }]);
    await call("PATCH", `/sales/${sale.data.id}/void`);
    const again = await call("PATCH", `/sales/${sale.data.id}/void`);
    assert.equal(again.status, 409);
    assert.equal(await stockOf(a), 3); // el stock no vuelve dos veces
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
