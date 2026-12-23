import type { TrackDefinition } from "./definition";
import { hillsTheme } from "./themes";

/**
 * A figure of eight over rolling hills: the first loop dips under a bridge, the road climbs over two humps and a
 * viaduct carries it back across the top of that underpass, then it drops over a kicker hump into the start straight.
 */
export const corkscrewHills: TrackDefinition = {
  boostPadSpots: [
    { at: 0.04, lateral: 0 },
    { at: 0.47, lateral: 3 },
    { at: 0.68, lateral: -3 },
  ],
  controlPoints: [
    [-100, -85],
    [-45, -45],
    [0, 0],
    [45, 45],
    [100, 85],
    [160, 78],
    [200, 20],
    [180, -50],
    [120, -85],
    [60, -60],
    [25, -25],
    [0, 0],
    [-25, 25],
    [-60, 60],
    [-110, 85],
    [-160, 78],
    [-196, 30],
    [-192, -15],
    [-170, -65],
  ],
  hazardSpots: [],
  heights: [0, 0, 0, 0, 15, 2, 13, 5, 10, 13, 13, 13, 13, 13, 9, 1.5, 9, 0, 0],
  id: "corkscrew-hills",
  itemRowSpots: [0.2, 0.42, 0.72, 0.88],
  name: "Corkscrew Hills",
  rampSpots: [0.3, 0.965],
  theme: hillsTheme,
};
