import type { TileCoords } from "./level";
import type { TileMap } from "./map";

const neighbours: readonly (readonly [number, number, number])[] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/** The nearest tile to `target` that a guard can stand on, searching outwards a few tiles. */
export function nearestWalkable(map: TileMap, [col, row]: TileCoords): TileCoords | null {
  for (let radius = 0; radius <= 4; radius++) {
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== radius) continue;
        if (!map.blocksMovement(col + dc, row + dr)) return [col + dc, row + dr];
      }
    }
  }
  return null;
}

/** A* over the tile grid with diagonal moves that never cut a blocked corner. Includes both ends. */
export function findPath(map: TileMap, from: TileCoords, to: TileCoords): TileCoords[] | null {
  const goal = nearestWalkable(map, to);
  if (!goal || map.blocksMovement(from[0], from[1])) return null;

  const { width } = map;
  const indexOf = (col: number, row: number) => row * width + col;
  const start = indexOf(from[0], from[1]);
  const goalIndex = indexOf(goal[0], goal[1]);
  const heuristic = (col: number, row: number) => {
    const dx = Math.abs(col - goal[0]);
    const dz = Math.abs(row - goal[1]);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };

  const cost = new Map<number, number>([[start, 0]]);
  const cameFrom = new Map<number, number>();
  const closed = new Set<number>();
  const open = new MinHeap();
  open.push(start, heuristic(from[0], from[1]));

  while (open.size > 0) {
    const current = open.pop();
    if (current === goalIndex) break;
    if (closed.has(current)) continue;
    closed.add(current);

    const col = current % width;
    const row = Math.floor(current / width);
    const currentCost = cost.get(current) ?? Infinity;

    for (const [dc, dr, stepCost] of neighbours) {
      const nextCol = col + dc;
      const nextRow = row + dr;
      if (map.blocksMovement(nextCol, nextRow)) continue;
      if (dc !== 0 && dr !== 0 && (map.blocksMovement(col + dc, row) || map.blocksMovement(col, row + dr))) continue;

      const next = indexOf(nextCol, nextRow);
      const nextCost = currentCost + stepCost;
      if (nextCost >= (cost.get(next) ?? Infinity)) continue;
      cost.set(next, nextCost);
      cameFrom.set(next, current);
      open.push(next, nextCost + heuristic(nextCol, nextRow));
    }
  }

  if (!cost.has(goalIndex)) return null;
  const path: TileCoords[] = [];
  for (let index: number | undefined = goalIndex; index !== undefined; index = cameFrom.get(index)) {
    path.push([index % width, Math.floor(index / width)]);
    if (index === start) break;
  }
  return path.reverse();
}

class MinHeap {
  private readonly items: number[] = [];
  private readonly priorities: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: number, priority: number): void {
    this.items.push(item);
    this.priorities.push(priority);
    let index = this.items.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (this.priorities[parent]! <= priority) break;
      this.swap(index, parent);
      index = parent;
    }
  }

  pop(): number {
    const top = this.items[0]!;
    const lastItem = this.items.pop()!;
    const lastPriority = this.priorities.pop()!;
    if (this.items.length > 0) {
      this.items[0] = lastItem;
      this.priorities[0] = lastPriority;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < this.items.length && this.priorities[left]! < this.priorities[smallest]!) smallest = left;
        if (right < this.items.length && this.priorities[right]! < this.priorities[smallest]!) smallest = right;
        if (smallest === index) break;
        this.swap(index, smallest);
        index = smallest;
      }
    }
    return top;
  }

  private swap(a: number, b: number): void {
    [this.items[a], this.items[b]] = [this.items[b]!, this.items[a]!];
    [this.priorities[a], this.priorities[b]] = [this.priorities[b]!, this.priorities[a]!];
  }
}
