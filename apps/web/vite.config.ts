import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Poll for file changes: bind-mounted source on Windows/Docker often misses fs events.
    watch: { usePolling: true, interval: 300 },
  },
});
