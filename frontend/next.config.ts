import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },

  // El navegador llama a /api/... en el mismo dominio que el frontend y Next.js
  // reenvía esas peticiones al backend. Así la cookie de sesión es del mismo
  // origen y no hace falta configurar CORS.
  async rewrites() {
    const backend = process.env.BACKEND_URL ?? "http://localhost:4100";
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
};

export default nextConfig;
