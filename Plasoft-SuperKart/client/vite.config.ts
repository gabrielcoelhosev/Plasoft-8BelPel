import { defineConfig } from "vite";

export default defineConfig({
  server: {
    host: true, // aceita conexões da rede local
    port: 5173,
  },
  build: {
    chunkSizeWarningLimit: 1500,
  },
});
