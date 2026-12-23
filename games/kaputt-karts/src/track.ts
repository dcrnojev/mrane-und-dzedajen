import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  ClampToEdgeWrapping,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Vector3,
  type CanvasTexture,
} from "three";
import { canvasTexture, paintSpeckledSurface } from "./canvasTexture";
import { seededRandom } from "#shared/math/seededRandom";
import type { TrackDefinition, TrackTheme } from "./tracks";

export const trackHalfWidth = 9;
/** How far past the road edge the tyre walls stand. */
export const wallDistance = 8;

const sampleCount = 1000;
/** Length of road one tile of the asphalt texture covers. */
const roadTileLength = 12;

export interface TrackSample {
  /** Level (y = 0) direction of travel. */
  forward: Vector3;
  /** On the centre line, with `y` the height of the road there. */
  point: Vector3;
  /** Points to the driver's right when facing `forward`. */
  right: Vector3;
  /** Height the road rises per unit travelled along `forward`; negative downhill. */
  slope: number;
}

export interface BoostPad {
  index: number;
  lateral: number;
}

export interface Track {
  boostPads: BoostPad[];
  /** Whether the road leaves the ground anywhere, so it needs embankments and bridges. */
  elevated: boolean;
  hazardIndexes: number[];
  itemRowIndexes: number[];
  length: number;
  rampIndexes: number[];
  sampleCount: number;
  samples: TrackSample[];
  samplesPerUnit: number;
  theme: TrackTheme;
}

export function buildTrack(definition: TrackDefinition): Track {
  const curve = new CatmullRomCurve3(
    definition.controlPoints.map(([x, z], index) => new Vector3(x, definition.heights?.[index] ?? 0, z)),
    true,
    "centripetal",
  );

  const points = curve.getSpacedPoints(sampleCount).slice(0, sampleCount);
  // The spline overshoots a little where a hill meets level ground; the road never sinks into the ground.
  for (const point of points) point.y = Math.max(0, point.y);

  const samples = points.map((point, index) => {
    const next = points[(index + 1) % sampleCount]!;
    const previous = points[(index - 1 + sampleCount) % sampleCount]!;
    const forward = next.clone().sub(previous).setY(0);
    const run = forward.length();
    forward.normalize();
    const right = new Vector3(-forward.z, 0, forward.x);
    return { forward, point, right, slope: (next.y - previous.y) / run };
  });

  const length = curve.getLength();
  const toIndex = (fraction: number) => Math.round(fraction * sampleCount) % sampleCount;

  return {
    boostPads: definition.boostPadSpots.map((spot) => ({
      index: toIndex(spot.at),
      lateral: spot.lateral,
    })),
    elevated: points.some((point) => Math.abs(point.y) > 0.05),
    hazardIndexes: definition.hazardSpots.map(toIndex),
    itemRowIndexes: definition.itemRowSpots.map(toIndex),
    length,
    rampIndexes: definition.rampSpots.map(toIndex),
    sampleCount,
    samples,
    samplesPerUnit: sampleCount / length,
    theme: definition.theme,
  };
}

export function sampleAt(track: Track, index: number): TrackSample {
  return track.samples[wrapIndex(track, Math.round(index))]!;
}

/** Height of the road surface at (x, z), worked out from the sample at `index`, the nearest one to that point. */
export function roadHeightAt(track: Track, index: number, x: number, z: number): number {
  const sample = track.samples[index]!;
  const along = (x - sample.point.x) * sample.forward.x + (z - sample.point.z) * sample.forward.z;
  return sample.point.y + along * sample.slope;
}

/**
 * How far past the tyre walls the grassy slope under a raised road reaches, so props keep off it; 0 at ground level.
 */
export function embankmentReach(roadHeight: number): number {
  return roadHeight > raisedRoadHeight ? 1.8 + roadHeight * 1.25 : 0;
}

/** Road higher than this above the ground stands on an embankment or a bridge. */
export const raisedRoadHeight = 0.15;

export function wrapIndex(track: Track, index: number): number {
  return ((index % track.sampleCount) + track.sampleCount) % track.sampleCount;
}

/** Nearest sample to `position`, searched around `hintIndex`, the kart's index on the previous frame. */
export function findNearestIndex(track: Track, position: Vector3, hintIndex: number): number {
  const searchRadius = 80;
  let nearestIndex = hintIndex;
  let nearestDistance = Infinity;

  for (let offset = -searchRadius; offset <= searchRadius; offset++) {
    const index = wrapIndex(track, hintIndex + offset);
    const point = track.samples[index]!.point;
    const distance = (point.x - position.x) ** 2 + (point.z - position.z) ** 2;

    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  }

  return nearestIndex;
}

/** Signed distance from the centre line: positive to the right. */
export function lateralOffset(track: Track, position: Vector3, index: number): number {
  const sample = track.samples[index]!;
  return (position.x - sample.point.x) * sample.right.x + (position.z - sample.point.z) * sample.right.z;
}

/** Whether moving forward from `fromIndex` to `toIndex` passed over `targetIndex`. */
export function passedIndex(track: Track, fromIndex: number, toIndex: number, targetIndex: number): boolean {
  const travelled = wrapIndex(track, toIndex - fromIndex);
  const toTarget = wrapIndex(track, targetIndex - fromIndex);
  return travelled < track.sampleCount / 2 && toTarget > 0 && toTarget <= travelled;
}

export interface TrackMeshes {
  /** Scrolls the boost pad arrows; call once per frame. */
  animate(deltaSeconds: number): void;
  root: Group;
}

export function createTrackMeshes(track: Track): TrackMeshes {
  const group = new Group();
  const { theme } = track;

  const asphalt = asphaltTexture(theme);
  const road = new Mesh(
    ribbonGeometry(track, -trackHalfWidth, trackHalfWidth, 0.02),
    new MeshStandardMaterial({ map: asphalt, roughness: 0.9 }),
  );
  road.receiveShadow = true;
  group.add(road);

  const kerbColors = [new Color(theme.kerbColors[0]), new Color(theme.kerbColors[1])] as const;

  for (const side of [-1, 1]) {
    const inner = side * trackHalfWidth;
    const outer = side * (trackHalfWidth + 1.2);
    const kerb = new Mesh(
      ribbonGeometry(track, Math.min(inner, outer), Math.max(inner, outer), 0.04, kerbColors),
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
    );
    kerb.receiveShadow = true;
    group.add(kerb);
  }

  group.add(startLine(track));

  const boostTexture = arrowTexture();
  const boostMaterial = new MeshStandardMaterial({
    map: boostTexture,
    emissive: "#ff9a1f",
    emissiveMap: boostTexture,
    emissiveIntensity: 1.2,
    transparent: true,
  });

  for (const pad of track.boostPads) {
    const sample = sampleAt(track, pad.index);
    const mesh = new Mesh(new PlaneGeometry(4, 6), boostMaterial);
    placeFlat(mesh, sample, pad.lateral, 0.06);
    group.add(mesh);
  }

  const rampMaterial = new MeshStandardMaterial({
    map: stripeTexture(),
    roughness: 0.6,
  });

  for (const rampIndex of track.rampIndexes) {
    const sample = sampleAt(track, rampIndex);
    const ramp = new Mesh(new BoxGeometry(trackHalfWidth * 2 - 2, 0.3, 5), rampMaterial);
    ramp.position
      .copy(sample.point)
      .addScaledVector(sample.forward, -1.5)
      .setY(sample.point.y - 1.5 * sample.slope + 0.55);
    ramp.rotation.order = "YXZ";
    ramp.rotation.y = Math.atan2(sample.forward.x, sample.forward.z);
    ramp.rotation.x = -0.22 - Math.atan(sample.slope);
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    group.add(ramp);
  }

  return {
    animate: (deltaSeconds) => {
      boostTexture.offset.y -= deltaSeconds * 1.5;
    },
    root: group,
  };
}

/**
 * A strip following the centre line between two lateral offsets, `height` above the road. Its UVs run 0 to 1 across the strip and one
 * texture tile per `roadTileLength` along it. With `stripeColors` its vertices alternate between the two colours.
 */
export function ribbonGeometry(
  track: Track,
  fromLateral: number,
  toLateral: number,
  height: number,
  stripeColors?: readonly [Color, Color],
): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const stripeLength = 3;
  const tilesPerLap = Math.max(1, Math.round(track.length / roadTileLength));

  for (let index = 0; index <= track.sampleCount; index++) {
    const sample = sampleAt(track, index);
    const along = (index / track.sampleCount) * tilesPerLap;

    for (const [u, lateral] of [
      [0, fromLateral],
      [1, toLateral],
    ] as const) {
      positions.push(sample.point.x + sample.right.x * lateral, sample.point.y + height, sample.point.z + sample.right.z * lateral);
      uvs.push(u, along);
    }

    if (stripeColors) {
      const stripe = stripeColors[Math.floor(index / track.samplesPerUnit / stripeLength) % 2] ?? stripeColors[0];
      colors.push(stripe.r, stripe.g, stripe.b, stripe.r, stripe.g, stripe.b);
    }

    if (index < track.sampleCount) {
      const a = index * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));

  if (stripeColors) geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));

  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** One tile of road: the full width across, `roadTileLength` along, with edge lines and two centre dashes. */
function asphaltTexture(theme: TrackTheme): CanvasTexture {
  const pixelsPerUnitAcross = 512 / (trackHalfWidth * 2);
  const pixelsPerUnitAlong = 512 / roadTileLength;

  const texture = canvasTexture(512, 512, (context) => {
    paintSpeckledSurface(context, theme.road, 9000, 5, seededRandom(3));
    context.fillStyle = theme.roadLineColor;

    for (const edge of [0.5, trackHalfWidth * 2 - 0.85]) {
      context.fillRect(edge * pixelsPerUnitAcross, 0, 0.35 * pixelsPerUnitAcross, 512);
    }

    const dashWidth = 0.3 * pixelsPerUnitAcross;
    const dashLength = 3 * pixelsPerUnitAlong;

    for (const dashStart of [0, 256]) {
      context.fillRect(256 - dashWidth / 2, dashStart, dashWidth, dashLength);
    }
  });

  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function placeFlat(mesh: Mesh, sample: TrackSample, lateral: number, height: number): void {
  mesh.position
    .copy(sample.point)
    .addScaledVector(sample.right, lateral)
    .setY(sample.point.y + height);
  mesh.rotation.order = "YXZ";
  // A plane's texture top would face backwards after laying it flat; the half turn points it along the track.
  mesh.rotation.y = Math.atan2(sample.forward.x, sample.forward.z) + Math.PI;
  // Tilted to lie on the slope of the road.
  mesh.rotation.x = -Math.PI / 2 + Math.atan(sample.slope);
}

function startLine(track: Track): Mesh {
  const texture = canvasTexture(256, 32, (context) => {
    const cell = 16;

    for (let x = 0; x < 256 / cell; x++) {
      for (let y = 0; y < 32 / cell; y++) {
        context.fillStyle = (x + y) % 2 === 0 ? "#ffffff" : "#111111";
        context.fillRect(x * cell, y * cell, cell, cell);
      }
    }
  });

  const mesh = new Mesh(new PlaneGeometry(trackHalfWidth * 2, 2.25), new MeshStandardMaterial({ map: texture }));
  placeFlat(mesh, sampleAt(track, 0), 0, 0.05);
  mesh.receiveShadow = true;
  return mesh;
}

function arrowTexture(): CanvasTexture {
  const texture = canvasTexture(64, 64, (context) => {
    context.fillStyle = "#ffcc33";
    context.beginPath();
    context.moveTo(32, 6);
    context.lineTo(58, 34);
    context.lineTo(44, 34);
    context.lineTo(32, 22);
    context.lineTo(20, 34);
    context.lineTo(6, 34);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(32, 34);
    context.lineTo(58, 62);
    context.lineTo(44, 62);
    context.lineTo(32, 50);
    context.lineTo(20, 62);
    context.lineTo(6, 62);
    context.closePath();
    context.fill();
  });

  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(1, 2);
  return texture;
}

function stripeTexture(): CanvasTexture {
  const texture = canvasTexture(128, 128, (context) => {
    context.fillStyle = "#ffd21f";
    context.fillRect(0, 0, 128, 128);
    context.fillStyle = "#1a1a1a";

    for (let offset = -128; offset < 256; offset += 32) {
      context.beginPath();
      context.moveTo(offset, 0);
      context.lineTo(offset + 16, 0);
      context.lineTo(offset + 16 + 128, 128);
      context.lineTo(offset + 128, 128);
      context.closePath();
      context.fill();
    }
  });

  texture.wrapS = RepeatWrapping;
  texture.repeat.set(4, 1);
  return texture;
}
