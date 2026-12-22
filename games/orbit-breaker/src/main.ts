import "./style.css";
import "./bridge.css";
import { Soundtrack } from "./audio";
import { Bridge, type Sortie } from "./bridge";
import { factions } from "./sector";
import { createKeyboard } from "#shared/input/keyboard";
import { siteVersion } from "#shared/ui/version";
import { Board } from "./board";
import { Battle, fleet, sites, reliefTime, type Station } from "./battle";
import { craftFor, worlds } from "./art";
import { chapters } from "./story";
import { portrait } from "./portraits";

import { el } from "./display";
const board = new Board(el("map") as HTMLCanvasElement);
const keyboard = createKeyboard();
const dialog = document.querySelector<HTMLDialogElement>("#battle-menu")!;
const heading = dialog.querySelector("h2")!;
const soundtrack = new Soundtrack();
window.addEventListener("click", () => soundtrack.unlock(), true);
let sortie: Sortie | null = null;
const bridge = new Bridge(soundtrack, (order) => {
  sortie = order;
  el("tactical").hidden = false;
  reset();
});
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
let messageUntil = 0;
function message(text: string, duration = 1900) {
  el("toast").textContent = text;
  messageUntil = performance.now() + duration;
}
function shortage(price: number) {
  const needed = Math.ceil(price - battle.credits);
  message("Need " + needed + (needed === 1 ? " more credit" : " more credits") + (started ? "" : " · Start battle to earn"));
  soundtrack.play("warning");
}
function launch(i: number) {
  if (dialog.open || battle.result || ships[i]!.disabled) return;
  const hull = fleet[i]!;
  if (!battle.canLaunch(hull)) return;
  if (battle.buy(hull)) {
    soundtrack.play("launch");
    if (!started && !battle.training) message(hull.name + " queued · " + battle.pending + " orders");
  } else shortage(hull.price);
}
const coin = '<i class="coin"></i>';
const ships = fleet.map((hull, i) => {
  const btn = document.createElement("button");
  btn.className = "ship";
  btn.innerHTML =
    "<kbd>" + (i + 1) + "</kbd><span>" + hull.name + (i === 0 ? " ×3" : "") + '</span><span class="price">' + coin + hull.price + "</span>";
  const sprite = document.createElement("canvas");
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
  if (!battle.controls(t)) return "Neutral " + t.site.kind + " · Advance your fleet to secure this site";
  const label = t.level === 0 ? "Build" : t.level < battle.levelLimit(t) ? "Upgrade" : "Max level";
  const level = Math.min(battle.levelLimit(t), t.level + 1);
  return (
    label + " · " + t.site.kind + " · +" + battle.stationIncome(t) * level + "/s · " + battle.stationPower(t) * level + " damage per hit"
  );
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
    if (battle.blocked(t) || !battle.controls(t) || t.level >= battle.levelLimit(t)) {
      message(description(t));
      return;
    }
    if (battle.build(t)) {
      message(site.kind + (t.level === 1 ? " occupied" : " upgraded") + " · +" + battle.stationIncome(t) + " credits/s");
      soundtrack.play("build");
    } else shortage(site.price);
  };
  el("board").append(btn);
  return btn;
});

function setText(id: string, value: string) {
  const node = el(id);
  if (node.textContent !== value) node.textContent = value;
}
const go = el("go") as HTMLButtonElement;
const radioFace = el("radio-face") as HTMLCanvasElement;
function radio(speaker: string, line: string, voice: "terran" | "finn" = "terran") {
  setText("speaker", speaker);
  setText("line", line);
  portrait(radioFace, voice, planningTime + battle.elapsed);
}
function guide() {
  if (!battle.training) {
    radio(
      "Mara · First battle",
      started ? "Keep launching fighters as credits come in." : "Build on + and queue fighters. Destroy the enemy core.",
    );
    return;
  }
  const build = !battle.stations[0]!.level;
  const queue = !build && !started && battle.pending < 2;
  const fighters = ships[0]!;
  if (fighters.disabled !== build) fighters.disabled = build;
  if (go.disabled !== (build || queue)) go.disabled = build || queue;
  buttons[0]!.classList.toggle("guide-step", build);
  fighters.classList.toggle("guide-step", queue);
  go.classList.toggle("guide-step", !started && !go.disabled);
  if (build) radio("Mara · 1 / 3", "Tap + on Kestrel to build a station. It earns credits and fires automatically.");
  else if (queue) radio("Mara · 2 / 3", battle.pending ? "Three ready. Tap Fighters once more." : "Tap Fighters twice to queue six ships.");
  else if (!started) radio("Mara · 3 / 3", "Hit Start battle. Your fighters will fly the lane and destroy the practice core.");
  else if (battle.elapsed < 6) radio("Mara", "That’s our flight. You can launch more fighters while they’re out.");
  else if (battle.elapsed < 13) radio("Finn", chapters.patrol.lines[0]![1], "finn");
  else if (battle.elapsed < 16) radio("Mara", chapters.patrol.lines[1]![1]);
  else radio("Finn", chapters.patrol.lines[2]![1], "finn");
}
function status() {
  if (!el("guidance").hidden) guide();
  if (!strike.hidden) {
    strike.disabled = !battle.wave || battle.strikeCooldown > 0;
    setText("strike", battle.strikeCooldown > 0 ? Math.ceil(battle.strikeCooldown) + "s" : "Strike");
  }
  setText("balance", String(Math.floor(battle.credits)));
  setText("rate", "+" + battle.income + "/s");
  setText("wave", "WAVE " + String(battle.wave || 1).padStart(2, "0"));
  setText("time", started ? "00:" + String(Math.ceil(battle.remaining)).padStart(2, "0") : "READY");
  setText("order", battle.pending ? battle.pending + " queued" : started ? "Click to launch" : "Click to queue");
  setText(
    "tip",
    battle.training || battle.result
      ? ""
      : selected !== -1
        ? description(battle.stations[selected]!)
        : hoverShip !== -1
          ? fleet[hoverShip]!.role
          : !started && el("guidance").hidden
            ? "Build on + · Queue ships · Start"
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
    const limit = battle.levelLimit(t);
    const neutral = !enemy && !battle.controls(t);
    const key = enemy ? "enemy" : neutral ? "neutral" : String(t.level);
    if (btn.dataset.key !== key) {
      btn.hidden = !limit && !enemy;
      if (btn.dataset.key === "enemy") message(limit && !neutral ? "Moon secured · Select + to build" : "Moon cleared");
      if (btn.dataset.key === "neutral" && limit) message(t.site.kind + " secured · Select + to build");
      btn.classList.toggle("neutral", neutral);
      if (btn.hidden && selected === i) selected = -1;
      btn.dataset.key = key;
      btn.classList.toggle("owned", t.level > 0);
      btn.classList.toggle("enemy", enemy);
      btn.setAttribute("aria-label", description(t) + (enemy || neutral || t.level >= limit ? "" : " · " + t.site.price + " credits"));
      btn.innerHTML =
        '<span class="badge">' +
        (enemy
          ? "HOSTILE"
          : neutral
            ? "NEUTRAL"
            : t.level >= limit
              ? "<b>LV " + t.level + "</b>"
              : (t.level ? "<b>↑</b>" : "<b>+</b>") + coin + t.site.price) +
        "</span>";
    }
    btn.classList.toggle("short", !neutral && !enemy && t.level < limit && battle.credits < t.site.price);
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
  setText(
    "launch-help",
    fleet
      .filter((h) => battle.canLaunch(h))
      .map((h) => h.name + " · " + h.role)
      .join(". "),
  );
  setText(
    "site-help",
    battle.training
      ? "Build the Kestrel station and queue two fighter groups before starting the drill. You can retry without losing ships."
      : "Advance past a neutral site to take control. The hostile moon must also lose its station. Only secured sites can build.",
  );
  setText("withdraw", battle.training ? "Leave drill" : sortie?.campaign ? "Retreat · Accept defeat" : "Return to title");
  setText("briefing", battle.result ? "" : sortie!.briefing);
  if (!battle.result) soundtrack.pause(true);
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
function campaignResult() {
  const won = battle.result === "Victory";
  const retry = battle.training && !won;
  const reward = retry ? "" : bridge.recordResult(won, battle.firstOrder);
  setText(
    "outcome",
    (battle.training ? (won ? "Flight certified" : "Drill incomplete") : battle.result!) + " · " + Math.floor(battle.elapsed) + "s",
  );
  setText("reward", retry ? "Your pilots and station are safe." : reward ? "Unlocked · " + reward : sortie!.title);
  el("retry").hidden = !retry;
}
function debrief(visible: boolean) {
  el("orders").hidden = el("back").hidden = el("speed").hidden = el("help").hidden = el("board").inert = visible;
  el("debrief").hidden = !visible;
  strike.hidden = visible || !battle.mission?.tech.includes("orbital");
}
let muted = false;
const strike = el("strike") as HTMLButtonElement;
strike.onclick = () => {
  if (battle.strike()) {
    soundtrack.play("strike");
    message("Orbital strike");
  }
};
function reset() {
  dialog.close();
  const order = sortie!;
  battle = new Battle(order.mission, order.player);
  finale = accumulator = planningTime = lastShot = 0;
  el("tactical").inert = false;
  speed = 1;
  setText("speed", "1×");
  debrief(false);
  setText("target-name", battle.training ? "DRILL CORE" : "ENEMY CORE");
  go.disabled = false;
  go.classList.remove("guide-step");
  ships[0]!.disabled = false;
  ships[0]!.classList.remove("guide-step");
  buttons[0]!.classList.remove("guide-step");
  for (const btn of buttons) delete btn.dataset.key;
  ships.forEach((s, i) => {
    const hull = fleet[i]!;
    s.hidden = !battle.canLaunch(hull);
    s.querySelector("span")!.textContent = hull.name + (battle.upgraded(hull) ? " II" : "") + (i === 0 ? " ×3" : "");
    const icon = s.querySelector("canvas")!;
    const image = craftFor(i, order.player);
    icon.width = image.width;
    icon.height = image.height;
    icon.getContext("2d")!.drawImage(image, 0, 0);
  });
  el("home").style.color = factions[order.player].color;
  const enemy = order.mission?.enemy;
  el("away").style.color =
    enemy && enemy !== order.player ? factions[enemy].color : order.player === "hollow" ? factions.terran.color : "#ff7182";
  soundtrack.pause(false);
  soundtrack.setScene("planning", enemy ?? order.player);
  muted = bridge.muted;
  soundIcon();
  started = false;
  selected = -1;
  hoverShip = -1;
  setText("toast", "");
  el("guidance").hidden = !battle.training && order.mission?.rank !== 1;
  if (order.campaign) message(order.title);
  else message("Advance to secure neutral sites");
  control();
  status();
}
el("restart").onclick = reset;
el("retry").onclick = reset;
el("return").onclick = () => leave(battle.result === "Victory");
function leave(won: boolean) {
  const order = sortie!;
  sortie = null;
  dialog.close();
  el("tactical").hidden = true;
  soundtrack.pause(false);
  bridge.returnFromBattle(order, won);
}
el("close").onclick = () => {
  if (!battle.result) dialog.close();
  else reset();
};
el("withdraw").onclick = () => {
  if (battle.training || !sortie?.campaign || confirm("Retreat and lose this engagement?")) leave(false);
};
dialog.oncancel = (e) => {
  if (battle.result) e.preventDefault();
};
dialog.onclose = () => soundtrack.pause(false);
el("back").onclick = () => show();
el("help").onclick = () => show(true);
function soundIcon() {
  el("sound").classList.toggle("muted", muted);
  el("waves").setAttribute("d", muted ? "M16 9l6 6m-6 0 6-6" : "M16 8q4 4 0 8m3-11q7 7 0 14");
}
el("sound").onclick = () => {
  muted = !muted;
  bridge.mute(muted);
  soundIcon();
  soundtrack.play("click");
};
el("speed").onclick = () => {
  speed = speed === 1 ? 2 : 1;
  setText("speed", speed + "×");
};
go.onclick = () => {
  if (started) {
    show();
    return;
  }
  started = true;
  control();
  message("Wave 1 incoming");
  soundtrack.play("launch");
};
control();
document.addEventListener("visibilitychange", () => {
  if (document.hidden && sortie && started && !battle.result && !dialog.open) show();
});
let finale = 0,
  previous = performance.now(),
  planningTime = 0,
  accumulator = 0,
  lastShot = 0;
const held = new Set<string>();
function frame(now: number) {
  // The first animation frame can predate module startup. Sprite frames need a nonnegative clock.
  const elapsed = Math.max(0, Math.min(0.1, (now - previous) / 1000));
  previous = now;
  if (!sortie) {
    bridge.draw(now / 1000);
    requestAnimationFrame(frame);
    return;
  }
  const theme = battle.mission?.enemy ?? battle.player;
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
  if (started && !battle.result && !dialog.open) {
    const wave = battle.wave;
    const before = battle.elapsed;
    accumulator += elapsed * speed;
    while (accumulator >= 1 / 60) {
      battle.tick(1 / 60);
      accumulator -= 1 / 60;
    }
    if (battle.ships.some((s) => s.deployedAt > before && s.side === 1 && s.hull === fleet[2])) soundtrack.play("heavy");
    soundtrack.setScene(battle.effects.length ? "combat" : "battle", theme);
    if (battle.home.flash > 0 && battle.home.hp < battle.home.maxHp * 0.4) soundtrack.play("warning");
    if (battle.wave !== wave && wave) message("Wave " + battle.wave + " incoming");
    const ally = battle.mission?.ally;
    if (ally && before < reliefTime && battle.elapsed >= reliefTime) {
      soundtrack.play("transmission");
      message(
        ally === "scrap" ? "Rook · My flagship has your flank. Try to keep up." : "Iri · Our escorts are with you. Stay close.",
        4500,
      );
    }
    if (now - lastShot > 180 && battle.effects.some((e) => e.age < (e.burst ? 0.48 : 0.14))) {
      const burst = battle.effects.some((e) => e.burst && e.age < 0.48);
      soundtrack.play(burst ? "burst" : "impact");
      lastShot = now;
    }
    if (battle.result) {
      soundtrack.setScene(battle.result === "Victory" ? "victory" : "defeat", theme);
      if (sortie.campaign) campaignResult();
      el("tactical").inert = true;
      soundtrack.play("burst");
    }
  }
  if (dialog.open || !el("debrief").hidden) {
    if (board.needsRedraw) board.draw(battle, planningTime + battle.elapsed + finale, selected, finale);
  } else {
    status();
    if (battle.result) finale += elapsed;
    board.draw(battle, planningTime + battle.elapsed + finale, selected, finale);
    if (battle.result && finale >= 0.9) {
      el("tactical").inert = false;
      if (sortie.campaign) debrief(true);
      else show();
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
