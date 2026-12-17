import { defineConfig } from "vite";

// O site público é servido em https://<usuario>.github.io/jornaltec/.
// Manter a base explícita evita caminhos quebrados após o build.
export default defineConfig({
  base: "/jornaltec/",
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
