"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApi } from "@/lib/hooks";
import { formatUnits, imageUrl, priceRange, stockInfo } from "@/lib/products";
import { matchesSearch } from "@/lib/search";
import type { Product } from "@/lib/types";
import { ProductForm } from "@/components/ProductForm";
import { ProductImage } from "@/components/ProductImage";
import {
  Button,
  Choice,
  EmptyState,
  ErrorNote,
  Field,
  Input,
  Loading,
  Modal,
  PageHeader,
  Select,
  Status,
} from "@/components/ui";
import { IconBox, IconPlus } from "@/components/icons";

const stockFilters = [
  { value: "", label: "Todos" },
  { value: "low", label: "Poco stock o agotados" },
];

export default function ProductosPage() {
  const router = useRouter();
  const { data: products, error } = useApi<Product[]>("/products");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [stock, setStock] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [creating, setCreating] = useState(false);

  const categories = [...new Set((products ?? []).map((p) => p.category).filter((c): c is string => Boolean(c)))].sort(
    (a, b) => a.localeCompare(b, "es"),
  );
  const hasFilters = Boolean(search.trim() || category || stock);

  const shown = (products ?? []).filter(
    (product) =>
      (showInactive || product.active) &&
      (!category || product.category === category) &&
      (!stock || product.state !== "OK") &&
      matchesSearch(`${product.name} ${product.category ?? ""} ${product.variants.map((v) => v.name ?? "").join(" ")}`, search),
  );

  function clearFilters() {
    setSearch("");
    setCategory("");
    setStock("");
  }

  return (
    <>
      <PageHeader
        title="Productos"
        subtitle="El inventario del gimnasio: lo que se vende en recepción."
        icon={<IconBox />}
        actions={
          <Button onClick={() => setCreating(true)} icon={<IconPlus />}>
            Añadir producto
          </Button>
        }
      />

      {error ? (
        <ErrorNote message={error} />
      ) : !products ? (
        <Loading />
      ) : products.length === 0 ? (
        <EmptyState
          title="Aún no hay productos"
          icon={<IconBox />}
          action={
            <Button onClick={() => setCreating(true)} icon={<IconPlus />}>
              Añadir el primero
            </Button>
          }
        >
          Añade lo que vendes en recepción (suplementos, bebidas, accesorios) para llevar el stock y registrar las ventas.
        </EmptyState>
      ) : (
        <>
          <section aria-label="Filtros" className="mb-5 space-y-3">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
              <Field label="Buscar">
                <Input type="search" placeholder="Nombre, variación o categoría" value={search} onChange={(e) => setSearch(e.target.value)} />
              </Field>
              <Field label="Categoría">
                <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="">Todas</option>
                  {categories.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label="Filtrar por stock" className="flex flex-wrap gap-2">
                {stockFilters.map((filter) => (
                  <Button
                    key={filter.value}
                    variant={stock === filter.value ? "primary" : "secondary"}
                    aria-pressed={stock === filter.value}
                    onClick={() => setStock(filter.value)}
                  >
                    {filter.label}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <Choice
                  type="checkbox"
                  label="Ver desactivados"
                  checked={showInactive}
                  onChange={(e) => setShowInactive(e.target.checked)}
                />
                {hasFilters && (
                  <Button variant="link" onClick={clearFilters}>
                    Quitar filtros
                  </Button>
                )}
              </div>
            </div>
          </section>

          {shown.length === 0 ? (
            <EmptyState
              title="No hay productos con estos filtros"
              icon={<IconBox />}
              action={
                <Button variant="secondary" onClick={clearFilters}>
                  Quitar filtros
                </Button>
              }
            />
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
              {shown.map((product) => (
                <li key={product.id}>
                  <ProductCard product={product} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {creating && (
        <Modal title="Añadir producto" onClose={() => setCreating(false)} wide>
          <ProductForm
            categories={categories}
            onCancel={() => setCreating(false)}
            onSaved={(id, warning) =>
              router.push(`/productos/${id}${warning ? `?aviso=${encodeURIComponent(warning)}` : ""}`)
            }
          />
        </Modal>
      )}
    </>
  );
}

function ProductCard({ product }: { product: Product }) {
  const info = stockInfo[product.state];
  return (
    <Link
      href={`/productos/${product.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-lg border border-linea bg-papel transition-colors hover:border-tinta-suave/50"
    >
      <ProductImage
        src={imageUrl(product.image)}
        alt={product.name}
        className="w-full border-b border-linea transition-opacity group-hover:opacity-90"
      />
      <div className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
        {product.category && <p className="text-xs font-semibold uppercase tracking-wider text-tinta-suave">{product.category}</p>}
        <p className="font-display text-xl font-semibold leading-tight group-hover:text-hierro">{product.name}</p>
        <p className="font-medium">{priceRange(product)}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-2 text-sm">
          {product.active ? <Status tone={info.tone}>{info.label}</Status> : <Status tone="neutral">Desactivado</Status>}
          <span className="text-tinta-suave">{formatUnits(product.totalStock)}</span>
        </div>
      </div>
    </Link>
  );
}
