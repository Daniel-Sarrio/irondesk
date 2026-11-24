"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useApi } from "@/lib/hooks";
import { formatDateTime, formatMoney, methodLabel } from "@/lib/format";
import type { Ticket } from "@/lib/types";
import { Button, buttonClass, ErrorNote, Loading } from "@/components/ui";
import { IconArrowLeft, IconPrinter } from "@/components/icons";

// Ticket de una venta (/tickets/venta/12) o de una devolución (/tickets/devolucion/3),
// listo para imprimir. Al imprimir se ocultan el menú y los botones.
export default function TicketPage() {
  const { kind, id } = useParams<{ kind: string; id: string }>();
  const path = kind === "devolucion" ? `/sales/returns/${id}/ticket` : `/sales/${id}/ticket`;
  const { data: ticket, error } = useApi<Ticket>(path);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/ventas" className={buttonClass("link")}>
          <IconArrowLeft />
          Volver a ventas
        </Link>
        <Button icon={<IconPrinter />} onClick={() => window.print()} disabled={!ticket}>
          Imprimir ticket
        </Button>
      </div>

      {error ? <ErrorNote message={error} /> : !ticket ? <Loading /> : <TicketView ticket={ticket} />}
    </>
  );
}

function TicketView({ ticket }: { ticket: Ticket }) {
  const isReturn = ticket.kind === "RETURN";
  const sign = isReturn ? "−" : "";
  const missingTaxData = !ticket.gym.taxId || !ticket.gym.legalName;

  return (
    <>
      {missingTaxData && (
        <p className="mx-auto mb-4 max-w-sm rounded-md border border-amarillo/60 bg-amarillo-suave px-3 py-2 text-sm text-amarillo-tinta print:hidden">
          Faltan la razón social o el NIF del gimnasio: sin ellos este ticket no vale como factura simplificada.{" "}
          <Link href="/ajustes" className="font-medium underline">
            Complétalos en Ajustes
          </Link>
          .
        </p>
      )}

      {/* Ancho de un ticket de impresora térmica (80 mm); en un folio queda arriba a la izquierda */}
      <article
        aria-label={`Ticket ${ticket.number}`}
        className="mx-auto max-w-sm rounded-lg border border-linea bg-papel p-5 font-sans text-sm text-black print:mx-0 print:max-w-[80mm] print:rounded-none print:border-0 print:p-0"
      >
        <header className="text-center">
          <p className="font-display text-xl font-semibold">{ticket.gym.name}</p>
          {ticket.gym.legalName && <p>{ticket.gym.legalName}</p>}
          {ticket.gym.taxId && <p>NIF: {ticket.gym.taxId}</p>}
          {ticket.gym.address && <p>{ticket.gym.address}</p>}
          {ticket.gym.phone && <p>Tel. {ticket.gym.phone}</p>}
        </header>

        <hr className="my-3 border-dashed border-black/40" />

        <p className="font-semibold">{isReturn ? "Factura simplificada rectificativa" : "Factura simplificada"}</p>
        <p>Nº {ticket.number}</p>
        <p>Fecha: {formatDateTime(ticket.date)}</p>
        {isReturn && ticket.rectifies && (
          <>
            <p>
              Rectifica a: {ticket.rectifies.number} ({formatDateTime(ticket.rectifies.date)})
            </p>
            <p>Motivo: {ticket.reason}</p>
          </>
        )}
        {ticket.client && <p>Cliente: {ticket.client}</p>}

        <hr className="my-3 border-dashed border-black/40" />

        <table className="w-full">
          <caption className="sr-only">Artículos</caption>
          <thead>
            <tr className="text-left">
              <th className="pb-1 font-semibold">Artículo</th>
              <th className="pb-1 text-right font-semibold">Importe</th>
            </tr>
          </thead>
          <tbody>
            {ticket.items.map((item, index) => (
              <tr key={index} className="align-top">
                <td className="py-0.5 pr-2">
                  {item.name}
                  <br />
                  <span className="text-black/70">
                    {item.quantity} × {formatMoney(item.unitPrice)} · IVA {item.taxRate} %
                  </span>
                </td>
                <td className="py-0.5 text-right">
                  {sign}
                  {formatMoney(item.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <hr className="my-3 border-dashed border-black/40" />

        <p className="flex justify-between text-base font-semibold">
          <span>{isReturn ? "Total devuelto" : "Total"}</span>
          <span>
            {sign}
            {formatMoney(ticket.total)}
          </span>
        </p>
        <p>
          {isReturn ? "Devuelto en" : "Forma de pago"}: {methodLabel[ticket.method].toLowerCase()}
        </p>

        <table className="mt-3 w-full">
          <caption className="text-left font-semibold">Desglose del IVA (incluido en los precios)</caption>
          <thead>
            <tr>
              <th className="text-left font-normal text-black/70">Tipo</th>
              <th className="text-right font-normal text-black/70">Base</th>
              <th className="text-right font-normal text-black/70">Cuota</th>
              <th className="text-right font-normal text-black/70">Total</th>
            </tr>
          </thead>
          <tbody>
            {ticket.taxes.map((tax) => (
              <tr key={tax.rate}>
                <td>{tax.rate} %</td>
                <td className="text-right">
                  {sign}
                  {formatMoney(tax.base)}
                </td>
                <td className="text-right">
                  {sign}
                  {formatMoney(tax.tax)}
                </td>
                <td className="text-right">
                  {sign}
                  {formatMoney(tax.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {!isReturn && ticket.returns && ticket.returns.length > 0 && (
          <p className="mt-3 print:hidden">
            Esta venta tiene devoluciones:{" "}
            {ticket.returns.map((saleReturn, index) => (
              <span key={saleReturn.id}>
                {index > 0 && ", "}
                <Link href={`/tickets/devolucion/${saleReturn.id}`} className="text-hierro underline">
                  {saleReturn.ticketNumber}
                </Link>
              </span>
            ))}
            .
          </p>
        )}

        {!isReturn && <p className="mt-4 text-center">¡Gracias por tu compra!</p>}
      </article>
    </>
  );
}
