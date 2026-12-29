import "./trackSelect.css";
import meadow from "../assets/duckpond-park.webp";
import snow from "../assets/frostbite-pass.webp";
import coast from "../assets/sunburn-bay.webp";
import type { Group } from "three";
import type { Stage } from "#shared/engine/stage";
import { buildTrack } from "./track";
import { tracks, type TrackDefinition } from "./tracks";
import {
  classes,
  pendingRounds,
  formatTime,
  courseKey,
  medal,
  modes,
  hats,
  paints,
  bodies,
  rims,
  unlocked,
  saveProfile,
  type Profile,
  type Mode,
} from "./progress";
import { loadReplay } from "./ghost";
import { showroom } from "./showroom";

const thumbnails = { meadow, snow, coast };
const outlineSize = 160;
const outlineMargin = 14;
const svgNamespace = "http://www.w3.org/2000/svg";
const captions = {
  quick: "One circuit · Six drivers · Three laps",
  cup: "Three races · Most points wins · Last race breaks ties",
  trial: "Solo · Three clean laps · Save a ghost",
  ghost: "Beat your fastest Time Trial",
};
const scenery = { meadow: "Duck crossing", coast: "Beach balls", snow: "Ice & snowballs" };
export function chooseTrack(stage: Stage, template: Group, p: Profile): Promise<TrackDefinition> {
  const preview = showroom(stage, template, p.outfit);
  const outlines = tracks.map(outline);
  const screen = element("section", "kk-select", document.body);
  const panel = element("div", "kk-setup", screen);
  let garage = false;
  return new Promise((resolve) => {
    const line = (parent: HTMLElement, label: string, cls = "") => {
      const node = element("div", cls, parent);
      node.textContent = label;
      return node;
    };
    const button = (parent: HTMLElement, label: string, fn: () => void, selected = false) => {
      const node = element("button", selected ? "active" : "", parent);
      node.textContent = label;
      node.type = "button";
      node.onclick = fn;
      return node;
    };
    function change(fn: () => void) {
      const buttons = [...panel.querySelectorAll("button")];
      const index = buttons.findIndex((b) => b === document.activeElement);
      fn();
      saveProfile(p);
      draw();
      if (index >= 0) panel.querySelectorAll("button")[index]?.focus({ preventScroll: true });
    }
    function draw() {
      panel.replaceChildren();
      const mast = element("header", "", panel);
      const logo = line(mast, "Kaputt ", "kk-logo");
      element("em", "", logo).textContent = "Karts";
      button(mast, garage ? "‹ Race" : "Garage  ›", () => {
        garage = !garage;
        draw();
      });
      if (garage) {
        const look = p.outfit;
        line(panel, "Choose your livery", "kk-kicker");
        const paint = line(panel, "", "kk-paints");
        for (const [index, color] of paints.entries()) {
          const swatch = button(
            paint,
            color === look.color ? "✓" : "",
            () =>
              change(() => {
                look.color = color;
                preview.refresh();
              }),
            color === look.color,
          );
          swatch.style.backgroundColor = color;
          swatch.ariaLabel = ["Orange", "Aqua", "Cherry", "Purple", "Lime", "Gold"][index]!;
        }
        function options<T extends string>(label: string, values: readonly T[], value: T, set: (v: T) => void) {
          line(panel, label, "kk-kicker");
          const row = line(panel, "", "kk-picks");
          for (const v of values) {
            const locked = !unlocked(p, v);
            const pick = button(
              row,
              v + (locked ? " ◆" : ""),
              () =>
                change(() => {
                  set(v);
                  preview.refresh();
                }),
              v === value,
            );
            pick.disabled = locked;
          }
        }
        options("Body", bodies, look.body, (v) => (look.body = v));
        options("Wheels", rims, look.wheels, (v) => (look.wheels = v));
        options("Hat", hats, look.hat, (v) => (look.hat = v));
        line(panel, "◆ Grand Prix podium unlocks Monster & propeller. Win to unlock Aero & crown.", "kk-copy");
        line(panel, "Driver stats", "kk-kicker");
        line(panel, p.starts + " finishes   /   " + p.wins + " wins   /   " + (p.metres / 1000).toFixed(1) + " km", "kk-copy");
        for (const cc of classes)
          line(panel, cc + "cc cup · " + (medal(p.cups[cc]) || (p.cups[cc] ? "#" + p.cups[cc] : "Unranked")), "kk-record");
        return;
      }
      const modeRow = line(panel, "", "kk-picks");
      for (const mode of Object.keys(modes) as Mode[]) button(modeRow, modes[mode], () => change(() => (p.mode = mode)), p.mode === mode);
      line(panel, captions[p.mode], "kk-copy");
      const picks = line(panel, "", "kk-picks");
      for (const cc of classes) button(picks, cc + "cc", () => change(() => (p.cc = cc)), p.cc === cc);
      button(picks, p.mirror ? "✓ Mirror" : "Mirror", () => change(() => (p.mirror = !p.mirror)), p.mirror);
      const cup = p.mode === "cup";
      const cards = line(panel, "", "kk-cards");
      for (const [i, t] of tracks.entries()) {
        const card = button(cards, "", () => change(() => (p.track = t.id)), cup || p.track === t.id);
        card.classList.add("kk-card", "kk-" + t.theme.props);
        card.disabled = cup;
        const image = element("img", "kk-preview", card);
        image.src = thumbnails[t.theme.props];
        image.alt = "";
        if (p.mirror) image.style.transform = "scaleX(-1)";
        const map = outlines[i]!;
        map.style.transform = "";
        if (p.mirror) map.style.transform = "scaleX(-1)";
        card.appendChild(map);
        line(card, (cup ? i + 1 + " · " : "") + t.name);
        const rec = p.times[courseKey(t.id, p)];
        const info = rec
          ? (p.mode === "trial" || p.mode === "ghost" ? "Best" : medal(rec.place) || "#" + rec.place) + " · " + formatTime(rec.best)
          : scenery[t.theme.props];
        line(card, info, "kk-detail");
      }
      const completed = pendingRounds(p).length;
      const track = cup ? tracks[completed]! : (tracks.find((t) => t.id === p.track) ?? tracks[0]!);
      const key = courseKey(track.id, p);
      const best = p.times[key];
      const needsTrial = p.mode === "ghost" && !loadReplay(key);
      line(
        panel,
        needsTrial
          ? "Record a Time Trial here to race your ghost."
          : cup
            ? "Points   15 / 12 / 10 / 8 / 6 / 4"
            : best
              ? "Best lap  " + formatTime(best.lap) + "   /   Race  " + formatTime(best.best)
              : "Set your first " + p.cc + "cc record",
        "kk-copy",
      );
      const actions = line(panel, "", "kk-picks");
      const start = button(
        actions,
        completed
          ? "Resume · Race " + (completed + 1) + "  ›"
          : needsTrial
            ? "Start Time Trial  ›"
            : cup
              ? "Start Grand Prix  ›"
              : "Start race  ›",
        () => {
          if (needsTrial) p.mode = "trial";
          preview.close();
          screen.remove();
          resolve(track);
        },
      );
      start.className = "kk-go";
      if (completed)
        button(actions, "New cup", () => {
          p.pending = undefined;
          preview.close();
          screen.remove();
          resolve(tracks[0]!);
        });
    }
    draw();
  });
}
/** The track's shape seen from above, turned half round like the minimap, with the start marked. */
function outline(definition: TrackDefinition): SVGSVGElement {
  const points = buildTrack(definition).samples.map((sample) => [-sample.point.x, -sample.point.z] as const);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(...xs) - minX;
  const height = Math.max(...ys) - minY;
  const scale = (outlineSize - outlineMargin * 2) / Math.max(width, height);
  const offsetX = (outlineSize - width * scale) / 2;
  const offsetY = (outlineSize - height * scale) / 2;
  const toView = ([x, y]: readonly [number, number]) => [(x - minX) * scale + offsetX, (y - minY) * scale + offsetY] as const;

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

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  parent?.appendChild(node);
  return node;
}
