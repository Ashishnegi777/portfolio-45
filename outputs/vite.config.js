import { defineConfig } from "vite";

export default defineConfig({
  base: process.env.NODE_ENV === "production" ? "/portfolio-45/" : "/",
  build: {
    rollupOptions: { input: { home: "index.html", work: "work.html" } },
  },
});

