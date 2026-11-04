// Pruebas de la búsqueda de clientes sin tildes ni símbolos (no usa la base de datos).

import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeForSearch } from "../src/utils/search";

test("quita tildes y mayúsculas", () => {
  assert.equal(normalizeForSearch("Álvarez"), "alvarez");
  assert.equal(normalizeForSearch("ÓSCAR"), "oscar");
  assert.equal(normalizeForSearch("Agüero"), "aguero");
});

test("la ñ cuenta como n", () => {
  assert.equal(normalizeForSearch("Muñoz"), "munoz");
});

test("quita espacios, guiones, puntos y apóstrofos", () => {
  assert.equal(normalizeForSearch("García-Peña"), "garciapena");
  assert.equal(normalizeForSearch("600 00 00 01"), "600000001");
  assert.equal(normalizeForSearch("12.345.678-Z"), "12345678z");
  assert.equal(normalizeForSearch("O'Neill"), "oneill");
});

test("un texto solo de símbolos queda vacío", () => {
  assert.equal(normalizeForSearch("---"), "");
});
