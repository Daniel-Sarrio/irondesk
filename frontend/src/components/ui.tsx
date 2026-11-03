"use client";

import { useEffect } from "react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import type { Tone } from "@/lib/types";

// ---------- Botones ----------

type Variant = "primary" | "secondary" | "danger" | "link";
type Size = "md" | "sm";

const variants: Record<Variant, string> = {
  primary: "bg-suelo text-white hover:bg-suelo-claro",
  secondary: "border border-linea bg-papel text-tinta hover:bg-tiza",
  danger: "border border-rojo bg-papel text-rojo-tinta hover:bg-rojo-suave",
  link: "text-hierro hover:underline underline-offset-2",
};

// Se exporta para poder dar aspecto de botón a un <Link>
export function buttonClass(variant: Variant = "primary", size: Size = "md") {
  const height = variant === "link" ? "" : size === "md" ? "h-10 px-4" : "h-8 px-3 text-sm";
  return [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[4px] font-medium",
    "transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    height,
    variants[variant],
  ].join(" ");
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button type="button" {...props} className={`${buttonClass(variant, size)} ${className}`} />;
}

// ---------- Formularios ----------

const controlClass =
  "w-full rounded-[4px] border border-linea bg-papel px-3 py-2 text-tinta placeholder:text-tinta-suave/70 " +
  "focus-visible:border-hierro disabled:bg-tiza";

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-sm text-tinta-suave">{hint}</span>}
      {error && <span className="mt-1 block text-sm text-rojo-tinta">{error}</span>}
    </label>
  );
}

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${controlClass} ${className}`} />;
}

export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${controlClass} ${className}`} />;
}

export function Textarea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...props} className={`${controlClass} ${className}`} />;
}

// Casilla o botón de opción con su texto
export function Choice({
  label,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className={`flex cursor-pointer items-center gap-2 ${className}`}>
      <input {...props} className="size-4 accent-suelo" />
      <span>{label}</span>
    </label>
  );
}

// ---------- Estado con disco de pesas ----------

const plateColor: Record<Tone, string> = {
  ok: "text-verde",
  warn: "text-amarillo",
  bad: "text-rojo",
  neutral: "text-gris",
};

// El color va en el disco, pero siempre acompañado de texto
export function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span aria-hidden="true" className={`plate ${plateColor[tone]}`} />
      {children}
    </span>
  );
}

// ---------- Estructura de página ----------

export const sectionTitle = "font-display text-2xl font-semibold tracking-tight";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-4xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-tinta-suave">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Loading() {
  return (
    <p role="status" className="py-10 text-tinta-suave">
      Cargando…
    </p>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="rounded-[4px] border border-rojo/40 bg-rojo-suave px-3 py-2 text-sm text-rojo-tinta"
    >
      {message}
    </p>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-[4px] border border-dashed border-linea bg-papel px-6 py-10 text-center">
      <p className="font-display text-2xl font-semibold">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-tinta-suave">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ---------- Tablas ----------

export const th = "px-4 py-2.5 text-left text-sm font-medium text-tinta-suave whitespace-nowrap";
export const td = "px-4 py-2.5 align-middle";

export function TableWrap({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-[4px] border border-linea bg-papel">
      <table className="w-full">{children}</table>
    </div>
  );
}

// ---------- Ventana modal ----------

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-suelo/60 p-4 sm:p-10"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-xl rounded-[10px] bg-papel p-6 shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 className={`${sectionTitle} mb-5`}>{title}</h2>
        {children}
      </div>
    </div>
  );
}
