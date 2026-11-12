"use client";

import { useEffect, useMemo, useState } from "react";
import type { ChangeEvent } from "react";
import { api } from "@/lib/api";
import { checkImageFile, IMAGE_TYPES } from "@/lib/products";
import { Button } from "./ui";
import { IconTrash } from "./icons";

// Imagen cuadrada de un producto. Sin imagen, un disco de pesas grande sobre
// fondo tiza, como el resto de estados de la app.
export function ProductImage({
  src,
  alt,
  className = "",
  lazy = true,
}: {
  src: string | null;
  alt: string;
  className?: string;
  lazy?: boolean;
}) {
  if (!src) {
    return (
      <div className={`grid aspect-square place-items-center bg-tiza text-gris/50 ${className}`}>
        {/* .plate tiene un tamaño fijo en globals.css: aquí se agranda con style */}
        <span aria-hidden="true" className="plate" style={{ width: "42%", height: "42%" }} />
        <span className="sr-only">{alt} (sin imagen)</span>
      </div>
    );
  }

  return (
    // <img> normal y no next/image: las imágenes vienen de /api (con la cookie
    // de sesión, a través del rewrite) y el optimizador de Next.js las pediría
    // desde el servidor, sin sesión. Además ya son pequeñas (máximo 3 MB).
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading={lazy ? "lazy" : undefined}
      className={`aspect-square bg-tiza object-cover ${className}`}
    />
  );
}

// Guarda lo que se eligió en un ImagePicker. basePath: "/products/3" o "/variants/7"
export async function saveImageChange(basePath: string, file: File | null, removed: boolean, hadImage: boolean) {
  if (file) await api.uploadImage(`${basePath}/image`, file);
  else if (removed && hadImage) await api.delete(`${basePath}/image`);
}

/**
 * Elegir una imagen con vista previa. Comprueba el tipo y el tamaño en el
 * navegador antes de subirla y explica el error si no vale.
 * - current: la imagen que ya tiene (URL) o null
 * - file: la imagen nueva elegida (aún sin subir)
 * - removed: el usuario ha pulsado "Quitar imagen"
 */
export function ImagePicker({
  label,
  current,
  file,
  removed,
  onFile,
  onRemove,
  fallbackHint,
}: {
  label: string;
  current: string | null;
  file: File | null;
  removed: boolean;
  onFile: (file: File | null) => void;
  onRemove: () => void;
  fallbackHint?: string; // qué se ve si no hay imagen
}) {
  const [error, setError] = useState<string | null>(null);
  // URL temporal para ver la imagen elegida antes de subirla
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const shown = preview ?? (removed ? null : current);

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0] ?? null;
    event.target.value = ""; // para poder elegir otra vez el mismo archivo
    if (!chosen) return;
    const problem = checkImageFile(chosen);
    setError(problem);
    onFile(problem ? null : chosen);
  }

  return (
    <div>
      <span className="mb-1 block text-sm font-medium">{label}</span>
      <div className="flex items-start gap-4">
        <ProductImage src={shown} alt="Vista previa" lazy={false} className="w-24 flex-none rounded-md border border-linea" />
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap gap-2">
            {/* El input de archivo va dentro de la etiqueta, que tiene aspecto de botón */}
            <label className="inline-flex h-10 cursor-pointer items-center rounded-md border border-linea bg-papel px-4 font-medium transition-colors hover:bg-tiza focus-within:outline-2 focus-within:outline-hierro">
              {shown ? "Cambiar imagen" : "Elegir imagen"}
              <input type="file" accept={IMAGE_TYPES.join(",")} onChange={onChange} className="sr-only" />
            </label>
            {shown && (
              <Button
                variant="secondary"
                icon={<IconTrash />}
                onClick={() => {
                  setError(null);
                  onFile(null);
                  onRemove();
                }}
              >
                Quitar imagen
              </Button>
            )}
          </div>
          {error ? (
            <p role="alert" className="text-sm text-rojo-tinta">
              {error}
            </p>
          ) : (
            <p className="text-sm text-tinta-suave">
              JPEG, PNG o WEBP de hasta 3 MB.{!shown && fallbackHint ? ` ${fallbackHint}` : ""}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
