import type { Campaign } from "./campaign";
import { colony, promotions, factions, research, rivals, sector } from "./sector";
import { chapters } from "./story";

function between(value: number, min = 0, max = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(value) && value >= min && value <= max;
}
function valid(c: Campaign) {
  if (c.guidance !== undefined && c.guidance !== "skipped" && c.guidance !== "completed") return false;
  if (!between(c.turn, 1) || !between(c.orders, 0, 2) || !between(c.supplies) || !between(c.science)) return false;
  if (![null, "Victory", "Defeat"].includes(c.result)) return false;
  if (!Array.isArray(c.log) || !c.log.every((line) => typeof line === "string")) return false;
  if (!Array.isArray(c.tech) || !c.tech.every((id) => Object.hasOwn(research, id))) return false;
  if (c.invasion !== null && !between(c.invasion, 1, c.turn)) return false;
  if (!between(c.adaptation, 0, 3)) return false;
  for (const list of [c.inbox, c.read, c.events]) {
    if (
      !Array.isArray(list) ||
      new Set(list).size !== list.length ||
      !list.every((id) => Object.hasOwn(chapters, id) && c.inbox.includes(id))
    )
      return false;
  }
  if (c.events.some((id) => !chapters[id].choices || c.answered?.[id] !== undefined)) return false;
  if (
    !c.answered ||
    typeof c.answered !== "object" ||
    !Object.entries(c.answered).every(([key, v]) => Object.hasOwn(chapters, key) && between(v, 0, 1))
  )
    return false;
  if (!Array.isArray(c.gifts) || !c.gifts.every((f) => rivals.includes(f))) return false;
  if (!rivals.every((f) => between(c.relations[f], -2, 2) && typeof c.treaty[f] === "boolean")) return false;
  const chart = sector();
  if (!between(c.rank, 0, promotions.length - 1)) return false;
  if (c.lastClash !== undefined) {
    const { system, won, lead } = c.lastClash;
    if (
      !between(system, 0, chart.length - 1) ||
      typeof won !== "boolean" ||
      (lead !== undefined && !["Fighters", "Frigate", "Dreadnought"].includes(lead))
    )
      return false;
  }
  if (!Array.isArray(c.stars) || c.stars.length !== chart.length) return false;
  for (const [i, s] of c.stars.entries()) {
    if (!between(s.fleet, 0, 5) || ![s.mine, s.lab, s.fort, s.known, s.abandoned].every((v) => typeof v === "boolean")) return false;
    if (s.owner !== null && !Object.hasOwn(factions, s.owner)) return false;
    const { mine, lab, fort, known, owner, fleet, abandoned } = s;
    c.stars[i] = { ...chart[i]!, mine, lab, fort, known, owner, fleet, abandoned };
  }
  if (!c.rank)
    return (
      c.encounter?.from === colony &&
      c.encounter.to === colony &&
      c.encounter.defending === true &&
      c.encounter.count === 1 &&
      c.stars[colony]!.owner === "terran"
    );
  if (c.encounter !== null) {
    const { from, to, defending, count } = c.encounter;
    const a = c.stars[from],
      b = c.stars[to];
    if (!a?.owner || !b?.owner || !between(count, 1, a.fleet) || !between(from) || !between(to)) return false;
    if (defending !== (b.owner === "terran") || defending === (a.owner === "terran")) return false;
  }
  return true;
}

export type Slot = "auto" | "checkpoint";
const key = (slot: Slot) => "orbit-breaker.v2." + slot;

// Keep the original campaign slots intact. Old patrol rank zero was already a live siege.
function upgrade(c: Campaign) {
  c.guidance = "skipped";
  c.rank++;
  c.adaptation = 0;
  c.invasion = c.turn >= 6 ? 6 : null;
  c.inbox = ["distress", "patrol", "concession"];
  if (c.rank >= 2) c.inbox.push("salvagers", "frontier");
  if (c.rank >= 3 || c.invasion) c.inbox.push("echo");
  if (c.invasion) c.inbox.push("silence", "alliance", "return");
  c.read = c.inbox.slice();
  c.events = c.invasion ? ["alliance"] : [];
  c.answered = {};
  for (const s of c.stars) s.abandoned = false;
  return c;
}
export function save(c: Campaign, slot: Slot = "auto") {
  try {
    localStorage.setItem(key(slot), JSON.stringify(c));
    return true;
  } catch {
    return false;
  }
}
export function load(slot: Slot = "auto"): Campaign | null {
  try {
    const data = localStorage.getItem(key(slot));
    const previous = data === null ? localStorage.getItem("orbit-breaker.v1." + slot) : null;
    if (data === null && !previous) return null;
    const campaign: Campaign = data === null ? upgrade(JSON.parse(previous!)) : JSON.parse(data);
    // Earlier imports could mark the epilogue as read without ever adding it to the inbox.
    if (campaign.result === "Victory" && !campaign.inbox.includes("heart")) campaign.inbox.push("heart");
    return valid(campaign) ? campaign : null;
  } catch {
    return null;
  }
}
