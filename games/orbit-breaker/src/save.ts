import type { Campaign } from "./campaign";
import { promotions, factions, research, rivals, sector } from "./sector";
import { chapters } from "./story";

function between(value: number, min = 0, max = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(value) && value >= min && value <= max;
}
function valid(c: Campaign) {
  if (!between(c.turn, 1) || !between(c.orders, 0, 2) || !between(c.supplies) || !between(c.science)) return false;
  if (![null, "Victory", "Defeat"].includes(c.result)) return false;
  if (!Array.isArray(c.log) || !c.log.every((line) => typeof line === "string")) return false;
  if (!Array.isArray(c.tech) || !c.tech.every((id) => Object.hasOwn(research, id))) return false;
  if (!Array.isArray(c.events) || !c.events.every((id) => Object.hasOwn(chapters, id))) return false;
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
  if (!Array.isArray(c.stars) || c.stars.length !== chart.length) return false;
  for (const [i, s] of c.stars.entries()) {
    if (!between(s.fleet, 0, 5) || ![s.mine, s.lab, s.fort, s.known].every((v) => typeof v === "boolean")) return false;
    if (s.owner !== null && !Object.hasOwn(factions, s.owner)) return false;
    const { mine, lab, fort, known, owner, fleet } = s;
    c.stars[i] = { ...chart[i]!, mine, lab, fort, known, owner, fleet };
  }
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
const key = (slot: Slot) => "orbit-breaker.v1." + slot;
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
    if (!data) return null;
    const campaign: Campaign = JSON.parse(data);
    return valid(campaign) ? campaign : null;
  } catch {
    return null;
  }
}
