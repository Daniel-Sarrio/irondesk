import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import { HttpError } from "../middleware/errors";

// Imágenes de los productos: backend/uploads/products/<nombre aleatorio>.<ext>
// En la base de datos solo se guarda el nombre del archivo.
export const PRODUCT_IMAGES_DIR = path.join(__dirname, "..", "..", "uploads", "products");

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB

// multer lee el archivo de un formulario multipart/form-data (express.json no
// sabe hacerlo). Se guarda en memoria y no en disco para poder comprobarlo
// antes de escribir nada: si no es una imagen válida, nunca llega al disco.
export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
}).single("image");

/**
 * Tipo real de la imagen según sus primeros bytes ("firma" del formato), sin
 * fiarse de la extensión ni del tipo que dice el navegador: un .png que en
 * realidad es texto no pasa. Solo JPEG, PNG y WEBP; nada de SVG (puede llevar
 * scripts dentro).
 */
export function detectImageType(bytes: Buffer): "jpg" | "png" | "webp" | null {
  const startsWith = (signature: number[], offset = 0) =>
    bytes.length >= offset + signature.length && signature.every((byte, i) => bytes[offset + i] === byte);

  if (startsWith([0xff, 0xd8, 0xff])) return "jpg";
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  // "RIFF" + 4 bytes de tamaño + "WEBP"
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) return "webp";
  return null;
}

// Guarda la imagen subida con un nombre aleatorio (nunca el original) y lo devuelve
export async function saveProductImage(file: Express.Multer.File | undefined): Promise<string> {
  if (!file) throw new HttpError(400, "Elige una imagen para subir.");
  const type = detectImageType(file.buffer);
  if (!type) throw new HttpError(400, "El archivo no es una imagen JPEG, PNG o WEBP.");

  const filename = `${randomUUID()}.${type}`;
  await fs.promises.writeFile(path.join(PRODUCT_IMAGES_DIR, filename), file.buffer);
  return filename;
}

// Borra una imagen del disco. Si ya no estaba, no pasa nada.
export async function removeProductImage(filename: string | null | undefined) {
  if (!filename) return;
  // basename: por si acaso, nunca se sale de la carpeta de imágenes
  await fs.promises.rm(path.join(PRODUCT_IMAGES_DIR, path.basename(filename)), { force: true });
}

export function ensureUploadDirs() {
  fs.mkdirSync(PRODUCT_IMAGES_DIR, { recursive: true });
}
