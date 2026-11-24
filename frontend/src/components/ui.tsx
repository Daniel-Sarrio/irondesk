"use client";

import { useEffect } from "react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { pageInfo } from "@/lib/pagination";
import type { Tone } from "@/lib/types";
import { IconAlert, IconCheck, IconClose } from "./icons";

// ---------- Botones ----------

type Variant = "primary" | "secondary" | "danger" | "link";
type Size = "md" | "sm";

const variants: Record<Variant, string> = {
  primary: "bg-suelo text-white shadow-hoja hover:bg-suelo-claro hover:shadow-hoja-alta",
  secondary: "border border-linea bg-papel text-tinta shadow-hoja hover:border-tinta-suave/40 hover:bg-tiza",
  danger: "border border-rojo/60 bg-papel text-rojo-tinta shadow-hoja hover:border-rojo hover:bg-rojo-suave",
  link: "text-hierro hover:underline underline-offset-2",
};

// Al pasar el ratón el botón se levanta un poco y al pulsarlo se hunde
const motion =
  "hover:-translate-y-px active:translate-y-0 active:scale-[0.97] " +
  "disabled:hover:translate-y-0 disabled:active:scale-100";

// Se exporta para poder dar aspecto de botón a un <Link>
export function buttonClass(variant: Variant = "primary", size: Size = "md") {
  const height = variant === "link" ? "" : size === "md" ? "h-10 px-4" : "h-8 px-3 text-sm";
  return [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium select-none",
    "transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out",
    "disabled:cursor-not-allowed disabled:opacity-50",
    // Los iconos dentro de un botón miden lo mismo que el texto
    "[&>svg]:size-[1.15em]",
    variant === "link" ? "" : motion,
    height,
    variants[variant],
  ].join(" ");
}

export function Button({
  variant = "primary",
  size = "md",
  icon,
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; icon?: ReactNode }) {
  return (
    <button type="button" {...props} className={`${buttonClass(variant, size)} ${className}`}>
      {icon}
      {children}
    </button>
  );
}

// ---------- Formularios ----------

const controlClass =
  "w-full rounded-md border border-linea bg-papel px-3 py-2 text-tinta placeholder:text-tinta-suave/70 " +
  "transition-[border-color,box-shadow] duration-150 hover:border-tinta-suave/50 " +
  "focus-visible:border-hierro focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-hierro/15 " +
  "disabled:bg-tiza";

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
      {error && <span className="mt-1 block animate-fade text-sm text-rojo-tinta">{error}</span>}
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

// Tarjeta blanca con borde y sombra suave (resúmenes, plan actual...)
export const card = "rounded-lg border border-linea bg-papel shadow-hoja";

// Título de sección con su icono delante
export function SectionTitle({ icon, children, className = "" }: { icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <h2 className={`${sectionTitle} flex items-center gap-2 [&>svg]:size-6 [&>svg]:text-tinta-suave ${className}`}>
      {icon}
      {children}
    </h2>
  );
}

export function PageHeader({
  title,
  subtitle,
  icon,
  actions,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-center gap-4">
        {icon && (
          <span className="grid size-12 flex-none place-items-center rounded-xl bg-suelo text-white shadow-hoja-alta [&>svg]:size-6">
            {icon}
          </span>
        )}
        <div>
          <h1 className="font-display text-4xl font-semibold leading-none tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-tinta-suave">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Loading() {
  return (
    <p role="status" className="flex items-center gap-3 py-10 text-tinta-suave">
      <span aria-hidden="true" className="size-5 animate-spin-slow rounded-full border-2 border-linea border-t-suelo" />
      Cargando…
    </p>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="flex animate-fade items-start gap-2 rounded-md border border-rojo/40 bg-rojo-suave px-3 py-2 text-sm text-rojo-tinta"
    >
      <IconAlert className="mt-px size-4" />
      {message}
    </p>
  );
}

// Aviso de que algo ha salido bien ("Venta registrada: ..."). Los lectores de
// pantalla lo leen al aparecer (role="status").
export function SuccessNote({ message, onClose, action }: { message: string; onClose?: () => void; action?: ReactNode }) {
  return (
    <div
      role="status"
      className="flex animate-fade items-start gap-2 rounded-md border border-verde/40 bg-verde-suave px-3 py-2 text-verde-tinta"
    >
      <IconCheck className="mt-0.5 size-5" />
      <p className="flex-1 font-medium">{message}</p>
      {action}
      {onClose && (
        <button
          type="button"
          aria-label="Cerrar aviso"
          onClick={onClose}
          className="-my-1 grid size-8 flex-none place-items-center rounded-md hover:bg-verde/15"
        >
          <IconClose className="size-4" />
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  icon,
  children,
  action,
}: {
  title: string;
  icon?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="animate-rise rounded-lg border border-dashed border-linea bg-papel px-6 py-10 text-center">
      {icon && (
        <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-tiza text-tinta-suave [&>svg]:size-6">
          {icon}
        </span>
      )}
      <p className="font-display text-2xl font-semibold">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-tinta-suave">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ---------- Tablas ----------

export const th =
  "bg-tiza/60 px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-tinta-suave whitespace-nowrap";
export const td = "px-4 py-2.5 align-middle";
// Fila de tabla que se ilumina al pasar el ratón
export const tr = "border-t border-linea transition-colors duration-150 hover:bg-tiza/60";

export function TableWrap({ children }: { children: ReactNode }) {
  return (
    <div className={`${card} animate-rise overflow-x-auto`}>
      <table className="w-full">{children}</table>
    </div>
  );
}

// ---------- Paginación ----------

// "Del 26 al 50 de 312" y los botones Anterior / Siguiente.
// No se muestra si todo cabe en una página.
export function Pagination({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const { pages, first, last } = pageInfo(page, pageSize, total);
  if (pages <= 1) return null;

  return (
    <nav aria-label="Paginación" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-tinta-suave">
        Del {first} al {last} de {total}
      </p>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Anterior
        </Button>
        <span className="whitespace-nowrap px-1 text-sm" aria-current="page">
          Página {page} de {pages}
        </span>
        <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          Siguiente
        </Button>
      </div>
    </nav>
  );
}

// ---------- Ventana modal ----------

export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean; // más ancha, para la venta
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
      className="fixed inset-0 z-50 flex animate-fade items-start justify-center overflow-y-auto bg-suelo/60 p-4 backdrop-blur-[2px] sm:p-10"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative w-full ${wide ? "max-w-2xl" : "max-w-xl"} animate-pop rounded-xl bg-papel p-5 text-left shadow-2xl sm:p-6`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Cerrar"
          onClick={onClose}
          className="absolute right-3 top-3 grid size-10 place-items-center rounded-md text-tinta-suave transition-colors hover:bg-tiza hover:text-tinta"
        >
          <IconClose />
        </button>
        <h2 className={`${sectionTitle} mb-5 pr-10`}>{title}</h2>
        {children}
      </div>
    </div>
  );
}
