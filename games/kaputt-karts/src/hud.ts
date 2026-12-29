import "./hud.css";
import { formatTime } from "./progress";
import { driftTier } from "./kart";
import { itemLabels, starDurationSeconds, type ItemKind } from "./items";
import type { Kart } from "./kart";
import type { Track } from "./track";

export interface HudState {
  player: Kart;
  status: string;
  countdown: string | null;
  item: ItemKind | null;
  lap: number;
  lapCount: number;
  muted: boolean;
  position: number;
  prompt: string | null;
  raceSeconds: number;
  starSeconds: number;
}

export interface Hud {
  drawMinimap(karts: Kart[]): void;
  root: HTMLElement;
  update(state: HudState): void;
}

const minimapSize = 170;

export function createHud(track: Track, kartCount: number): Hud {
  const root = element("div", "kk-hud");
  const lap = element("div", "kk-lap", root);
  const star = element("div", "kk-star", root);
  const starTime = element("span", "", star);
  const starBar = element("div", "kk-star-bar", star);
  const position = element("div", "kk-position", root);
  const item = element("div", "kk-item", root);
  const countdown = element("div", "kk-countdown", root);
  const prompt = element("div", "kk-prompt", root);
  if (track.theme.props === "coast") root.classList.add("kk-coast");
  const muted = element("div", "kk-muted", root);
  muted.textContent = "🔇 Muted (M)";

  const minimap = element("canvas", "kk-minimap", root);
  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  minimap.width = minimapSize * pixelRatio;
  minimap.height = minimapSize * pixelRatio;
  const context = minimap.getContext("2d")!;
  context.scale(pixelRatio, pixelRatio);

  const charge = element("div", "kk-charge", root);
  const bars = [0, 1, 2].map(() => element("i", "", charge));
  const status = element("div", "kk-status", root);
  if (track.mirror) minimap.style.transform = "scaleX(-1)";
  document.body.appendChild(root);

  const xs = track.samples.map((sample) => sample.point.x);
  const zs = track.samples.map((sample) => sample.point.z);
  const minX = Math.min(...xs);
  const minZ = Math.min(...zs);
  const scale = (minimapSize - 24) / Math.max(Math.max(...xs) - minX, Math.max(...zs) - minZ);
  // Turned half round so the start straight runs along the top of the map.
  const toMap = (x: number, z: number): [number, number] => [minimapSize - 12 - (x - minX) * scale, minimapSize - 12 - (z - minZ) * scale];

  const outline = new Path2D();
  const [startX, startY] = toMap(track.samples[0]!.point.x, track.samples[0]!.point.z);
  outline.moveTo(startX, startY);
  for (let i = 1; i < track.sampleCount; i++) {
    const { point } = track.samples[i]!;
    outline.lineTo(...toMap(point.x, point.z));
  }
  outline.closePath();

  let lastMap = -Infinity;
  return {
    root,
    drawMinimap(karts) {
      const now = performance.now();
      if (now - lastMap < 1000 / 30) return;
      lastMap = now;
      context.clearRect(0, 0, minimapSize, minimapSize);
      context.lineWidth = 7;
      context.lineJoin = "round";
      context.strokeStyle = "rgb(255 255 255 / 85%)";
      context.stroke(outline);

      const cut = track.cut;
      context.beginPath();
      context.moveTo(...toMap(cut.start.x, cut.start.z));
      context.lineTo(...toMap(cut.end.x, cut.end.z));
      context.strokeStyle = "#ffcb36";
      context.lineWidth = 3;
      context.stroke();
      context.fillStyle = "#111111";
      context.fillRect(startX - 4, startY - 4, 8, 8);

      for (const kart of [...karts].sort((a, b) => Number(a.isPlayer) - Number(b.isPlayer))) {
        const [x, y] = toMap(kart.position.x, kart.position.z);
        context.beginPath();
        context.arc(x, y, kart.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
        context.fillStyle = kart.color;
        context.fill();
        context.lineWidth = kart.isPlayer ? 2.5 : 1.5;
        context.strokeStyle = kart.isPlayer ? "#ffffff" : "#222222";
        context.stroke();
      }
    },

    update(state) {
      const tier = driftTier(state.player);
      charge.hidden = state.player.driftDirection === 0;
      bars.forEach((bar, i) => bar.classList.toggle("lit", i < tier));
      status.textContent = state.status;
      status.hidden = !state.status;
      lap.textContent = `Lap ${state.lap}/${state.lapCount} · ${formatTime(state.raceSeconds)}`;
      if (kartCount === 1) position.textContent = "";
      else if (position.dataset.place !== String(state.position)) {
        position.dataset.place = String(state.position);
        position.innerHTML = `${state.position}<small>${ordinalSuffix(state.position)} / ${kartCount}</small>`;
      }
      item.textContent = state.item ? itemLabels[state.item] : "";
      item.classList.toggle("kk-visible", state.item !== null);
      star.classList.toggle("kk-visible", state.starSeconds > 0);
      if (state.starSeconds > 0) {
        starTime.textContent = `★ Invincible  ${Math.ceil(state.starSeconds)}s`;
        starBar.style.transform = `scaleX(${state.starSeconds / starDurationSeconds})`;
      }
      countdown.textContent = state.countdown ?? "";
      countdown.classList.toggle("kk-visible", state.countdown !== null);
      prompt.textContent = state.prompt ?? "";
      prompt.classList.toggle("kk-visible", state.prompt !== null);
      muted.classList.toggle("kk-visible", state.muted);
    },
  };
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);

  if (className) node.className = className;

  parent?.appendChild(node);
  return node;
}

function ordinalSuffix(position: number): string {
  return ["th", "st", "nd", "rd"][position] ?? "th";
}
