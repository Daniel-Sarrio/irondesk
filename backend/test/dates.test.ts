// Pruebas del cálculo de fechas de los planes (no usa la base de datos).

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { addMonths, startOfDayInGym } from "../src/utils/dates";
import { periodEnd } from "../src/utils/memberships";

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const monthly = { duration: 1, durationUnit: "MONTHS" as const };

describe("meses de calendario", () => {
  test("se conserva el día del mes", () => {
    assert.deepEqual(addMonths(day("2026-11-05"), 1), day("2026-12-05"));
    assert.deepEqual(addMonths(day("2026-11-05"), 3), day("2027-02-05"));
  });

  test("al pasar de diciembre cambia el año", () => {
    assert.deepEqual(addMonths(day("2026-12-15"), 1), day("2027-01-15"));
    assert.deepEqual(addMonths(day("2026-03-01"), 12), day("2027-03-01"));
  });

  test("si el día no existe en el mes siguiente, se queda en el último", () => {
    assert.deepEqual(addMonths(day("2027-01-31"), 1), day("2027-02-28"));
    assert.deepEqual(addMonths(day("2028-01-31"), 1), day("2028-02-29")); // año bisiesto
    assert.deepEqual(addMonths(day("2026-08-31"), 1), day("2026-09-30"));
  });
});

describe("fin de un periodo", () => {
  test("un plan mensual del 5 de noviembre termina el 4 de diciembre", () => {
    assert.deepEqual(periodEnd(day("2026-11-05"), monthly), day("2026-12-04"));
  });

  test("un plan mensual que empieza el día 1 cubre el mes entero", () => {
    assert.deepEqual(periodEnd(day("2027-02-01"), monthly), day("2027-02-28"));
  });

  test("12 meses son un año exacto, sin el día de más de 365 días en bisiesto", () => {
    assert.deepEqual(periodEnd(day("2027-03-01"), { duration: 12, durationUnit: "MONTHS" }), day("2028-02-29"));
  });

  test("un plan de 30 días que empieza el día 1 termina el día 30", () => {
    assert.deepEqual(periodEnd(day("2026-11-01"), { duration: 30, durationUnit: "DAYS" }), day("2026-11-30"));
  });
});

describe("inicio de un día en la hora del gimnasio (Madrid)", () => {
  test("en invierno el día empieza a las 23:00 UTC del día anterior", () => {
    assert.deepEqual(startOfDayInGym(day("2026-11-01")), new Date("2026-10-31T23:00:00Z"));
  });

  test("en verano empieza a las 22:00 UTC del día anterior", () => {
    assert.deepEqual(startOfDayInGym(day("2026-07-15")), new Date("2026-07-14T22:00:00Z"));
  });

  test("los días del cambio de hora también empiezan a medianoche", () => {
    assert.deepEqual(startOfDayInGym(day("2026-03-29")), new Date("2026-03-28T23:00:00Z")); // se adelanta esa madrugada
    assert.deepEqual(startOfDayInGym(day("2026-10-25")), new Date("2026-10-24T22:00:00Z")); // se atrasa esa madrugada
  });
});
