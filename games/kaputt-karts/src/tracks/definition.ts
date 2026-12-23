export type HazardKind = "beach-balls" | "penguins";

export const hazardLabels: Record<HazardKind, string> = {
  "beach-balls": "Rolling beach balls",
  penguins: "Sliding penguins",
};

/** Which set of trackside props `scenery.ts` plants around the track. */
export type PropSet = "meadow" | "coast" | "snow";

export interface SurfaceColors {
  base: string;
  /** Specks scattered over the base colour in the generated texture. */
  specks: readonly string[];
}

export interface TrackTheme {
  bannerColors: { background: string; text: string };
  crowdColors: readonly string[];
  flagColors: readonly string[];
  fog: { color: string; far: number; near: number };
  ground: SurfaceColors;
  hazard: HazardKind | null;
  kerbColors: readonly [string, string];
  /** Colour the hemisphere light bounces up from the ground. */
  lightGroundColor: string;
  name: string;
  props: PropSet;
  road: SurfaceColors;
  roadLineColor: string;
  sky: { horizon: string; top: string };
  /** The plain tyre colour, then the two accent colours of the striped stacks. */
  wallColors: readonly [string, string, string];
}

export interface BoostPadSpot {
  at: number;
  lateral: number;
}

/** Every `at` and `...Spots` value is a position along the lap, as a fraction from the start line. */
export interface TrackDefinition {
  boostPadSpots: readonly BoostPadSpot[];
  /** (x, z) points of a closed centripetal Catmull-Rom spline; karts start at the first and drive towards the second. */
  controlPoints: readonly (readonly [number, number])[];
  /** Road height at each control point, in the same order; leave out for a flat track. */
  heights?: readonly number[];
  hazardSpots: readonly number[];
  id: string;
  itemRowSpots: readonly number[];
  name: string;
  rampSpots: readonly number[];
  theme: TrackTheme;
}
