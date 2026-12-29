import { Group, type Object3D } from "three";
import type { Kart } from "../kart";
import type { Track } from "../track";
import { createBeachBalls } from "./beachBalls";
import { createDucks } from "./ducks";
import { createPenguins } from "./penguins";

/** The moving obstacles of the track's theme. They act on karts only through their public state. */
export interface Hazards {
  obstacles?: { x: number; z: number; radius: number }[];
  root: Object3D;
  /** Moves the obstacles and bumps any kart touching one; call once per frame after the karts moved. */
  update(karts: Kart[], elapsedSeconds: number): void;
}

export function createHazards(track: Track): Hazards {
  switch (track.theme.hazard) {
    case "ducks":
      return createDucks(track);
    case "beach-balls":
      return createBeachBalls(track);
    case "penguins":
      return createPenguins(track);
    case null:
      return { root: new Group(), update: () => {} };
  }
}
