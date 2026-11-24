"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { useApi } from "@/lib/hooks";
import { formatDateTime, formatMoney, methodLabel } from "@/lib/format";
import { itemName } from "@/lib/products";
import { returnedAmount, saleState, saleStateInfo } from "@/lib/returns";
import type { Sale } from "@/lib/types";
import { ReturnModal } from "@/components/ReturnModal";
import { SaleModal } from "@/components/SaleModal";
import {
  Button,
  buttonClass,
  card,
  EmptyState,
  ErrorNote,
  Field,
  Input,
  Loading,
  PageHeader,
  Status,
  SuccessNote,
  TableWrap,
  td,
  th,
  tr,
} from "@/components/ui";
import { IconBag, IconPlus, IconPrinter, IconReceipt, IconUndo } from "@/components/icons";

const LIMIT = 100;

// Una venta anulada se ve tachada, pero siempre con el texto "Anulada": no se fía solo del estilo
const struckClass = "line-through decoration-tinta-suave text-tinta-suave";

export default function VentasPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selling, setSelling] = useState(false);
  const [returning, setReturning] = useState<Sale | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTicket, setNoticeTicket] = useState<string | null>(null); // ticket de lo que se acaba de hacer
  const [actionError, setActionError] = useState<string | null>(null);

  function showNotice(message: string, ticketPath: string | null = null) {
    setNotice(message);
    setNoticeTicket(ticketPath);
    setActionError(null);
  }

  const query = new URLSearchParams({ limit: String(LIMIT) });
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  const { data: sales, error, reload } = useApi<Sale[]>(`/sales?${query}`);
  const hasFilters = Boolean(from || to);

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
        {notice && (
          <SuccessNote
            message={notice}
            onClose={() => setNotice(null)}
            action={
              noticeTicket && (
                <Link href={noticeTicket} className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium underline">
                  <IconPrinter className="size-4" />
                  Imprimir ticket
                </Link>
              )
            }
          />
        )}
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
              <SaleCard key={sale.id} sale={sale} onReturn={() => setReturning(sale)} />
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
                  const state = saleState(sale);
                  const struck = state === "VOIDED" ? struckClass : "";
                  return (
                    <Fragment key={sale.id}>
                      <tr className={tr}>
                        <td className={`${td} whitespace-nowrap`}>
                          <span className={struck}>{formatDateTime(sale.createdAt)}</span>
                          <span className="block text-sm text-tinta-suave">{sale.ticketNumber}</span>
                        </td>
                        <td className={td}>
                          <SaleItems sale={sale} />
                        </td>
                        <td className={`${td} ${struck}`}>
                          <ClientName sale={sale} />
                        </td>
                        <td className={`${td} ${struck}`}>{methodLabel[sale.method]}</td>
                        <td className={`${td} text-right font-medium`}>
                          <span className={struck}>{formatMoney(sale.total)}</span>
                          {state === "PARTIAL" && (
                            <span className="block text-sm font-normal text-tinta-suave">
                              −{formatMoney(returnedAmount(sale))} devuelto
                            </span>
                          )}
                        </td>
                        <td className={td}>
                          <Status tone={saleStateInfo[state].tone}>{saleStateInfo[state].label}</Status>
                        </td>
                        <td className={`${td} text-right`}>
                          <div className="flex justify-end gap-2">
                            <Link href={`/tickets/venta/${sale.id}`} className={buttonClass("secondary")}>
                              <IconReceipt />
                              Ticket
                            </Link>
                            {state !== "VOIDED" && (
                              <Button variant="secondary" icon={<IconUndo />} onClick={() => setReturning(sale)}>
                                Devolver
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {/* Las devoluciones, en una fila propia debajo de la venta */}
                      {sale.returns.length > 0 && (
                        <tr className="bg-tiza/40">
                          <td colSpan={7} className="px-4 pb-2.5 pt-0">
                            <ReturnsList sale={sale} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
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
          onSold={(message, sale) => {
            setSelling(false);
            showNotice(message, `/tickets/venta/${sale.id}`);
            reload();
          }}
        />
      )}

      {returning && (
        <ReturnModal
          sale={returning}
          onClose={() => setReturning(null)}
          onDone={(message, returnId) => {
            setReturning(null);
            showNotice(message, `/tickets/devolucion/${returnId}`);
            reload();
          }}
        />
      )}
    </>
  );
}

function SaleItems({ sale }: { sale: Sale }) {
  return (
    <ul className={sale.status === "VOIDED" ? struckClass : ""}>
      {sale.items.map((item) => (
        <li key={item.id}>
          {item.quantity} × {itemName(item.productName, item.variantName)}
        </li>
      ))}
    </ul>
  );
}

// Cada devolución: cuándo, cuánto, qué, por qué y quién la hizo
function ReturnsList({ sale }: { sale: Sale }) {
  if (sale.returns.length === 0) return null;
  return (
    <ul className="mt-1 space-y-0.5 text-sm text-tinta-suave">
      {sale.returns.map((saleReturn) => {
        const items = saleReturn.items
          .map((line) => {
            const item = sale.items.find((i) => i.id === line.saleItemId);
            return item ? `${line.quantity} × ${itemName(item.productName, item.variantName)}` : null;
          })
          .filter(Boolean)
          .join(", ");
        return (
          <li key={saleReturn.id}>
            Devuelto {formatMoney(saleReturn.amount)} el {formatDateTime(saleReturn.createdAt)} ({items}): «{saleReturn.reason}»
            {saleReturn.admin && ` · ${saleReturn.admin.name}`} ·{" "}
            <Link href={`/tickets/devolucion/${saleReturn.id}`} className="text-hierro underline underline-offset-2">
              Ticket {saleReturn.ticketNumber}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ClientName({ sale }: { sale: Sale }) {
  if (!sale.client) return <span className="text-tinta-suave">Sin cliente</span>;
  if (sale.client.anonymizedAt) return <span className="italic text-tinta-suave">Cliente eliminado (RGPD)</span>;
  return (
    <Link href={`/clientes/${sale.client.id}`} className="font-medium hover:text-hierro hover:underline">
      {sale.client.lastName}, {sale.client.firstName}
    </Link>
  );
}

// Una venta en el móvil: lo mismo que la fila de la tabla, en vertical
function SaleCard({ sale, onReturn }: { sale: Sale; onReturn: () => void }) {
  const state = saleState(sale);
  const struck = state === "VOIDED" ? struckClass : "";

  return (
    <li className={`${card} p-4`}>
      <div className="flex items-start justify-between gap-3">
        <p className={`text-sm ${struck || "text-tinta-suave"}`}>
          {formatDateTime(sale.createdAt)} · {methodLabel[sale.method]} · {sale.ticketNumber}
        </p>
        <Status tone={saleStateInfo[state].tone}>{saleStateInfo[state].label}</Status>
      </div>
      <div className="mt-1">
        <SaleItems sale={sale} />
      </div>
      {sale.client && (
        <p className={`text-sm ${struck}`}>
          <ClientName sale={sale} />
        </p>
      )}
      <ReturnsList sale={sale} />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className={`font-display text-2xl font-semibold ${struck}`}>{formatMoney(sale.total)}</p>
        <div className="flex flex-wrap gap-2">
          <Link href={`/tickets/venta/${sale.id}`} className={buttonClass("secondary")}>
            <IconReceipt />
            Ticket
          </Link>
          {state !== "VOIDED" && (
            <Button variant="secondary" icon={<IconUndo />} onClick={onReturn}>
              Devolver
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}
