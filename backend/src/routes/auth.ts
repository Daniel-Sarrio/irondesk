import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../prisma";
import { config } from "../config";
import { requireAuth } from "../middleware/auth";

const router = Router();

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const cookieOptions = {
  httpOnly: true, // el JavaScript del navegador no puede leer la cookie
  sameSite: "lax" as const,
  secure: config.NODE_ENV === "production", // en producción, solo por HTTPS
};

// Máximo 10 intentos de login cada 15 minutos por IP (frena la fuerza bruta)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { error: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." },
});

const loginSchema = z.object({
  email: z.string().trim().email("Email no válido"),
  password: z.string().min(1, "Escribe la contraseña"),
});

router.post("/login", loginLimiter, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);

  const admin = await prisma.admin.findUnique({ where: { email: email.toLowerCase() } });

  // Mismo mensaje si falla el email o la contraseña, para no dar pistas
  const passwordOk = admin ? await bcrypt.compare(password, admin.passwordHash) : false;
  if (!admin || !passwordOk) {
    res.status(401).json({ error: "Email o contraseña incorrectos" });
    return;
  }

  const token = jwt.sign({ adminId: admin.id }, config.JWT_SECRET, { expiresIn: "7d" });
  res.cookie("token", token, { ...cookieOptions, maxAge: SEVEN_DAYS_MS });
  res.json({ id: admin.id, name: admin.name, email: admin.email });
});

router.post("/logout", (_req, res) => {
  res.clearCookie("token", cookieOptions);
  res.status(204).end();
});

// Devuelve el administrador de la sesión actual (el frontend lo usa al cargar)
router.get("/me", requireAuth, async (_req, res) => {
  const admin = await prisma.admin.findUnique({
    where: { id: res.locals.adminId },
    select: { id: true, name: true, email: true },
  });

  if (!admin) {
    res.clearCookie("token", cookieOptions);
    res.status(401).json({ error: "La sesión no es válida" });
    return;
  }
  res.json(admin);
});

export default router;
