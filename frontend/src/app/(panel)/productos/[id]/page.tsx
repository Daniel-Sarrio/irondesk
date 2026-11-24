"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { ReactNode } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { formatDateTime, formatMoney } from "@/lib/format";
import { formatUnits, imageUrl, priceRange, stockInfo, variantImage } from "@/lib/products";
import type { Product, ProductVariant, StockMovement, StockReason } from "@/lib/types";
import { ProductForm } from "@/components/ProductForm";
import { ProductImage } from "@/components/ProductImage";
import { SaleModal } from "@/components/SaleModal";
import { StockForm, VariantForm } from "@/components/VariantForms";
import {
  Button,
  buttonClass,
  card,
  EmptyState,
  ErrorNote,
  Field,
  Loading,
  Modal,
  SectionTitle,
  Select,
  Status,
  SuccessNote,
  TableWrap,
  td,
  th,
  tr,
} from "@/components/ui";
import { IconArrowLeft, IconBag, IconBox, IconClock, IconEdit, IconPlus, IconPower, IconStack, IconTrash } from "@/components/icons";

// Qué ventana está abierta
type Dialog =
  | { kind: "edit" }
  | { kind: "sell"; variant: ProductVariant }
  | { kind: "stock"; variant: ProductVariant }
  | { kind: "variant"; variant?: ProductVariant } // sin variant: añadir una nueva
  | { kind: "delete" };

export default function ProductoDetallePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: product, error, reload } = useApi<Product>(`/products/${id}`);
  const { data: allProducts } = useApi<Product[]>("/products"); // para sugerir categorías
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null); // variación del historial
  const [historyKey, setHistoryKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(searchParams.get("aviso"));

  if (error) {
    return (
      <div className="space-y-4">
        <ErrorNote message={error} />
        <Link href="/productos" className={buttonClass("link")}>
          <IconArrowLeft />
          Volver a productos
        </Link>
      </div>
    );
  }
  if (!product) return <Loading />;

  const categories = [...new Set((allProducts ?? []).map((p) => p.category).filter((c): c is string => Boolean(c)))];
  const selected = product.variants.find((v) => v.id === selectedId) ?? product.variants[0];
  const hasVersions = product.variants.length > 1 || product.variants[0]?.name !== null;
  const info = stockInfo[product.state];

  // Después de cualquier cambio: cerrar la ventana, recargar y avisar
  function done(message?: string) {
    setDialog(null);
    setActionError(null);
    setNotice(message ?? null);
    reload();
    setHistoryKey((key) => key + 1);
  }

  async function toggleActive() {
    if (!product) return;
    setActionError(null);
    try {
      await api.put(`/products/${product.id}`, {
        name: product.name,
        description: product.description ?? "",
        category: product.category ?? "",
        active: !product.active,
      });
      done(product.active ? "Producto desactivado: ya no se puede vender." : "Producto activado.");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
    }
  }

  async function remove() {
    if (!product) return;
    try {
      await api.delete(`/products/${product.id}`);
      router.replace("/productos");
    } catch (err) {
      setDialog(null);
      setActionError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
    }
  }

  return (
    <>
      <Link href="/productos" className={`${buttonClass("link")} mb-4`}>
        <IconArrowLeft />
        Volver a productos
      </Link>

      <div className="space-y-3">
        {notice && <SuccessNote message={notice} onClose={() => setNotice(null)} />}
        {actionError && <ErrorNote message={actionError} />}
      </div>

      {/* Imagen grande y datos del producto */}
      <section className={`${card} mt-3 grid gap-5 p-4 sm:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] sm:p-6`}>
        <ProductImage src={imageUrl(product.image)} alt={product.name} lazy={false} className="w-full rounded-lg border border-linea" />
        <div className="flex min-w-0 flex-col gap-3">
          {product.category && <p className="text-sm font-semibold uppercase tracking-wider text-tinta-suave">{product.category}</p>}
          <h1 className="font-display text-4xl font-semibold leading-none tracking-tight">{product.name}</h1>
          {product.description && <p className="text-tinta-suave">{product.description}</p>}
          <dl className="grid grid-cols-2 gap-3 sm:max-w-md">
            <Data label="Precio">{priceRange(product)}</Data>
            <Data label="Stock total">{formatUnits(product.totalStock)}</Data>
            <Data label="Estado">
              {product.active ? <Status tone={info.tone}>{info.label}</Status> : <Status tone="neutral">Desactivado</Status>}
            </Data>
          </dl>
          <div className="mt-auto flex flex-wrap gap-2 pt-2">
            <Button variant="secondary" icon={<IconEdit />} onClick={() => setDialog({ kind: "edit" })}>
              Editar producto
            </Button>
            <Button variant="secondary" icon={<IconPower />} onClick={toggleActive}>
              {product.active ? "Desactivar" : "Activar"}
            </Button>
            {product.hasSales ? (
              <p className="self-center text-sm text-tinta-suave">Tiene ventas: no se puede borrar, solo desactivar.</p>
            ) : (
              <Button variant="danger" icon={<IconTrash />} onClick={() => setDialog({ kind: "delete" })}>
                Borrar producto
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Variaciones */}
      <section className="mt-10">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <SectionTitle icon={<IconStack />}>{hasVersions ? "Variaciones" : "Precio y stock"}</SectionTitle>
          <Button variant="secondary" icon={<IconPlus />} onClick={() => setDialog({ kind: "variant" })}>
            Añadir variación
          </Button>
        </div>
        <VariantTable
          product={product}
          onSell={(variant) => setDialog({ kind: "sell", variant })}
          onStock={(variant) => setDialog({ kind: "stock", variant })}
          onEdit={(variant) => setDialog({ kind: "variant", variant })}
        />
      </section>

      {/* Historial de stock */}
      {selected && (
        <section className="mt-10">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <SectionTitle icon={<IconClock />}>Historial de stock</SectionTitle>
            {product.variants.length > 1 && (
              <div className="w-full sm:w-64">
                <Field label="Variación">
                  <Select value={selected.id} onChange={(e) => setSelectedId(Number(e.target.value))}>
                    {product.variants.map((variant) => (
                      <option key={variant.id} value={variant.id}>
                        {variant.name ?? variant.displayName}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            )}
          </div>
          <StockHistory key={`${selected.id}-${historyKey}`} variant={selected} />
        </section>
      )}

      {dialog?.kind === "edit" && (
        <Modal title="Editar producto" onClose={() => setDialog(null)}>
          <ProductForm
            product={product}
            categories={categories}
            onCancel={() => setDialog(null)}
            onSaved={() => done("Producto guardado.")}
          />
        </Modal>
      )}
      {dialog?.kind === "sell" && (
        <SaleModal initialVariantId={dialog.variant.id} onClose={() => setDialog(null)} onSold={(message) => done(message)} />
      )}
      {dialog?.kind === "stock" && (
        <Modal title="Actualizar stock" onClose={() => setDialog(null)}>
          <StockForm variant={dialog.variant} onCancel={() => setDialog(null)} onSaved={(message) => done(message)} />
        </Modal>
      )}
      {dialog?.kind === "variant" && (
        <Modal title={dialog.variant ? `Editar ${dialog.variant.displayName}` : "Añadir variación"} onClose={() => setDialog(null)}>
          <VariantForm
            product={product}
            variant={dialog.variant}
            onCancel={() => setDialog(null)}
            onSaved={() => done(dialog.variant ? "Variación guardada." : "Variación añadida.")}
          />
        </Modal>
      )}
      {dialog?.kind === "delete" && (
        <Modal title="Borrar producto" onClose={() => setDialog(null)}>
          <p>
            Se borrará <strong>{product.name}</strong> con todas sus variaciones, sus imágenes y su historial de stock. No se
            puede deshacer.
          </p>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Cancelar
            </Button>
            <Button variant="danger" icon={<IconTrash />} onClick={remove}>
              Borrar producto
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}

function Data({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-tinta-suave">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

// Tabla en pantallas muy anchas y tarjetas en tablet y móvil (en recepción se usa también con tablet o móvil)
// Celdas algo más estrechas que las normales para que quepan los tres botones
const cell = td.replace("px-4", "px-3");
const head = th.replace("px-4", "px-3");
function VariantTable({
  product,
  onSell,
  onStock,
  onEdit,
}: {
  product: Product;
  onSell: (variant: ProductVariant) => void;
  onStock: (variant: ProductVariant) => void;
  onEdit: (variant: ProductVariant) => void;
}) {
  const canSell = (variant: ProductVariant) => product.active && variant.active && variant.stock > 0;

  function state(variant: ProductVariant) {
    if (!variant.active) return <Status tone="neutral">Desactivada</Status>;
    const info = stockInfo[variant.state];
    return <Status tone={info.tone}>{info.label}</Status>;
  }

  function actions(variant: ProductVariant, wrap = true) {
    return (
      <div className={`flex justify-end gap-2 ${wrap ? "flex-wrap" : ""}`}>
        <Button
          icon={<IconBag />}
          disabled={!canSell(variant)}
          title={canSell(variant) ? undefined : "Sin stock o desactivado"}
          onClick={() => onSell(variant)}
        >
          Vender
        </Button>
        <Button variant="secondary" icon={<IconBox />} onClick={() => onStock(variant)}>
          Actualizar stock
        </Button>
        <Button variant="secondary" icon={<IconEdit />} onClick={() => onEdit(variant)}>
          Editar
        </Button>
      </div>
    );
  }

  const name = (variant: ProductVariant) => variant.name ?? <span className="text-tinta-suave">Única</span>;

  return (
    <>
      <div className="hidden xl:block">
        <TableWrap>
          <thead>
            <tr>
              <th className={head}>Variación</th>
              <th className={`${head} text-right`}>Precio</th>
              <th className={`${head} text-right`}>Stock</th>
              <th className={`${head} text-right`}>Aviso con</th>
              <th className={head}>Estado</th>
              <th className={head}>
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {product.variants.map((variant) => (
              <tr key={variant.id} className={`${tr} ${variant.active ? "" : "text-tinta-suave"}`}>
                <td className={cell}>
                  <div className="flex items-center gap-3">
                    <ProductImage src={variantImage(variant, product)} alt={variant.displayName} className="w-10 flex-none rounded" />
                    <span className="whitespace-nowrap font-medium">{name(variant)}</span>
                  </div>
                </td>
                <td className={`${cell} text-right font-medium`}>{formatMoney(variant.price)}</td>
                <td className={`${cell} text-right`}>{variant.stock}</td>
                <td className={`${cell} text-right`}>{variant.minStock}</td>
                <td className={cell}>{state(variant)}</td>
                <td className={cell}>{actions(variant, false)}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </div>

      <ul className="grid gap-3 md:grid-cols-2 xl:hidden">
        {product.variants.map((variant) => (
          <li key={variant.id} className={`${card} p-4`}>
            <div className="flex items-start gap-3">
              <ProductImage src={variantImage(variant, product)} alt={variant.displayName} className="w-14 flex-none rounded" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{name(variant)}</p>
                <p className="text-sm">
                  {formatMoney(variant.price)} · {formatUnits(variant.stock)}
                  <span className="text-tinta-suave"> · aviso con {variant.minStock}</span>
                </p>
                <div className="mt-1 text-sm">{state(variant)}</div>
              </div>
            </div>
            <div className="mt-3">{actions(variant)}</div>
          </li>
        ))}
      </ul>
    </>
  );
}

const reasonLabel: Record<StockReason, string> = {
  SALE: "Venta",
  RESTOCK: "Mercancía recibida",
  ADJUSTMENT: "Recuento",
  VOID: "Venta anulada",
  RETURN: "Devolución",
};

function StockHistory({ variant }: { variant: ProductVariant }) {
  const { data: movements, error } = useApi<StockMovement[]>(`/variants/${variant.id}/movements`);

  if (error) return <ErrorNote message={error} />;
  if (!movements) return <Loading />;
  if (movements.length === 0) {
    return (
      <EmptyState title="Sin movimientos" icon={<IconClock />}>
        Aquí verás cada venta, mercancía recibida y recuento de esta variación.
      </EmptyState>
    );
  }

  return (
    <TableWrap>
      <thead>
        <tr>
          <th className={th}>Fecha</th>
          <th className={th}>Motivo</th>
          <th className={`${th} text-right`}>Cambio</th>
          <th className={th}>Nota</th>
        </tr>
      </thead>
      <tbody>
        {movements.map((movement) => (
          <tr key={movement.id} className={tr}>
            <td className={`${td} whitespace-nowrap`}>{formatDateTime(movement.createdAt)}</td>
            <td className={td}>
              {reasonLabel[movement.reason]}
              {movement.saleId && <span className="text-tinta-suave"> nº {movement.saleId}</span>}
            </td>
            <td className={`${td} text-right font-medium ${movement.change < 0 ? "text-rojo-tinta" : movement.change > 0 ? "text-verde-tinta" : ""}`}>
              {movement.change > 0 ? `+${movement.change}` : movement.change === 0 ? "Sin cambios" : movement.change}
            </td>
            <td className={`${td} text-tinta-suave`}>{movement.note ?? ""}</td>
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );
}
