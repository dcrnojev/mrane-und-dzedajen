import {
  BufferAttribute,
  CanvasTexture,
  Color,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  PlaneGeometry,
  RepeatWrapping,
  Vector2,
} from "three";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";
import { canvasTexture, paintSpeckledSurface } from "../canvasTexture";
import { seededRandom } from "../seededRandom";
import { trackHalfWidth, wallDistance, type Track } from "../track";
import type { Footprint } from "./placement";

export const waterLevel = -6;

/** Everything within this distance of the centre line stays flat at road height: road, verge and barriers. */
export const flatRadius = trackHalfWidth + wallDistance + 2.5;

const terrainSize = 1400;
const terrainCells = 280;
const waterSize = 1400;
const waterCells = 350;
const fieldSize = 1400;
const nearCell = 3;
const farCell = 20;
const nearRadius = 90;
/** How far past the track's northern edge the coastline runs: road, verge, barrier and a rocky ledge. */
const coastOffset = trackHalfWidth + wallDistance + 6;

export interface Coast {
  heightAt(x: number, z: number): number;
  /** Positive out at sea, negative inland: roughly how far north of the coastline a point is. */
  seaDistance(x: number, z: number): number;
  trackDistance(x: number, z: number): number;
}

/** The Riviera landform: flat along the road, hills and distant ridges inland, cliffs down to the sea in the north. */
export function createCoast(
  track: Track,
  flatZones: () => readonly Footprint[],
): Coast {
  const perlin = new ImprovedNoise();
  const trackDistance = distanceField(track);
  const coastline = coastlineZ(track, perlin);

  const seaDistance = (x: number, z: number) => z - coastline(x);

  const hills = (x: number, z: number) => {
    let total = 0;
    let amplitude = 1;
    let frequency = 0.007;

    for (let octave = 0; octave < 4; octave++) {
      total += amplitude * perlin.noise(x * frequency, 0.5, z * frequency);
      amplitude *= 0.5;
      frequency *= 2.1;
    }

    return Math.max(0, total * 0.9 + 0.45);
  };

  const heightAt = (x: number, z: number) => {
    const fromTrack = trackDistance(x, z);
    const fromCoast = seaDistance(x, z);
    const rise = smoothstep(flatRadius, flatRadius + 38, fromTrack);
    const ridges = Math.max(0, fromTrack - 140) * 0.2;
    const inland = smoothstep(-2, -60, fromCoast);
    const land = (6 + 26 * hills(x, z) + ridges) * rise * inland;
    const cliffDrop = smoothstep(-1, 9, fromCoast);
    const rocks =
      Math.abs(perlin.noise(x * 0.09, 3.3, z * 0.09)) *
      4 *
      smoothstep(0, 6, fromCoast);
    const sea = -(15 + rocks) * cliffDrop;
    let height =
      (land + sea) * smoothstep(flatRadius - 1, flatRadius + 1.5, fromTrack);

    for (const zone of flatZones()) {
      if (zone.radius < 5) continue;

      height *= smoothstep(
        zone.radius,
        zone.radius + 10,
        Math.hypot(zone.x - x, zone.z - z),
      );
    }

    return height;
  };

  return { heightAt, seaDistance, trackDistance };
}

export function createTerrain(coast: Coast): Mesh {
  const geometry = new PlaneGeometry(
    terrainSize,
    terrainSize,
    terrainCells,
    terrainCells,
  );
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.getAttribute("position");

  for (let index = 0; index < positions.count; index++) {
    positions.setY(
      index,
      coast.heightAt(positions.getX(index), positions.getZ(index)),
    );
  }

  geometry.computeVertexNormals();
  const normals = geometry.getAttribute("normal");
  const colors = new Float32Array(positions.count * 3);
  const perlin = new ImprovedNoise();
  const color = new Color();
  const palette = {
    dust: new Color("#d8caa8"),
    dryGrass: new Color("#a9a35c"),
    greenGrass: new Color("#8c9a50"),
    highland: new Color("#9c9862"),
    lightRock: new Color("#cdb796"),
    darkRock: new Color("#ae967a"),
    shore: new Color("#cfb98e"),
    straw: new Color("#c4b36d"),
  };

  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index);
    const y = positions.getY(index);
    const z = positions.getZ(index);
    const slope = normals.getY(index);
    const variation = perlin.noise(x * 0.05, 7.1, z * 0.05) * 0.5 + 0.5;

    if (y < waterLevel + 0.8) color.copy(palette.shore);
    else if (slope < 0.74)
      color.copy(palette.lightRock).lerp(palette.darkRock, variation);
    else if (coast.trackDistance(x, z) < flatRadius + 3)
      color.copy(palette.dust);
    else {
      color
        .copy(palette.dryGrass)
        .lerp(
          variation < 0.5 ? palette.greenGrass : palette.straw,
          Math.abs(variation - 0.5) * 2,
        );
      color.lerp(palette.highland, smoothstep(18, 45, y));
    }

    colors.set([color.r, color.g, color.b], index * 3);
  }

  geometry.setAttribute("color", new BufferAttribute(colors, 3));

  const detail = canvasTexture(256, 256, (context) =>
    paintSpeckledSurface(
      context,
      { base: "#e6e6e6", specks: ["#f6f6f6", "#cfcfcf", "#ffffff", "#c4c4c4"] },
      2600,
      6,
      seededRandom(19),
    ),
  );
  detail.wrapS = RepeatWrapping;
  detail.wrapT = RepeatWrapping;
  detail.repeat.setScalar(terrainSize / 7);
  detail.anisotropy = 8;

  const terrain = new Mesh(
    geometry,
    new MeshStandardMaterial({ map: detail, vertexColors: true, roughness: 1 }),
  );
  terrain.receiveShadow = true;
  return terrain;
}

export interface Water {
  /** Drifts the ripples; call once per frame. */
  animate(deltaSeconds: number): void;
  mesh: Mesh;
}

/** The sea, coloured by depth: surf at the waterline, turquoise shallows, deep blue offshore. */
export function createWater(coast: Coast): Water {
  const geometry = new PlaneGeometry(
    waterSize,
    waterSize,
    waterCells,
    waterCells,
  );
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, waterLevel, 0);
  const positions = geometry.getAttribute("position");
  const colors = new Float32Array(positions.count * 3);
  const surf = new Color("#eaf6f4");
  const shallow = new Color("#3cc9c4");
  const middle = new Color("#1d97c9");
  const deep = new Color("#12549a");
  const color = new Color();

  for (let index = 0; index < positions.count; index++) {
    const depth =
      waterLevel - coast.heightAt(positions.getX(index), positions.getZ(index));

    if (depth < 0.9) color.copy(surf);
    else if (depth < 3)
      color.copy(surf).lerp(shallow, smoothstep(0.9, 3, depth));
    else if (depth < 8)
      color.copy(shallow).lerp(middle, smoothstep(3, 8, depth));
    else color.copy(middle).lerp(deep, smoothstep(8, 20, depth));

    colors.set([color.r, color.g, color.b], index * 3);
  }

  geometry.setAttribute("color", new BufferAttribute(colors, 3));

  const ripples = rippleNormalMap();
  ripples.repeat.setScalar(waterSize / 24);
  const material = new MeshStandardMaterial({
    normalMap: ripples,
    normalScale: new Vector2(0.45, 0.45),
    roughness: 0.12,
    vertexColors: true,
  });

  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;

  const openSea = new Mesh(
    new PlaneGeometry(8000, 8000)
      .rotateX(-Math.PI / 2)
      .translate(0, waterLevel - 0.05, 0),
    new MeshStandardMaterial({
      color: deep,
      roughness: 0.15,
      normalMap: ripples,
    }),
  );
  mesh.add(openSea);

  return {
    animate(deltaSeconds) {
      ripples.offset.x += deltaSeconds * 0.012;
      ripples.offset.y += deltaSeconds * 0.007;
    },
    mesh,
  };
}

/** Distance from (x, z) to the track's centre line, from a fine grid near the track and a coarse one further out. */
function distanceField(track: Track): (x: number, z: number) => number {
  const near = gridOfDistances(track, nearCell, nearRadius);
  const far = gridOfDistances(track, farCell, Infinity);

  return (x, z) => {
    const nearDistance = near(x, z);
    return nearDistance < nearRadius - nearCell * 2 ? nearDistance : far(x, z);
  };
}

function gridOfDistances(
  track: Track,
  cell: number,
  radius: number,
): (x: number, z: number) => number {
  const cells = Math.ceil(fieldSize / cell) + 1;
  const half = fieldSize / 2;
  const distances = new Float32Array(cells * cells).fill(
    radius === Infinity ? Infinity : radius,
  );
  const reach = Math.ceil(radius / cell);

  for (let index = 0; index < track.sampleCount; index += 2) {
    const point = track.samples[index]?.point;

    if (!point) continue;

    const column = Math.round((point.x + half) / cell);
    const row = Math.round((point.z + half) / cell);
    const fromColumn = radius === Infinity ? 0 : Math.max(0, column - reach);
    const toColumn =
      radius === Infinity ? cells - 1 : Math.min(cells - 1, column + reach);
    const fromRow = radius === Infinity ? 0 : Math.max(0, row - reach);
    const toRow =
      radius === Infinity ? cells - 1 : Math.min(cells - 1, row + reach);

    for (let r = fromRow; r <= toRow; r++) {
      for (let c = fromColumn; c <= toColumn; c++) {
        const distance = Math.hypot(
          c * cell - half - point.x,
          r * cell - half - point.z,
        );
        const slot = r * cells + c;

        if (distance < (distances[slot] ?? Infinity))
          distances[slot] = distance;
      }
    }
  }

  return (x, z) => {
    const fx = Math.min(cells - 1.001, Math.max(0, (x + half) / cell));
    const fz = Math.min(cells - 1.001, Math.max(0, (z + half) / cell));
    const c = Math.floor(fx);
    const r = Math.floor(fz);
    const tx = fx - c;
    const tz = fz - r;
    const at = (row: number, column: number) =>
      distances[row * cells + column] ?? radius;
    const top = at(r, c) * (1 - tx) + at(r, c + 1) * tx;
    const bottom = at(r + 1, c) * (1 - tx) + at(r + 1, c + 1) * tx;
    return top * (1 - tz) + bottom * tz;
  };
}

/** The coastline's z for every x: past the northernmost road nearby, curling south beyond the ends of the track. */
function coastlineZ(
  track: Track,
  perlin: ImprovedNoise,
): (x: number) => number {
  const step = 5;
  const half = fieldSize / 2;
  const count = Math.floor(fieldSize / step) + 1;
  const northEdge = new Array<number | null>(count).fill(null);

  for (const sample of track.samples) {
    const from = Math.max(0, Math.floor((sample.point.x - 24 + half) / step));
    const to = Math.min(
      count - 1,
      Math.ceil((sample.point.x + 24 + half) / step),
    );

    for (let slot = from; slot <= to; slot++) {
      northEdge[slot] = Math.max(northEdge[slot] ?? -Infinity, sample.point.z);
    }
  }

  const known = northEdge.flatMap((z, slot) =>
    z === null ? [] : [{ slot, z }],
  );
  const first = known[0];
  const last = known[known.length - 1];
  const raw = northEdge.map((z, slot) => {
    if (z !== null) return z + coastOffset;

    const edge = first && slot < first.slot ? first : last;

    if (!edge) return coastOffset;

    return edge.z + coastOffset - Math.abs(slot - edge.slot) * step * 0.5;
  });

  const smoothed = raw.map((_, slot) => {
    let total = 0;
    let weight = 0;

    for (let offset = -4; offset <= 4; offset++) {
      const neighbour = raw[slot + offset];

      if (neighbour === undefined) continue;

      total += neighbour;
      weight++;
    }

    return total / weight + 5 * perlin.noise(slot * step * 0.025, 1.7, 0.3);
  });

  return (x) => {
    const position = Math.min(count - 1.001, Math.max(0, (x + half) / step));
    const slot = Math.floor(position);
    const t = position - slot;
    return (smoothed[slot] ?? 0) * (1 - t) + (smoothed[slot + 1] ?? 0) * t;
  };
}

function rippleNormalMap(): CanvasTexture {
  const size = 128;
  const perlin = new ImprovedNoise();
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const angleX = (x / size) * Math.PI * 2;
      const angleY = (y / size) * Math.PI * 2;
      heights[y * size + x] =
        perlin.noise(
          Math.cos(angleX) * 2,
          Math.sin(angleX) * 2 + Math.cos(angleY) * 2,
          Math.sin(angleY) * 2,
        ) +
        0.5 *
          perlin.noise(
            Math.cos(angleX) * 5 + 9,
            Math.sin(angleX) * 5,
            Math.cos(angleY) * 5 + Math.sin(angleY) * 5,
          );
    }
  }

  const texture = canvasTexture(size, size, (context) => {
    const image = context.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const at = (dx: number, dy: number) =>
          heights[((y + dy + size) % size) * size + ((x + dx + size) % size)] ??
          0;
        const nx = (at(-1, 0) - at(1, 0)) * 2;
        const ny = (at(0, -1) - at(0, 1)) * 2;
        const length = Math.hypot(nx, ny, 1);
        const offset = (y * size + x) * 4;
        image.data[offset] = (nx / length) * 127 + 128;
        image.data[offset + 1] = (ny / length) * 127 + 128;
        image.data[offset + 2] = (1 / length) * 127 + 128;
        image.data[offset + 3] = 255;
      }
    }

    context.putImageData(image, 0, 0);
  });
  texture.colorSpace = NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
