"use client";

import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { api, ApiError } from "@/lib/api";
import { formatDateTime, formatDayLong, formatMoney, formatTime } from "@/lib/format";
import type { CashDay, CashEntry } from "@/lib/types";
import { Button, card, ErrorNote, Field, Input, Modal, SectionTitle, Status, Textarea } from "./ui";
import { IconCash, IconCheck, IconMinus, IconPlus, IconTrash, IconUndo } from "./icons";

// Euros con céntimos exactos: suma y resta en céntimos
const cents = (value: number | string) => Math.round(Number(value) * 100);
const euros = (value: number) => value / 100;

// "Sobran 2,00 €", "Faltan 1,50 €" o "Cuadra"
function differenceText(difference: number): { text: string; tone: "ok" | "warn" | "bad" } {
  if (difference === 0) return { text: "Cuadra", tone: "ok" };
  if (difference > 0) return { text: `Sobran ${formatMoney(difference)}`, tone: "warn" };
  return { text: `Faltan ${formatMoney(-difference)}`, tone: "bad" };
}

/**
 * Efectivo del día y su cierre. Con el día abierto: lo que debería haber en
 * el cajón, las entradas y salidas de efectivo y el botón "Cerrar caja".
 * Con el día cerrado: lo que se contó al cerrar y el botón "Reabrir caja".
 */
export function CashClosingSection({
  data,
  isToday,
  onChanged,
}: {
  data: CashDay;
  isToday: boolean;
  onChanged: (message: string) => void;
}) {
  const [dialog, setDialog] = useState<"close" | "reopen" | "IN" | "OUT" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const closed = Boolean(data.closing);

  async function removeEntry(entry: CashEntry) {
    setError(null);
    try {
      await api.delete(`/cash/entries/${entry.id}`);
      onChanged("Movimiento de efectivo borrado.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
    }
  }

  async function reopen() {
    setError(null);
    try {
      await api.delete(`/cash/closings/${data.date}`);
      setDialog(null);
      onChanged("Caja reabierta: ya se pueden registrar y cambiar movimientos de ese día.");
    } catch (err) {
      setDialog(null);
      setError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
    }
  }

  return (
    <section className="mt-10">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <SectionTitle icon={<IconCash />}>Efectivo y cierre</SectionTitle>
        <Status tone={closed ? "neutral" : "ok"}>{closed ? "Caja cerrada" : "Caja abierta"}</Status>
      </div>

      {error && (
        <div className="mb-3">
          <ErrorNote message={error} />
        </div>
      )}

      {data.closing ? (
        <ClosedSummary data={data} onReopen={() => setDialog("reopen")} />
      ) : (
        <div className={`${card} p-4 sm:p-5`}>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            <Amount label="Fondo al empezar el día">{formatMoney(data.cash.openingCash)}</Amount>
            <Amount label="Cobrado en efectivo (con devoluciones)">{formatMoney(data.cash.cashIncome)}</Amount>
            <Amount label="Entradas de efectivo">{formatMoney(data.cash.cashIn)}</Amount>
            <Amount label="Salidas de efectivo">
              {data.cash.cashOut > 0 && "−"}
              {formatMoney(data.cash.cashOut)}
            </Amount>
            <Amount label="Debería haber en caja" strong>
              {formatMoney(data.cash.expectedCash)}
            </Amount>
          </dl>
          <p className="mt-2 text-sm text-tinta-suave">
            El fondo es lo que se dejó en caja al cerrar el último día. Al cerrar puedes corregirlo si no coincide.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button icon={<IconCheck />} onClick={() => setDialog("close")}>
              Cerrar caja
            </Button>
            {isToday && (
              <>
                <Button variant="secondary" icon={<IconPlus />} onClick={() => setDialog("IN")}>
                  Meter efectivo
                </Button>
                <Button variant="secondary" icon={<IconMinus />} onClick={() => setDialog("OUT")}>
                  Sacar efectivo
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Entradas y salidas de efectivo del día */}
      <h3 className="mb-2 mt-6 font-display text-xl font-semibold">Entradas y salidas de efectivo</h3>
      {data.cashEntries.length === 0 ? (
        <p className="text-tinta-suave">
          Ninguna. Úsalas para el dinero que entra o sale de la caja sin ser un cobro: cambio, pago a un proveedor, retirada
          al banco…
        </p>
      ) : (
        <ul className={`${card} divide-y divide-linea`}>
          {data.cashEntries.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
              <span>
                <span className="font-medium">{formatTime(entry.createdAt)}</span> · {entry.type === "IN" ? "Entrada" : "Salida"} ·{" "}
                {entry.reason}
                {entry.admin && <span className="text-tinta-suave"> · {entry.admin.name}</span>}
              </span>
              <span className="flex items-center gap-3">
                <span className={`font-medium ${entry.type === "OUT" ? "text-rojo-tinta" : ""}`}>
                  {entry.type === "OUT" ? "−" : "+"}
                  {formatMoney(entry.amount)}
                </span>
                {!closed && (
                  <Button variant="secondary" className="w-10 px-0" aria-label={`Borrar: ${entry.reason}`} onClick={() => removeEntry(entry)}>
                    <IconTrash />
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {dialog === "close" && (
        <CloseModal data={data} onCancel={() => setDialog(null)} onDone={(message) => { setDialog(null); onChanged(message); }} />
      )}
      {(dialog === "IN" || dialog === "OUT") && (
        <EntryModal type={dialog} onCancel={() => setDialog(null)} onDone={(message) => { setDialog(null); onChanged(message); }} />
      )}
      {dialog === "reopen" && (
        <Modal title="Reabrir caja" onClose={() => setDialog(null)}>
          <p>
            Se borrará el cierre del {formatDayLong(data.date).toLowerCase()} y ese día volverá a admitir cambios: cobros,
            devoluciones y movimientos de efectivo. Después tendrás que volver a cerrarla.
          </p>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Cancelar
            </Button>
            <Button variant="danger" icon={<IconUndo />} onClick={reopen}>
              Reabrir caja
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}

function Amount({ label, children, strong = false }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div>
      <dt className="text-sm text-tinta-suave">{label}</dt>
      <dd className={strong ? "font-display text-2xl font-semibold" : "font-medium"}>{children}</dd>
    </div>
  );
}

// Lo que se guardó al cerrar
function ClosedSummary({ data, onReopen }: { data: CashDay; onReopen: () => void }) {
  const closing = data.closing!;
  const difference = differenceText(euros(cents(closing.countedCash) - cents(closing.expectedCash)));

  return (
    <div className={`${card} p-4 sm:p-5`}>
      <p className="mb-3 text-tinta-suave">
        Cerrada el {formatDateTime(closing.closedAt)}
        {closing.admin && ` por ${closing.admin.name}`}.
      </p>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
        <Amount label="Fondo al empezar el día">{formatMoney(closing.openingCash)}</Amount>
        <Amount label="Entradas y salidas">
          +{formatMoney(closing.cashIn)} / {Number(closing.cashOut) > 0 && "−"}
          {formatMoney(closing.cashOut)}
        </Amount>
        <Amount label="Debería haber en caja">{formatMoney(closing.expectedCash)}</Amount>
        <Amount label="Contado" strong>
          {formatMoney(closing.countedCash)}
        </Amount>
        <Amount label="Diferencia">
          <Status tone={difference.tone}>{difference.text}</Status>
        </Amount>
        <Amount label="Se dejó en caja para el día siguiente">{formatMoney(closing.leftCash)}</Amount>
        <Amount label="Tarjeta (para cuadrar con el datáfono)">{formatMoney(closing.expectedCard)}</Amount>
        <Amount label="Transferencias">{formatMoney(closing.expectedTransfer)}</Amount>
      </dl>
      {closing.notes && <p className="mt-3">Notas: {closing.notes}</p>}
      <p className="mt-3 text-sm text-tinta-suave">
        Con la caja cerrada no se pueden registrar ni cambiar cobros, ventas, devoluciones ni movimientos de efectivo de este
        día.
      </p>
      <div className="mt-4">
        <Button variant="secondary" icon={<IconUndo />} onClick={onReopen}>
          Reabrir caja
        </Button>
      </div>
    </div>
  );
}

// Formulario de cierre: se cuenta el efectivo y se ve al momento si cuadra
function CloseModal({ data, onCancel, onDone }: { data: CashDay; onCancel: () => void; onDone: (message: string) => void }) {
  const [opening, setOpening] = useState(String(data.cash.openingCash));
  const [counted, setCounted] = useState("");
  const [left, setLeft] = useState(String(data.cash.openingCash)); // lo normal: dejar el mismo fondo
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Si se corrige el fondo, lo esperado cambia con él
  const expected = euros(cents(opening) + cents(data.cash.cashIncome) + cents(data.cash.cashIn) - cents(data.cash.cashOut));
  const difference = counted === "" ? null : differenceText(euros(cents(counted) - cents(expected)));

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      await api.post("/cash/closings", {
        date: data.date,
        openingCash: Number(opening),
        countedCash: Number(counted),
        leftCash: Number(left),
        notes,
      });
      onDone(`Caja del ${formatDayLong(data.date).toLowerCase()} cerrada${difference ? `: ${difference.text.toLowerCase()}` : ""}.`);
    } catch (err) {
      if (err instanceof ApiError && err.details.length > 0) {
        setError("Revisa los campos marcados.");
        setFieldErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
      } else {
        setError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
      }
      setSaving(false);
    }
  }

  return (
    <Modal title="Cerrar caja" onClose={onCancel}>
      <form onSubmit={onSubmit} className="space-y-4">
        <p className="text-tinta-suave">{formatDayLong(data.date)}</p>

        <Field label="Fondo al empezar el día (€)" hint="Lo que se dejó al cerrar el último día. Corrígelo si no coincide." error={fieldErrors.openingCash}>
          <Input type="number" required min="0" step="0.01" value={opening} onChange={(e) => setOpening(e.target.value)} />
        </Field>

        <dl className="grid grid-cols-2 gap-3 rounded-lg bg-tiza/60 p-3">
          <Amount label="Cobrado en efectivo">{formatMoney(data.cash.cashIncome)}</Amount>
          <Amount label="Entradas − salidas">{formatMoney(euros(cents(data.cash.cashIn) - cents(data.cash.cashOut)))}</Amount>
          <Amount label="Debería haber" strong>
            {formatMoney(expected)}
          </Amount>
          <Amount label="Tarjeta (datáfono)">{formatMoney(data.totals.byMethod.CARD.total)}</Amount>
        </dl>

        <Field label="Efectivo contado (€)" error={fieldErrors.countedCash}>
          <Input type="number" required autoFocus min="0" step="0.01" inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} />
        </Field>
        {difference && (
          <p aria-live="polite">
            <Status tone={difference.tone}>{difference.text}</Status>
          </p>
        )}

        <Field label="Dejo en caja para mañana (€)" hint="El resto se retira (por ejemplo, al banco). No puede ser más de lo contado." error={fieldErrors.leftCash}>
          <Input type="number" required min="0" step="0.01" value={left} onChange={(e) => setLeft(e.target.value)} />
        </Field>

        <Field label="Notas (opcional)" hint="Por ejemplo, por qué no cuadra." error={fieldErrors.notes}>
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>

        <p className="text-sm text-tinta-suave">
          Después de cerrar no se podrán registrar ni cambiar cobros, ventas ni devoluciones de este día (se puede reabrir).
        </p>

        {error && <ErrorNote message={error} />}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit" icon={<IconCheck />} disabled={saving || counted === ""}>
            {saving ? "Cerrando…" : "Cerrar caja"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// Meter o sacar efectivo de la caja hoy
function EntryModal({ type, onCancel, onDone }: { type: "IN" | "OUT"; onCancel: () => void; onDone: (message: string) => void }) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      await api.post("/cash/entries", { type, amount: Number(amount), reason });
      onDone(type === "IN" ? `Entrada de ${formatMoney(amount)} registrada.` : `Salida de ${formatMoney(amount)} registrada.`);
    } catch (err) {
      if (err instanceof ApiError && err.details.length > 0) {
        setFieldErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
      } else {
        setError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
      }
      setSaving(false);
    }
  }

  return (
    <Modal title={type === "IN" ? "Meter efectivo en la caja" : "Sacar efectivo de la caja"} onClose={onCancel}>
      <form onSubmit={onSubmit} className="space-y-4">
        <p className="text-tinta-suave">
          No es un ingreso: no cuenta en la caja del día ni en los ingresos del mes, solo en el efectivo que debe haber en el
          cajón.
        </p>
        <Field label="Importe (€)" error={fieldErrors.amount}>
          <Input type="number" required autoFocus min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field
          label="Motivo"
          hint={type === "IN" ? "Por ejemplo: cambio para la caja." : "Por ejemplo: pago al repartidor, retirada al banco."}
          error={fieldErrors.reason}
        >
          <Input required minLength={3} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error && <ErrorNote message={error} />}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Guardando…" : type === "IN" ? "Meter efectivo" : "Sacar efectivo"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
