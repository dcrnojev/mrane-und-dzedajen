import type { TileCoords } from "./level";

export type TileKind =
  | "yard"
  | "grass"
  | "path"
  | "gravel"
  | "floor"
  | "brine"
  | "wall"
  | "fence"
  | "hole"
  | "tree"
  | "chimney"
  | "door"
  | "saltPile"
  | "crate"
  | "sacks"
  | "well"
  | "pipe"
  | "machine"
  | "bench"
  | "showcase";

interface TileTraits {
  blocksMovement: boolean;
  /** `low` cover hides a sneaking player but not a standing one; `tall` hides everything. */
  sight: "clear" | "low" | "tall";
  /** How loud footsteps are, relative to the yard. */
  noise: number;
  /** Walking speed, relative to the yard. */
  speed: number;
}

const walkable = (noise: number, speed = 1): TileTraits => ({ blocksMovement: false, sight: "clear", noise, speed });
const low: TileTraits = { blocksMovement: true, sight: "low", noise: 1, speed: 1 };
const tall: TileTraits = { blocksMovement: true, sight: "tall", noise: 1, speed: 1 };

const traitsByKind: Record<TileKind, TileTraits> = {
  yard: walkable(1),
  grass: walkable(0.75),
  path: walkable(0.9),
  gravel: walkable(1.8),
  floor: walkable(0.7),
  brine: walkable(2.3, 0.55),
  hole: walkable(0.75),
  wall: tall,
  tree: tall,
  chimney: tall,
  door: tall,
  fence: { blocksMovement: true, sight: "clear", noise: 1, speed: 1 },
  saltPile: low,
  crate: low,
  sacks: low,
  well: low,
  pipe: low,
  machine: low,
  bench: low,
  showcase: low,
};

const kindByChar: Record<string, TileKind> = {
  ".": "yard",
  ",": "grass",
  ":": "path",
  "=": "gravel",
  _: "floor",
  "~": "brine",
  "#": "wall",
  F: "fence",
  H: "hole",
  T: "tree",
  C: "chimney",
  D: "door",
  S: "saltPile",
  c: "crate",
  b: "sacks",
  W: "well",
  p: "pipe",
  m: "machine",
  k: "bench",
  v: "showcase",
  P: "grass",
  K: "floor",
  G: "floor",
  E: "path",
};

const sightStep = 0.08;

export class TileMap {
  readonly width: number;
  readonly height: number;
  private readonly kinds: TileKind[];
  private readonly rows: readonly string[];

  constructor(rows: readonly string[]) {
    this.rows = rows;
    this.height = rows.length;
    this.width = rows[0]?.length ?? 0;
    this.kinds = [];

    for (const [row, line] of rows.entries()) {
      if (line.length !== this.width) throw new Error(`Map row ${row} is ${line.length} tiles wide, not ${this.width}.`);
      for (const char of line) {
        const kind = kindByChar[char];
        if (!kind) throw new Error(`Unknown map character "${char}" in row ${row}.`);
        this.kinds.push(kind);
      }
    }
  }

  kindAt(col: number, row: number): TileKind {
    if (col < 0 || row < 0 || col >= this.width || row >= this.height) return "wall";
    return this.kinds[row * this.width + col] ?? "wall";
  }

  setKind(col: number, row: number, kind: TileKind): void {
    this.kinds[row * this.width + col] = kind;
  }

  traitsAt(col: number, row: number): TileTraits {
    return traitsByKind[this.kindAt(col, row)];
  }

  traitsAtPoint(x: number, z: number): TileTraits {
    return this.traitsAt(Math.floor(x), Math.floor(z));
  }

  blocksMovement(col: number, row: number): boolean {
    return this.traitsAt(col, row).blocksMovement;
  }

  /** Whether the tile hides what is behind it; `lowCoverCounts` when the target is sneaking. */
  blocksSight(col: number, row: number, lowCoverCounts: boolean): boolean {
    const { sight } = this.traitsAt(col, row);
    return sight === "tall" || (lowCoverCounts && sight === "low");
  }

  /** Every tile marked with `char` in the source rows, such as the player start `P`. */
  find(char: string): TileCoords[] {
    const found: TileCoords[] = [];
    for (const [row, line] of this.rows.entries()) {
      for (let col = 0; col < line.length; col++) if (line[col] === char) found.push([col, row]);
    }
    return found;
  }

  /** True when nothing blocks the view between two points. */
  lineClear(ax: number, az: number, bx: number, bz: number, lowCoverCounts: boolean): boolean {
    const length = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(length / sightStep);
    for (let step = 1; step < steps; step++) {
      const t = step / steps;
      if (this.blocksSight(Math.floor(ax + (bx - ax) * t), Math.floor(az + (bz - az) * t), lowCoverCounts)) return false;
    }
    return true;
  }

  /** Distance from a point along a direction until a tall obstacle, up to `maxDistance`. */
  rayLength(x: number, z: number, directionX: number, directionZ: number, maxDistance: number): number {
    for (let distance = sightStep; distance < maxDistance; distance += sightStep) {
      if (this.blocksSight(Math.floor(x + directionX * distance), Math.floor(z + directionZ * distance), false)) return distance;
    }
    return maxDistance;
  }

  /** True when a circle of `radius` around the point overlaps a tile that blocks movement. */
  collides(x: number, z: number, radius: number): boolean {
    const epsilon = 1e-6;
    for (let row = Math.floor(z - radius); row <= Math.floor(z + radius - epsilon); row++) {
      for (let col = Math.floor(x - radius); col <= Math.floor(x + radius - epsilon); col++) {
        if (this.blocksMovement(col, row)) return true;
      }
    }
    return false;
  }

  /** Moves a body by up to (dx, dz), sliding along whatever it bumps into. */
  slide(position: { x: number; z: number }, dx: number, dz: number, radius: number): void {
    if (dx !== 0) {
      if (!this.collides(position.x + dx, position.z, radius)) position.x += dx;
      else if (dz === 0) this.nudgeAround(position, dx, 0, radius);
    }
    if (dz !== 0) {
      if (!this.collides(position.x, position.z + dz, radius)) position.z += dz;
      else if (dx === 0) this.nudgeAround(position, 0, dz, radius);
    }
  }

  /** When a body walks straight into a corner, slides it sideways towards the nearby opening, such as a doorway. */
  private nudgeAround(position: { x: number; z: number }, dx: number, dz: number, radius: number): void {
    const step = Math.abs(dx + dz);
    for (const offset of [0.15, 0.3, 0.45]) {
      for (const sign of [-1, 1]) {
        const sideX = dz !== 0 ? sign * offset : 0;
        const sideZ = dx !== 0 ? sign * offset : 0;
        if (this.collides(position.x + dx + sideX, position.z + dz + sideZ, radius)) continue;
        const shift = Math.min(step, offset);
        const shiftX = Math.sign(sideX) * shift;
        const shiftZ = Math.sign(sideZ) * shift;
        if (!this.collides(position.x + shiftX, position.z + shiftZ, radius)) {
          position.x += shiftX;
          position.z += shiftZ;
        }
        return;
      }
    }
  }
}

/** The centre of a tile in world units, where one tile is one metre. */
export function tileCenter([col, row]: TileCoords): { x: number; z: number } {
  return { x: col + 0.5, z: row + 0.5 };
}
