import type { TrackDefinition } from "./definition";
import { coastTheme } from "./themes";

/** A long seafront straight out to a bulb-shaped loop, back along the dunes and round a hairpin. */
export const sunburnBay: TrackDefinition = {
  boostPadSpots: [
    { at: 0.05, lateral: 0 },
    { at: 0.42, lateral: -3 },
    { at: 0.73, lateral: 3 },
  ],
  controlPoints: [
    [-85, 31],
    [-30, 32],
    [25, 32],
    [65, 52],
    [100, 88],
    [155, 88],
    [190, 45],
    [190, -30],
    [155, -82],
    [100, -82],
    [65, -50],
    [25, -28],
    [-25, -42],
    [-75, -28],
    [-120, -31],
    [-148, -24],
    [-161, 0],
    [-148, 24],
    [-120, 31],
  ],
  hazardSpots: [0.24, 0.48, 0.67],
  id: "sunburn-bay",
  itemRowSpots: [0.15, 0.33, 0.58, 0.85],
  name: "Sunburn Bay",
  rampSpots: [0.1, 0.76],
  theme: coastTheme,
};
