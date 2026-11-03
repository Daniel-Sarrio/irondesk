import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";

// Comprueba la cookie de sesión. Si es válida, guarda el id del administrador
// en res.locals.adminId para que lo usen las rutas.
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.token;

  if (!token) {
    res.status(401).json({ error: "No has iniciado sesión" });
    return;
  }

  try {
    const payload = jwt.verify(token, config.JWT_SECRET) as { adminId: number };
    res.locals.adminId = payload.adminId;
    next();
  } catch {
    res.status(401).json({ error: "La sesión no es válida o ha caducado" });
  }
}
