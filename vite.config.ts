import { defineConfig } from "vite";

// The port comes from the PORT env var when one is set, so the dev server can be
// started alongside others without fighting over 5173.
export default defineConfig({
  server: { port: Number(process.env.PORT) || 5173 },
});
