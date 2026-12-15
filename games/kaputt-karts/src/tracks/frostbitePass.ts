import type { TrackDefinition } from "./definition";
import { snowTheme } from "./themes";

/** A wide W: a long bottom straight, then a finger that dips into the middle between two summits. */
export const frostbitePass: TrackDefinition = {
  boostPadSpots: [
    { at: 0.04, lateral: 0 },
    { at: 0.47, lateral: 3 },
    { at: 0.8, lateral: -3 },
  ],
  controlPoints: [
    [-60, -114],
    [30, -118],
    [120, -105],
    [170, -60],
    [180, 20],
    [160, 85],
    [110, 105],
    [70, 80],
    [55, 20],
    [40, -30],
    [10, -45],
    [-20, -30],
    [-30, 20],
    [-50, 85],
    [-100, 105],
    [-150, 80],
    [-170, 10],
    [-162, -62],
    [-120, -105],
  ],
  hazardSpots: [0.31, 0.55, 0.86],
  id: "frostbite-pass",
  itemRowSpots: [0.08, 0.27, 0.44, 0.73],
  name: "Frostbite Pass",
  rampSpots: [0.12, 0.63],
  theme: snowTheme,
};
