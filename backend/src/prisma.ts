import { PrismaClient } from "@prisma/client";

// Una única conexión a la base de datos compartida por toda la app
export const prisma = new PrismaClient();
