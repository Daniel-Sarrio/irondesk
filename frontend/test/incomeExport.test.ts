// Pruebas de la exportación a Excel del gráfico de Pagos: se genera un .xlsx
// de verdad y se vuelve a leer para comprobar lo que hay en cada celda.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import writeXlsxFile from "write-excel-file/node";
import { readSheet } from "read-excel-file/node";
import { buildIncomeSheet, incomeColumns, incomeFileName } from "../src/lib/incomeExport";
import type { MonthlyIncome } from "../src/lib/types";

// Cuatro meses: septiembre (mejor), octubre (peor), noviembre y diciembre (en curso)
const rows: MonthlyIncome[] = [
  { month: "2026-09", fees: 660, products: 134.3, total: 794.3, count: 12 },
  { month: "2026-10", fees: 300, products: 0.1, total: 300.1, count: 5 },
  { month: "2026-11", fees: 400.2, products: 0.2, total: 400.4, count: 7 },
  { month: "2026-12", fees: 30, products: 14.9, total: 44.9, count: 2 },
];

const exportedAt = new Date("2026-12-03T10:15:00Z");

// Genera el archivo y lo lee como una tabla de celdas
async function writeAndRead(data: MonthlyIncome[]) {
  const buffer = await writeXlsxFile(buildIncomeSheet(data, exportedAt), { columns: incomeColumns }).toBuffer();
  return readSheet(buffer);
}

// Fila de la hoja que empieza por ese texto
const rowStarting = (sheet: unknown[][], text: string) => sheet.find((row) => row[0] === text);

describe("exportar el gráfico de Pagos a Excel", () => {
  test("el nombre del archivo lleva el rango de meses", () => {
    assert.equal(incomeFileName(rows), "ingresos-por-mes-2026-09-a-2026-12.xlsx");
  });

  test("cabecera con el título y el rango", async () => {
    const sheet = await writeAndRead(rows);
    assert.equal(sheet[0][0], "Ingresos por mes");
    // La hora depende de la zona del ordenador; la fecha lleva el año con 4 cifras
    assert.match(String(sheet[1][0]), /^De septiembre de 2026 a diciembre de 2026\. Exportado el 03\/12\/2026, \d{2}:\d{2}\.$/);
  });

  test("una fila por mes, en orden, con números (no texto) y su nota", async () => {
    const sheet = await writeAndRead(rows);
    const header = sheet.findIndex((row) => row[0] === "Mes");
    assert.deepEqual(sheet[header], ["Mes", "Cuotas", "Productos", "Total", "Cobros y ventas", "Nota"]);
    assert.deepEqual(sheet.slice(header + 1, header + 5), [
      ["Septiembre de 2026", 660, 134.3, 794.3, 12, "Mejor mes"],
      ["Octubre de 2026", 300, 0.1, 300.1, 5, "Peor mes"],
      ["Noviembre de 2026", 400.2, 0.2, 400.4, 7, null],
      ["Diciembre de 2026", 30, 14.9, 44.9, 2, "En curso"],
    ]);
  });

  test("en cada mes, cuotas + productos = total", async () => {
    const sheet = await writeAndRead(rows);
    const months = sheet.filter((row) => /de 2026$/.test(String(row[0])));
    assert.equal(months.length, 4);
    for (const [, fees, products, total] of months) {
      assert.equal(Math.round((Number(fees) + Number(products)) * 100), Math.round(Number(total) * 100));
    }
  });

  test("la fila de totales suma todo el periodo sin decimales raros", async () => {
    const sheet = await writeAndRead(rows);
    // 660 + 300 + 400,2 + 30 = 1390,2 y 134,3 + 0,1 + 0,2 + 14,9 = 149,5
    assert.deepEqual(rowStarting(sheet, "Total del periodo")?.slice(0, 5), ["Total del periodo", 1390.2, 149.5, 1539.7, 26]);
  });

  test("el resumen es el mismo que el del gráfico (sin contar el mes en curso)", async () => {
    const sheet = await writeAndRead(rows);
    assert.deepEqual(rowStarting(sheet, "Mejor mes")?.slice(0, 3), ["Mejor mes", "Septiembre de 2026", 794.3]);
    assert.deepEqual(rowStarting(sheet, "Peor mes")?.slice(0, 3), ["Peor mes", "Octubre de 2026", 300.1]);
    // (794,3 + 300,1 + 400,4) / 3 = 498,27 (redondeado a céntimos)
    assert.deepEqual(rowStarting(sheet, "Media mensual")?.slice(0, 3), ["Media mensual", "3 meses completos", 498.27]);
    assert.deepEqual(rowStarting(sheet, "Mes en curso")?.slice(0, 3), ["Mes en curso", "Diciembre de 2026", 44.9]);
  });

  test("sin meses completos con cobros, el resumen lo dice en vez de inventar un mejor mes", async () => {
    const sheet = await writeAndRead([
      { month: "2026-11", fees: 0, products: 0, total: 0, count: 0 },
      { month: "2026-12", fees: 30, products: 0, total: 30, count: 1 },
    ]);
    assert.ok(rowStarting(sheet, "Aún no hay ningún mes completo con cobros."));
    assert.equal(rowStarting(sheet, "Mejor mes"), undefined);
    assert.deepEqual(rowStarting(sheet, "Mes en curso")?.slice(0, 3), ["Mes en curso", "Diciembre de 2026", 30]);
  });
});
