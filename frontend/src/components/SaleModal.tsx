"use client";

import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useApi, useDebounce } from "@/lib/hooks";
import { formatMoney, methodLabel } from "@/lib/format";
import { formatUnits, itemName, linesTotal, variantImage } from "@/lib/products";
import { matchesSearch } from "@/lib/search";
import type { Client, PaymentMethod, Product, ProductVariant, Sale } from "@/lib/types";
import { Button, ErrorNote, Field, Input, Loading, Modal } from "./ui";
import { ProductImage } from "./ProductImage";
import { IconMinus, IconPlus, IconTrash } from "./icons";

interface Line {
  variantId: number;
  quantity: number;
}

interface Option {
  variant: ProductVariant;
  product: Product;
}

/**
 * Vender en recepción. Se abre con una variación ya añadida y permite añadir
 * más artículos, elegir cómo paga y, si se quiere, a qué cliente.
 * El precio y el stock que se ven aquí son orientativos: el servidor usa
 * siempre los de la base de datos y rechaza la venta si ya no hay stock.
 */
export function SaleModal({
  initialVariantId,
  onClose,
  onSold,
}: {
  initialVariantId?: number;
  onClose: () => void;
  onSold: (message: string, sale: Sale) => void; // con la venta, para enlazar su ticket
}) {
  // Se piden los productos al abrir, para ver el stock al día
  const { data: products, error: loadError, reload } = useApi<Product[]>("/products");
  const [lines, setLines] = useState<Line[]>(initialVariantId ? [{ variantId: initialVariantId, quantity: 1 }] : []);
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [client, setClient] = useState<Client | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Solo se pueden vender variaciones activas de productos activos
  const options: Option[] = (products ?? []).flatMap((product) =>
    product.active ? product.variants.filter((v) => v.active).map((variant) => ({ variant, product })) : [],
  );
  const find = (variantId: number) => options.find((option) => option.variant.id === variantId);

  const chosen = lines.map((line) => ({ ...line, option: find(line.variantId) }));
  const total = linesTotal(chosen.map((line) => ({ price: line.option?.variant.price ?? 0, quantity: line.quantity })));
  const problems = chosen.filter((line) => !line.option || line.quantity > line.option.variant.stock || line.quantity < 1);

  function setQuantity(variantId: number, quantity: number) {
    setLines((current) => current.map((line) => (line.variantId === variantId ? { ...line, quantity } : line)));
  }

  function add(variantId: number) {
    setLines((current) => [...current, { variantId, quantity: 1 }]);
  }

  function remove(variantId: number) {
    setLines((current) => current.filter((line) => line.variantId !== variantId));
  }

  async function confirm() {
    setSaving(true);
    setError(null);
    try {
      const sale = await api.post<Sale>("/sales", { items: lines, method, clientId: client?.id ?? null });
      const items = sale.items.map((item) => `${item.quantity} × ${itemName(item.productName, item.variantName)}`).join(", ");
      onSold(`Venta registrada (ticket ${sale.ticketNumber}): ${items}, ${formatMoney(sale.total)}.`, sale);
    } catch (err) {
      if (err instanceof ApiError && err.code === "DAY_CLOSED") {
        setError(err.message); // la caja de hoy está cerrada: no es un problema de stock
      } else if (err instanceof ApiError && err.status === 409) {
        // Otra venta se ha llevado el stock mientras tanto: se recargan las cantidades
        setError(`${err.message} Hemos actualizado las cantidades disponibles: revisa la venta.`);
        reload();
      } else {
        setError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
      }
      setSaving(false);
    }
  }

  return (
    <Modal title="Vender" onClose={onClose} wide>
      {loadError ? (
        <ErrorNote message={loadError} />
      ) : !products ? (
        <Loading />
      ) : (
        <div className="space-y-5">
          {chosen.length === 0 ? (
            <p className="text-tinta-suave">Añade un artículo con el buscador.</p>
          ) : (
            <ul className="divide-y divide-linea rounded-lg border border-linea" aria-label="Artículos de la venta">
              {chosen.map(({ variantId, quantity, option }) => (
                <SaleLine
                  key={variantId}
                  option={option}
                  quantity={quantity}
                  onQuantity={(value) => setQuantity(variantId, value)}
                  onRemove={() => remove(variantId)}
                />
              ))}
            </ul>
          )}

          <ArticleSearch
            label={lines.length === 0 ? "Añadir artículo" : "Añadir otro artículo"}
            options={options}
            exclude={lines.map((line) => line.variantId)}
            onPick={add}
          />

          <fieldset>
            <legend className="mb-1 text-sm font-medium">Forma de pago</legend>
            <div role="group" className="flex flex-wrap gap-2">
              {(Object.keys(methodLabel) as PaymentMethod[]).map((key) => (
                <Button
                  key={key}
                  variant={method === key ? "primary" : "secondary"}
                  aria-pressed={method === key}
                  onClick={() => setMethod(key)}
                >
                  {methodLabel[key]}
                </Button>
              ))}
            </div>
          </fieldset>

          <ClientPicker client={client} onChange={setClient} />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linea pt-4">
            <p className="text-lg">
              Total: <strong className="font-display text-3xl font-semibold">{formatMoney(total)}</strong>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={onClose}>
                Cancelar
              </Button>
              <Button onClick={confirm} disabled={saving || lines.length === 0 || problems.length > 0}>
                {saving ? "Registrando…" : "Confirmar venta"}
              </Button>
            </div>
          </div>

          {error && <ErrorNote message={error} />}
        </div>
      )}
    </Modal>
  );
}

function SaleLine({
  option,
  quantity,
  onQuantity,
  onRemove,
}: {
  option: Option | undefined;
  quantity: number;
  onQuantity: (value: number) => void;
  onRemove: () => void;
}) {
  if (!option) {
    // Se ha desactivado o borrado mientras tanto
    return (
      <li className="flex items-center justify-between gap-3 p-3">
        <p className="text-rojo-tinta">Este artículo ya no está a la venta.</p>
        <Button variant="secondary" icon={<IconTrash />} onClick={onRemove}>
          Quitar
        </Button>
      </li>
    );
  }

  const { variant, product } = option;
  const tooMany = quantity > variant.stock;

  return (
    <li className="flex flex-wrap items-center gap-3 p-3">
      <ProductImage src={variantImage(variant, product)} alt={variant.displayName} lazy={false} className="w-14 flex-none rounded-md" />
      <div className="min-w-40 flex-1">
        <p className="font-medium">{variant.displayName}</p>
        <p className={`text-sm ${tooMany ? "font-medium text-rojo-tinta" : "text-tinta-suave"}`}>
          {formatMoney(variant.price)} · {variant.stock === 0 ? "Agotado" : `Quedan ${formatUnits(variant.stock)}`}
        </p>
      </div>
      {/* En el móvil esta parte baja a una segunda fila, alineada a la derecha */}
      <div className="ml-auto flex items-center gap-3">
        <div className="flex items-center gap-1" role="group" aria-label={`Cantidad de ${variant.displayName}`}>
          <Button variant="secondary" className="w-10 px-0" aria-label="Quitar una" disabled={quantity <= 1} onClick={() => onQuantity(quantity - 1)}>
            <IconMinus />
          </Button>
          <Input
            type="number"
            inputMode="numeric"
            aria-label="Cantidad"
            min={1}
            max={variant.stock}
            step={1}
            value={quantity}
            onChange={(e) => onQuantity(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
            className="h-10 w-16 text-center"
          />
          <Button
            variant="secondary"
            className="w-10 px-0"
            aria-label="Añadir una"
            disabled={quantity >= variant.stock}
            onClick={() => onQuantity(quantity + 1)}
          >
            <IconPlus />
          </Button>
        </div>
        <p className="w-20 text-right font-medium">{formatMoney(linesTotal([{ price: variant.price, quantity }]))}</p>
        <Button variant="secondary" className="w-10 px-0" aria-label={`Quitar ${variant.displayName}`} onClick={onRemove}>
          <IconTrash />
        </Button>
      </div>
    </li>
  );
}

// Buscador para añadir otro artículo (solo los que tienen stock)
function ArticleSearch({
  label,
  options,
  exclude,
  onPick,
}: {
  label: string;
  options: Option[];
  exclude: number[];
  onPick: (id: number) => void;
}) {
  const [text, setText] = useState("");
  const searching = text.trim() !== "";
  const matches = searching
    ? options
        .filter(({ variant }) => variant.stock > 0 && !exclude.includes(variant.id))
        .filter(({ variant, product }) => matchesSearch(`${variant.displayName} ${product.category ?? ""}`, text))
        .slice(0, 6)
    : [];

  return (
    <div>
      <Field label={label}>
        <Input type="search" placeholder="Busca por nombre o categoría" value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      {searching &&
        (matches.length === 0 ? (
          <p className="mt-2 text-sm text-tinta-suave">No hay artículos con stock que coincidan.</p>
        ) : (
          <ul className="mt-2 divide-y divide-linea rounded-lg border border-linea">
            {matches.map(({ variant, product }) => (
              <li key={variant.id}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(variant.id);
                    setText("");
                  }}
                  className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-tiza"
                >
                  <ProductImage src={variantImage(variant, product)} alt="" className="w-9 flex-none rounded" />
                  <span className="flex-1 font-medium">{variant.displayName}</span>
                  <span className="text-sm text-tinta-suave">
                    {formatMoney(variant.price)} · {formatUnits(variant.stock)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}

// Cliente de la venta (opcional): se busca por nombre, teléfono, DNI o nº de socio
function ClientPicker({ client, onChange }: { client: Client | null; onChange: (client: Client | null) => void }) {
  const [text, setText] = useState("");
  const query = useDebounce(text.trim());
  const { data: results } = useApi<Client[]>(query.length >= 2 ? `/clients?q=${encodeURIComponent(query)}` : null);

  if (client) {
    return (
      <div>
        <p className="mb-1 text-sm font-medium">Cliente</p>
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-medium">
            {client.firstName} {client.lastName} <span className="font-normal text-tinta-suave">(nº {client.memberNumber})</span>
          </p>
          <Button variant="secondary" onClick={() => onChange(null)}>
            Quitar cliente
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Field label="Cliente (opcional)" hint="Déjalo vacío si quien compra no es socio.">
        <Input type="search" placeholder="Nombre, teléfono, DNI o nº de socio" value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      {query.length >= 2 && results && (
        results.length === 0 ? (
          <p className="mt-2 text-sm text-tinta-suave">No hay clientes que coincidan.</p>
        ) : (
          <ul className="mt-2 divide-y divide-linea rounded-lg border border-linea">
            {results.slice(0, 5).map((result) => (
              <li key={result.id}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(result);
                    setText("");
                  }}
                  className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-tiza"
                >
                  <span className="font-medium">
                    {result.lastName}, {result.firstName}
                  </span>
                  <span className="text-sm text-tinta-suave">nº {result.memberNumber}</span>
                </button>
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  );
}
