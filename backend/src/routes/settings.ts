import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { optionalEmail, optionalText } from "../utils/validation";

const router = Router();

// NIF o CIF: 9 letras o números ("B12345678", "12345678Z"). Se guarda en
// mayúsculas y sin espacios ni guiones. No se comprueba la letra de control:
// solo que tenga la forma correcta.
const taxId = z
  .string()
  .transform((value) => value.replace(/[\s.-]/g, "").toUpperCase())
  .refine((value) => value === "" || /^[A-Z0-9]{9}$/.test(value), "El NIF o CIF tiene 9 letras o números")
  .transform((value) => (value === "" ? null : value))
  .nullish();

const settingsSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(100),
  legalName: optionalText,
  taxId,
  address: optionalText,
  phone: optionalText,
  email: optionalEmail,
});

// GET /api/settings  (datos del gimnasio: salen en los tickets)
router.get("/", async (_req, res) => {
  const settings = await prisma.gymSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1, name: "Mi gimnasio" } });
  res.json(settings);
});

// PUT /api/settings
router.put("/", async (req, res) => {
  const data = settingsSchema.parse(req.body);
  const settings = await prisma.gymSettings.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });
  res.json(settings);
});

export default router;
