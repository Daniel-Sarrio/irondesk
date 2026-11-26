"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { imageUrl } from "@/lib/products";
import type { Product } from "@/lib/types";
import { Button, Choice, ErrorNote, Field, Input, Select, Textarea } from "./ui";
import { ImagePicker, saveImageChange } from "./ProductImage";
import { IconPlus, IconTrash } from "./icons";

interface VariantRow {
  key: number; // solo para React
  name: string;
  price: string;
  stock: string;
  minStock: string;
  file: File | null;
}

// IVA que se puede elegir (el mismo que acepta el backend)
const TAX_RATES = [21, 10, 4, 0];

let nextKey = 1;
const emptyRow = (): VariantRow => ({ key: nextKey++, name: "", price: "", stock: "0", minStock: "0", file: null });

/**
 * Crear o editar un producto.
 * - Al crear se eligen también sus variaciones (o precio y stock si no tiene).
 * - Al editar solo se cambian los datos del producto y su imagen; las variaciones
 *   se editan una a una desde la ficha, para no mezclar cambios de stock.
 * onSaved recibe el id y, si alguna imagen no se pudo subir, un aviso.
 */
export function ProductForm({
  product,
  categories,
  onSaved,
  onCancel,
}: {
  product?: Product;
  categories: string[];
  onSaved: (id: number, warning?: string) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState({
    name: product?.name ?? "",
    description: product?.description ?? "",
    category: product?.category ?? "",
    active: product?.active ?? true,
    taxRate: product?.taxRate ?? 21,
  });
  const [image, setImage] = useState<File | null>(null);
  const [imageRemoved, setImageRemoved] = useState(false);
  const [hasVariants, setHasVariants] = useState(false);
  const [single, setSingle] = useState({ price: "", stock: "0", minStock: "0" });
  const [rows, setRows] = useState<VariantRow[]>(() => [emptyRow(), emptyRow()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function setRow(key: number, changes: Partial<VariantRow>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...changes } : row)));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});

    try {
      if (product) {
        await api.put(`/products/${product.id}`, form);
        await saveImageChange(`/products/${product.id}`, image, imageRemoved, Boolean(product.image));
        onSaved(product.id);
        return;
      }

      const variants = hasVariants
        ? rows.map((row) => ({ name: row.name, price: Number(row.price), stock: Number(row.stock), minStock: Number(row.minStock) }))
        : [{ name: "", price: Number(single.price), stock: Number(single.stock), minStock: Number(single.minStock) }];
      const created = await api.post<Product>("/products", { ...form, variants });

      // Las imágenes se suben después, cuando el producto ya existe. Las
      // variaciones vuelven en el mismo orden en que se enviaron.
      const failed: string[] = [];
      const upload = async (path: string, file: File | null, what: string) => {
        if (!file) return;
        try {
          await api.uploadImage(path, file);
        } catch {
          failed.push(what);
        }
      };
      await upload(`/products/${created.id}/image`, image, "la del producto");
      if (hasVariants) {
        for (const [index, row] of rows.entries()) {
          await upload(`/variants/${created.variants[index].id}/image`, row.file, `la de ${row.name}`);
        }
      }

      onSaved(
        created.id,
        failed.length > 0
          ? `El producto se ha creado, pero no se han podido subir algunas imágenes (${failed.join(", ")}). Puedes subirlas desde su ficha.`
          : undefined,
      );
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

  // Sin variaciones, los errores de la única variación se muestran en sus campos
  const singleError = (field: string) => fieldErrors[`variants.0.${field}`];

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Nombre" error={fieldErrors.name}>
        <Input autoFocus required maxLength={100} value={form.name} onChange={(e) => set("name", e.target.value)} />
      </Field>
      <Field label="Categoría (opcional)" hint="Por ejemplo: Suplementos, Bebidas, Accesorios." error={fieldErrors.category}>
        <Input list="product-categories" value={form.category} onChange={(e) => set("category", e.target.value)} />
        {/* Sugiere las categorías que ya se usan, para no escribirlas de dos formas */}
        <datalist id="product-categories">
          {categories.map((category) => (
            <option key={category} value={category} />
          ))}
        </datalist>
      </Field>
      <Field
        label="IVA"
        hint="Los precios ya lo incluyen. Consulta con tu gestoría el tipo de cada producto."
        error={fieldErrors.taxRate}
      >
        <Select value={form.taxRate} onChange={(e) => set("taxRate", Number(e.target.value))}>
          {TAX_RATES.map((rate) => (
            <option key={rate} value={rate}>
              {rate} %
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Descripción (opcional)" error={fieldErrors.description}>
        <Textarea rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} />
      </Field>

      <ImagePicker
        label="Imagen (opcional)"
        current={imageUrl(product?.image)}
        file={image}
        removed={imageRemoved}
        onFile={(file) => {
          setImage(file);
          if (file) setImageRemoved(false);
        }}
        onRemove={() => setImageRemoved(true)}
      />

      {!product && (
        <fieldset>
          <legend className="mb-1 text-sm font-medium">¿Tiene variaciones (tamaños, sabores)?</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <Choice name="has-variants" label="No, es un producto simple" checked={!hasVariants} onChange={() => setHasVariants(false)} />
            <Choice name="has-variants" label="Sí, tiene variaciones" checked={hasVariants} onChange={() => setHasVariants(true)} />
          </div>
        </fieldset>
      )}

      {!product && !hasVariants && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Precio (€)" error={singleError("price")}>
            <Input type="number" required min="0" step="0.01" value={single.price} onChange={(e) => setSingle({ ...single, price: e.target.value })} />
          </Field>
          <Field label="Stock inicial" error={singleError("stock")}>
            <Input type="number" required min="0" step="1" value={single.stock} onChange={(e) => setSingle({ ...single, stock: e.target.value })} />
          </Field>
          <Field label="Aviso con" hint="Unidades o menos" error={singleError("minStock")}>
            <Input type="number" required min="0" step="1" value={single.minStock} onChange={(e) => setSingle({ ...single, minStock: e.target.value })} />
          </Field>
        </div>
      )}

      {!product && hasVariants && (
        <div className="space-y-3">
          <p className="text-sm text-tinta-suave">
            Cada variación tiene su precio y su stock. «Aviso con»: cuando queden esas unidades o menos, saldrá como poco stock.
          </p>
          {rows.map((row, index) => (
            <fieldset key={row.key} className="rounded-md border border-linea p-3">
              <legend className="px-1 text-sm font-medium">Variación {index + 1}</legend>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
                <Field label="Nombre" error={fieldErrors[`variants.${index}.name`]}>
                  <Input required placeholder="1 kg, vainilla…" value={row.name} onChange={(e) => setRow(row.key, { name: e.target.value })} />
                </Field>
                <Field label="Precio (€)" error={fieldErrors[`variants.${index}.price`]}>
                  <Input type="number" required min="0" step="0.01" value={row.price} onChange={(e) => setRow(row.key, { price: e.target.value })} />
                </Field>
                <Field label="Stock" error={fieldErrors[`variants.${index}.stock`]}>
                  <Input type="number" required min="0" step="1" value={row.stock} onChange={(e) => setRow(row.key, { stock: e.target.value })} />
                </Field>
                <Field label="Aviso con" error={fieldErrors[`variants.${index}.minStock`]}>
                  <Input type="number" required min="0" step="1" value={row.minStock} onChange={(e) => setRow(row.key, { minStock: e.target.value })} />
                </Field>
              </div>
              <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                <ImagePicker
                  label="Imagen de esta variación (opcional)"
                  current={null}
                  file={row.file}
                  removed={false}
                  onFile={(file) => setRow(row.key, { file })}
                  onRemove={() => setRow(row.key, { file: null })}
                  fallbackHint="Si no tiene, se usa la del producto."
                />
                {rows.length > 2 && (
                  <Button variant="secondary" icon={<IconTrash />} onClick={() => setRows(rows.filter((r) => r.key !== row.key))}>
                    Quitar variación
                  </Button>
                )}
              </div>
            </fieldset>
          ))}
          <Button variant="secondary" icon={<IconPlus />} onClick={() => setRows([...rows, emptyRow()])}>
            Añadir otra variación
          </Button>
        </div>
      )}

      {product && (
        <Choice
          type="checkbox"
          label="Producto activo (se puede vender)"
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
          {saving ? "Guardando…" : product ? "Guardar cambios" : "Añadir producto"}
        </Button>
      </div>
    </form>
  );
}
