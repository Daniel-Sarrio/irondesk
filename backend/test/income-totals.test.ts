// Pruebas de las sumas de ingresos por método de pago, por origen y por mes
// (no usa la base de datos).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { dayRange, monthsRange, sumByMonthAndSource, sumIncome } from "../src/utils/income";
import type { IncomeEntry } from "../src/utils/income";

// Un ingreso de prueba: entry("FEES", "CASH", "30.00", "2026-11-05T10:00:00Z")
function entry(source: IncomeEntry["source"], method: IncomeEntry["method"], amount: string, iso: string): IncomeEntry {
  const kind = source === "FEES" ? "FEE" : Number(amount) < 0 ? "RETURN" : "SALE";
  return { source, kind, method, amount: new Prisma.Decimal(amount), date: new Date(iso), id: 1, description: "", client: null };
}

describe("suma por método de pago y por origen", () => {
  test("separa cuotas y productos dentro de cada método", () => {
    const totals = sumIncome([
      entry("FEES", "CASH", "30.00", "2026-11-05T10:00:00Z"),
      entry("PRODUCTS", "CASH", "14.90", "2026-11-05T11:00:00Z"),
      entry("PRODUCTS", "CARD", "29.90", "2026-11-05T12:00:00Z"),
    ]);
    assert.deepEqual(totals.byMethod.CASH, { fees: 30, products: 14.9, total: 44.9 });
    assert.deepEqual(totals.byMethod.CARD, { fees: 0, products: 29.9, total: 29.9 });
    assert.deepEqual(totals.byMethod.TRANSFER, { fees: 0, products: 0, total: 0 });
    assert.equal(totals.fees, 30);
    assert.equal(totals.products, 44.8);
    assert.equal(totals.total, 74.8);
  });

  test("con Decimal no aparecen decimales raros: 0,10 + 0,20 son 0,30", () => {
    const totals = sumIncome([
      entry("PRODUCTS", "CASH", "0.10", "2026-11-05T10:00:00Z"),
      entry("PRODUCTS", "CASH", "0.20", "2026-11-05T10:00:00Z"),
    ]);
    assert.equal(totals.total, 0.3);
  });

  test("sin ingresos, todo a 0", () => {
    const totals = sumIncome([]);
    assert.equal(totals.total, 0);
    assert.deepEqual(totals.byMethod.CASH, { fees: 0, products: 0, total: 0 });
  });
});

describe("suma por mes separando cuotas y productos", () => {
  const months = ["2026-10", "2026-11"];

  test("total = cuotas + productos, y count cuenta cobros y ventas", () => {
    const rows = sumByMonthAndSource(
      [
        entry("FEES", "CASH", "30.00", "2026-10-10T10:00:00Z"),
        entry("FEES", "CARD", "80.00", "2026-11-02T10:00:00Z"),
        entry("PRODUCTS", "CASH", "14.90", "2026-11-03T10:00:00Z"),
      ],
      months,
    );
    assert.deepEqual(rows, [
      { month: "2026-10", total: 30, count: 1, fees: 30, products: 0 },
      { month: "2026-11", total: 94.9, count: 2, fees: 80, products: 14.9 },
    ]);
  });

  test("una venta a las 00:30 del día 1 en Madrid es del mes nuevo", () => {
    // 31 de octubre a las 23:30 UTC = 1 de noviembre a las 00:30 en Madrid (invierno)
    const rows = sumByMonthAndSource([entry("PRODUCTS", "CASH", "6.00", "2026-10-31T23:30:00Z")], months);
    assert.equal(rows[0].products, 0);
    assert.equal(rows[1].products, 6);
  });
});

describe("rangos en hora de Madrid", () => {
  test("un día va de sus 00:00 a las 00:00 del siguiente (invierno, UTC+1)", () => {
    const { from, to } = dayRange("2026-11-12");
    assert.equal(from.toISOString(), "2026-11-11T23:00:00.000Z");
    assert.equal(to.toISOString(), "2026-11-12T23:00:00.000Z");
  });

  test("el día del cambio de hora dura 23 horas", () => {
    const { from, to } = dayRange("2026-03-29");
    assert.equal(from.toISOString(), "2026-03-28T23:00:00.000Z");
    assert.equal(to.toISOString(), "2026-03-29T22:00:00.000Z");
  });

  test("varios meses: del día 1 del primero al día 1 del siguiente al último", () => {
    const { from, to } = monthsRange("2026-09", "2026-11");
    assert.equal(from.toISOString(), "2026-08-31T22:00:00.000Z"); // verano, UTC+2
    assert.equal(to.toISOString(), "2026-11-30T23:00:00.000Z"); // invierno, UTC+1
  });
});
