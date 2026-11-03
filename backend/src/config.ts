import { z } from "zod";

// Valida las variables de entorno al arrancar: si falta algo, avisa con claridad
// en lugar de fallar más tarde con un error raro.
// (DATABASE_URL la lee Prisma directamente.)
const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  JWT_SECRET: z.string().min(16, "debe tener al menos 16 caracteres"),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error("Configuración no válida en el archivo .env:");
  for (const issue of result.error.issues) {
    console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const config = result.data;
