// Pruebas de las cuentas de la paginación.

import { test } from "node:test";
import assert from "node:assert/strict";
import { pageInfo } from "../src/lib/pagination";

test("primera, intermedia y última página", () => {
  assert.deepEqual(pageInfo(1, 25, 60), { pages: 3, first: 1, last: 25 });
  assert.deepEqual(pageInfo(2, 25, 60), { pages: 3, first: 26, last: 50 });
  assert.deepEqual(pageInfo(3, 25, 60), { pages: 3, first: 51, last: 60 });
});

test("si los resultados caben justos, no sobra ninguna página", () => {
  assert.equal(pageInfo(1, 25, 50).pages, 2);
});

test("sin resultados hay una página vacía", () => {
  assert.deepEqual(pageInfo(1, 25, 0), { pages: 1, first: 0, last: 0 });
});
