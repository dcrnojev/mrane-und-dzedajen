import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import { pwa } from "./scripts/pwa.ts";
import { siteVersion } from "./scripts/site-version.ts";

const root = import.meta.dirname;

const gamePages = Object.fromEntries(
  readdirSync(resolve(root, "games"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => [`games/${entry.name}`, resolve(root, "games", entry.name, "index.html")]),
);

export default defineConfig({
  plugins: [pwa(), siteVersion()],
  // Relative base so the build works from any subpath, such as a GitHub Pages project site.
  base: "./",
  assetsInclude: ["**/*.glb", "**/*.gltf"],
  build: {
    // three.js alone is about 530 kB minified, so the default 500 kB warning fires on every game.
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      input: { menu: resolve(root, "index.html"), ...gamePages },
    },
  },
});
