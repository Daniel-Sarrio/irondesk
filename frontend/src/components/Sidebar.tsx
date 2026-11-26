"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { Admin } from "@/lib/types";
import {
  IconBag,
  IconBox,
  IconCash,
  IconLogout,
  IconPayments,
  IconPlans,
  IconSettings,
  IconToday,
  IconUsers,
} from "./icons";

const links = [
  { href: "/", label: "Hoy", icon: <IconToday /> },
  { href: "/clientes", label: "Clientes", icon: <IconUsers /> },
  { href: "/planes", label: "Planes", icon: <IconPlans /> },
  { href: "/pagos", label: "Pagos", icon: <IconPayments /> },
  { href: "/productos", label: "Productos", icon: <IconBox /> },
  { href: "/ventas", label: "Ventas", icon: <IconBag /> },
  { href: "/caja", label: "Caja", icon: <IconCash /> },
  { href: "/ajustes", label: "Ajustes", icon: <IconSettings /> },
];

export function Sidebar({ admin }: { admin: Admin }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await api.post("/auth/logout");
    router.replace("/login");
  }

  return (
    <aside className="flex flex-col border-b border-linea bg-papel print:hidden lg:sticky lg:top-0 lg:h-screen lg:w-56 lg:flex-none lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between px-5 pb-2 pt-4 lg:px-6 lg:pb-8 lg:pt-7">
        <Logo />

        {/* En el móvil el cierre de sesión va aquí arriba */}
        <button
          type="button"
          onClick={logout}
          aria-label="Cerrar sesión"
          className="grid size-9 place-items-center rounded text-tinta-suave transition-colors hover:bg-tiza hover:text-tinta lg:hidden"
        >
          <IconLogout />
        </button>
      </div>

      <nav aria-label="Principal" className="flex gap-0.5 overflow-x-auto px-3 pb-3 lg:flex-col lg:pb-0">
        {links.map((link) => {
          const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex items-center gap-3 whitespace-nowrap rounded px-3 py-1.5 transition-colors duration-100 [&>svg]:size-[1.125rem] ${
                active
                  ? "bg-tiza font-medium text-tinta [&>svg]:text-hierro"
                  : "text-tinta-suave hover:bg-tiza/60 hover:text-tinta"
              }`}
            >
              {/* Marca de la pantalla actual: una barra de óxido a la izquierda (debajo en el móvil) */}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3 bottom-0 h-0.5 bg-hierro lg:inset-x-auto lg:inset-y-1.5 lg:left-0 lg:h-auto lg:w-0.5"
                />
              )}
              {link.icon}
              {link.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto hidden border-t border-linea px-6 py-5 lg:block">
        <p className="truncate text-sm font-medium">{admin.name}</p>
        <p className="truncate text-sm text-tinta-suave">{admin.email}</p>
        <button
          type="button"
          onClick={logout}
          className="-ml-1 mt-3 flex items-center gap-2 rounded px-1 py-0.5 text-sm text-tinta-suave transition-colors hover:text-tinta"
        >
          <IconLogout className="size-4" />
          Cerrar sesión
        </button>
      </div>
    </aside>
  );
}

// Marca: el nombre con un disco de pesas visto de canto delante
function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 text-tinta">
      <span aria-hidden="true" className="h-5 w-1.5 rounded-[1px] bg-hierro" />
      <span className="text-xl font-semibold tracking-[-0.03em]">IronDesk</span>
    </Link>
  );
}
