"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApi, useDebounce } from "@/lib/hooks";
import { formatDate, stateInfo } from "@/lib/format";
import type { Client } from "@/lib/types";
import { ClientForm } from "@/components/ClientForm";
import { Button, EmptyState, ErrorNote, Input, Loading, Modal, PageHeader, Status, TableWrap, td, th, tr } from "@/components/ui";
import { IconSearch, IconUserPlus, IconUsers } from "@/components/icons";

const filters = [
  { value: "", label: "Todos" },
  { value: "active", label: "Con plan vigente" },
  { value: "expired", label: "Sin plan vigente" },
  { value: "inactive", label: "De baja" },
];

export default function ClientesPage() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [creating, setCreating] = useState(false);

  const q = useDebounce(search.trim());
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status) params.set("status", status);

  const { data: clients, error } = useApi<Client[]>(`/clients?${params}`);
  const filtering = q !== "" || status !== "";

  return (
    <>
      <PageHeader
        title="Clientes"
        subtitle={clients ? (clients.length === 1 ? "1 cliente" : `${clients.length} clientes`) : undefined}
        icon={<IconUsers />}
        actions={
          <Button onClick={() => setCreating(true)} icon={<IconUserPlus />}>
            Dar de alta
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:max-w-sm">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tinta-suave" />
          <Input
            type="search"
            className="pl-9"
            aria-label="Buscar cliente"
            placeholder="Buscar por nombre, teléfono, DNI o nº de socio"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-2">
          {filters.map((filter) => (
            <Button
              key={filter.value}
              size="sm"
              variant={status === filter.value ? "primary" : "secondary"}
              aria-pressed={status === filter.value}
              onClick={() => setStatus(filter.value)}
            >
              {filter.label}
            </Button>
          ))}
        </div>
      </div>

      {error ? (
        <ErrorNote message={error} />
      ) : !clients ? (
        <Loading />
      ) : clients.length === 0 ? (
        filtering ? (
          <EmptyState title="Ningún cliente coincide" icon={<IconSearch />}>
            Prueba con otro nombre o quita el filtro de estado.
          </EmptyState>
        ) : (
          <EmptyState
            title="Aún no hay clientes"
            icon={<IconUsers />}
            action={
              <Button onClick={() => setCreating(true)} icon={<IconUserPlus />}>
                Dar de alta al primero
              </Button>
            }
          >
            Cuando des de alta a un cliente, podrás asignarle un plan y registrar sus pagos.
          </EmptyState>
        )
      ) : (
        <TableWrap>
          <thead>
            <tr>
              <th className={th}>Nº</th>
              <th className={th}>Cliente</th>
              <th className={th}>Teléfono</th>
              <th className={th}>Plan</th>
              <th className={th}>Válido hasta</th>
              <th className={th}>Estado</th>
            </tr>
          </thead>
          <tbody>
            {clients.map((client) => {
              const last = client.memberships[0];
              const state = stateInfo[client.state];
              return (
                <tr key={client.id} className={tr}>
                  <td className={`${td} text-tinta-suave`}>{client.memberNumber}</td>
                  <td className={td}>
                    <Link href={`/clientes/${client.id}`} className="font-medium hover:text-hierro hover:underline">
                      {client.lastName}, {client.firstName}
                    </Link>
                  </td>
                  <td className={td}>{client.phone ?? <span className="text-tinta-suave">—</span>}</td>
                  <td className={td}>{last?.plan.name ?? <span className="text-tinta-suave">—</span>}</td>
                  <td className={td}>{formatDate(last?.endDate)}</td>
                  <td className={td}>
                    <Status tone={state.tone}>{state.label}</Status>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
      )}

      {creating && (
        <Modal title="Dar de alta a un cliente" onClose={() => setCreating(false)}>
          <ClientForm onSaved={(client) => router.push(`/clientes/${client.id}`)} onCancel={() => setCreating(false)} />
        </Modal>
      )}
    </>
  );
}
