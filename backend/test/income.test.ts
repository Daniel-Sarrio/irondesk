// Pruebas del agrupado de ingresos por mes (no usa la base de datos).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { lastMonthKeys, monthKey, sumByMonth } from "../src/utils/income";

const at = (iso: string) => new Date(iso);

describe("mes de un cobro en hora de Madrid", () => {
  test("las 00:30 del día 1 ya son del mes nuevo (horario de invierno, UTC+1)", () => {
    assert.equal(monthKey(at("2026-10-31T23:30:00Z")), "2026-11");
  });

  test("las 00:30 del día 1 ya son del mes nuevo (horario de verano, UTC+2)", () => {
    assert.equal(monthKey(at("2026-03-31T22:30:00Z")), "2026-04");
  });

  test("las 23:59 del último día siguen en su mes", () => {
    assert.equal(monthKey(at("2026-03-31T21:59:00Z")), "2026-03");
  });
});

describe("meses del rango", () => {
  test("del más antiguo al actual, pasando de año", () => {
    assert.deepEqual(lastMonthKeys(3, at("2026-01-15T12:00:00Z")), ["2025-11", "2025-12", "2026-01"]);
  });

  test("el mes actual es el de Madrid, no el de UTC", () => {
    // 31 de diciembre a las 23:30 UTC = 1 de enero a las 00:30 en Madrid
    assert.deepEqual(lastMonthKeys(1, at("2026-12-31T23:30:00Z")), ["2027-01"]);
  });
});

describe("suma por mes", () => {
  const months = ["2026-09", "2026-10", "2026-11"];

  test("salen todos los meses, también los de 0 €, en orden", () => {
    const result = sumByMonth([{ amount: 30, date: at("2026-11-05T10:00:00Z") }], months);
    assert.deepEqual(result, [
      { month: "2026-09", total: 0, count: 0 },
      { month: "2026-10", total: 0, count: 0 },
      { month: "2026-11", total: 30, count: 1 },
    ]);
  });

  test("se suma en céntimos: 0,10 + 0,20 son 0,30 exactos", () => {
    const result = sumByMonth(
      [
        { amount: new Prisma.Decimal("0.10"), date: at("2026-10-02T10:00:00Z") },
        { amount: new Prisma.Decimal("0.20"), date: at("2026-10-03T10:00:00Z") },
      ],
      months,
    );
    assert.equal(result[1].total, 0.3);
    assert.equal(result[1].count, 2);
  });

  test("los cobros fuera del rango no cuentan", () => {
    const result = sumByMonth(
      [
        { amount: 50, date: at("2026-08-31T21:59:00Z") }, // 23:59 del 31 de agosto en Madrid
        { amount: 50, date: at("2026-12-01T10:00:00Z") },
      ],
      months,
    );
    assert.ok(result.every((row) => row.total === 0 && row.count === 0));
  });
});
