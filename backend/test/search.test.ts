// Pruebas de la búsqueda de clientes sin tildes ni símbolos (no usa la base de datos).

import { test } from "node:test";
import assert from "node:assert/strict";
import { clientMatches, normalizeForSearch, searchWords } from "../src/utils/search";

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

test("separa la búsqueda en palabras ya preparadas", () => {
  assert.deepEqual(searchWords("  Lucía   García "), ["lucia", "garcia"]);
  assert.deepEqual(searchWords(undefined), []);
});

const lucia = {
  firstName: "Lucía",
  lastName: "García Peña",
  email: null,
  phone: "600 00 00 01",
  dni: null,
  memberNumber: 17,
};

test("un cliente coincide si están todas las palabras, en cualquier campo", () => {
  assert.equal(clientMatches(lucia, searchWords("lucia pena")), true);
  assert.equal(clientMatches(lucia, searchWords("600000001")), true);
  assert.equal(clientMatches(lucia, searchWords("lucia lopez")), false);
});

test("el nº de socio tiene que ser exacto", () => {
  assert.equal(clientMatches(lucia, searchWords("17")), true);
  assert.equal(clientMatches(lucia, searchWords("7")), false); // no basta con que esté dentro del 17
});
