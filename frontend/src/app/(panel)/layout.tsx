"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Admin } from "@/lib/types";
import { Sidebar } from "@/components/Sidebar";
import { Loading } from "@/components/ui";

// Marco común de todas las pantallas del panel.
// Comprueba la sesión; si no hay, api.ts redirige al login.
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<Admin | null>(null);

  useEffect(() => {
    api
      .get<Admin>("/auth/me")
      .then(setAdmin)
      .catch(() => {});
  }, []);

  if (!admin) {
    return (
      <div className="px-8">
        <Loading />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar admin={admin} />
      <main className="min-w-0 flex-1 px-5 py-8 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
