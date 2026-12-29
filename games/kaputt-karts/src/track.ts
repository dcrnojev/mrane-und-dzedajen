import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Vector3,
  type CanvasTexture,
} from "three";
import { buildCut, shortcutMesh } from "./shortcut";
import { canvasTexture } from "./canvasTexture";
import type { GridSlot } from "./kart";
import { poseMatrix } from "./poseMatrix";
import { rivieraRoad } from "./props/rivieraRoad";
import { roadTexture } from "./roadTexture";
import type { TrackDefinition, TrackTheme } from "./tracks";

export const trackHalfWidth = 9;
/** How far past the road edge the tyre walls stand. */
export const wallDistance = 8;
export const coastWall = 11.5;

/** Leave room for the kart between its centre and the stonework. */
export function wallLimit(track: Track, radius: number): number {
  return track.theme.props === "coast" ? coastWall - radius : trackHalfWidth + wallDistance;
}

const sampleCount = 1000;
const kerbWidth = 1.2;
/** Length of road one tile of the asphalt texture covers. */
const roadTileLength = 12;

export interface TrackSample {
  forward: Vector3;
  point: Vector3;
  /** Points to the driver's right when facing `forward`. */
  right: Vector3;
}

export interface BoostPad {
  index: number;
  lateral: number;
}

export interface Track {
  cut: ReturnType<typeof buildCut>;
  mirror: boolean;
  boostPads: BoostPad[];
  hazardIndexes: number[];
  itemRowIndexes: number[];
  length: number;
  rampIndexes: number[];
  sampleCount: number;
  samples: TrackSample[];
  samplesPerUnit: number;
  theme: TrackTheme;
}

export function buildTrack(definition: TrackDefinition, mirror = false): Track {
  const curve = new CatmullRomCurve3(
    definition.controlPoints.map(([x, z]) => new Vector3(x, 0, z)),
    true,
    "centripetal",
  );

  const points = curve.getSpacedPoints(sampleCount).slice(0, sampleCount);

  const samples = points.map((point, index) => {
    const next = points[(index + 1) % sampleCount]!;
    const previous = points[(index - 1 + sampleCount) % sampleCount]!;
    const forward = next.clone().sub(previous).normalize();
    const right = new Vector3(-forward.z, 0, forward.x);
    return { forward, point, right };
  });

  const length = curve.getLength();
  const toIndex = (fraction: number) => Math.round(fraction * sampleCount) % sampleCount;

  return {
    mirror,
    cut: buildCut(samples, definition.theme.props),
    boostPads: definition.boostPadSpots.map((spot) => ({
      index: toIndex(spot.at),
      lateral: spot.lateral,
    })),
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

export function createTrackMeshes(track: Track, grid: readonly GridSlot[]): TrackMeshes {
  const group = new Group();
  if (track.theme.props === "coast") group.add(rivieraRoad(track));
  else {
    const outerEdge = trackHalfWidth + kerbWidth;
    const road = new Mesh(
      ribbonGeometry(track, -outerEdge, outerEdge, 0.02),
      new MeshStandardMaterial({ map: roadTexture(track.theme, trackHalfWidth, kerbWidth), roughness: 0.9 }),
    );
    road.receiveShadow = true;
    group.add(road);
  }
  group.add(shortcutMesh(track), startLine(track), gridBoxes(track, grid));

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
    ramp.position.copy(sample.point).addScaledVector(sample.forward, -1.5).setY(0.55);
    ramp.rotation.order = "YXZ";
    ramp.rotation.y = Math.atan2(sample.forward.x, sample.forward.z);
    ramp.rotation.x = -0.22;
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
 * A flat strip following the centre line between two lateral offsets. Its UVs run 0 to 1 across the strip and one
 * texture tile per `roadTileLength` along it.
 */
export function ribbonGeometry(track: Track, fromLateral: number, toLateral: number, height: number): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const tilesPerLap = Math.max(1, Math.round(track.length / roadTileLength));

  for (let index = 0; index <= track.sampleCount; index++) {
    const sample = sampleAt(track, index);
    const along = (index / track.sampleCount) * tilesPerLap;

    for (const [u, lateral] of [
      [0, fromLateral],
      [1, toLateral],
    ] as const) {
      positions.push(sample.point.x + sample.right.x * lateral, height, sample.point.z + sample.right.z * lateral);
      uvs.push(u, along);
    }

    if (index < track.sampleCount) {
      const a = index * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));

  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function gridBoxes(track: Track, grid: readonly GridSlot[]): InstancedMesh {
  const texture = canvasTexture(128, 128, (context) => {
    context.fillStyle = "#ebe9df";
    context.fillRect(0, 0, 128, 5);
    for (const x of [0, 123]) {
      context.fillRect(x, 5, 5, 72);
      context.fillRect(x, 110, 5, 18);
    }
    context.fillStyle = "#ffba32";
    context.fillRect(45, 7, 38, 5);
  });
  texture.anisotropy = 8;
  const material = new MeshStandardMaterial({ map: texture, alphaTest: 0.45, roughness: 0.9, polygonOffset: true, polygonOffsetUnits: -1 });
  const boxes = new InstancedMesh(new PlaneGeometry(4.5, 4.5), material, grid.length);
  boxes.receiveShadow = true;
  grid.forEach(({ index, lateral }, slot) => {
    const { point, right, forward } = sampleAt(track, index);
    const { x, z } = point.clone().addScaledVector(right, lateral);
    const yaw = Math.atan2(forward.x, forward.z) + Math.PI;
    boxes.setMatrixAt(slot, poseMatrix({ position: [x, 0.028, z], rotation: [-Math.PI / 2, yaw, 0] }));
  });
  return boxes;
}

function placeFlat(mesh: Mesh, sample: TrackSample, lateral: number, height: number): void {
  mesh.position.copy(sample.point).addScaledVector(sample.right, lateral).setY(height);
  mesh.rotation.order = "YXZ";
  // A plane's texture top would face backwards after laying it flat; the half turn points it along the track.
  mesh.rotation.y = Math.atan2(sample.forward.x, sample.forward.z) + Math.PI;
  mesh.rotation.x = -Math.PI / 2;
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
