import type { Mission } from "./sector";
import type { Point } from "./battle";

const worlds = [
  { kind: "Planet", radius: 44, price: 105, income: 2, range: 217, power: 10, rank: 0, owned: true, fort: false },
  { kind: "Moon", radius: 31, price: 75, income: 1, range: 191, power: 9, rank: 2, owned: false, fort: false },
  { kind: "Asteroid", radius: 28, price: 60, income: 2, range: 218, power: 4, rank: 1, owned: true, fort: false },
  { kind: "Asteroid", radius: 30, price: 60, income: 2, range: 218, power: 4, rank: 4, owned: false, fort: false },
  { kind: "Planet", radius: 48, price: 105, income: 2, range: 217, power: 10, rank: 5, owned: false, fort: false },
  { kind: "Moon", radius: 33, price: 75, income: 1, range: 191, power: 9, rank: 5, owned: false, fort: true },
] as const;
export type Site = (typeof worlds)[number] & Point;
type Position = [number, number];

function layout(name: string, controls: Position[], positions: Position[] & { length: typeof worlds.length }) {
  const sites: Site[] = worlds.map((world, i) => {
    const [x, y] = positions[i]!;
    return { ...world, x, y };
  });
  const fort = sites.find((site) => site.fort)!;
  const route: Point[] = [];
  // Smooth the turns, then measure the lane so ship speeds stay constant.
  for (let i = 0; i < controls.length - 1; i++) {
    const a = controls[Math.max(0, i - 1)]!,
      b = controls[i]!,
      c = controls[i + 1]!,
      d = controls[Math.min(controls.length - 1, i + 2)]!;
    for (let step = 0; step < 24; step++) {
      const t = step / 24;
      function coordinate(k: 0 | 1) {
        return b[k] + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k])));
      }
      route.push({ x: coordinate(0), y: coordinate(1) });
    }
  }
  const [x, y] = controls.at(-1)!;
  route.push({ x, y });
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const lengths = [0];
  for (let i = 1; i < route.length; i++) lengths.push(lengths[i - 1]! + distance(route[i - 1]!, route[i]!));
  const laneLength = lengths.at(-1)!;
  function along(path: number, offset = 0) {
    const pos = Math.max(0, Math.min(laneLength, path));
    let low = 0,
      high = lengths.length - 1;
    while (high - low > 1) {
      const mid = (high + low) >> 1;
      if (lengths[mid]! <= pos) low = mid;
      else high = mid;
    }
    const a = route[low]!,
      b = route[high]!;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const t = (pos - lengths[low]!) / (lengths[high]! - lengths[low]!);
    return {
      x: a.x + (b.x - a.x) * t - offset * Math.sin(angle),
      y: a.y + (b.y - a.y) * t + offset * Math.cos(angle),
      angle,
    };
  }

  const arrows = [];
  for (let path = 100; path < laneLength - 55; path += 107) arrows.push({ ...along(path), path, reversed: path > laneLength / 2 });
  return { name, sites, fort, route, laneLength, along, arrows };
}

export type Layout = ReturnType<typeof layout>;
export const layouts = [
  layout(
    "Opal Run",
    [
      [106, 275],
      [208, 275],
      [325, 148],
      [471, 148],
      [725, 402],
      [878, 402],
      [995, 275],
      [1094, 275],
    ],
    [
      [227, 93],
      [385, 285],
      [495, 432],
      [687, 91],
      [815, 252],
      [974, 436],
    ],
  ),
  layout(
    "Twin Suns",
    [
      [106, 220],
      [218, 220],
      [390, 297],
      [535, 385],
      [665, 385],
      [810, 297],
      [982, 220],
      [1094, 220],
    ],
    [
      [277, 98],
      [352, 415],
      [473, 191],
      [705, 191],
      [804, 438],
      [968, 331],
    ],
  ),
  layout(
    "Riftfall",
    [
      [106, 330],
      [236, 330],
      [412, 166],
      [550, 165],
      [771, 360],
      [901, 271],
      [989, 195],
      [1094, 195],
    ],
    [
      [243, 156],
      [410, 313],
      [526, 412],
      [687, 92],
      [814, 163],
      [950, 357],
    ],
  ),
] as const;

export function missionLayout(mission?: Mission) {
  if (!mission?.stage || (mission.rank ?? 0) <= 1 || mission.terrain < 0) return layouts[0];
  if (mission.boss) return layouts[2];
  return layouts[mission.terrain % layouts.length]!;
}
