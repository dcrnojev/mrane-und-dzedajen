import { siteVersion } from "#shared/ui/version";
import "./menu.css";

interface GameInfo {
  authors: string[];
  description: string;
  title: string;
}

const gameInfoByPath = import.meta.glob<GameInfo>("../games/*/game.json", {
  eager: true,
  import: "default",
});

const previews = import.meta.glob<string>("./previews/*.webp", { eager: true, import: "default" });

const games = Object.entries(gameInfoByPath)
  .map(([path, info]) => ({ id: path.split("/")[2] ?? "", ...info }))
  .sort((a, b) => a.title.localeCompare(b.title));

const list = document.querySelector<HTMLUListElement>("#games");

if (!list) throw new Error("The menu page has no #games list.");

document.querySelector("#version")?.append(siteVersion);

if (games.length === 0) {
  list.innerHTML = `<li class="menu-empty">No games yet. Run <code>npm run new-game &lt;id&gt;</code> to start one.</li>`;
}

for (const game of games) {
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.className = "menu-card";
  link.href = `games/${game.id}/`;

  const preview = previews[`./previews/${game.id}.webp`];
  if (preview) {
    const image = document.createElement("img");
    image.src = preview;
    image.alt = "";
    link.append(image);
  }

  const details = document.createElement("div");
  details.className = "menu-details";
  const title = document.createElement("h2");
  title.textContent = game.title;

  const play = document.createElement("span");
  play.className = "menu-play";
  play.textContent = "Play";
  play.setAttribute("aria-hidden", "true");

  const description = document.createElement("p");
  description.textContent = game.description;

  details.append(title, play, description);
  link.append(details);

  if (game.authors.length > 0) {
    const authors = document.createElement("p");
    authors.className = "menu-card-authors";
    authors.textContent = `by ${game.authors.join(", ")}`;
    details.append(authors);
  }

  item.append(link);
  list.append(item);
}
