"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { Client } from "@/lib/types";
import { Button, Choice, ErrorNote, Field, Input, Textarea } from "./ui";

interface Props {
  client?: Client; // si se pasa, el formulario edita; si no, da de alta
  onSaved: (client: { id: number }) => void;
  onCancel: () => void;
}

export function ClientForm({ client, onSaved, onCancel }: Props) {
  const [form, setForm] = useState({
    firstName: client?.firstName ?? "",
    lastName: client?.lastName ?? "",
    email: client?.email ?? "",
    phone: client?.phone ?? "",
    dni: client?.dni ?? "",
    birthDate: client?.birthDate?.slice(0, 10) ?? "",
    notes: client?.notes ?? "",
    consentGiven: Boolean(client?.consentGivenAt),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});

    try {
      const saved = client
        ? await api.put<{ id: number }>(`/clients/${client.id}`, form)
        : await api.post<{ id: number }>("/clients", form);
      onSaved(saved);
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
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" error={fieldErrors.firstName}>
          <Input autoFocus required value={form.firstName} onChange={(e) => set("firstName", e.target.value)} />
        </Field>
        <Field label="Apellidos" error={fieldErrors.lastName}>
          <Input required value={form.lastName} onChange={(e) => set("lastName", e.target.value)} />
        </Field>
        <Field label="Teléfono" error={fieldErrors.phone}>
          <Input type="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
        </Field>
        <Field label="Email" error={fieldErrors.email}>
          <Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
        </Field>
        <Field label="DNI o NIE" error={fieldErrors.dni}>
          <Input value={form.dni} onChange={(e) => set("dni", e.target.value)} />
        </Field>
        <Field label="Fecha de nacimiento" error={fieldErrors.birthDate}>
          <Input type="date" value={form.birthDate} onChange={(e) => set("birthDate", e.target.value)} />
        </Field>
      </div>

      <Field label="Notas" error={fieldErrors.notes}>
        <Textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} />
      </Field>

      <div>
        <Choice
          type="checkbox"
          label="Ha firmado el consentimiento de protección de datos"
          checked={form.consentGiven}
          onChange={(e) => set("consentGiven", e.target.checked)}
        />
        {client?.consentGivenAt && form.consentGiven && (
          <p className="mt-1 pl-6 text-sm text-tinta-suave">
            Firmado el {formatDate(client.consentGivenAt)}.
          </p>
        )}
      </div>

      {error && <ErrorNote message={error} />}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Guardando…" : client ? "Guardar cambios" : "Dar de alta"}
        </Button>
      </div>
    </form>
  );
}
