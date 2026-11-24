// Cliente para hablar con el backend.
// Las peticiones van a /api/... en el mismo dominio y Next.js las reenvía al
// backend (ver next.config.ts), así la cookie de sesión funciona sin CORS.

export interface FieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  status: number;
  details: FieldError[];
  code?: string; // algunos errores llevan un código: "DAY_CLOSED" = la caja de ese día está cerrada

  constructor(message: string, status: number, details: FieldError[] = [], code?: string) {
    super(message);
    this.status = status;
    this.details = details;
    this.code = code;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  // Un archivo va como FormData: el navegador pone él mismo el Content-Type
  const isForm = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined || isForm ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("No se puede conectar con el servidor. Comprueba que el backend está en marcha.", 0);
  }

  // Sesión caducada o sin iniciar: volver al login (salvo en el propio login)
  if (res.status === 401 && path !== "/auth/login") {
    // Recarga completa a propósito: así se descarta cualquier dato de la sesión anterior
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/login";
    throw new ApiError("Tu sesión ha caducado", 401);
  }

  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(data?.error ?? "Ha ocurrido un error inesperado", res.status, data?.details ?? [], data?.code);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  delete: (path: string) => request<void>("DELETE", path),
  // Sube una imagen en el campo "image" (multipart/form-data)
  uploadImage: (path: string, file: File) => {
    const form = new FormData();
    form.append("image", file);
    return request<{ image: string }>("POST", path, form);
  },
};
