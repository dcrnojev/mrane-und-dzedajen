import type { Group } from "three";
import type { Track } from "./track";
export interface Scenery {
  animate(deltaSeconds: number): void;
  root: Group;
}
export async function createScenery(track: Track): Promise<Scenery> {
  switch (track.theme.props) {
    case "coast":
      return (await import("./props/coast")).createCoastScenery(track);
    case "meadow":
      return (await import("./props/meadow")).createPark(track);
    case "snow":
      return (await import("./props/snow")).createAlps(track);
  }
}
