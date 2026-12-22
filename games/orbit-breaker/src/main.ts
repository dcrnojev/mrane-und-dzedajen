import "./style.css";
import { createKeyboard } from "#shared/input/keyboard";
import { siteVersion } from "#shared/ui/version";
import { Board } from "./board";
import { Battle, fleet, sites, type Station } from "./battle";
import { craft, worlds } from "./art";

const el = (id: string) => document.getElementById(id)!;
const board = new Board(el("map") as HTMLCanvasElement);
const keyboard = createKeyboard();
const dialog = document.querySelector("dialog")!;
const heading = document.querySelector("h2")!;
el("version").textContent = siteVersion;
function logo() {
  const c = el("logo") as HTMLCanvasElement;
  c.width = 114;
  c.height = 21;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  g.drawImage(worlds[4]!, 0, 1, 25, 19);
  const glyphs: Record<string, number[]> = {
    O: [14, 17, 17, 17, 17, 17, 14],
    R: [30, 17, 17, 30, 20, 18, 17],
    B: [30, 17, 17, 30, 17, 17, 30],
    I: [31, 4, 4, 4, 4, 4, 31],
    T: [31, 4, 4, 4, 4, 4, 4],
    E: [31, 16, 16, 30, 16, 16, 31],
    A: [14, 17, 17, 31, 17, 17, 17],
    K: [17, 18, 20, 24, 20, 18, 17],
  };
  for (const shadow of [true, false]) {
    Array.from("ORBIT BREAKER").forEach((letter, i) => {
      g.fillStyle = shadow ? "#57448f" : i < 5 ? "#fff7ff" : "#c29aff";
      glyphs[letter]?.forEach((bits, y) => {
        for (let x = 0; x < 5; x++) if (bits & (16 >> x)) g.fillRect(29 + i * 6 + x + (i > 5 ? 1 : 0), 7 + y + Number(shadow), 1, 1);
      });
    });
  }
}
logo();
let battle = new Battle();
let started = false,
  speed = 1,
  selected = -1,
  hoverShip = -1;
let audio: AudioContext | undefined;
let enabled = true;
function ping(freq: number, to: number, length = 0.12, volume = 0.04, delay = 0, attack = 0.004) {
  if (!enabled || !window.AudioContext) return;
  audio ??= new AudioContext();
  const osc = audio.createOscillator(),
    gain = audio.createGain(),
    start = audio.currentTime + delay;
  osc.type = "triangle";
  osc.frequency.setValueAtTime(freq, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + length);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(start);
  osc.stop(start + length);
}
function dreadnoughtLaunch() {
  ping(123, 38, 1.65, 0.13, 0, 0.09);
  ping(146.83, 146.83, 0.82, 0.06, 0.09, 0.04);
  ping(220, 220, 0.85, 0.05, 0.26, 0.04);
  ping(293.66, 293.66, 1.05, 0.045, 0.43, 0.06);
}
let messageUntil = 0;
function message(text: string) {
  el("toast").textContent = text;
  messageUntil = performance.now() + 1900;
}
function shortage(price: number) {
  message("Need " + Math.ceil(price - battle.credits) + " more credits" + (started ? "" : " · Start battle to earn"));
  ping(150, 60);
}
function launch(i: number) {
  if (dialog.open) return;
  const hull = fleet[i]!;
  if (battle.buy(hull)) {
    ping(330 + i * 85, 880);
    if (!started) message(hull.name + " queued · " + battle.pending + " orders");
  } else shortage(hull.price);
}
const coin = '<i class="coin"></i>';
const ships = fleet.map((hull, i) => {
  const btn = document.createElement("button");
  btn.className = "ship";
  btn.innerHTML =
    "<kbd>" + (i + 1) + "</kbd><span>" + hull.name + (i === 0 ? " ×3" : "") + '</span><span class="price">' + coin + hull.price + "</span>";
  const sprite = craft(i, [0, 2, 0][i]!);
  sprite.style.setProperty("--width", [57, 74, 91][i] + "%");
  btn.prepend(sprite);
  btn.onclick = () => launch(i);
  btn.onmouseenter = () => (hoverShip = i);
  btn.onmouseleave = () => (hoverShip = -1);
  el("fleet").append(btn);
  return btn;
});
function description(t: Station) {
  if (battle.blocked(t)) return "Enemy station · Destroy it to claim this moon";
  const label = t.level === 0 ? "Build" : t.level === 1 ? "Upgrade" : "Max level";
  const level = Math.min(2, t.level + 1);
  return label + " · " + t.site.kind + " · +" + t.site.income * level + "/s · " + t.site.power * level + " damage per hit";
}
const buttons = sites.map((site, i) => {
  const btn = document.createElement("button");
  btn.className = "site";
  btn.style.left = site.x / 12 + "%";
  btn.style.top = site.y / 5.5 + "%";
  btn.style.setProperty("--radius", String(site.radius + 5 + (i === 5 ? 9 : 0)));
  btn.onmouseenter = () => (selected = i);
  btn.onmouseleave = () => (selected = -1);
  btn.onclick = () => {
    const t = battle.stations[i]!;
    if (battle.blocked(t) || t.level === 2) {
      message(description(t));
      return;
    }
    if (battle.build(t)) {
      message(site.kind + (t.level === 1 ? " occupied" : " upgraded") + " · +" + site.income + " credits/s");
      ping(540, 1250, 0.23);
    } else shortage(site.price);
  };
  el("board").append(btn);
  return btn;
});

function setText(id: string, value: string) {
  const node = el(id);
  if (node.textContent !== value) node.textContent = value;
}
function status() {
  setText("balance", String(Math.floor(battle.credits)));
  setText("rate", "+" + battle.income + "/s");
  setText("wave", "WAVE " + String(battle.wave || 1).padStart(2, "0"));
  setText("time", started ? "00:" + String(Math.ceil(battle.remaining)).padStart(2, "0") : "READY");
  setText("order", battle.pending ? battle.pending + " queued" : started ? "Click to launch" : "Click to queue");
  setText(
    "tip",
    selected !== -1
      ? description(battle.stations[selected]!)
      : hoverShip !== -1
        ? fleet[hoverShip]!.role
        : !started
          ? "Select a + to build a station · Queue ships, then start"
          : "",
  );
  for (const [id, u] of [
    ["home", battle.home],
    ["away", battle.away],
  ] as const) {
    const node = el(id);
    const value = u.hp + " / " + u.maxHp;
    const label = node.querySelector("span")!;
    if (label.textContent !== value) {
      label.textContent = value;
      node.querySelector("i")!.style.width = (u.hp / u.maxHp) * 100 + "%";
    }
  }
  ships.forEach((s, i) => s.classList.toggle("short", battle.credits < fleet[i]!.price));
  buttons.forEach((btn, i) => {
    const t = battle.stations[i]!,
      enemy = battle.blocked(t);
    const key = enemy ? "enemy" : String(t.level);
    if (btn.dataset.key !== key) {
      if (btn.dataset.key === "enemy") message("Moon cleared · Select + to build");
      btn.dataset.key = key;
      btn.classList.toggle("owned", t.level > 0);
      btn.classList.toggle("enemy", enemy);
      btn.setAttribute("aria-label", description(t) + (enemy || t.level === 2 ? "" : " · " + t.site.price + " credits"));
      btn.innerHTML =
        '<span class="badge">' +
        (enemy ? "HOSTILE" : t.level === 2 ? "<b>LV 2</b>" : (t.level ? "<b>↑</b>" : "<b>+</b>") + coin + t.site.price) +
        "</span>";
    }
    btn.classList.toggle("short", !enemy && t.level < 2 && battle.credits < t.site.price);
  });
}
function show(help = false) {
  heading.textContent = battle.result ?? (help ? "How to play" : "Battle paused");
  el("instructions").hidden = !help;
  el("summary").hidden = !battle.result;
  setText(
    "summary",
    (battle.result === "Victory" ? "Enemy core destroyed." : "Your core fell.") +
      " Wave " +
      battle.wave +
      " · " +
      Math.floor(battle.elapsed) +
      " seconds",
  );
  el("restart").hidden = !started || !!battle.result;
  setText("close", battle.result ? "Play again" : started ? "Resume" : "Got it");
  dialog.showModal();
}
function control() {
  el("go").classList.toggle("running", started);
  el("go").innerHTML =
    '<svg viewBox="0 0 24 24"><path d="' +
    (started ? "M5 4h4v16H5zM15 4h4v16h-4z" : "M5 3l15 9L5 21z") +
    '"/></svg>' +
    (started ? "Pause" : "Start battle");
}
function reset() {
  dialog.close();
  battle = new Battle();
  started = false;
  selected = -1;
  hoverShip = -1;
  setText("toast", "");
  control();
}
el("restart").onclick = reset;
el("close").onclick = () => (battle.result ? reset() : dialog.close());
dialog.oncancel = (e) => {
  if (battle.result) e.preventDefault();
};
el("help").onclick = () => show(true);
el("sound").onclick = () => {
  enabled = !enabled;
  if (!enabled) {
    void audio?.close();
    audio = undefined;
  }
  el("sound").classList.toggle("muted", !enabled);
  el("waves").setAttribute("d", enabled ? "M16 8q4 4 0 8m3-11q7 7 0 14" : "M16 9l6 6m-6 0 6-6");
  ping(600, 800);
};
el("speed").onclick = () => {
  speed = speed === 1 ? 2 : 1;
  setText("speed", speed + "×");
};
el("go").onclick = () => {
  if (started) {
    show();
    return;
  }
  started = true;
  control();
  message("Wave 1 incoming");
  ping(220, 880, 0.4);
};
control();
document.addEventListener("visibilitychange", () => {
  if (document.hidden && started && !dialog.open) show();
});
let previous = performance.now(),
  planningTime = 0,
  accumulator = 0,
  lastShot = 0;
const held = new Set<string>();
function frame(now: number) {
  // The first animation frame can predate module startup. Sprite frames need a nonnegative clock.
  const elapsed = Math.max(0, Math.min(0.1, (now - previous) / 1000));
  previous = now;
  for (let i = 0; i < 3; i++) {
    const code = "Digit" + (i + 1);
    if (!keyboard.isDown(code)) held.delete(code);
    else if (!held.has(code)) {
      held.add(code);
      launch(i);
    }
  }
  if (now >= messageUntil) setText("toast", "");
  if (!started && !dialog.open) planningTime += elapsed;
  if (started && !dialog.open) {
    const wave = battle.wave;
    const before = battle.elapsed;
    accumulator += elapsed * speed;
    while (accumulator >= 1 / 60) {
      battle.tick(1 / 60);
      accumulator -= 1 / 60;
    }
    if (battle.ships.some((s) => s.deployedAt > before && s.side === 1 && s.hull === fleet[2])) dreadnoughtLaunch();
    if (battle.wave !== wave && wave) message("Wave " + battle.wave + " incoming");
    if (now - lastShot > 180 && battle.effects.some((e) => e.age < (e.burst ? 0.48 : 0.14))) {
      const burst = battle.effects.some((e) => e.burst && e.age < 0.48);
      ping(burst ? 170 : 810, burst ? 40 : 265, 0.14, burst ? 0.034 : 0.012);
      lastShot = now;
    }
    if (battle.result) {
      ping(battle.home.hp ? 440 : 320, battle.home.hp ? 1500 : 45, 0.8);
      show();
    }
  }
  status();
  board.draw(battle, planningTime + battle.elapsed, selected);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
