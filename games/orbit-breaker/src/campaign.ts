import {
  branches,
  colony,
  promotions,
  factions,
  research,
  rift,
  sector,
  techCosts,
  type Faction,
  type Mission,
  type Rival,
  type Star,
  type Tech,
} from "./sector";

export interface Encounter {
  from: number;
  to: number;
  count: number;
  defending: boolean;
}
export interface Campaign {
  turn: number;
  rank: number;
  supplies: number;
  science: number;
  orders: number;
  stars: Star[];
  tech: Tech[];
  relations: Record<Rival, number>;
  treaty: Record<Rival, boolean>;
  gifts: Rival[];
  encounter: Encounter | null;
  events: Chapter[];
  answered: Partial<Record<Chapter, number>>;
  log: string[];
  result: "Victory" | "Defeat" | null;
}

export type Chapter = "distress" | "salvagers" | "choir" | "silence" | "return" | "heart";
export function newCampaign(): Campaign {
  const c: Campaign = {
    turn: 1,
    rank: 0,
    supplies: 6,
    science: 3,
    orders: 2,
    stars: sector(),
    tech: [],
    relations: { scrap: -1, veyra: 0 },
    treaty: { scrap: false, veyra: false },
    gifts: [],
    encounter: { from: 4, to: colony, count: 1, defending: true },
    events: ["distress"],
    answered: {},
    log: [],
    result: null,
  };
  reveal(c);
  return c;
}
export function territory(c: Campaign, owner: Faction = "terran") {
  return c.stars.filter((s) => s.owner === owner);
}
export function income(c: Campaign) {
  const owned = territory(c);
  const routes = Number(c.treaty.scrap) + Number(c.treaty.veyra);
  return {
    supplies: owned.length * (c.tech.includes("trade") ? 2 : 1) + owned.filter((s) => s.mine).length * 2 + routes,
    science: 2 + owned.filter((s) => s.lab).length,
  };
}
export function record(c: Campaign, message: string) {
  c.log.unshift("T" + c.turn + " · " + message);
  c.log.length = Math.min(32, c.log.length);
}
function enqueue(c: Campaign, chapter: Chapter) {
  if (c.answered[chapter] === undefined && !c.events.includes(chapter)) c.events.push(chapter);
}
function reveal(c: Campaign) {
  for (const s of territory(c)) {
    s.known = true;
    for (const i of s.links) if (i !== rift || c.turn >= 6) c.stars[i]!.known = true;
  }
  if (c.stars.some((s) => s.known && s.owner === "veyra")) enqueue(c, "choir");
}
export function occupation(c: Campaign) {
  return c.stars[rift]!.owner === "terran";
}
export function objective(c: Campaign) {
  if (c.result) return c.result;
  if (c.turn === 1 && c.encounter?.defending) return "Defend Kestrel";
  if (c.turn < 6) return territory(c).length >= 5 ? "Hold the frontier · Signal due on turn 6" : "Secure the frontier · Hold 5 systems";
  if (!occupation(c)) return "Destroy the carrier at Noctis";
  const remaining = 7 - territory(c).length;
  return remaining > 0 ? "Hold Noctis and " + remaining + " more system" + (remaining === 1 ? "" : "s") : "Eliminate the remaining Hollow";
}
export function settle(c: Campaign) {
  reveal(c);
  if (!territory(c).length) c.result = "Defeat";
  else if (!c.events.length && occupation(c) && territory(c).length >= 7 && !territory(c, "hollow").length) c.result = "Victory";
  if (c.result) c.events = [];
  for (const f of ["scrap", "veyra"] as const) if (!territory(c, f).length) c.treaty[f] = false;
}
export function ready(c: Campaign) {
  return !c.result && !c.encounter && !c.events.length;
}
export function prerequisite(tech: Tech) {
  const branch = branches.find((b) => b.tech.includes(tech))!;
  const tier = branch.tech.indexOf(tech);
  return { cost: techCosts[tier]!, requires: branch.tech[tier - 1] };
}
export function unlock(c: Campaign, tech: Tech) {
  const { cost, requires } = prerequisite(tech);
  if (!ready(c) || c.tech.includes(tech) || (requires && !c.tech.includes(requires)) || c.science < cost) return false;
  c.science -= cost;
  c.tech.push(tech);
  record(c, "Research complete · " + research[tech][0]);
  return true;
}
export const projects = {
  fleet: ["Deploy fleet", 3, "+1 fleet at this system"],
  mine: ["Refinery", 4, "+2 supplies per turn"],
  lab: ["Research lab", 5, "+1 research per turn"],
  fort: ["Bastion", 5, "+2 defense when invaded"],
} as const;
export type Project = keyof typeof projects;
export function build(c: Campaign, i: number, project: Project) {
  const s = c.stars[i];
  const [name, cost] = projects[project];
  if (!ready(c) || s?.owner !== "terran" || c.supplies < cost || (project === "fleet" ? s.fleet >= 5 : s[project])) return false;
  c.supplies -= cost;
  if (project === "fleet") s.fleet++;
  else s[project] = true;
  record(c, s.name + " · " + name);
  return true;
}
export function negotiate(c: Campaign, f: Rival, action: "gift" | "peace" | "war") {
  if (!ready(c) || !territory(c, f).length || c.treaty[f] !== (action === "war")) return false;
  if (action === "gift") {
    if (c.gifts.includes(f) || c.supplies < 3 || c.relations[f] >= 2) return false;
    c.supplies -= 3;
    c.gifts.push(f);
    c.relations[f]++;
  } else {
    if (action === "peace" && c.relations[f] < 1) return false;
    c.treaty[f] = action === "peace";
    if (action === "war") c.relations[f] = -2;
  }
  record(c, factions[f].name + " · " + (action === "gift" ? "Aid received" : action === "war" ? "Pact ended" : "Trade pact signed"));
  return true;
}
export function destinations(c: Campaign, from: number) {
  const s = c.stars[from];
  if (!ready(c) || !s?.fleet || s.owner !== "terran" || !c.orders) return [];
  const links = new Set(s.links);
  if (c.tech.includes("warp")) for (const i of s.links) if (c.stars[i]!.known) for (const j of c.stars[i]!.links) links.add(j);
  return [...links].filter((i) => {
    const { known, owner, fleet } = c.stars[i]!;
    if (!known || i === from) return false;
    if (owner === "terran") return fleet < 5;
    return !owner || owner === "hollow" || !c.treaty[owner];
  });
}
function promote(c: Campaign) {
  if (c.rank >= promotions.length - 1) return;
  c.rank++;
  record(c, "Fleet promotion · " + promotions[c.rank]![1]);
}
function capture(c: Campaign, index: number, owner: Faction, fleet: number) {
  const s = c.stars[index]!;
  s.owner = owner;
  s.fleet = fleet;
  s.fort = false;
  if (owner === "hollow") s.mine = s.lab = false;
  if (s.known || owner === "terran") record(c, factions[owner].name + " took " + s.name + ".");
}
export function move(c: Campaign, from: number, to: number, count: number) {
  const a = c.stars[from],
    b = c.stars[to];
  if (!a || !b || !Number.isInteger(count) || count < 1 || count > a.fleet || !destinations(c, from).includes(to)) return false;
  if (b.owner === "terran" && b.fleet + count > 5) return false;
  c.orders--;
  if (b.owner && b.owner !== "terran") {
    c.encounter = { from, to, count, defending: false };
    if (b.owner !== "hollow") c.relations[b.owner] = Math.max(-2, c.relations[b.owner] - 1);
    return true;
  }
  a.fleet -= count;
  if (!b.owner) capture(c, to, "terran", count);
  else {
    b.fleet += count;
    record(c, count + " fleet" + (count === 1 ? "" : "s") + " arrived at " + b.name + ".");
  }
  settle(c);
  return true;
}
export function mission(c: Campaign): Mission {
  const { from, to, defending, count } = c.encounter!;
  const target = c.stars[to]!;
  const enemy = (defending ? c.stars[from]!.owner : target.owner)!;
  const danger = enemy === "hollow" ? Math.min(2, territory(c, "hollow").length - 1) : 0;
  const opening = c.turn === 1 && defending && to === colony && c.rank === 0;
  const boss = to === rift && enemy === "hollow";
  const stage = opening ? 0 : boss ? 3 : c.rank < 2 ? 1 : c.rank < 4 ? 2 : 3;
  const strength = (defending ? count : target.fleet) + danger;
  return {
    stage,
    rank: c.rank,
    enemy,
    tech: [...c.tech],
    strength: boss ? 5 : Math.min(stage + 2, Math.max(1, strength)),
    defense: Math.min(3, defending ? target.fleet + (target.fort ? 2 : 0) : count - 1),
    boss,
    terrain: target.terrain,
  };
}
export function resolveBattle(c: Campaign, won: boolean) {
  if (!c.encounter || c.events.length || c.result) return false;
  const { from, to, count, defending } = c.encounter;
  const a = c.stars[from]!,
    b = c.stars[to]!;
  const { enemy, boss } = mission(c);
  c.encounter = null;
  a.fleet -= count;
  if (won !== defending) capture(c, to, a.owner!, count);
  else record(c, b.name + " held against " + factions[a.owner!].name + ".");
  if (won || c.rank === 0) promote(c);
  if (!won && territory(c).length && !territory(c).some((s) => s.fleet)) {
    const haven = territory(c)[0]!;
    haven.fleet = 1;
    record(c, "Union reserve arrived at " + haven.name + ".");
  }
  if (enemy === "scrap") enqueue(c, "salvagers");
  if (boss && won) enqueue(c, "heart");
  settle(c);
  return true;
}

export type Transit = (from: number, to: number, faction: Faction) => void;
function rivalTurn(c: Campaign, f: Exclude<Faction, "terran">, travel: Transit) {
  const holdings = territory(c, f);
  if (!holdings.length) return;
  const hostile = f === "hollow" || !c.treaty[f];
  const frontier = holdings.filter((s) => s.links.some((i) => c.stars[i]!.owner !== f));
  const staging = frontier.length ? frontier : holdings;
  const origin = staging.reduce((best, s) => (s.fleet < best.fleet ? s : best));
  origin.fleet = Math.min(5, origin.fleet + 1);
  let best = 0;
  let order: Encounter | null = null;
  for (const a of frontier) {
    if (a.fleet < 2) continue;
    for (const to of a.links) {
      const b = c.stars[to]!;
      if (b.owner === f || to === rift || to === c.encounter?.from || (b.owner === "hollow" && f !== "hollow")) continue;
      if (b.owner === "terran" && (!hostile || c.encounter || c.turn < 3 || c.turn % 2 !== 0)) continue;
      const count = a.fleet - 1;
      const defenses = b.fleet + (b.fort ? 2 : 0);
      if (b.owner && b.owner !== "terran" && count <= defenses) continue;
      const score = (b.owner === null ? 10 : b.owner === "terran" ? 5 : 3) + count - defenses;
      if (score > best) {
        best = score;
        order = { from: c.stars.indexOf(a), to, count, defending: b.owner === "terran" };
      }
    }
  }
  if (!order) return;
  const { from, to, count, defending } = order;
  const a = c.stars[from]!,
    b = c.stars[to]!;
  if (defending) {
    a.known = true;
    c.encounter = order;
    return;
  }
  if (a.known && b.known) travel(from, to, f);
  a.fleet -= count;
  capture(c, to, f, count - b.fleet);
}
export function endTurn(c: Campaign, travel: Transit = () => {}) {
  if (!ready(c)) return false;
  const gain = income(c);
  c.supplies += gain.supplies;
  c.science += gain.science;
  c.turn++;
  c.orders = 2;
  c.gifts = [];
  if (c.turn === 3) enqueue(c, "salvagers");
  if (c.turn === 6) {
    const s = c.stars[rift]!;
    s.known = true;
    capture(c, rift, "hollow", 5);
    enqueue(c, "silence");
  }
  if (c.turn === 8 && !occupation(c)) enqueue(c, "return");
  const order: Exclude<Faction, "terran">[] = c.turn % 4 === 0 ? ["scrap", "veyra"] : ["veyra", "scrap"];
  if (c.turn > 6) order.unshift("hollow");
  for (const f of order) {
    rivalTurn(c, f, travel);
  }
  settle(c);
  return true;
}
