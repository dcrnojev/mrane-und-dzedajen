import type { TrackDefinition } from "./definition";
import { meadowTheme } from "./themes";

export const duckpondPark: TrackDefinition = {
  boostPadSpots: [
    { at: 0.06, lateral: 0 },
    { at: 0.43, lateral: -4 },
    { at: 0.78, lateral: 4 },
  ],
  controlPoints: [
    [-100, 60],
    [0, 75],
    [100, 60],
    [155, 20],
    [145, -45],
    [95, -65],
    [55, -25],
    [10, -55],
    [-40, -95],
    [-115, -85],
    [-160, -30],
    [-155, 30],
  ],
  hazardSpots: [0.167, 0.585, 0.846],
  id: "duckpond-park",
  itemRowSpots: [0.12, 0.33, 0.55, 0.88],
  name: "Duckpond Park",
  rampSpots: [0.2, 0.66],
  theme: meadowTheme,
};
