import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

// Un único sitio donde se convierten los errores en respuestas.
// Express 5 envía aquí automáticamente los errores de las rutas async,
// así que en las rutas no hace falta try/catch.
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  // Datos del formulario incorrectos
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Datos no válidos",
      details: err.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  // JSON mal formado en el cuerpo de la petición
  if (err instanceof SyntaxError) {
    res.status(400).json({ error: "El JSON enviado no es válido" });
    return;
  }

  // Errores conocidos de Prisma
  const code = typeof err === "object" && err !== null && "code" in err ? String(err.code) : null;
  if (code === "P2025") {
    res.status(404).json({ error: "No se ha encontrado el registro" });
    return;
  }
  if (code === "P2002") {
    res.status(409).json({ error: "Ya existe un registro con esos datos" });
    return;
  }
  // Se apunta a algo que no existe (por ejemplo, un pago para un cliente borrado)
  if (code === "P2003") {
    res.status(400).json({ error: "El cliente o el registro relacionado ya no existe. Recarga la página." });
    return;
  }

  console.error(err);
  res.status(500).json({ error: "Error interno del servidor" });
}
