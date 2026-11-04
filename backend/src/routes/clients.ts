import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { startOfToday } from "../utils/dates";
import { clientState } from "../utils/memberships";
import { createRenewal, renews } from "../utils/renewals";
import { normalizeForSearch } from "../utils/search";
import { idParam, optionalDate, optionalEmail, optionalText } from "../utils/validation";

const router = Router();

const clientSchema = z.object({
  firstName: z.string().trim().min(1, "El nombre es obligatorio"),
  lastName: z.string().trim().min(1, "Los apellidos son obligatorios"),
  email: optionalEmail,
  phone: optionalText,
  dni: optionalText,
  birthDate: optionalDate,
  notes: optionalText,
  consentGiven: z.boolean().optional(), // consentimiento RGPD firmado
});

const listQuery = z.object({
  q: z.string().trim().optional(),
  status: z.enum(["active", "expired", "inactive"]).optional(),
});

type LastMembership = { endDate: Date; autoRenew: boolean; plan: { autoRenew: boolean; active: boolean } };

// Añade el estado calculado (activo, por caducar, caducado...) a un cliente.
// Se espera que el cliente venga con su última membresía (y su plan) en memberships[0].
function withState<T extends { status: "ACTIVE" | "INACTIVE"; memberships: LastMembership[] }>(client: T) {
  const last = client.memberships[0];
  const renewsAutomatically = Boolean(last && renews(last));
  return { ...client, renews: renewsAutomatically, state: clientState(client.status, last?.endDate ?? null, renewsAutomatically) };
}

// GET /api/clients?q=lucia&status=active
router.get("/", async (req, res) => {
  const { q, status } = listQuery.parse(req.query);
  const today = startOfToday();
  const where: Prisma.ClientWhereInput = {};

  if (status === "inactive") {
    where.status = "INACTIVE";
  } else if (status === "active") {
    // También los que se han dado de baja pero aún tienen acceso hasta fin de periodo
    where.memberships = { some: { endDate: { gte: today } } };
  } else if (status === "expired") {
    where.status = "ACTIVE";
    where.memberships = { none: { endDate: { gte: today } } };
  }

  const clients = await prisma.client.findMany({
    where,
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    include: {
      // Solo la última membresía, para mostrar el plan y la fecha de caducidad
      memberships: { orderBy: { endDate: "desc" }, take: 1, include: { plan: true } },
    },
  });

  // Búsqueda: cada palabra debe aparecer en nombre, apellidos, email, teléfono,
  // DNI o ser el nº de socio. Se filtra aquí y no en la base de datos para no
  // tener en cuenta tildes ni símbolos ("alvarez" encuentra a "Álvarez").
  // Un gimnasio tiene pocos cientos de clientes, así que es rápido.
  const words = (q ?? "").split(/\s+/).map(normalizeForSearch).filter(Boolean);
  const found = clients.filter((client) => {
    const fields = [client.firstName, client.lastName, client.email, client.phone, client.dni]
      .filter((value): value is string => value !== null)
      .map(normalizeForSearch);
    return words.every(
      (word) => fields.some((field) => field.includes(word)) || String(client.memberNumber) === word,
    );
  });

  res.json(found.map(withState));
});

// GET /api/clients/12
router.get("/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);

  const client = await prisma.client.findUniqueOrThrow({
    where: { id },
    include: {
      memberships: { orderBy: { endDate: "desc" }, include: { plan: true } },
      payments: { orderBy: { createdAt: "desc" }, take: 50 },
    },
  });

  res.json(withState(client));
});

// POST /api/clients  (dar de alta)
router.post("/", async (req, res) => {
  const { consentGiven, ...data } = clientSchema.parse(req.body);

  const client = await prisma.client.create({
    data: { ...data, consentGivenAt: consentGiven ? new Date() : null },
  });

  res.status(201).json(client);
});

// PUT /api/clients/12
router.put("/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const { consentGiven, ...data } = clientSchema.parse(req.body);

  const existing = await prisma.client.findUniqueOrThrow({ where: { id } });

  // Si marcan el consentimiento y no estaba dado, guardamos la fecha de hoy
  let consentGivenAt = existing.consentGivenAt;
  if (consentGiven === true && !consentGivenAt) consentGivenAt = new Date();
  if (consentGiven === false) consentGivenAt = null;

  const client = await prisma.client.update({ where: { id }, data: { ...data, consentGivenAt } });
  res.json(client);
});

// PATCH /api/clients/12/status  (dar de baja o reactivar)
// Dar de baja: deja de renovarse, pero conserva el acceso hasta el final del
// periodo que ya pagó. Reactivar: si tenía una cuota recurrente y ya terminó,
// empieza un periodo nuevo ese mismo día con su pago pendiente.
router.patch("/:id/status", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const { status } = z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) }).parse(req.body);

  const client = await prisma.$transaction(async (tx) => {
    const before = await tx.client.findUniqueOrThrow({ where: { id } });
    const updated = await tx.client.update({ where: { id }, data: { status } });

    if (before.status === "INACTIVE" && status === "ACTIVE") {
      const last = await tx.membership.findFirst({
        where: { clientId: id },
        orderBy: { endDate: "desc" },
        include: { plan: true, payments: true },
      });
      const today = startOfToday();
      if (last && renews(last) && last.endDate < today) {
        const method = last.payments[0]?.method ?? "CASH";
        await createRenewal(tx, { clientId: id, plan: last.plan, startDate: today, method });
      }
    }
    return updated;
  });

  res.json(client);
});

// DELETE /api/clients/12
// Borra al cliente y todo lo suyo (pagos, membresías...). Pensado para el
// derecho de supresión del RGPD; para el día a día usa "dar de baja".
router.delete("/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);
  await prisma.client.delete({ where: { id } });
  res.status(204).end();
});

export default router;
