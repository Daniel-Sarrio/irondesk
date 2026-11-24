import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { sameName } from "../utils/products";
import { updateStock } from "../utils/stock";
import { imageUpload, removeProductImage, saveProductImage } from "../utils/uploads";
import { idParam, optionalText, price, units } from "../utils/validation";

const router = Router();

// El stock no se edita aquí: cambia con las ventas y con POST /:id/stock,
// para que cada cambio quede en el historial.
const variantSchema = z.object({
  name: optionalText,
  price,
  minStock: units,
  active: z.boolean().optional(),
});

// PUT /api/variants/7
router.put("/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const data = variantSchema.parse(req.body);
  const variant = await prisma.productVariant.findUniqueOrThrow({ where: { id } });
  const siblings = await prisma.productVariant.findMany({ where: { productId: variant.productId, id: { not: id } } });

  // Solo un producto con una única variación puede dejarla sin nombre
  if (!data.name && siblings.length > 0) {
    res.status(400).json({
      error: "Datos no válidos",
      details: [{ field: "name", message: "Ponle nombre: este producto tiene más variaciones" }],
    });
    return;
  }
  if (data.name && siblings.some((other) => sameName(other.name, data.name))) {
    res.status(409).json({ error: "Ya hay otra variación con este nombre." });
    return;
  }

  res.json(await prisma.productVariant.update({ where: { id }, data }));
});

// Igual que los productos: con ventas no se borra, se desactiva.
// Sin ventas se borra con su historial de stock.
router.delete("/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const variant = await prisma.productVariant.findUniqueOrThrow({
    where: { id },
    include: { _count: { select: { saleItems: true } } },
  });

  if (variant._count.saleItems > 0) {
    res.status(409).json({ error: "Esta variación tiene ventas. Desactívala en lugar de borrarla." });
    return;
  }
  const siblings = await prisma.productVariant.count({ where: { productId: variant.productId } });
  if (siblings === 1) {
    res.status(409).json({ error: "Es la única variación del producto. Si ya no lo vendes, borra o desactiva el producto." });
    return;
  }

  await prisma.productVariant.delete({ where: { id } });
  await removeProductImage(variant.image);
  res.status(204).end();
});

const stockSchema = z.object({
  mode: z.enum(["add", "set"]),
  quantity: units, // nunca negativo: el stock no puede quedar por debajo de 0
  note: optionalText,
});

// POST /api/variants/7/stock  { mode: "add" | "set", quantity, note? }
router.post("/:id/stock", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const data = stockSchema.parse(req.body);
  res.json(await updateStock(id, data));
});

// GET /api/variants/7/movements  (historial de stock, del más reciente al más antiguo)
router.get("/:id/movements", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const { limit } = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) }).parse(req.query);
  await prisma.productVariant.findUniqueOrThrow({ where: { id } }); // 404 si no existe

  const movements = await prisma.stockMovement.findMany({
    where: { variantId: id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    include: { sale: { select: { id: true, status: true } } },
  });
  res.json(movements);
});

// POST /api/variants/7/image  (multipart/form-data con el campo "image")
router.post("/:id/image", imageUpload, async (req, res) => {
  const id = idParam.parse(req.params.id);
  const before = await prisma.productVariant.findUniqueOrThrow({ where: { id } });
  const image = await saveProductImage(req.file);
  await prisma.productVariant.update({ where: { id }, data: { image } });
  await removeProductImage(before.image);
  res.json({ image });
});

// DELETE /api/variants/7/image  (vuelve a usar la imagen del producto)
router.delete("/:id/image", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const before = await prisma.productVariant.findUniqueOrThrow({ where: { id } });
  await prisma.productVariant.update({ where: { id }, data: { image: null } });
  await removeProductImage(before.image);
  res.status(204).end();
});

export default router;
