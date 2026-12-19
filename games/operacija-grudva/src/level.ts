/**
 * The Tuzla salt works at night. One character per tile, rows run north to south:
 * `.` yard, `,` grass, `:` park path, `=` gravel, `_` indoor floor, `~` brine,
 * `#` wall, `F` fence, `H` hole in the fence, `T` tree, `C` chimney, `D` locked museum door,
 * low cover: `S` salt pile, `c` crate, `b` sacks, `W` brine well, `p` pipe, `m` machine, `k` bench, `v` showcase,
 * markers: `P` player start, `K` museum key, `G` the lump of salt, `E` the getaway bike.
 */
export const tileRows: readonly string[] = [
  "FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF",
  "F..................................................F",
  "F.############.....###############......#########..F",
  "F.#_________C#.....#_____________#......#_______#..F",
  "F.#_mm___mm__#.....#_vv_______vv_#......#_mm__m_#..F",
  "F.#___________.....#______G______#......#_______#..F",
  "F.#___________.....#_____________#......#_______#..F",
  "F.#__________#.....#_vv_______vv_#......####_####..F",
  "F.#_mm___mm__#.....#_____________#.................F",
  "F.#__________#.....#_____________#........pppp.....F",
  "F.#__________#.....#######DD######....W.....W....W.F",
  "F.#####__#####.....................................F",
  "F..............c....................ppp............F",
  "F.................cc.....................W.....W...F",
  "F....................======================........F",
  "F.######__#######....=~~~~~~~~~==~~~~~~~~~=........F",
  "F.#_____________#....=~~~~~~~~~==~~~~~~~~~=........F",
  "F.#_SS______SS__#....=~~~~~~~~~==~~~~~~~~~=........F",
  "F.#_SS______SS__#....=~~~~~~~~~==~~~~~~~~~=........F",
  "F.#_____________#....=~~~~~~~~~==~~~~~~~~~=........F",
  "F.#___bbbb_______....======================........F",
  "F.#________SS____..................................F",
  "F.#_SSS____SS___#..........bb......................F",
  "F.#_SSS____SS___#...cc............cccc.....#######.F",
  "F.#_____________#....c............cccc.....#__c__#.F",
  "F.###############..........................______#.F",
  "F.............................=============#___K_#.F",
  "F.............................=============#_____#.F",
  "F.............................=============#######.F",
  "FFFFFFFFHHFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF",
  "T,,,,,,,::,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,T,,T",
  "T,,T,,,,:,,,,T,,,,,,kk,,,T,,,,,,,T,,,,,,T,,,,,,,,,,T",
  "T,,,,,,,:,,,,,,,:::::::::::::::::::::::::::::::,,,,T",
  "T,,,,,,,:,,T,,,,:,,,~~~~,,,,T,,,,,,,,,,,,,,,,,:,,,,T",
  "T,,,,T,,:,,,kk,,:,,,~~~~,,,,,,,,,,,,,,,,,,,,,,:,,,,T",
  "T,,::::::::::::::::::::::::::::::::::::::::::::,,,,T",
  "T,,,:,P,,,,,,,,,,,,,,,,,,,,,,,kk,,,,,,,,,,,,,,,,,,,T",
  "T,,,E,,,,,T,,,,,,,,,T,,,,,,T,,,,,,,T,,,,,,,,,,,,T,,T",
  "T,,,:,,,,,,,,,,T,,,,,,,,,,,,,,,,,,,,,,,,,,T,,,,,,,,T",
  "TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT",
];

/** A tile position: column from the west edge, row from the north edge. */
export type TileCoords = readonly [col: number, row: number];

export interface GuardPlan {
  route: readonly TileCoords[];
  /** Walk the route as a loop, or back and forth. */
  loop: boolean;
  /** Seconds spent looking around at each waypoint. */
  wait: number;
  /** Only joins once the lump of salt is gone, walking in from `spawn`. */
  reinforcement?: { spawn: TileCoords };
}

export const guardPlans: readonly GuardPlan[] = [
  // Park watchman along the Slana banja paths.
  {
    route: [
      [17, 32],
      [45, 32],
      [45, 35],
      [17, 35],
    ],
    loop: true,
    wait: 1.5,
  },
  // West yard, between the warehouse and the evaporation pans.
  {
    route: [
      [18, 11],
      [18, 27],
    ],
    loop: false,
    wait: 2,
  },
  // In front of the museum.
  {
    route: [
      [17, 12],
      [35, 11],
    ],
    loop: false,
    wait: 2.5,
  },
  // Round the evaporation pans on the gravel walkway.
  {
    route: [
      [21, 14],
      [42, 14],
      [42, 20],
      [21, 20],
    ],
    loop: true,
    wait: 1,
  },
  // The main gate, beside the gatehouse.
  {
    route: [
      [41, 21],
      [41, 28],
      [31, 27],
    ],
    loop: false,
    wait: 2,
  },
  // Brine wells and the pump station.
  {
    route: [
      [36, 8],
      [50, 8],
      [50, 13],
      [36, 13],
    ],
    loop: true,
    wait: 1.2,
  },
  // Reinforcement guarding the way back to the hole in the fence.
  {
    route: [
      [3, 27],
      [21, 27],
    ],
    loop: false,
    wait: 1.5,
    reinforcement: { spawn: [44, 25] },
  },
];

export interface CameraPlan {
  tile: TileCoords;
  /** Middle of the sweep in radians: 0 looks east, π/2 south. */
  angle: number;
  sweep: number;
}

export const cameraPlans: readonly CameraPlan[] = [
  { tile: [17, 14], angle: 0.75, sweep: 0.7 },
  { tile: [20, 3], angle: 0.85, sweep: 0.55 },
];

/** Lamp posts, on walkable tiles. */
export const lampTiles: readonly TileCoords[] = [
  [14, 12],
  [34, 11],
  [46, 11],
  [17, 21],
  [43, 22],
  [29, 25],
  [10, 30],
  [30, 33],
  [26, 6],
];

/** Wall colours per building; walls outside every area use the first colour. */
export const wallAreas: readonly { from: TileCoords; to: TileCoords; color: string }[] = [
  { from: [0, 0], to: [51, 39], color: "#9a948a" },
  { from: [2, 2], to: [13, 11], color: "#a4513c" },
  { from: [19, 2], to: [33, 10], color: "#e3dccb" },
  { from: [40, 2], to: [48, 7], color: "#7d8f99" },
  { from: [2, 15], to: [16, 25], color: "#b9ab94" },
  { from: [43, 23], to: [49, 28], color: "#c9b27a" },
];

export const groundLabels: readonly { text: string; at: readonly [x: number, z: number]; width: number }[] = [
  { text: "MUZEJ SOLI", at: [26.5, 8.6], width: 5 },
  { text: "STARA TVORNICA", at: [7.5, 6.5], width: 6 },
  { text: "SKLADIŠTE SOLI", at: [9.5, 24.4], width: 6 },
  { text: "CRPNA STANICA", at: [44.5, 6.2], width: 5 },
  { text: "PORTIRNICA", at: [46.5, 27.5], width: 3.6 },
  { text: "SLANA BANJA", at: [30, 37.6], width: 6 },
  { text: "SOLNE TAVE", at: [31.5, 21.4], width: 4 },
];
