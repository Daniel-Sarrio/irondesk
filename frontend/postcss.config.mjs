// Tailwind se procesa con PostCSS, que Next.js usa tanto con webpack como con Turbopack.
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
