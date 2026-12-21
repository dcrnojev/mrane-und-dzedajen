import type { Vector3 } from "three";
import type { Track } from "../track";

// Short streets above the east and west coves and the long southern bend.
// Each house has a level garden cut into the hillside.
export const villas = [
  // x, z, terrace height, direction (degrees), style
  [88, 116, 9, 181, "wide"],
  [103, 114, 7, 189, "tall"],
  [117, 112, 6, 185, "wide"],
  [101, 129, 16, 200, "wide"],
  [117, 127, 14, 173, "tall"],
  [13, 146, 10, -38, "wide"],
  [-1, 138, 8, -23, "tall"],
  [-16, 133, 6, -17, "wide"],
  [-30, 130, 6, -7, "wide"],
  [-43, 129, 7, -9, "tall"],
  [-57, 129, 10, 4, "wide"],
  [-10, 119, 16, -24, "tall"],
  [-27, 115, 15, -12, "wide"],
  [-42, 114, 18, 8, "wide"],
  [-190, 96, 7, -90, "tall"],
  [-189, 82, 7, -104, "wide"],
  [-185, 67, 9, -112, "wide"],
  [-178, 52, 12, -123, "tall"],
] as const;

export function nearVilla(x: number, z: number, radius: number): boolean {
  return villas.some(([vx, vz]) => (x - vx) ** 2 + (z - vz) ** 2 < radius ** 2);
}

/** Positive offsets go towards the sea on the left of the island road. */
export function outerEdge(track: Track, offset: number): Vector3[] {
  return track.samples.map(({ point, right }) => point.clone().addScaledVector(right, -offset));
}
