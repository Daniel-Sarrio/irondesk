import { z } from "zod";

// Piezas reutilizables para validar los datos que llegan de los formularios.
// Un campo vacío ("") se guarda como null en la base de datos.

export const optionalText = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .nullish();

export const optionalEmail = z
  .string()
  .trim()
  .email("Email no válido")
  .or(z.literal(""))
  .transform((value) => (value === "" ? null : value))
  .nullish();

export const optionalDate = z.preprocess(
  (value) => (value === "" ? null : value),
  z.coerce.date().nullish(),
);

// Id que llega en la URL (/clients/12)
export const idParam = z.coerce.number().int().positive();

export const paymentMethod = z.enum(["CASH", "CARD", "TRANSFER"]);

// Dinero en euros: como mucho 2 decimales (céntimos) y un tope razonable para
// un gimnasio. Sin esto, 10,005 se redondearía sin avisar y un número enorme
// no cabría en la base de datos.
const MAX_EUROS = 99_999.99;
const hasCents = (value: number) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

// Precio de un plan (puede ser 0, por ejemplo un plan de prueba gratis)
export const price = z.coerce
  .number()
  .min(0, "El precio no puede ser negativo")
  .max(MAX_EUROS, "El máximo es 99.999,99 €")
  .refine(hasCents, "Como mucho 2 decimales");

// Unidades de un artículo (stock, mínimo de aviso, cantidad vendida...):
// siempre un número entero, nunca negativo
export const units = z.coerce
  .number()
  .int("Tiene que ser un número entero")
  .min(0, "No puede ser negativo")
  .max(100_000, "El máximo es 100.000");

// Importe de un pago (siempre mayor que 0)
export const amount = z.coerce
  .number()
  .positive("El importe debe ser mayor que 0")
  .max(MAX_EUROS, "El máximo es 99.999,99 €")
  .refine(hasCents, "Como mucho 2 decimales");
