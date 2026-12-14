import { cpSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const templateDir = resolve(root, "templates", "game");

const [id, ...titleWords] = process.argv.slice(2);

if (!id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) {
  console.error(
    'Usage: npm run new-game <kebab-case-id> [Display title]\nExample: npm run new-game space-race "Space Race"',
  );
  process.exit(1);
}

const gameDir = resolve(root, "games", id);

if (existsSync(gameDir)) {
  console.error(`games/${id} already exists.`);
  process.exit(1);
}

const title =
  titleWords.join(" ") ||
  id
    .split("-")
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");

cpSync(templateDir, gameDir, { recursive: true });

const gameJsonPath = resolve(gameDir, "game.json");
const gameJson = JSON.parse(readFileSync(gameJsonPath, "utf8"));
writeFileSync(
  gameJsonPath,
  JSON.stringify({ ...gameJson, title }, null, 2) + "\n",
);

const htmlPath = resolve(gameDir, "index.html");
const htmlTitle = title.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
writeFileSync(
  htmlPath,
  readFileSync(htmlPath, "utf8").replace("__GAME_TITLE__", htmlTitle),
);

console.log(
  `Created games/${id}. Run "npm run dev" and open http://localhost:5173/games/${id}/`,
);
