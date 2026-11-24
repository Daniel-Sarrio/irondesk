"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { buildIncomeSheet, incomeColumns, incomeFileName } from "@/lib/incomeExport";
import type { MonthlyIncome } from "@/lib/types";
import { Button } from "./ui";
import { IconDownload } from "./icons";

// Descarga en un .xlsx lo mismo que muestra el gráfico "Cobrado por mes":
// los mismos meses, la tabla de cada mes y el resumen.
export function ExportIncomeButton({ months, onError }: { months: number; onError: (message: string | null) => void }) {
  const [exporting, setExporting] = useState(false);

  async function exportFile() {
    setExporting(true);
    onError(null);
    try {
      // Se piden los datos en el momento, por si ha cambiado algo desde que se abrió la página
      const rows = await api.get<MonthlyIncome[]>(`/payments/monthly?months=${months}`);
      // La librería se carga solo al exportar, para no hacer más pesada la página
      const { default: writeXlsxFile } = await import("write-excel-file/browser");
      await writeXlsxFile(buildIncomeSheet(rows), { columns: incomeColumns, sheet: "Ingresos por mes" }).toFile(
        incomeFileName(rows),
      );
    } catch (err) {
      onError(`No se ha podido exportar: ${err instanceof Error ? err.message : "error inesperado"}`);
    } finally {
      setExporting(false);
    }
  }

  return (
    <Button
      variant="secondary"
      icon={<IconDownload />}
      onClick={exportFile}
      disabled={exporting}
      title={`Descarga en Excel los ${months} meses del gráfico`}
    >
      {exporting ? "Exportando…" : "Exportar a Excel"}
    </Button>
  );
}
