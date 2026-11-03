"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { Admin } from "@/lib/types";

const links = [
  { href: "/", label: "Hoy" },
  { href: "/clientes", label: "Clientes" },
  { href: "/planes", label: "Planes" },
  { href: "/pagos", label: "Pagos" },
];

export function Sidebar({ admin }: { admin: Admin }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await api.post("/auth/logout");
    router.replace("/login");
  }

  return (
    <aside className="flex flex-col bg-suelo text-suelo-texto lg:sticky lg:top-0 lg:h-screen lg:w-56 lg:flex-none">
      <div className="px-5 pb-3 pt-5 lg:pb-6 lg:pt-7">
        <span className="font-display text-3xl font-semibold tracking-tight text-white">IronDesk</span>
      </div>

      <nav aria-label="Principal" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:pb-0">
        {links.map((link) => {
          const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={`border-l-[3px] px-3 py-2 font-medium transition-colors ${
                active
                  ? "border-white bg-white/10 text-white"
                  : "border-transparent hover:bg-white/5 hover:text-white"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto hidden border-t border-white/10 px-5 py-4 lg:block">
        <p className="truncate font-medium text-white">{admin.name}</p>
        <p className="truncate text-sm">{admin.email}</p>
        <button
          type="button"
          onClick={logout}
          className="mt-2 text-sm underline underline-offset-2 hover:text-white"
        >
          Cerrar sesión
        </button>
      </div>
    </aside>
  );
}
