import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { sameName, withSummary, withVariants } from "../utils/products";
import { TAX_RATES } from "../utils/tickets";
import { imageUpload, removeProductImage, saveProductImage } from "../utils/uploads";
import { idParam, optionalText, price, units } from "../utils/validation";

const router = Router();

const productSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(100, "Como mucho 100 caracteres"),
  description: optionalText,
  category: optionalText, // texto libre; el formulario sugiere las ya usadas
  active: z.boolean().optional(),
  // IVA en %. Si no se envía: al crear, 21 %; al editar, no cambia
  taxRate: z.coerce
    .number()
    .refine((rate) => TAX_RATES.includes(rate), "El IVA tiene que ser 21, 10, 4 o 0 %")
    .optional(),
});

const newVariantSchema = z.object({
  name: optionalText, // null si el producto no tiene variaciones
  price,
  stock: units.default(0), // stock inicial
  minStock: units.default(0),
});

// Crear un producto con sus variaciones en la misma petición.
// Un producto sin variaciones reales lleva una sola, sin nombre.
const createSchema = productSchema
  .extend({ variants: z.array(newVariantSchema).min(1, "Añade al menos una variación").max(30) })
  .superRefine((product, ctx) => {
    if (product.variants.length < 2) return;
    product.variants.forEach((variant, index) => {
      if (!variant.name) {
        ctx.addIssue({ code: "custom", path: ["variants", index, "name"], message: "Ponle nombre a cada variación" });
      } else if (product.variants.slice(0, index).some((other) => sameName(other.name, variant.name))) {
        ctx.addIssue({ code: "custom", path: ["variants", index, "name"], message: "Ya hay otra variación con este nombre" });
      }
    });
  });

// GET /api/products  (todos, también los desactivados, con sus variaciones)
router.get("/", async (_req, res) => {
  const products = await prisma.product.findMany({ orderBy: { name: "asc" }, include: withVariants });
  res.json(products.map(withSummary));
});

// GET /api/products/3
router.get("/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const product = await prisma.product.findUniqueOrThrow({ where: { id }, include: withVariants });
  res.json(withSummary(product));
});

// POST /api/products  { name, ..., variants: [{ name, price, stock, minStock }] }
// El stock inicial queda en el historial como mercancía recibida.
router.post("/", async (req, res) => {
  const { variants, ...data } = createSchema.parse(req.body);

  const product = await prisma.product.create({
    data: {
      ...data,
      variants: {
        create: variants.map((variant) => ({
          ...variant,
          movements: variant.stock > 0 ? { create: { change: variant.stock, reason: "RESTOCK", note: "Stock inicial" } } : undefined,
        })),
      },
    },
    include: withVariants,
  });

  res.status(201).json(withSummary(product));
});

// PUT /api/products/3  (solo los datos del producto; las variaciones tienen sus propias rutas)
router.put("/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const data = productSchema.parse(req.body);
  const product = await prisma.product.update({ where: { id }, data, include: withVariants });
  res.json(withSummary(product));
});

// Un producto con ventas no se borra (se perdería el historial): se desactiva
// con PUT { active: false }, igual que los planes. Sin ventas, se borra con sus
// variaciones y su historial de stock.
router.delete("/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const product = await prisma.product.findUniqueOrThrow({ where: { id }, include: { variants: true } });

  const sales = await prisma.saleItem.count({ where: { variant: { productId: id } } });
  if (sales > 0) {
    res.status(409).json({ error: "Este producto tiene ventas. Desactívalo en lugar de borrarlo." });
    return;
  }

  await prisma.product.delete({ where: { id } });
  // Sus imágenes ya no las usa nadie
  await removeProductImage(product.image);
  for (const variant of product.variants) await removeProductImage(variant.image);
  res.status(204).end();
});

// POST /api/products/3/image  (multipart/form-data con el campo "image")
// Sustituye la imagen anterior, que se borra del disco.
router.post("/:id/image", imageUpload, async (req, res) => {
  const id = idParam.parse(req.params.id);
  const before = await prisma.product.findUniqueOrThrow({ where: { id } });
  const image = await saveProductImage(req.file);
  await prisma.product.update({ where: { id }, data: { image } });
  await removeProductImage(before.image);
  res.json({ image });
});

// DELETE /api/products/3/image
router.delete("/:id/image", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const before = await prisma.product.findUniqueOrThrow({ where: { id } });
  await prisma.product.update({ where: { id }, data: { image: null } });
  await removeProductImage(before.image);
  res.status(204).end();
});

// POST /api/products/3/variants  (añadir una variación a un producto que ya existe)
router.post("/:id/variants", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const data = newVariantSchema
    .extend({ name: z.string().trim().min(1, "Ponle nombre a la variación").max(60, "Como mucho 60 caracteres") })
    .parse(req.body);

  const siblings = await prisma.productVariant.findMany({ where: { productId: id } });
  if (siblings.length === 0) await prisma.product.findUniqueOrThrow({ where: { id } }); // 404 si no existe

  // Si el producto tenía una sola variación sin nombre (un producto simple),
  // primero hay que ponerle nombre para poder distinguirlas.
  if (siblings.some((variant) => variant.name === null)) {
    res.status(409).json({ error: "Ponle nombre a la variación actual antes de añadir otra (por ejemplo, «Normal»)." });
    return;
  }
  if (siblings.some((variant) => sameName(variant.name, data.name))) {
    res.status(409).json({ error: "Ya hay otra variación con este nombre." });
    return;
  }

  const variant = await prisma.productVariant.create({
    data: {
      ...data,
      productId: id,
      movements: data.stock > 0 ? { create: { change: data.stock, reason: "RESTOCK", note: "Stock inicial" } } : undefined,
    },
  });
  res.status(201).json(variant);
});

export default router;
