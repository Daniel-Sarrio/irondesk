"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import { formatUnits, imageUrl } from "@/lib/products";
import type { Product, ProductVariant } from "@/lib/types";
import { Button, Choice, ErrorNote, Field, Input } from "./ui";
import { ImagePicker, saveImageChange } from "./ProductImage";

// Mensaje de error de una petición: si trae campos, se marcan en el formulario
function useFormErrors() {
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function clear() {
    setError(null);
    setFieldErrors({});
  }

  function show(err: unknown) {
    if (err instanceof ApiError && err.details.length > 0) {
      setError("Revisa los campos marcados.");
      setFieldErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
    } else {
      setError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
    }
  }

  return { error, fieldErrors, clear, show };
}

/**
 * Editar una variación, o añadir una nueva si no se pasa `variant`.
 * Si el producto era simple (una sola variación sin nombre), para añadir otra
 * primero hay que ponerle nombre a la que ya tiene: el formulario lo pide.
 */
export function VariantForm({
  product,
  variant,
  onSaved,
  onCancel,
}: {
  product: Product;
  variant?: ProductVariant;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const unnamed = !variant ? product.variants.find((v) => v.name === null) : undefined;
  const isOnly = product.variants.length === 1 && Boolean(variant);
  const [form, setForm] = useState({
    name: variant?.name ?? "",
    price: variant ? String(Number(variant.price)) : "",
    stock: "0",
    minStock: variant ? String(variant.minStock) : "0",
    active: variant?.active ?? true,
    currentName: "", // nombre para la variación sin nombre que ya existía
  });
  const [image, setImage] = useState<File | null>(null);
  const [imageRemoved, setImageRemoved] = useState(false);
  const [saving, setSaving] = useState(false);
  const { error, fieldErrors, clear, show } = useFormErrors();

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    clear();
    const body = { name: form.name, price: Number(form.price), minStock: Number(form.minStock) };

    try {
      if (variant) {
        await api.put(`/variants/${variant.id}`, { ...body, active: form.active });
        await saveImageChange(`/variants/${variant.id}`, image, imageRemoved, Boolean(variant.image));
      } else {
        if (unnamed) {
          await api.put(`/variants/${unnamed.id}`, {
            name: form.currentName,
            price: Number(unnamed.price),
            minStock: unnamed.minStock,
            active: unnamed.active,
          });
        }
        const created = await api.post<ProductVariant>(`/products/${product.id}/variants`, { ...body, stock: Number(form.stock) });
        await saveImageChange(`/variants/${created.id}`, image, false, false);
      }
      onSaved();
    } catch (err) {
      show(err);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {unnamed && (
        <Field
          label={`Nombre para la variación que ya tienes (${formatMoney(unnamed.price)}, ${formatUnits(unnamed.stock)})`}
          hint="Para distinguirlas: por ejemplo «Normal» o «500 ml»."
        >
          <Input required autoFocus value={form.currentName} onChange={(e) => set("currentName", e.target.value)} />
        </Field>
      )}

      <Field
        label={isOnly ? "Nombre de la variación (opcional)" : "Nombre de la variación"}
        hint={isOnly ? "Déjalo vacío si el producto no tiene tamaños ni sabores." : "Por ejemplo: 1 kg, sabor vainilla."}
        error={fieldErrors.name}
      >
        <Input autoFocus={!unnamed} required={!isOnly} maxLength={60} value={form.name} onChange={(e) => set("name", e.target.value)} />
      </Field>

      <div className={`grid gap-4 ${variant ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
        <Field label="Precio (€)" error={fieldErrors.price}>
          <Input type="number" required min="0" step="0.01" value={form.price} onChange={(e) => set("price", e.target.value)} />
        </Field>
        {!variant && (
          <Field label="Stock inicial" error={fieldErrors.stock}>
            <Input type="number" required min="0" step="1" value={form.stock} onChange={(e) => set("stock", e.target.value)} />
          </Field>
        )}
        <Field label="Aviso con" hint="Poco stock con estas unidades o menos" error={fieldErrors.minStock}>
          <Input type="number" required min="0" step="1" value={form.minStock} onChange={(e) => set("minStock", e.target.value)} />
        </Field>
      </div>
      {variant && <p className="text-sm text-tinta-suave">El stock se cambia con «Actualizar stock», para que quede en el historial.</p>}

      <ImagePicker
        label="Imagen de la variación (opcional)"
        current={imageUrl(variant?.image)}
        file={image}
        removed={imageRemoved}
        onFile={(file) => {
          setImage(file);
          if (file) setImageRemoved(false);
        }}
        onRemove={() => setImageRemoved(true)}
        fallbackHint="Si no tiene, se usa la del producto."
      />

      {variant && (
        <Choice
          type="checkbox"
          label="Variación activa (se puede vender)"
          checked={form.active}
          onChange={(e) => set("active", e.target.checked)}
        />
      )}

      {error && <ErrorNote message={error} />}

      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Guardando…" : variant ? "Guardar cambios" : "Añadir variación"}
        </Button>
      </div>
    </form>
  );
}

/**
 * Actualizar el stock en lenguaje llano:
 * - "He recibido mercancía": se suma a lo que hay.
 * - "He contado y hay": se fija el total (la diferencia queda como ajuste).
 */
export function StockForm({
  variant,
  onSaved,
  onCancel,
}: {
  variant: ProductVariant;
  onSaved: (message: string) => void;
  onCancel: () => void;
}) {
  const [mode, setMode] = useState<"add" | "set">("add");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const { error, fieldErrors, clear, show } = useFormErrors();

  const amount = Number(quantity);
  const valid = quantity !== "" && Number.isInteger(amount) && amount >= (mode === "add" ? 1 : 0);
  const result = mode === "add" ? variant.stock + amount : amount;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    clear();
    try {
      const updated = await api.post<ProductVariant>(`/variants/${variant.id}/stock`, { mode, quantity: amount, note });
      onSaved(`Stock de ${variant.displayName} actualizado: ${formatUnits(updated.stock)}.`);
    } catch (err) {
      show(err);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <p>
        Ahora hay <strong>{formatUnits(variant.stock)}</strong> de {variant.displayName}.
      </p>

      <fieldset>
        <legend className="mb-1 text-sm font-medium">¿Qué ha pasado?</legend>
        <div className="space-y-1">
          <Choice name="stock-mode" label="He recibido mercancía (sumar)" checked={mode === "add"} onChange={() => setMode("add")} />
          <Choice name="stock-mode" label="He contado y hay (fijar el total)" checked={mode === "set"} onChange={() => setMode("set")} />
        </div>
      </fieldset>

      <Field
        label={mode === "add" ? "Unidades recibidas" : "Unidades que hay de verdad"}
        error={fieldErrors.quantity}
        hint={valid ? `Quedarán ${formatUnits(result)}.` : undefined}
      >
        <Input
          type="number"
          required
          autoFocus
          min={mode === "add" ? "1" : "0"}
          step="1"
          inputMode="numeric"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
      </Field>

      <Field label="Nota (opcional)" hint="Por ejemplo: pedido del proveedor, bote roto…" error={fieldErrors.note}>
        <Input value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>

      {error && <ErrorNote message={error} />}

      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving || !valid}>
          {saving ? "Guardando…" : mode === "add" ? "Sumar al stock" : "Fijar el stock"}
        </Button>
      </div>
    </form>
  );
}
