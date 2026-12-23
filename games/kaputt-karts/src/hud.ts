import "./hud.css";
import { itemLabels, starDurationSeconds, type ItemKind } from "./items";
import { miniTurboTiers, type Kart } from "./kart";
import type { Track } from "./track";

export interface HudState {
  countdown: string | null;
  /** How long the player has been drifting, or null when not drifting. */
  driftSeconds: number | null;
  item: ItemKind | null;
  lap: number;
  lapCount: number;
  muted: boolean;
  position: number;
  prompt: string | null;
  raceSeconds: number;
  /** 0 to 1 while tucked into another kart's slipstream, else 0. */
  slipstreamCharge: number;
  slowSeconds: number;
  starSeconds: number;
}

export interface Hud {
  drawMinimap(karts: Kart[]): void;
  showResults(standings: Kart[]): void;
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
  const slowed = element("div", "kk-slowed", root);
  const drift = element("div", "kk-drift", root);
  element("span", "kk-meter-label", drift).textContent = "Drift";
  const driftSegments = miniTurboTiers.map((_tier, index) => {
    const segment = element("div", `kk-drift-segment kk-drift-tier-${index + 1}`, drift);
    return element("div", "kk-drift-fill", segment);
  });
  const slipstream = element("div", "kk-slipstream", root);
  element("span", "kk-meter-label", slipstream).textContent = "Slipstream";
  const slipstreamFill = element("div", "kk-slipstream-fill", element("div", "kk-slipstream-bar", slipstream));
  const muted = element("div", "kk-muted", root);
  muted.textContent = "🔇 Muted (M)";

  const minimap = element("canvas", "kk-minimap", root);
  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  minimap.width = minimapSize * pixelRatio;
  minimap.height = minimapSize * pixelRatio;
  const context = minimap.getContext("2d")!;
  context.scale(pixelRatio, pixelRatio);

  const results = element("div", "kk-results", root);
  document.body.appendChild(root);

  const xs = track.samples.map((sample) => sample.point.x);
  const zs = track.samples.map((sample) => sample.point.z);
  const minX = Math.min(...xs);
  const minZ = Math.min(...zs);
  const scale = (minimapSize - 24) / Math.max(Math.max(...xs) - minX, Math.max(...zs) - minZ);
  // Turned half round so the start straight runs along the top of the map.
  const toMap = (x: number, z: number): [number, number] => [minimapSize - 12 - (x - minX) * scale, minimapSize - 12 - (z - minZ) * scale];

  let shownFinishers = -1;

  return {
    drawMinimap(karts) {
      context.clearRect(0, 0, minimapSize, minimapSize);
      context.lineWidth = 7;
      context.lineJoin = "round";
      context.strokeStyle = "rgb(255 255 255 / 85%)";
      context.beginPath();
      track.samples.forEach((sample, index) => {
        const [x, y] = toMap(sample.point.x, sample.point.z);

        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.closePath();
      context.stroke();

      const [startX, startY] = toMap(track.samples[0]!.point.x, track.samples[0]!.point.z);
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

    showResults(standings) {
      const finishers = standings.filter((kart) => kart.finishSeconds !== null).length;

      if (finishers === shownFinishers) return;

      shownFinishers = finishers;
      results.replaceChildren();
      element("h2", "", results).textContent = "Results";
      const list = element("ol", "", results);

      for (const kart of standings) {
        const row = element("li", kart.isPlayer ? "kk-you" : "", list);
        const swatch = element("span", "kk-swatch", row);
        swatch.style.background = kart.color;
        element("span", "kk-name", row).textContent = kart.name;
        element("span", "kk-time", row).textContent = kart.finishSeconds === null ? "racing…" : formatTime(kart.finishSeconds);
      }

      const again = element("button", "kk-again", results);
      again.type = "button";
      again.textContent = "Race again";
      again.addEventListener("click", () => location.reload());
      results.classList.add("kk-visible");
    },

    update(state) {
      lap.textContent = `Lap ${state.lap}/${state.lapCount} · ${formatTime(state.raceSeconds)}`;
      position.innerHTML = `${state.position}<small>${ordinalSuffix(state.position)} / ${kartCount}</small>`;
      item.textContent = state.item ? itemLabels[state.item] : "";
      item.classList.toggle("kk-visible", state.item !== null);
      star.classList.toggle("kk-visible", state.starSeconds > 0);
      if (state.starSeconds > 0) {
        starTime.textContent = `★ Invincible  ${Math.ceil(state.starSeconds)}s`;
        starBar.style.transform = `scaleX(${state.starSeconds / starDurationSeconds})`;
      }
      drift.classList.toggle("kk-visible", state.driftSeconds !== null);
      if (state.driftSeconds !== null) {
        const seconds = state.driftSeconds;
        driftSegments.forEach((fill, index) => {
          const from = miniTurboTiers[index - 1]?.chargeSeconds ?? 0;
          const to = miniTurboTiers[index]!.chargeSeconds;
          fill.style.transform = `scaleX(${Math.max(0, Math.min(1, (seconds - from) / (to - from)))})`;
        });
      }
      slipstream.classList.toggle("kk-visible", state.slipstreamCharge > 0);
      slipstreamFill.style.transform = `scaleX(${state.slipstreamCharge})`;
      slowed.classList.toggle("kk-visible", state.slowSeconds > 0);
      if (state.slowSeconds > 0) slowed.textContent = `🐌 Slowed  ${Math.ceil(state.slowSeconds)}s`;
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

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${(seconds - minutes * 60).toFixed(1).padStart(4, "0")}`;
}

function ordinalSuffix(position: number): string {
  return ["th", "st", "nd", "rd"][position] ?? "th";
}
