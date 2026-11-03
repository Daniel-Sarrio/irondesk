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
