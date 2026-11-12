// Pruebas de los formatos de meses y dinero que usa el gráfico de Pagos.
// Los espacios de Intl no son normales ( ,  ), por eso se comparan sin ellos.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  formatMoneyRounded,
  formatMonthLong,
  formatMonthShort,
  formatPercentChange,
  monthYear,
} from "../src/lib/format";

const plain = (text: string) => text.replace(/\s/g, " ");

describe("meses", () => {
  test("abreviados y sin punto", () => {
    assert.equal(formatMonthShort("2026-11"), "nov");
    assert.equal(formatMonthShort("2027-01"), "ene");
  });

  test("completos con el año", () => {
    assert.equal(formatMonthLong("2026-11"), "noviembre de 2026");
  });

  test("el mes no cambia por la zona horaria (siempre se formatea en UTC)", () => {
    // El día 1 a las 00:00 UTC, en América aún sería el mes anterior
    assert.equal(formatMonthLong("2026-12"), "diciembre de 2026");
  });

  test("el año", () => {
    assert.equal(monthYear("2027-01"), "2027");
  });
});

describe("dinero y porcentajes", () => {
  test("euros sin céntimos para el eje", () => {
    assert.equal(plain(formatMoneyRounded(1610.4)), "1610 €");
  });

  test("porcentaje con su signo", () => {
    assert.equal(plain(formatPercentChange(0.12)), "+12 %");
    assert.equal(plain(formatPercentChange(-0.08)), "-8 %");
    assert.equal(plain(formatPercentChange(0)), "0 %");
  });
});
