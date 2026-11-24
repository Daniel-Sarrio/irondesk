"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";
import type { Admin } from "@/lib/types";
import { Sidebar } from "@/components/Sidebar";
import { Loading } from "@/components/ui";

// Marco común de todas las pantallas del panel.
// Comprueba la sesión; si no hay, api.ts redirige al login.
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<Admin | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    api
      .get<Admin>("/auth/me")
      .then(setAdmin)
      .catch(() => {});
  }, []);

  if (!admin) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Loading />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar admin={admin} />
      <main className="min-w-0 flex-1 px-5 py-8 lg:px-10 lg:py-10 print:p-0">
        {/* key: al cambiar de pantalla el contenido entra con una animación suave */}
        <div key={pathname} className="mx-auto max-w-6xl animate-rise">
          {children}
        </div>
      </main>
    </div>
  );
}
