"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import type { GymSettings } from "@/lib/types";
import { Button, card, ErrorNote, Field, Input, Loading, PageHeader, SuccessNote } from "@/components/ui";
import { IconSettings } from "@/components/icons";

// Datos del gimnasio. Salen en los tickets: sin razón social y NIF, un ticket
// no vale como factura simplificada.
export default function AjustesPage() {
  const { data, error } = useApi<GymSettings>("/settings");

  return (
    <>
      <PageHeader title="Ajustes" subtitle="Datos del gimnasio que salen en los tickets." icon={<IconSettings />} />
      {error ? <ErrorNote message={error} /> : !data ? <Loading /> : <SettingsForm settings={data} />}
    </>
  );
}

function SettingsForm({ settings }: { settings: GymSettings }) {
  const [form, setForm] = useState({
    name: settings.name,
    legalName: settings.legalName ?? "",
    taxId: settings.taxId ?? "",
    address: settings.address ?? "",
    phone: settings.phone ?? "",
    email: settings.email ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    setFieldErrors({});
    try {
      const saved = await api.put<GymSettings>("/settings", form);
      setForm((current) => ({ ...current, taxId: saved.taxId ?? "" })); // el NIF vuelve en mayúsculas
      setNotice("Datos guardados. Los próximos tickets saldrán con ellos.");
    } catch (err) {
      if (err instanceof ApiError && err.details.length > 0) {
        setError("Revisa los campos marcados.");
        setFieldErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
      } else {
        setError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
      }
    }
    setSaving(false);
  }

  return (
    <form onSubmit={onSubmit} className={`${card} max-w-2xl space-y-4 p-4 sm:p-6`}>
      {!settings.taxId && (
        <p className="rounded-md border border-amarillo/60 bg-amarillo-suave px-3 py-2 text-amarillo-tinta">
          Faltan la razón social y el NIF: hasta que los pongas, los tickets no valen como factura simplificada.
        </p>
      )}

      <Field label="Nombre del gimnasio" hint="El nombre comercial, el que ve el cliente." error={fieldErrors.name}>
        <Input required maxLength={100} value={form.name} onChange={(e) => set("name", e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <Field label="Razón social" hint="O nombre y apellidos, si eres autónomo." error={fieldErrors.legalName}>
          <Input value={form.legalName} onChange={(e) => set("legalName", e.target.value)} />
        </Field>
        <Field label="NIF o CIF" error={fieldErrors.taxId}>
          <Input value={form.taxId} maxLength={12} onChange={(e) => set("taxId", e.target.value)} />
        </Field>
      </div>
      <Field label="Dirección" error={fieldErrors.address}>
        <Input value={form.address} onChange={(e) => set("address", e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Teléfono" error={fieldErrors.phone}>
          <Input type="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
        </Field>
        <Field label="Email" error={fieldErrors.email}>
          <Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
        </Field>
      </div>

      {error && <ErrorNote message={error} />}
      {notice && <SuccessNote message={notice} onClose={() => setNotice(null)} />}

      <div className="flex justify-end pt-2">
        <Button type="submit" disabled={saving}>
          {saving ? "Guardando…" : "Guardar datos"}
        </Button>
      </div>
    </form>
  );
}
