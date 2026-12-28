import type { Hull } from "./battle";
import {
  branches,
  colony,
  cinder,
  opal,
  port,
  echo,
  rivals,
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
  guidance?: "skipped" | "completed";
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
  lastClash?: { system: number; won: boolean; lead?: Hull["name"] };
  inbox: Chapter[];
  read: Chapter[];
  events: Chapter[];
  invasion: number | null;
  adaptation: number;
  answered: Partial<Record<Chapter, number>>;
  log: string[];
  result: "Victory" | "Defeat" | null;
}

export type Chapter =
  | "distress"
  | "patrol"
  | "concession"
  | "salvagers"
  | "frontier"
  | "port"
  | "choir"
  | "echo"
  | "silence"
  | "alliance"
  | "return"
  | "rescue"
  | "heart";
export function newCampaign(): Campaign {
  const c: Campaign = {
    turn: 1,
    rank: 0,
    supplies: 6,
    science: 3,
    orders: 2,
    stars: sector(),
    tech: [],
    relations: { scrap: 0, veyra: 0 },
    treaty: { scrap: false, veyra: false },
    gifts: [],
    encounter: { from: colony, to: colony, count: 1, defending: true },
    inbox: ["distress"],
    read: [],
    events: [],
    invasion: null,
    adaptation: 0,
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
function transmit(c: Campaign, chapter: Chapter) {
  if (c.inbox.includes(chapter)) return;
  c.inbox.push(chapter);
  if (["port", "choir", "alliance", "return"].includes(chapter)) c.events.push(chapter);
}
export function firstLanding(c: Campaign) {
  return c.rank === 1 && !c.inbox.includes("concession");
}
function reveal(c: Campaign) {
  if (c.rank === 0 || firstLanding(c)) {
    c.stars[colony]!.known = true;
    if (c.rank) c.stars[opal]!.known = true;
    return;
  }
  for (const s of c.stars) {
    if (!s.owner || s.owner === "hollow" || (s.owner !== "terran" && !c.treaty[s.owner])) continue;
    if (!c.invasion && (s === c.stars[rift] || s === c.stars[echo])) continue;
    s.known = true;
    for (const i of s.links) if (c.invasion || (i !== rift && i !== echo)) c.stars[i]!.known = true;
  }
  if (c.rank < 2) return;
  if (c.stars[port]!.known) transmit(c, "port");
  if (c.stars.some((s) => s.known && s.owner === "veyra")) transmit(c, "choir");
  if (c.rank >= 3 || c.treaty.scrap || c.treaty.veyra) transmit(c, "echo");
}
function occupation(c: Campaign) {
  return c.stars[rift]!.owner === "terran";
}
export function coalition(c: Campaign) {
  return c.stars.filter((s) => s.owner === "terran" || (s.known && s.owner && s.owner !== "hollow" && c.treaty[s.owner])).length;
}
export function signalDue(c: Campaign) {
  return !c.invasion && c.turn >= 4 && c.inbox.includes("echo") && coalition(c) >= 5;
}
export function act(c: Campaign) {
  if (!c.rank) return "Prologue";
  if (c.invasion) return c.turn === c.invasion ? "III · The signal" : "IV · Old enemies";
  return c.rank === 1 ? "I · Border disputes" : "II · Frontier war";
}
export function objective(c: Campaign) {
  if (c.result) return c.result;
  if (!c.rank) return "Complete flight training";
  if (c.encounter) return (c.encounter.defending ? "Defend " : "Invade ") + c.stars[c.encounter.to]!.name;
  if (firstLanding(c)) return "Investigate Opal";
  if (c.rank === 1) return "Win a battle to earn frigates";
  if (!c.invasion) {
    if (signalDue(c)) return "End turn to trace Finn’s signal";
    if (!c.inbox.includes("echo")) return "Win another battle or sign a pact";
    if (coalition(c) >= 5) return "Hold the frontier through turn 4";
    return "Hold 5 systems with allies · " + coalition(c) + "/5";
  }
  if (!occupation(c)) return "Destroy the carrier at Noctis";
  return coalition(c) < 7 ? "Hold 7 systems with allies · " + coalition(c) + "/7" : "Eliminate the remaining Hollow";
}
export function settle(c: Campaign) {
  reveal(c);
  for (const f of rivals) if (!territory(c, f).length) c.treaty[f] = false;
  if (!territory(c).length) c.result = "Defeat";
  else if (!c.encounter && c.invasion && occupation(c) && coalition(c) >= 7 && !territory(c, "hollow").length) c.result = "Victory";
}
export function ready(c: Campaign) {
  return !c.result && !c.encounter;
}
export function available(c: Campaign, tech: Tech) {
  return c.rank >= 2 && (!!c.invasion || !branches[3]!.tech.includes(tech));
}
export function prerequisite(tech: Tech) {
  const branch = branches.find((b) => b.tech.includes(tech))!;
  const tier = branch.tech.indexOf(tech);
  return { cost: techCosts[tier]!, requires: branch.tech[tier - 1] };
}
export function unlock(c: Campaign, tech: Tech) {
  const { cost, requires } = prerequisite(tech);
  if (!ready(c) || !available(c, tech) || c.tech.includes(tech) || (requires && !c.tech.includes(requires)) || c.science < cost)
    return false;
  c.science -= cost;
  c.tech.push(tech);
  record(c, "Research complete · " + research[tech][0]);
  return true;
}
export const projects = {
  fleet: ["Build a fleet", 3, "Add one group of ships here"],
  mine: ["Refinery", 4, "+2 supplies per turn"],
  lab: ["Research lab", 5, "+1 research per turn"],
  fort: ["Bastion", 5, "+2 defense when invaded"],
} as const;
export type Project = keyof typeof projects;
export function build(c: Campaign, i: number, project: Project) {
  const s = c.stars[i];
  const [name, cost] = projects[project];
  if (
    !ready(c) ||
    firstLanding(c) ||
    (project === "lab" && c.rank < 2) ||
    s?.owner !== "terran" ||
    c.supplies < cost ||
    (project === "fleet" ? s.fleet >= 5 : s[project])
  )
    return false;
  c.supplies -= cost;
  if (project === "fleet") s.fleet++;
  else s[project] = true;
  record(c, s.name + " · " + name);
  return true;
}
export function negotiate(c: Campaign, f: Rival, action: "gift" | "peace" | "war") {
  if (!ready(c) || c.rank < 2 || !c.stars.some((s) => s.owner === f && s.known) || c.treaty[f] !== (action === "war")) return false;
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
  settle(c);
  record(c, factions[f].name + " · " + (action === "gift" ? "Aid received" : action === "war" ? "Pact ended" : "Trade pact signed"));
  return true;
}
export function destinations(c: Campaign, from: number) {
  const s = c.stars[from];
  if (!ready(c) || !s?.fleet || s.owner !== "terran" || !c.orders) return [];
  const links = new Set(s.links);
  if (c.tech.includes("warp")) for (const i of s.links) if (c.stars[i]!.known) for (const j of c.stars[i]!.links) links.add(j);
  // A pact grants free passage across allied space, including chains of allied systems.
  for (const i of links) {
    const { owner, known } = c.stars[i]!;
    if (known && owner && owner !== "terran" && owner !== "hollow" && c.treaty[owner]) for (const j of c.stars[i]!.links) links.add(j);
  }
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
  s.abandoned = false;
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
  if (firstLanding(c)) {
    transmit(c, "concession");
    c.encounter = { from: cinder, to: opal, count: 1, defending: true };
  }
  settle(c);
  return true;
}
export function mission(c: Campaign): Mission {
  const { from, to, defending, count } = c.encounter!;
  const target = c.stars[to]!;
  const enemy = (defending ? c.stars[from]!.owner : target.owner)!;
  const danger = enemy === "hollow" ? Math.min(2, territory(c, "hollow").length - 1) : 0;
  const opening = c.rank === 0;
  const ally = enemy === "hollow" ? rivals.find((f) => c.treaty[f] || c.relations[f] >= 1) : undefined;
  const boss = to === rift && enemy === "hollow";
  const stage = opening ? 0 : boss ? 3 : c.rank < 3 ? 1 : c.rank < 5 ? 2 : 3;
  const strength = (defending ? count : target.fleet) + danger;
  return {
    invasion: !defending && c.rank >= 2,
    stage,
    ally,
    adaptation: c.adaptation,
    rank: c.rank,
    enemy,
    tech: [...c.tech],
    strength: boss ? 5 : Math.min(stage + 2, Math.max(1, strength)),
    defense: Math.min(3, defending ? target.fleet + (target.fort ? 2 : 0) : count - 1),
    boss,
    terrain: target.terrain,
  };
}
export function resolveBattle(c: Campaign, won: boolean, lead?: Hull["name"]) {
  if (!c.encounter || c.result) return false;
  if (!c.rank) {
    if (won) {
      c.encounter = null;
      promote(c);
      transmit(c, "patrol");
      settle(c);
    }
    return true;
  }
  const { from, to, count, defending } = c.encounter;
  const a = c.stars[from]!,
    b = c.stars[to]!;
  const { enemy, boss, ally } = mission(c);
  c.encounter = null;
  a.fleet -= count;
  if (won !== defending) capture(c, to, a.owner!, count);
  else record(c, b.name + " held against " + factions[a.owner!].name + ".");
  if (won) promote(c);
  if (!won && territory(c).length && !territory(c).some((s) => s.fleet)) {
    const haven = territory(c)[0]!;
    haven.fleet = 1;
    record(c, "Union reserve arrived at " + haven.name + ".");
  }
  if (enemy === "scrap") {
    c.lastClash = { system: to, won };
    if (lead) c.lastClash.lead = lead;
    transmit(c, "salvagers");
  }
  if (enemy === "hollow") {
    c.adaptation = Math.min(3, c.adaptation + 1);
    if (ally && won) transmit(c, "rescue");
  } else if (won) transmit(c, "frontier");
  if (boss && won) transmit(c, "heart");
  settle(c);
  return true;
}

export type Transit = (from: number, to: number, faction: Faction) => void;
function rivalTurn(c: Campaign, f: Exclude<Faction, "terran">, travel: Transit) {
  const holdings = territory(c, f).filter((s) => f === "hollow" || s !== c.stars[rift]);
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
      if (
        b.owner === f ||
        (!c.invasion && to === echo) ||
        to === rift ||
        to === c.encounter?.from ||
        (b.owner === "hollow" && f !== "hollow")
      )
        continue;
      if (b.owner === "terran" && (!hostile || c.encounter || c.turn < 3 || c.turn % 2 !== 0)) continue;
      const count = a.fleet - 1;
      const defenses = b.fleet + (b.fort ? 2 : 0);
      if (b.owner && b.owner !== "terran" && count <= defenses) continue;
      const reclaim = f === "scrap" && c.lastClash?.won && c.lastClash.system === to && b.owner === "terran";
      const score = (b.owner === null ? 10 : b.owner === "terran" ? 5 : 3) + count - defenses + (reclaim ? 4 : 0);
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
  if (!ready(c) || firstLanding(c)) return false;
  const invade = signalDue(c);
  const gain = income(c);
  c.supplies += gain.supplies;
  c.science += gain.science;
  c.turn++;
  c.orders = 2;
  c.gifts = [];
  if (invade) {
    c.invasion = c.turn;
    for (const star of c.stars) star.known = true;
    capture(c, rift, "hollow", 5);
    c.stars[echo]!.abandoned = true;
    record(c, "Echo evacuated · Noctis went dark.");
    transmit(c, "silence");
    transmit(c, "alliance");
    settle(c);
    return true;
  }
  const order: Exclude<Faction, "terran">[] = c.turn % 4 === 0 ? ["scrap", "veyra"] : ["veyra", "scrap"];
  if (c.invasion) {
    transmit(c, "return");
    order.unshift("hollow");
  }
  for (const f of order) rivalTurn(c, f, travel);
  settle(c);
  return true;
}
