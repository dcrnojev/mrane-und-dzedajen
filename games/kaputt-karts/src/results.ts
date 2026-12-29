import { courseKey, formatTime, medal, points, recordFinish, saveProfile, solo, standings, type Profile, type Round } from "./progress";
import { tracks, type TrackDefinition } from "./tracks";
import { saveBestReplay } from "./ghost";

export type Choice = "restart" | "next" | "menu" | "again";
export function results(
  profile: Profile,
  track: TrackDefinition,
  rounds: Round[],
  round: Round,
  metres: number,
  frames: number[],
  ghostTime: number | undefined,
  finish: (choice: Choice) => void,
) {
  const cup = profile.mode === "cup";
  const last = cup && rounds.length + 1 === tracks.length;
  const overall = standings([...rounds, round]);
  const place = overall.findIndex((row) => row.name === "You") + 1;
  const key = courseKey(track.id, profile);
  const previous = ghostTime ?? profile.times[key]?.best;
  const unlockedBefore = Math.min(...Object.values(profile.cups));
  const best = recordFinish(profile, key, round, metres, last ? place : undefined);
  const time = round.seconds[round.order.indexOf("You")]!;
  rounds.push(round);
  if (cup) profile.pending = last ? undefined : { cc: profile.cc, mirror: profile.mirror, rounds: rounds.slice() };
  const saved = saveProfile(profile);
  const ghostSaved = !solo(profile.mode) || saveBestReplay(key, { time, frames });
  const screen = document.createElement("section");
  screen.className = "kk-finish";
  document.body.appendChild(screen);
  const panel = document.createElement("div");
  panel.className = "kk-sheet";
  screen.appendChild(panel);
  const line = (tag: string, text: string, cls = "", parent: HTMLElement = panel) => {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    parent.appendChild(el);
    return el;
  };
  line(
    "div",
    track.name +
      "  /  " +
      profile.cc +
      "cc" +
      (profile.mirror ? "  /  Mirror" : "") +
      (cup ? "  /  Round " + rounds.length + " of " + tracks.length : ""),
    "kk-kicker",
  );
  line(
    "h2",
    last
      ? "Grand Prix · " + (medal(place) || "#" + place)
      : ghostTime !== undefined && previous !== undefined
        ? time < previous
          ? "Ghost beaten!"
          : time === previous
            ? "Dead heat!"
            : "Ghost wins"
        : best
          ? "Personal best!"
          : "Race results",
  );
  if (last) {
    const podium = line("div", "", "kk-podium");
    for (const i of [1, 0, 2]) {
      const driver = overall[i]!;
      const step = line("div", driver.name, "", podium);
      line("strong", String(i + 1), "", step);
    }
    if ((unlockedBefore > 3 && place <= 3) || (unlockedBefore > 1 && place === 1))
      line(
        "p",
        place === 1 ? "Unlocked · Aero & crown" + (unlockedBefore > 3 ? " + Monster & propeller" : "") : "Unlocked · Monster & propeller",
        "kk-prize",
      );
  }
  line(
    "div",
    formatTime(time) +
      (ghostTime !== undefined && previous !== undefined
        ? "  ·  " + (time > previous ? "+" : "") + (time - previous).toFixed(2) + "s vs ghost"
        : best
          ? "  ·  New best"
          : previous
            ? "  ·  Best " + formatTime(previous)
            : ""),
    "kk-summary",
  );
  if (!saved || !ghostSaved) line("p", !saved ? "Storage full · Progress kept for this session" : "Replay could not be saved", "kk-prize");
  const list = line("div", "", "kk-table");
  if (!solo(profile.mode)) {
    for (const [i, name] of round.order.entries()) {
      const row = line("div", "", "kk-line" + (name === "You" ? " kk-own" : ""), list);
      line("span", i + 1 + ". " + name, "", row);
      line("span", round.seconds[i] === null ? "By distance" : formatTime(round.seconds[i]!), "", row);
      if (cup) {
        const rank = overall.findIndex((entry) => entry.name === name);
        line("b", "+" + points[i] + " · " + overall[rank]!.total + " pts (#" + (rank + 1) + ")", "", row);
      }
    }
  }
  line("p", round.laps.map((s, i) => "L" + (i + 1) + "  " + formatTime(s)).join("    ·    "), "kk-laps");
  const actions = line("div", "", "kk-actions");
  for (const [label, choice] of [
    [cup && !last ? "Next race  ›" : last ? "New cup" : "Race again", cup && !last ? "next" : "again"],
    ["Race menu", "menu"],
  ] as const) {
    const button = line("button", label, "", actions);
    button.onclick = () => finish(choice);
  }
  actions.querySelector("button")?.focus({ preventScroll: true });
  if (last)
    for (let i = 0; i < 54; i++) {
      const bit = line("i", "", "kk-paper", screen);
      bit.style.left = ((i * 37) % 100) + "%";
      bit.style.animationDelay = -((i * 17) % 43) / 10 + "s";
    }
  return screen;
}
