import "./cinematic.css";
import { craftFor, fragments, stars, stationFrame, surface, worlds } from "./art";
import { button, element, messageBox } from "./display";
import { chapters } from "./story";

type Scene = "silence" | "heart";
type Context = CanvasRenderingContext2D;

function sundog(g: Context, x: number, y: number) {
  const palette = ["#120f25", "#713344", "#c85421", "#ff8a28", "#ffda79", "#ecffff", "#5deeff"];
  const hull = [
    ".....................4",
    "...................00",
    "...................0",
    "...0000000000000..0000",
    "..04440444044400045550",
    ".0433303330333050333330",
    "004232023202320034445550",
    "6202220222022200330166600",
    "5601210121012102333000020",
    "020000000000000222223330",
    "..012210122101110000000",
    "...0000000000000",
  ];
  g.save();
  g.translate(x, y);
  g.scale(2, 2);
  hull.forEach((row, i) => {
    for (const [j, cell] of [...row].entries()) {
      if (cell === ".") continue;
      g.fillStyle = palette[Number(cell)]!;
      g.fillRect(j, i, 1, 1);
    }
  });
  g.restore();
}

function noctis(g: Context, scene: Scene, step: number) {
  const rescue = scene === "heart";
  const dark = !rescue && step >= 2;
  g.imageSmoothingEnabled = false;
  g.drawImage(stars, 120 + step * 2, 42, 320, 112, 0, 0, 240, 84);
  const light = g.createRadialGradient(66, 29, 0, 66, 29, 71);
  light.addColorStop(0, rescue ? "#ffbf62" : dark ? "#e9124f" : "#b18bff");
  light.addColorStop(1, "#17114b00");
  g.fillStyle = light;
  g.fillRect(0, 0, 148, 84);
  g.drawImage(worlds[3]!, -39, -5, 172, 128);
  const station = stationFrame(3, 1, 6);
  g.drawImage(station, 67 + step, 7, 31, 31);
  if (dark) {
    g.fillStyle = "#1f041d94";
    g.fillRect(0, 0, 240, 84);
  }
  for (let i = 0; i < 13; i++) {
    const size = (i % 4) + 2;
    g.drawImage(fragments[i % 2]!, (i * 43 + 69 + step * size) % 240, (i * 29 + 4) % 84, size, size);
  }

  if (rescue) {
    g.drawImage(craftFor(0, "terran"), 168 + step * 7, 16);
    g.drawImage(craftFor(0, "terran"), 149 + step * 10, 58);
    sundog(g, 106 + step * 12, 27);
  } else {
    g.save();
    g.translate(230 - step * 6, 42);
    g.scale(-1, 1);
    if (step < 4) {
      g.drawImage(craftFor(1, "scrap"), 22, -7);
      g.drawImage(craftFor(0, "scrap"), 3, 5);
    } else {
      g.drawImage(craftFor(2, "hollow"), 0, -34, 105, 69);
      g.fillStyle = "#ff557775";
      g.fillRect(20, 0, 99, 1);
      g.fillStyle = "#fff4ef";
      g.fillRect(45, 0, 15, 1);
    }
    g.restore();
  }
}

export function playTransmission(host: HTMLElement, chapter: Scene, done: () => void) {
  const { lines } = chapters[chapter];
  const frame = element("div", "", "relay-frame");
  const g = surface(240, 84);
  frame.setAttribute("aria-hidden", "true");
  frame.append(g.canvas);
  const speech = element("div", "", "relay-caption");
  speech.setAttribute("aria-live", "polite");
  const controls = element("div", "", "relay-controls");
  const count = element("span");
  let step = 0;
  const next = button(
    "Next line ›",
    () => {
      if (step === lines.length - 1) return done();
      step++;
      showLine();
    },
    "primary",
  );
  controls.append(button("Skip", done, "quiet"), count, next);
  host.append(frame, speech, controls);

  function showLine() {
    const [voice, line] = lines[step]!;
    noctis(g, chapter, step);
    frame.classList.toggle("interference", voice === "hollow");
    speech.replaceChildren(messageBox(voice, line));
    count.textContent = step + 1 + " / " + lines.length;
    if (step === lines.length - 1) next.textContent = "Finish";
  }
  showLine();
  next.focus({ preventScroll: true });
}
