import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { config } from "./config";
import { prisma } from "./prisma";
import { requireAuth } from "./middleware/auth";
import { errorHandler } from "./middleware/errors";
import { ensureUploadDirs, PRODUCT_IMAGES_DIR } from "./utils/uploads";
import authRoutes from "./routes/auth";
import clientRoutes from "./routes/clients";
import planRoutes from "./routes/plans";
import membershipRoutes from "./routes/memberships";
import paymentRoutes from "./routes/payments";
import dashboardRoutes from "./routes/dashboard";
import productRoutes from "./routes/products";
import variantRoutes from "./routes/variants";
import saleRoutes from "./routes/sales";
import cashRoutes from "./routes/cash";
import settingsRoutes from "./routes/settings";

export const app = express();

// Detrás de un proxy (Caddy, nginx...) hay que fiarse de él para ver la IP real
if (config.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

app.use(helmet()); // cabeceras de seguridad
app.use(express.json());
app.use(cookieParser());

// Ruta pública: comprueba que el servidor y la base de datos responden
app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", database: "up" });
  } catch {
    res.status(500).json({ status: "error", database: "down" });
  }
});

// Login y logout (públicos; /me se protege dentro del propio archivo)
app.use("/api/auth", authRoutes);

// Todo lo que está debajo exige haber iniciado sesión
app.use("/api", requireAuth);
app.use("/api/clients", clientRoutes);
app.use("/api/plans", planRoutes);
app.use("/api/memberships", membershipRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/products", productRoutes);
app.use("/api/variants", variantRoutes);
app.use("/api/sales", saleRoutes);
app.use("/api/cash", cashRoutes);
app.use("/api/settings", settingsRoutes);

// Imágenes de los productos. Están detrás de requireAuth (solo las ve quien ha
// iniciado sesión) y pasan por el rewrite de Next.js como el resto de /api.
// Sus nombres son aleatorios y no se reutilizan, así que el navegador puede
// guardarlas en caché sin miedo a ver una imagen vieja.
ensureUploadDirs();
app.use("/api/uploads/products", express.static(PRODUCT_IMAGES_DIR, { maxAge: "30d", immutable: true, index: false }));

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Ruta no encontrada" });
});

app.use(errorHandler);
