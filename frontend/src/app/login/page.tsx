"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { api } from "@/lib/api";
import { Button, ErrorNote, Field, Input } from "@/components/ui";
import { IconDumbbell, IconLogin } from "@/components/icons";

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
    <main className="login-fondo flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm animate-pop">
        <div className="mb-8 flex items-center gap-3 text-white">
          <span className="grid size-14 place-items-center rounded-2xl bg-white/10 shadow-hoja-alta">
            <IconDumbbell className="size-8" />
          </span>
          <div>
            <h1 className="font-display text-5xl font-semibold leading-none tracking-tight">IronDesk</h1>
            <p className="mt-1 text-suelo-texto">Socios, pagos y planes de tu gimnasio.</p>
          </div>
        </div>

        <form onSubmit={onSubmit} className="space-y-4 rounded-xl bg-papel p-6 shadow-2xl">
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

          <Button type="submit" className="w-full" disabled={loading} icon={!loading && <IconLogin />}>
            {loading ? "Entrando…" : "Entrar"}
          </Button>
        </form>
      </div>
    </main>
  );
}
