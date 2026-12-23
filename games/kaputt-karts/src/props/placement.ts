import { Vector3 } from "three";
import { embankmentReach, trackHalfWidth, wallDistance, type Track } from "../track";

export const groundSize = 900;

export interface Placement {
  /** A random spot at least `clearance` beyond the tyre walls, away from every reserved footprint and on land. */
  freeSpot(clearance: number): Vector3;
  /** Every circle reserved so far. */
  footprints(): readonly Footprint[];
  /** Whether a prop at (x, z) is on land, stays `clearance` beyond the tyre walls of every part of the track and off every footprint. */
  isFree(x: number, z: number, clearance: number): boolean;
  random: () => number;
  /** Keeps later props out of a circle. */
  reserve(x: number, z: number, radius: number): void;
}

export interface Footprint {
  radius: number;
  x: number;
  z: number;
}

export function createPlacement(track: Track, random: () => number, isLand: (x: number, z: number) => boolean = () => true): Placement {
  const footprints: Footprint[] = [];

  const isFree = (x: number, z: number, clearance: number) =>
    isLand(x, z) &&
    distanceToTrack(track, x, z) > trackHalfWidth + wallDistance + clearance &&
    footprints.every((footprint) => Math.hypot(footprint.x - x, footprint.z - z) > footprint.radius + clearance);

  return {
    freeSpot(clearance) {
      for (;;) {
        const x = (random() - 0.5) * groundSize * 0.7;
        const z = (random() - 0.5) * groundSize * 0.6;

        if (isFree(x, z, clearance)) return new Vector3(x, 0, z);
      }
    },
    footprints: () => footprints,
    isFree,
    random,
    reserve(x, z, radius) {
      footprints.push({ radius, x, z });
    },
  };
}

/** Distance from the nearest centre line point, less the embankment under the road there. */
function distanceToTrack(track: Track, x: number, z: number): number {
  let nearest = Infinity;

  for (let index = 0; index < track.sampleCount; index += 5) {
    const point = track.samples[index]?.point;

    if (point) nearest = Math.min(nearest, Math.hypot(point.x - x, point.z - z) - embankmentReach(point.y));
  }

  return nearest;
}
