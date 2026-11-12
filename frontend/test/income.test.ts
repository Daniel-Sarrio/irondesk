// Pruebas del resumen del gráfico de Pagos (sin navegador ni backend).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { incomeChange, summarizeIncome } from "../src/lib/income";
import type { MonthlyIncome } from "../src/lib/types";

// Meses seguidos a partir de enero de 2026: rows(0, 100, 50) -> ene 0 €, feb 100 €, mar 50 €
function rows(...totals: number[]): MonthlyIncome[] {
  return totals.map((total, index) => ({
    month: `2026-${String(index + 1).padStart(2, "0")}`,
    total,
    count: total > 0 ? 1 : 0,
    fees: total, // el resumen solo mira el total
    products: 0,
  }));
}

describe("resumen de lo cobrado por mes", () => {
  test("el mes en curso no cuenta, aunque sea el mejor", () => {
    const summary = summarizeIncome(rows(100, 200, 900));
    assert.equal(summary.current.month, "2026-03");
    assert.equal(summary.best?.month, "2026-02");
    assert.equal(summary.worst?.month, "2026-01");
    assert.equal(summary.average, 150);
  });

  test("los meses de antes del primer cobro no cuentan", () => {
    const summary = summarizeIncome(rows(0, 0, 300, 100, 50));
    assert.equal(summary.counted.length, 2); // marzo y abril; mayo está en curso
    assert.equal(summary.worst?.month, "2026-04");
    assert.equal(summary.average, 200);
  });

  test("un mes a 0 € después del primer cobro sí cuenta como peor mes", () => {
    const summary = summarizeIncome(rows(300, 0, 100, 50));
    assert.equal(summary.worst?.month, "2026-02");
    assert.equal(summary.average, 400 / 3);
  });

  test("compara los dos últimos meses completos", () => {
    const summary = summarizeIncome(rows(100, 200, 250, 10));
    assert.equal(summary.last?.month, "2026-03");
    assert.equal(summary.previous?.month, "2026-02");
  });

  test("si hay empate, gana el mes más antiguo", () => {
    const summary = summarizeIncome(rows(200, 100, 200, 100, 0));
    assert.equal(summary.best?.month, "2026-01");
    assert.equal(summary.worst?.month, "2026-02");
  });

  test("con un solo mes completo no hay peor mes ni mes anterior", () => {
    const summary = summarizeIncome(rows(100, 40));
    assert.equal(summary.best?.month, "2026-01");
    assert.equal(summary.worst, null);
    assert.equal(summary.previous, null);
  });

  test("si todos los meses suman lo mismo no se marca peor mes", () => {
    assert.equal(summarizeIncome(rows(100, 100, 100, 5)).worst, null);
  });

  test("sin cobros en los meses completos no hay resumen", () => {
    const summary = summarizeIncome(rows(0, 0, 80));
    assert.equal(summary.best, null);
    assert.equal(summary.last, null);
    assert.equal(summary.average, 0);
  });
});

describe("variación respecto al mes anterior", () => {
  const month = (total: number): MonthlyIncome => ({ month: "2026-01", total, count: 1, fees: total, products: 0 });

  test("subida y bajada en tanto por uno", () => {
    assert.equal(incomeChange(month(150), month(100)), 0.5);
    assert.equal(incomeChange(month(75), month(100)), -0.25);
  });

  test("si el mes anterior fue 0 € no hay porcentaje", () => {
    assert.equal(incomeChange(month(100), month(0)), null);
  });
});
