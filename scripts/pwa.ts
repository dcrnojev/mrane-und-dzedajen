import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, posix, relative } from "node:path";
import type { HtmlTagDescriptor, Plugin } from "vite";

/** Give every game the same installation, including when hosted under a Pages subpath. */
export function pwa(): Plugin {
  return {
    name: "game-collection-pwa",
    transformIndexHtml(_html, context) {
      const base = (posix.relative(posix.dirname(context.path), "/") || ".") + "/";
      const tags: HtmlTagDescriptor[] = [
        { tag: "link", attrs: { rel: "manifest", href: base + "manifest.webmanifest" } },
        { tag: "link", attrs: { rel: "apple-touch-icon", href: base + "apple-touch-icon.png" } },
        { tag: "meta", attrs: { name: "theme-color", content: "#16151a" } },
      ];
      if (!context.server) {
        tags.push({
          tag: "script",
          children: `if ("serviceWorker" in navigator) navigator.serviceWorker.register("${base}sw.js").catch(console.warn);`,
        });
      }
      return tags;
    },
    writeBundle({ dir }) {
      if (!dir) return;
      const worker = readFileSync(new URL("./service-worker.js", import.meta.url), "utf8");
      const hash = createHash("sha256").update(worker);
      const files = readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name !== "sw.js")
        .map((entry) => relative(dir, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
        .sort();
      for (const file of files) hash.update(file).update(readFileSync(join(dir, file)));
      const version = hash.digest("hex").slice(0, 16);
      writeFileSync(join(dir, "sw.js"), `const version = "${version}";\nconst files = ${JSON.stringify(files)};\n${worker}`);
    },
  };
}
