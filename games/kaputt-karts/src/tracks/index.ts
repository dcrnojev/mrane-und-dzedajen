import { corkscrewHills } from "./corkscrewHills";
import type { TrackDefinition } from "./definition";
import { duckpondPark } from "./duckpondPark";
import { frostbitePass } from "./frostbitePass";
import { sunburnBay } from "./sunburnBay";

export type * from "./definition";
export { hazardLabels } from "./definition";

/** In track select order. */
export const tracks: readonly TrackDefinition[] = [duckpondPark, sunburnBay, frostbitePass, corkscrewHills];

export function findTrack(id: string | null): TrackDefinition | undefined {
  return tracks.find((track) => track.id === id);
}
