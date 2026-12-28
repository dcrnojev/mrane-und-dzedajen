export const factions = {
  terran: {
    name: "Terran Union",
    color: "#5eeeff",
    speaker: "Capt. Mara Vale",
    trait: "Union commanders earn 5 credits per second instead of 4.",
  },
  scrap: { name: "Scrapborn Clans", color: "#ffb356", speaker: "Rook", trait: "Every seven wrecks launch three free fighters." },
  veyra: { name: "Veyra Collective", color: "#c798ff", speaker: "Iri", trait: "Linked ships absorb 25% of regular damage." },
  hollow: {
    name: "The Hollow",
    color: "#ff617d",
    speaker: "Unknown signal",
    trait: "Each kill gives future ships 5% more hull, up to 30%.",
  },
};
export type Faction = keyof typeof factions;
export type Rival = "scrap" | "veyra";
export const rivals: Rival[] = ["scrap", "veyra"];
export const research = {
  plasma: ["Plasma guns", "Ships deal 20% more damage."],
  missiles: ["Homing missiles", "Frigates fire a second shot for 8 damage."],
  orbital: ["Orbital strike", "Fire every 32s for 100 damage to enemy ships and 60 to structures."],
  armor: ["Composite hulls", "Ships launch with 25% more hull."],
  shields: ["Core shields", "Start each battle with 200 extra core health."],
  repair: ["Repair drones", "Every ship repairs 2 hull per second."],
  mining: ["Deep mining", "Each asteroid station level earns an extra credit per second."],
  salvage: ["Salvage drones", "Collect double bounties on destroyed ships."],
  trade: ["Trade routes", "Gain one extra supply per Union system each turn."],
  cloak: ["Phase cloak", "Fighters evade targeting for the first 6 seconds."],
  warp: ["Warp drives", "Jump across two lanes in one order, even past enemy lines."],
  gravity: ["Gravity wells", "Slow all enemy ships by 20%."],
} as const;
export type Tech = keyof typeof research;
export const branches: { name: string; tech: Tech[] }[] = [
  { name: "Warfare", tech: ["plasma", "missiles", "orbital"] },
  { name: "Engineering", tech: ["armor", "shields", "repair"] },
  { name: "Economy", tech: ["mining", "salvage", "trade"] },
  { name: "Experimental", tech: ["cloak", "warp", "gravity"] },
];
export const techCosts = [3, 5, 8];
export const promotions = [
  ["Cadet", "Fighters and one station at Kestrel"],
  ["Patrol", "Fighters and a second station site"],
  ["Escort", "Frigates, moon stations, station roles and fleet boost"],
  ["Veterans", "Fighters gain 25% hull and damage. Stations can upgrade to level 2."],
  ["Siege", "Dreadnoughts and a second asteroid site"],
  ["Vanguard", "Frigates gain 25% hull and damage. Both frontline sites open."],
  ["Flagship", "Dreadnoughts gain 25% hull and damage."],
] as const;
export interface Mission {
  invasion?: boolean;
  convoy?: boolean;
  ally?: Rival;
  adaptation?: number;
  rank?: number;
  stage?: number;
  enemy: Faction;
  tech: Tech[];
  strength: number;
  defense: number;
  boss: boolean;
  terrain: number;
}
export interface Star {
  name: string;
  x: number;
  y: number;
  terrain: number;
  links: number[];
  owner: Faction | null;
  fleet: number;
  known: boolean;
  abandoned: boolean;
  mine: boolean;
  lab: boolean;
  fort: boolean;
}

export const rift = 11;
export const haven = 0;
export const colony = 1;
export const opal = 3;
export const cinder = 4;
export const port = 5;
export const echo = 10;
export function sector(): Star[] {
  const chart: [string, number, number, number, Faction | null, number, number[]][] = [
    ["Haven", 12, 16, 0, null, 0, [1, 3]],
    ["Kestrel", 11, 49, 0, "terran", 3, [2, 3, 4]],
    ["Mirren", 14, 81, 1, null, 0, [5]],
    ["Opal", 35, 24, 4, null, 0, [4, 6]],
    ["Cinder", 39, 53, 3, "scrap", 2, [5, 6, 7]],
    ["Port 9", 36, 84, 0, null, 0, [7, 8]],
    ["Rust", 61, 15, 2, "scrap", 3, [7, 9]],
    ["Sable", 63, 45, 5, null, 0, [8, 9, 10]],
    ["Lyra", 60, 76, 1, "veyra", 2, [11]],
    ["Aster", 87, 22, 4, "veyra", 3, [10]],
    ["Echo", 88, 52, 5, null, 0, [11]],
    ["Noctis", 87, 83, 3, "scrap", 2, []],
  ];
  const stars = chart.map(([name, x, y, terrain, owner, fleet, links]) => ({
    name,
    x,
    y,
    terrain,
    owner,
    fleet,
    links,
    known: false,
    abandoned: false,
    mine: false,
    lab: false,
    fort: false,
  }));
  for (const [i, star] of stars.entries()) for (const link of star.links) if (link > i) stars[link]!.links.push(i);
  return stars;
}
