import { formatMoney } from "./format";
import type { Product, ProductVariant, StockState, Tone } from "./types";

// Estado del stock: el color del disco siempre va con su texto
export const stockInfo: Record<StockState, { label: string; tone: Tone }> = {
  OK: { label: "En stock", tone: "ok" },
  LOW: { label: "Poco stock", tone: "warn" },
  OUT: { label: "Agotado", tone: "bad" },
};

// Las imágenes las sirve el backend en /api/uploads/products (con sesión iniciada)
export function imageUrl(filename: string | null | undefined): string | null {
  return filename ? `/api/uploads/products/${encodeURIComponent(filename)}` : null;
}

// Una variación sin imagen usa la del producto
export function variantImage(variant: ProductVariant, product: Product): string | null {
  return imageUrl(variant.image ?? product.image);
}

// "12,00 €" si hay un solo precio, "desde 12,00 €" si hay varios
export function priceRange(product: Pick<Product, "minPrice" | "maxPrice">): string {
  if (product.minPrice === null || product.maxPrice === null) return "Sin precio";
  if (product.minPrice === product.maxPrice) return formatMoney(product.minPrice);
  return `desde ${formatMoney(product.minPrice)}`;
}

// "Creatina 1 kg", o solo "Shaker" si no tiene nombre de variación
export function itemName(productName: string, variantName: string | null): string {
  return variantName ? `${productName} ${variantName}` : productName;
}

// "1 unidad", "3 unidades"
export function formatUnits(count: number): string {
  return count === 1 ? "1 unidad" : `${count} unidades`;
}

// Precio × cantidad, sumado en céntimos para que no salgan decimales raros
export function linesTotal(lines: { price: string | number; quantity: number }[]): number {
  const cents = lines.reduce((sum, line) => sum + Math.round(Number(line.price) * 100) * line.quantity, 0);
  return cents / 100;
}

// ---------- Imágenes ----------

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB, igual que el backend

// Comprueba la imagen antes de subirla. Devuelve el error o null si vale.
// (El backend lo vuelve a comprobar mirando el contenido del archivo.)
export function checkImageFile(file: { type: string; size: number }): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return "Solo se admiten imágenes JPEG, PNG o WEBP.";
  if (file.size > MAX_IMAGE_BYTES) {
    const mb = (file.size / 1024 / 1024).toFixed(1).replace(".", ",");
    return `La imagen pesa ${mb} MB y el máximo son 3 MB. Elige otra más pequeña.`;
  }
  return null;
}
