"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { Admin } from "@/lib/types";
import {
  IconBag,
  IconBox,
  IconCash,
  IconDumbbell,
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

// "Ana María López" -> "AM"
function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}

export function Sidebar({ admin }: { admin: Admin }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await api.post("/auth/logout");
    router.replace("/login");
  }

  return (
    <aside className="flex flex-col bg-suelo print:hidden text-suelo-texto lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:flex-none">
      <div className="flex items-center justify-between px-5 pb-3 pt-5 lg:pb-8 lg:pt-7">
        <Link href="/" className="group flex items-center gap-2.5 text-white">
          <span className="grid size-9 place-items-center rounded-lg bg-white/10 transition-transform duration-300 group-hover:-rotate-12">
            <IconDumbbell className="size-5" />
          </span>
          <span className="font-display text-3xl font-semibold tracking-tight">IronDesk</span>
        </Link>

        {/* En el móvil el cierre de sesión va aquí arriba */}
        <button
          type="button"
          onClick={logout}
          aria-label="Cerrar sesión"
          className="grid size-9 place-items-center rounded-lg transition-colors hover:bg-white/10 hover:text-white lg:hidden"
        >
          <IconLogout />
        </button>
      </div>

      <nav aria-label="Principal" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:pb-0">
        {links.map((link) => {
          const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={`group flex items-center gap-3 rounded-lg px-3 py-2 font-medium transition-all duration-150 ${
                active ? "bg-white/15 text-white shadow-hoja" : "hover:bg-white/5 hover:text-white"
              }`}
            >
              <span
                className={`transition-transform duration-150 group-hover:scale-110 ${active ? "text-white" : "text-suelo-texto/80"}`}
              >
                {link.icon}
              </span>
              {link.label}
              {/* El disco va dentro de otro span: .plate fija su display y "hidden" no le afectaría */}
              {active && (
                <span aria-hidden="true" className="ml-auto hidden text-verde lg:inline-flex">
                  <span className="plate" />
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto hidden border-t border-white/10 px-4 py-4 lg:block">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-10 flex-none place-items-center rounded-full bg-white/10 font-display text-lg font-semibold text-white"
          >
            {initials(admin.name)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-white">{admin.name}</p>
            <p className="truncate text-sm">{admin.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="mt-3 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-white/10 hover:text-white"
        >
          <IconLogout className="size-4" />
          Cerrar sesión
        </button>
      </div>
    </aside>
  );
}
