import type { HatStyle } from "./kartModel";

export const modes = { quick: "Quick Race", cup: "Grand Prix", trial: "Time Trial", ghost: "Ghost Race" };
export type Mode = keyof typeof modes;
export const classes = [50, 100, 150] as const;
export type Class = (typeof classes)[number];
export const pace = { 50: 0.72, 100: 1, 150: 1.21 };
export const paints = ["#ff7306", "#1dbece", "#e83b62", "#764df0", "#5ac73c", "#ffd335"];
export const bodies = ["Roadster", "Rally", "Aero"] as const;
export const rims = ["Classic", "Sport", "Monster"] as const;
export const hats: HatStyle[] = ["helmet", "party", "top", "propeller", "crown"];
export interface Outfit {
  color: string;
  hat: HatStyle;
  body: (typeof bodies)[number];
  wheels: (typeof rims)[number];
}
export interface Settings {
  mode: Mode;
  cc: Class;
  mirror: boolean;
}
export interface RecordTime {
  best: number;
  lap: number;
  place: number;
}
export interface Profile extends Settings {
  outfit: Outfit;
  times: Record<string, RecordTime>;
  cups: Partial<Record<Class, number>>;
  wins: number;
  starts: number;
  metres: number;
  track: string;
  pending?: { cc: Class; mirror: boolean; rounds: Round[] };
}
export interface Round {
  order: string[];
  seconds: (number | null)[];
  laps: number[];
}
export const points = [15, 12, 10, 8, 6, 4];
export function standings(rounds: Round[]) {
  const results = rounds[0]!.order.map((name) => {
    const places = rounds.map((r) => r.order.indexOf(name));
    return { name, total: places.reduce((sum, i) => sum + (points[i] ?? 0), 0), last: places.at(-1)! };
  });
  return results.sort((a, b) => b.total - a.total || a.last - b.last);
}
export function defaultProfile(): Profile {
  return {
    outfit: { color: paints[0]!, hat: "helmet", body: "Roadster", wheels: "Classic" },
    times: {},
    cups: {},
    wins: 0,
    starts: 0,
    metres: 0,
    cc: 100,
    mirror: false,
    mode: "quick",
    track: "duckpond-park",
  };
}
export const solo = (mode: Mode) => mode === "trial" || mode === "ghost";
export function courseKey(id: string, settings: Settings) {
  return [id, settings.cc, settings.mirror ? "mirror" : "normal", solo(settings.mode) ? "solo" : "race"].join(".");
}
export function medal(place: number | undefined) {
  return ["Gold", "Silver", "Bronze"][(place ?? 0) - 1] ?? "";
}
export function recordFinish(profile: Profile, key: string, round: Round, metres: number, cupPlace?: number) {
  const place = round.order.indexOf("You") + 1;
  const seconds = round.seconds[place - 1]!;
  const old = profile.times[key];
  const best = seconds < (old?.best ?? Infinity);
  profile.times[key] = {
    best: best ? seconds : old!.best,
    lap: Math.min(...round.laps, old?.lap ?? Infinity),
    place: Math.min(place, old?.place ?? Infinity),
  };
  profile.starts++;
  if (place === 1 && !solo(profile.mode)) profile.wins++;
  profile.metres += metres;
  if (cupPlace) profile.cups[profile.cc] = Math.min(profile.cups[profile.cc] ?? Infinity, cupPlace);
  return best;
}
export function unlocked(profile: Profile, style: string) {
  const best = Math.min(...Object.values(profile.cups));
  if (style === "Aero" || style === "crown") return best === 1;
  if (style === "Monster" || style === "propeller") return best <= 3;
  return true;
}
export function formatTime(s: number) {
  const ticks = Math.round(s * 100);
  return (
    Math.floor(ticks / 6000) + ":" + String(Math.floor(ticks / 100) % 60).padStart(2, "0") + "." + String(ticks % 100).padStart(2, "0")
  );
}
export function pendingRounds(profile: Profile) {
  const saved = profile.pending;
  return profile.mode === "cup" && saved?.cc === profile.cc && saved.mirror === profile.mirror ? saved.rounds : [];
}
function validCup(saved: Profile["pending"]) {
  if (!saved || !classes.includes(saved.cc) || typeof saved.mirror !== "boolean" || !Array.isArray(saved.rounds)) return false;
  if (saved.rounds.length < 1 || saved.rounds.length > 2) return false;
  return saved.rounds.every(
    (round) =>
      Array.isArray(round?.order) &&
      round.order.length === points.length &&
      round.order.includes("You") &&
      new Set(round.order).size === points.length &&
      round.order.every((name) => typeof name === "string" && saved.rounds[0]!.order.includes(name)),
  );
}
const saveKey = "kaputt-karts.v2";
export function loadProfile(): Profile {
  const fresh = defaultProfile();
  try {
    const p = JSON.parse(localStorage.getItem(saveKey) ?? "null");
    if (!p || !classes.includes(p.cc) || !Object.hasOwn(modes, p.mode) || typeof p.mirror !== "boolean" || !p.times || !p.cups || !p.outfit)
      return fresh;
    if (
      !paints.includes(p.outfit.color) ||
      !hats.includes(p.outfit.hat) ||
      !bodies.includes(p.outfit.body) ||
      !rims.includes(p.outfit.wheels)
    )
      p.outfit = fresh.outfit;
    if (!validCup(p.pending)) p.pending = undefined;
    return { ...fresh, ...p };
  } catch {
    return fresh;
  }
}
export function saveProfile(p: Profile) {
  try {
    localStorage.setItem(saveKey, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}
