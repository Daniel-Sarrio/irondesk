import type { Product, ProductVariant } from "@prisma/client";

// Estado del stock de una variación:
//   OUT  agotado (0 unidades)
//   LOW  poco stock (quedan minStock o menos)
//   OK   en stock
export type StockState = "OUT" | "LOW" | "OK";

export function stockState(stock: number, minStock: number): StockState {
  if (stock <= 0) return "OUT";
  if (stock <= minStock) return "LOW";
  return "OK";
}

// Nombre a mostrar: "Creatina 1 kg", o solo "Shaker" si no tiene variaciones
export function displayName(productName: string, variantName: string | null): string {
  return variantName ? `${productName} ${variantName}` : productName;
}

type VariantWithSales = ProductVariant & { _count: { saleItems: number } };

/**
 * Añade a un producto lo que se calcula a partir de sus variaciones: stock total,
 * precio mínimo y máximo, estado y si tiene ventas. Solo cuentan las variaciones
 * activas (una variación desactivada ya no se vende).
 * Estado del producto: agotado si no queda nada; poco stock si alguna variación
 * está agotada o por debajo del mínimo; en stock si todas van bien.
 */
export function withSummary(product: Product & { variants: VariantWithSales[] }) {
  const variants = product.variants.map(({ _count, ...variant }) => ({
    ...variant,
    displayName: displayName(product.name, variant.name),
    state: stockState(variant.stock, variant.minStock),
    salesCount: _count.saleItems,
  }));
  const active = variants.filter((variant) => variant.active);
  const prices = active.map((variant) => Number(variant.price));
  const totalStock = active.reduce((sum, variant) => sum + variant.stock, 0);

  let state: StockState = "OK";
  if (totalStock === 0) state = "OUT";
  else if (active.some((variant) => variant.state !== "OK")) state = "LOW";

  return {
    ...product,
    variants,
    totalStock,
    state,
    minPrice: prices.length > 0 ? Math.min(...prices) : null,
    maxPrice: prices.length > 0 ? Math.max(...prices) : null,
    hasSales: variants.some((variant) => variant.salesCount > 0),
  };
}

// Para pedir a Prisma un producto con sus variaciones (y cuántas ventas tiene cada una)
export const withVariants = {
  variants: {
    orderBy: { id: "asc" },
    include: { _count: { select: { saleItems: true } } },
  },
} as const;

// Dos variaciones del mismo producto no pueden llamarse igual ("1 kg" y "1 KG")
export function sameName(a?: string | null, b?: string | null): boolean {
  return (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
}
