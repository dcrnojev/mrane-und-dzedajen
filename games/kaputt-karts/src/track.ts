import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from "three";

export const trackHalfWidth = 9;
/** How far past the road edge the tyre walls stand. */
export const wallDistance = 8;

const sampleCount = 1000;

const controlPoints: readonly [number, number][] = [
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
];

/** Positions along the lap, as a fraction from the start line. */
const boostPadSpots = [
  { at: 0.06, lateral: 0 },
  { at: 0.43, lateral: -4 },
  { at: 0.78, lateral: 4 },
];
const rampSpots = [0.2, 0.66];
const itemRowSpots = [0.12, 0.33, 0.55, 0.88];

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
  boostPads: BoostPad[];
  itemRowIndexes: number[];
  length: number;
  rampIndexes: number[];
  sampleCount: number;
  samples: TrackSample[];
  samplesPerUnit: number;
}

export function buildTrack(): Track {
  const curve = new CatmullRomCurve3(
    controlPoints.map(([x, z]) => new Vector3(x, 0, z)),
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
  const toIndex = (fraction: number) =>
    Math.round(fraction * sampleCount) % sampleCount;

  return {
    boostPads: boostPadSpots.map((spot) => ({
      index: toIndex(spot.at),
      lateral: spot.lateral,
    })),
    itemRowIndexes: itemRowSpots.map(toIndex),
    length,
    rampIndexes: rampSpots.map(toIndex),
    sampleCount,
    samples,
    samplesPerUnit: sampleCount / length,
  };
}

export function sampleAt(track: Track, index: number): TrackSample {
  return track.samples[wrapIndex(track, Math.round(index))]!;
}

export function wrapIndex(track: Track, index: number): number {
  return ((index % track.sampleCount) + track.sampleCount) % track.sampleCount;
}

/** Nearest sample to `position`, searched around `hintIndex`, the kart's index on the previous frame. */
export function findNearestIndex(
  track: Track,
  position: Vector3,
  hintIndex: number,
): number {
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
export function lateralOffset(
  track: Track,
  position: Vector3,
  index: number,
): number {
  const sample = track.samples[index]!;
  return (
    (position.x - sample.point.x) * sample.right.x +
    (position.z - sample.point.z) * sample.right.z
  );
}

/** Whether moving forward from `fromIndex` to `toIndex` passed over `targetIndex`. */
export function passedIndex(
  track: Track,
  fromIndex: number,
  toIndex: number,
  targetIndex: number,
): boolean {
  const travelled = wrapIndex(track, toIndex - fromIndex);
  const toTarget = wrapIndex(track, targetIndex - fromIndex);
  return (
    travelled < track.sampleCount / 2 && toTarget > 0 && toTarget <= travelled
  );
}

export interface TrackMeshes {
  /** Scrolls the boost pad arrows; call once per frame. */
  animate(deltaSeconds: number): void;
  root: Group;
}

export function createTrackMeshes(track: Track): TrackMeshes {
  const group = new Group();

  const road = new Mesh(
    ribbonGeometry(track, -trackHalfWidth, trackHalfWidth, 0.02),
    new MeshStandardMaterial({ color: "#4a4a52", roughness: 0.9 }),
  );
  road.receiveShadow = true;
  group.add(road);

  for (const side of [-1, 1]) {
    const inner = side * trackHalfWidth;
    const outer = side * (trackHalfWidth + 1.2);
    const kerb = new Mesh(
      ribbonGeometry(
        track,
        Math.min(inner, outer),
        Math.max(inner, outer),
        0.04,
        true,
      ),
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
    const ramp = new Mesh(
      new BoxGeometry(trackHalfWidth * 2 - 2, 0.3, 5),
      rampMaterial,
    );
    ramp.position
      .copy(sample.point)
      .addScaledVector(sample.forward, -1.5)
      .setY(0.55);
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

function ribbonGeometry(
  track: Track,
  fromLateral: number,
  toLateral: number,
  height: number,
  striped = false,
): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const stripeLength = 3;

  for (let index = 0; index <= track.sampleCount; index++) {
    const sample = track.samples[index % track.sampleCount]!;

    for (const lateral of [fromLateral, toLateral]) {
      positions.push(
        sample.point.x + sample.right.x * lateral,
        height,
        sample.point.z + sample.right.z * lateral,
      );
    }

    const isRed =
      Math.floor(index / track.samplesPerUnit / stripeLength) % 2 === 0;
    const [r, g, b] =
      striped && isRed ? [0.85, 0.12, 0.12] : [0.95, 0.95, 0.95];
    colors.push(r, g, b, r, g, b);

    if (index < track.sampleCount) {
      const a = index * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function placeFlat(
  mesh: Mesh,
  sample: TrackSample,
  lateral: number,
  height: number,
): void {
  mesh.position
    .copy(sample.point)
    .addScaledVector(sample.right, lateral)
    .setY(height);
  mesh.rotation.order = "YXZ";
  // A plane's texture top would face backwards after laying it flat; the half turn points it along the track.
  mesh.rotation.y = Math.atan2(sample.forward.x, sample.forward.z) + Math.PI;
  mesh.rotation.x = -Math.PI / 2;
}

function startLine(track: Track): Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 32;
  const context = canvas.getContext("2d")!;
  const cell = 16;

  for (let x = 0; x < canvas.width / cell; x++) {
    for (let y = 0; y < canvas.height / cell; y++) {
      context.fillStyle = (x + y) % 2 === 0 ? "#ffffff" : "#111111";
      context.fillRect(x * cell, y * cell, cell, cell);
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;

  const mesh = new Mesh(
    new PlaneGeometry(trackHalfWidth * 2, 2.25),
    new MeshStandardMaterial({ map: texture }),
  );
  placeFlat(mesh, sampleAt(track, 0), 0, 0.05);
  mesh.receiveShadow = true;
  return mesh;
}

function arrowTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext("2d")!;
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

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(1, 2);
  return texture;
}

function stripeTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d")!;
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

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.repeat.set(4, 1);
  return texture;
}
