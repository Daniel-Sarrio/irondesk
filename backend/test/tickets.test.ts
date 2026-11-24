// Pruebas del desglose de IVA de los tickets (no usa la base de datos).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { taxBreakdown } from "../src/utils/tickets";

const line = (amount: string, taxRate: number) => ({ amount: new Prisma.Decimal(amount), taxRate });

describe("desglose de IVA (precios con IVA incluido)", () => {
  test("12,10 € al 21 %: base 10,00 € y 2,10 € de IVA", () => {
    assert.deepEqual(taxBreakdown([line("12.10", 21)]), [{ rate: 21, base: 10, tax: 2.1, total: 12.1 }]);
  });

  test("agrupa por tipo y pone primero el 21 %", () => {
    const result = taxBreakdown([line("14.90", 10), line("6.00", 21), line("29.90", 10)]);
    assert.deepEqual(
      result.map((row) => [row.rate, row.total]),
      [
        [21, 6],
        [10, 44.8],
      ],
    );
  });

  test("base + IVA siempre da el total exacto, aunque haya que redondear", () => {
    // 24,70 / 1,10 = 22,4545… -> base 22,45 y cuota 2,25
    const [row] = taxBreakdown([line("24.70", 10)]);
    assert.equal(row.base, 22.45);
    assert.equal(row.tax, 2.25);
    assert.equal(Math.round((row.base + row.tax) * 100), 2470);
  });

  test("al 0 % la base es el total", () => {
    assert.deepEqual(taxBreakdown([line("5.00", 0)]), [{ rate: 0, base: 5, tax: 0, total: 5 }]);
  });
});
