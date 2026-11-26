"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { api } from "@/lib/api";
import { Button, ErrorNote, Field, Input } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await api.post("/auth/login", { email, password });
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ha ocurrido un error inesperado");
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Marca: solo en pantallas grandes */}
      <section className="hidden flex-col justify-between bg-suelo p-12 text-white lg:flex">
        <p className="flex items-center gap-2.5">
          <span aria-hidden="true" className="h-7 w-2 rounded-[1px] bg-hierro" />
          <span className="text-3xl font-semibold tracking-[-0.03em]">IronDesk</span>
        </p>
        <div>
          <p className="max-w-md text-[2rem] font-medium leading-tight tracking-[-0.02em]">
            La recepción de tu gimnasio, sin cuaderno ni fichas de papel.
          </p>
          <ul className="mt-8 space-y-2 font-mono text-sm text-suelo-texto">
            <li>Socios, planes y caducidades</li>
            <li>Cobros, ventas y tickets</li>
            <li>Caja diaria y cierre</li>
          </ul>
        </div>
        <p className="text-sm text-suelo-texto">Panel de administración</p>
      </section>

      <div className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm animate-pop">
          <p className="mb-10 flex items-center gap-2 lg:hidden">
            <span aria-hidden="true" className="h-6 w-1.5 rounded-[1px] bg-hierro" />
            <span className="text-2xl font-semibold tracking-[-0.03em]">IronDesk</span>
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Iniciar sesión</h1>
          <p className="mb-6 mt-1 text-tinta-suave">Entra con tu cuenta de administrador.</p>

          <form onSubmit={onSubmit} className="space-y-4">
            <Field label="Email">
              <Input
                type="email"
                required
                autoFocus
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label="Contraseña">
              <Input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>

            {error && <ErrorNote message={error} />}

            <Button type="submit" className="mt-2 w-full" disabled={loading}>
              {loading ? "Entrando…" : "Entrar"}
            </Button>
          </form>
        </div>
      </div>
    </main>
  );
}
