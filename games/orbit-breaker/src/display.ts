import { portrait } from "./portraits";
import { factions, type Faction } from "./sector";

export const el = (id: string) => document.getElementById(id)!;
export function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", style = "") {
  const item = document.createElement(tag);
  item.textContent = text;
  item.className = style;
  return item;
}
export function button(text: string, action: () => void, style = "", disabled = false) {
  const btn = element("button", text, style);
  btn.onclick = action;
  btn.disabled = disabled;
  return btn;
}
export function choice(label: string, detail: string, action: () => void, style = "", disabled = false) {
  const btn = button("", action, "choice " + style, disabled);
  btn.append(element("b", label), element("small", detail));
  return btn;
}
export function face(f: Faction) {
  const canvas = element("canvas", "", "portrait");
  canvas.dataset.voice = f;
  canvas.style.borderColor = factions[f].color;
  portrait(canvas, f, 0);
  return canvas;
}
export function messageBox(f: Faction, body: string, name = factions[f].speaker) {
  const grid = element("div", "", "broadcast");
  const content = element("div");
  const label = element("b", name);
  label.style.color = factions[f].color;
  content.append(label, element("p", body));
  grid.append(face(f), content);
  return grid;
}

export function paintTitle(canvas: HTMLCanvasElement) {
  const glyphs: Record<string, number[]> = {
    O: [30, 51, 51, 51, 51, 51, 30],
    R: [62, 51, 51, 62, 60, 54, 51],
    B: [62, 51, 51, 62, 51, 51, 62],
    I: [63, 12, 12, 12, 12, 12, 63],
    T: [63, 63, 12, 12, 12, 12, 12],
    E: [63, 48, 48, 62, 48, 48, 63],
    A: [30, 51, 51, 63, 51, 51, 51],
    K: [51, 54, 60, 56, 60, 54, 51],
  };
  canvas.width = 104;
  canvas.height = 37;
  const g = canvas.getContext("2d")!;
  for (const [row, text] of ["ORBIT", "BREAKER"].entries()) {
    const palette =
      row === 0
        ? ["#ffffff", "#fff", "#dff7ff", "#9aefff", "#76dfff", "#61c3fd", "#49acff"]
        : ["#fff3ff", "#f8dcff", "#e1bbff", "#c995ff", "#ae7bfc", "#9862f0", "#8951e8"];
    for (const layer of [2, 1, 0]) {
      Array.from(text).forEach((letter, i) =>
        glyphs[letter]!.forEach((bits, y) => {
          g.fillStyle = layer === 2 ? "#080927" : layer === 1 ? "#482886" : palette[y]!;
          for (let x = 0; x < 6; x++)
            if (bits & (32 >> x)) {
              const left = (i * 7 + x) * 2 + 4 - Math.floor(y / 2) + (row === 0 ? 14 : 0);
              const top = row * 18 + y * 2;
              if (layer === 2) g.fillRect(left - 1, top - 1, 4, 8);
              else g.fillRect(left, top + layer * 2, 2, 2);
            }
        }),
      );
    }
  }
  for (const x of [3, 83]) {
    for (let i = 0; i < 3; i++) {
      g.fillStyle = ["#ffffff", "#acdeff", "#66b1fa"][i]!;
      g.fillRect(x + 2 - i, 4 + i * 3, 11, 2);
    }
  }
}
