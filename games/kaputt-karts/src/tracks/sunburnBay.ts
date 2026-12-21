import type { TrackDefinition } from "./definition";
import { coastTheme } from "./themes";

/** Clockwise around the island, with open sea on the left and the lighthouse above the first right-hander. */
export const sunburnBay: TrackDefinition = {
  boostPadSpots: [
    { at: 0.12, lateral: 0 },
    { at: 0.42, lateral: -3 },
    { at: 0.73, lateral: 3 },
  ],
  controlPoints: [
    [-96, 0],
    [-58, 0],
    [-26, 7],
    [8, 14],
    [31, 28],
    [39, 65],
    [70, 92],
    [128, 90],
    [170, 110],
    [175, 172],
    [118, 211],
    [46, 198],
    [-12, 157],
    [-83, 152],
    [-143, 166],
    [-202, 136],
    [-211, 81],
    [-183, 22],
    [-144, 0],
  ],
  hazardSpots: [0.24, 0.48, 0.67],
  id: "sunburn-bay",
  itemRowSpots: [0.09, 0.33, 0.58, 0.85],
  name: "Sunburn Bay",
  rampSpots: [0.52, 0.97],
  theme: coastTheme,
};
