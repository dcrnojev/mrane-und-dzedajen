import "./trackSelect.css";
import { buildTrack } from "./track";
import {
  findTrack,
  hazardLabels,
  tracks,
  type TrackDefinition,
} from "./tracks";

const trackParameter = "track";
const outlineSize = 160;
const outlineMargin = 14;
const svgNamespace = "http://www.w3.org/2000/svg";

/**
 * The track named by `?track=` in the URL, or the one the player picks on the select screen. A pick is written into
 * the URL, so reloading the page races the same track again.
 */
export function chooseTrack(): Promise<TrackDefinition> {
  const requested = findTrack(
    new URLSearchParams(location.search).get(trackParameter),
  );

  if (requested) return Promise.resolve(requested);

  return new Promise((resolve) => {
    const screen = element("div", "kk-track-select");
    element("h1", "kk-track-select-title", screen).textContent =
      "Choose a track";
    const cards = element("div", "kk-track-cards", screen);

    for (const definition of tracks) {
      const card = trackCard(definition);
      card.addEventListener("click", () => {
        const url = new URL(location.href);
        url.searchParams.set(trackParameter, definition.id);
        history.replaceState(null, "", url);
        screen.remove();
        resolve(definition);
      });
      cards.appendChild(card);
    }

    document.body.appendChild(screen);
    cards.querySelector("button")?.focus();
  });
}

function trackCard(definition: TrackDefinition): HTMLButtonElement {
  const { theme } = definition;
  const card = element("button", "kk-track-card");
  card.type = "button";
  card.style.setProperty("--kk-sky-top", theme.sky.top);
  card.style.setProperty("--kk-sky-horizon", theme.sky.horizon);
  card.style.setProperty("--kk-ground", theme.ground.base);

  card.appendChild(outline(definition));
  element("span", "kk-track-name", card).textContent = definition.name;
  element("span", "kk-track-theme", card).textContent = theme.hazard
    ? `${theme.name} · ${hazardLabels[theme.hazard]}`
    : theme.name;
  return card;
}

/** The track's shape seen from above, turned half round like the minimap, with the start marked. */
function outline(definition: TrackDefinition): SVGSVGElement {
  const points = buildTrack(definition).samples.map(
    (sample) => [-sample.point.x, -sample.point.z] as const,
  );
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(...xs) - minX;
  const height = Math.max(...ys) - minY;
  const scale = (outlineSize - outlineMargin * 2) / Math.max(width, height);
  const offsetX = (outlineSize - width * scale) / 2;
  const offsetY = (outlineSize - height * scale) / 2;
  const toView = ([x, y]: readonly [number, number]) =>
    [(x - minX) * scale + offsetX, (y - minY) * scale + offsetY] as const;

  const svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("viewBox", `0 0 ${outlineSize} ${outlineSize}`);
  svg.setAttribute("class", "kk-track-outline");
  svg.setAttribute("aria-hidden", "true");

  const path = points
    .filter((_, index) => index % 4 === 0)
    .map((point, index) => {
      const [x, y] = toView(point);
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  for (const className of ["kk-outline-edge", "kk-outline-road"]) {
    const road = document.createElementNS(svgNamespace, "path");
    road.setAttribute("d", `${path} Z`);
    road.setAttribute("class", className);
    svg.appendChild(road);
  }

  const start = points[0];

  if (start) {
    const [startX, startY] = toView(start);
    const marker = document.createElementNS(svgNamespace, "circle");
    marker.setAttribute("cx", startX.toFixed(1));
    marker.setAttribute("cy", startY.toFixed(1));
    marker.setAttribute("r", "5");
    marker.setAttribute("class", "kk-outline-start");
    svg.appendChild(marker);
  }

  return svg;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent?: HTMLElement,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  parent?.appendChild(node);
  return node;
}
