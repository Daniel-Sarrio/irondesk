"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { formatDateTime, formatMoney, methodLabel } from "@/lib/format";
import { itemName } from "@/lib/products";
import type { Sale } from "@/lib/types";
import { SaleModal } from "@/components/SaleModal";
import {
  Button,
  card,
  EmptyState,
  ErrorNote,
  Field,
  Input,
  Loading,
  Modal,
  PageHeader,
  Status,
  SuccessNote,
  TableWrap,
  td,
  th,
  tr,
} from "@/components/ui";
import { IconBag, IconPlus, IconUndo } from "@/components/icons";

const LIMIT = 100;

export default function VentasPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selling, setSelling] = useState(false);
  const [voiding, setVoiding] = useState<Sale | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const query = new URLSearchParams({ limit: String(LIMIT) });
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  const { data: sales, error, reload } = useApi<Sale[]>(`/sales?${query}`);
  const hasFilters = Boolean(from || to);

  async function voidSale(sale: Sale) {
    setActionError(null);
    try {
      await api.patch(`/sales/${sale.id}/void`);
      setNotice(`Venta nº ${sale.id} anulada: el stock ha vuelto y ya no cuenta en la caja ni en los ingresos.`);
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
    }
    setVoiding(null);
  }

  return (
    <>
      <PageHeader
        title="Ventas"
        subtitle="Lo vendido en recepción."
        icon={<IconBag />}
        actions={
          <Button onClick={() => setSelling(true)} icon={<IconPlus />}>
            Nueva venta
          </Button>
        }
      />

      <section aria-label="Filtros" className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-44">
          <Field label="Desde">
            <Input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
          </Field>
        </div>
        <div className="w-full sm:w-44">
          <Field label="Hasta">
            <Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        {hasFilters && (
          <Button
            variant="link"
            className="h-10"
            onClick={() => {
              setFrom("");
              setTo("");
            }}
          >
            Quitar filtros
          </Button>
        )}
      </section>

      <div className="mb-4 space-y-3 empty:hidden">
        {notice && <SuccessNote message={notice} onClose={() => setNotice(null)} />}
        {actionError && <ErrorNote message={actionError} />}
      </div>

      {error ? (
        <ErrorNote message={error} />
      ) : !sales ? (
        <Loading />
      ) : sales.length === 0 ? (
        <EmptyState
          title={hasFilters ? "No hay ventas en esas fechas" : "Aún no hay ventas"}
          icon={<IconBag />}
          action={
            <Button onClick={() => setSelling(true)} icon={<IconPlus />}>
              Registrar una venta
            </Button>
          }
        >
          Las ventas se registran desde aquí o con el botón «Vender» de cada producto.
        </EmptyState>
      ) : (
        <>
          {sales.length === LIMIT && (
            <p className="mb-3 text-tinta-suave">Se muestran las {LIMIT} más recientes. Usa las fechas para ver otras.</p>
          )}
          {/* En el móvil, una tarjeta por venta; desde tablet, la tabla */}
          <ul className="space-y-3 md:hidden">
            {sales.map((sale) => (
              <SaleCard key={sale.id} sale={sale} onVoid={() => setVoiding(sale)} />
            ))}
          </ul>
          <div className="hidden md:block">
            <TableWrap>
              <thead>
                <tr>
                  <th className={th}>Fecha y hora</th>
                  <th className={th}>Artículos</th>
                  <th className={th}>Cliente</th>
                  <th className={th}>Método</th>
                  <th className={`${th} text-right`}>Total</th>
                  <th className={th}>Estado</th>
                  <th className={th}>
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {sales.map((sale) => {
                  const voided = sale.status === "VOIDED";
                  // Tachada, pero con el texto "Anulada": no se fía solo del estilo
                  const struck = voided ? "line-through decoration-tinta-suave text-tinta-suave" : "";
                  return (
                    <tr key={sale.id} className={tr}>
                      <td className={`${td} whitespace-nowrap ${struck}`}>{formatDateTime(sale.createdAt)}</td>
                      <td className={`${td} ${struck}`}>
                        <ul>
                          {sale.items.map((item) => (
                            <li key={item.id}>
                              {item.quantity} × {itemName(item.productName, item.variantName)}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className={`${td} ${struck}`}>
                        {!sale.client ? (
                          <span className="text-tinta-suave">Sin cliente</span>
                        ) : sale.client.anonymizedAt ? (
                          <span className="italic text-tinta-suave">Cliente eliminado (RGPD)</span>
                        ) : (
                          <Link href={`/clientes/${sale.client.id}`} className="font-medium hover:text-hierro hover:underline">
                            {sale.client.lastName}, {sale.client.firstName}
                          </Link>
                        )}
                      </td>
                      <td className={`${td} ${struck}`}>{methodLabel[sale.method]}</td>
                      <td className={`${td} text-right font-medium ${struck}`}>{formatMoney(sale.total)}</td>
                      <td className={td}>
                        {voided ? <Status tone="neutral">Anulada</Status> : <Status tone="ok">Cobrada</Status>}
                      </td>
                      <td className={`${td} text-right`}>
                        {!voided && (
                          <Button variant="secondary" icon={<IconUndo />} onClick={() => setVoiding(sale)}>
                            Anular venta
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </TableWrap>
          </div>
        </>
      )}

      {selling && (
        <SaleModal
          onClose={() => setSelling(false)}
          onSold={(message) => {
            setSelling(false);
            setActionError(null);
            setNotice(message);
            reload();
          }}
        />
      )}

      {voiding && (
        <Modal title="Anular venta" onClose={() => setVoiding(null)}>
          <p>
            Vas a anular la venta nº {voiding.id} de <strong>{formatMoney(voiding.total)}</strong> (
            {voiding.items.map((item) => `${item.quantity} × ${itemName(item.productName, item.variantName)}`).join(", ")}).
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-tinta-suave">
            <li>Las unidades vuelven al stock.</li>
            <li>El importe se resta de la caja de ese día y de los ingresos del mes.</li>
            <li>La venta seguirá en el historial, tachada y marcada como anulada.</li>
          </ul>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setVoiding(null)}>
              Cancelar
            </Button>
            <Button variant="danger" icon={<IconUndo />} onClick={() => voidSale(voiding)}>
              Anular venta
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}

// Una venta en el móvil: lo mismo que la fila de la tabla, en vertical
function SaleCard({ sale, onVoid }: { sale: Sale; onVoid: () => void }) {
  const voided = sale.status === "VOIDED";
  const struck = voided ? "line-through decoration-tinta-suave text-tinta-suave" : "";

  return (
    <li className={`${card} p-4`}>
      <div className="flex items-start justify-between gap-3">
        <p className={`text-sm ${voided ? struck : "text-tinta-suave"}`}>
          {formatDateTime(sale.createdAt)} · {methodLabel[sale.method]}
        </p>
        {voided ? <Status tone="neutral">Anulada</Status> : <Status tone="ok">Cobrada</Status>}
      </div>
      <ul className={`mt-1 ${struck}`}>
        {sale.items.map((item) => (
          <li key={item.id}>
            {item.quantity} × {itemName(item.productName, item.variantName)}
          </li>
        ))}
      </ul>
      {sale.client && (
        <p className={`text-sm ${struck}`}>
          {sale.client.anonymizedAt ? "Cliente eliminado (RGPD)" : `${sale.client.firstName} ${sale.client.lastName}`}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className={`font-display text-2xl font-semibold ${struck}`}>{formatMoney(sale.total)}</p>
        {!voided && (
          <Button variant="secondary" icon={<IconUndo />} onClick={onVoid}>
            Anular venta
          </Button>
        )}
      </div>
    </li>
  );
}
