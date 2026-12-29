import {
  Box3,
  Color,
  DodecahedronGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Vector3,
} from "three";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";
import { canvasTexture, paintSpeckledSurface } from "../canvasTexture";
import { poseMatrix } from "../poseMatrix";
import { loadQuality } from "../quality";
import { seededRandom } from "../seededRandom";
import { sampleAt, type Track } from "../track";
import { nearVilla, villas } from "./rivieraLayout";

export interface Island {
  root: Group;
  heightAt(x: number, z: number): number;
  inland(x: number, z: number): number;
}

const west = -252;
const north = -36;
const smooth = MathUtils.smoothstep;

/** Track normals point inland. A signed distance field lets each section of cliff follow its own bend. */
export function createIsland(track: Track): Island {
  const cell = loadQuality() === "low" ? 2 : 1.5;
  const columns = 480 / cell;
  const rows = Math.ceil(285 / cell);
  const root = new Group();
  const geometry = new PlaneGeometry(columns * cell, rows * cell, columns, rows);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(west + (columns * cell) / 2, 0, north + (rows * cell) / 2);
  const position = geometry.getAttribute("position");
  const distance = new Float32Array(position.count);
  const noise = new ImprovedNoise();

  const sections = [];
  const sectionSize = 32;
  for (let first = 0; first < track.sampleCount; first += sectionSize) {
    const samples = track.samples.slice(first, first + sectionSize);
    const bounds = new Box3().setFromPoints(samples.map(({ point }) => point));
    sections.push({ bounds, samples });
  }

  let nearest = track.samples[0]!.point;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    // The previous vertex's nearest sample gives an upper bound. Keep ties in track order to preserve the sign.
    const limit = (x - nearest.x) ** 2 + (z - nearest.z) ** 2;
    let shortest = Infinity;
    let side = 0;
    for (const { bounds, samples } of sections) {
      const gapX = Math.max(bounds.min.x - x, 0, x - bounds.max.x);
      const gapZ = Math.max(bounds.min.z - z, 0, z - bounds.max.z);
      if (gapX * gapX + gapZ * gapZ > limit) continue;

      for (const { point, right } of samples) {
        const dx = x - point.x;
        const dz = z - point.z;
        const squared = dx * dx + dz * dz;
        if (squared >= shortest) continue;
        nearest = point;
        shortest = squared;
        side = Math.sign(dx * right.x + dz * right.z);
      }
    }
    const d = Math.sqrt(shortest) * side;
    distance[i] = d;
    const folds = noise.noise(x / 14, 3.2, z / 14);
    const ridge = noise.noise(x / 58, 1.3, z / 58);
    const rise = 4.2 + (9 + folds * 6 + ridge * 11) * smooth(d, 16, 29);
    const highland = (19 + ridge * 23 + folds * 3) * smooth(d, 32, 63);
    const beacon = smooth(Math.hypot(x - 14, z - 44), 12, 21);
    let land = MathUtils.lerp(15, rise + highland, beacon);
    if (d > 14 && d < 49) {
      for (const [vx, vz, y] of villas) {
        const squared = (vx - x) ** 2 + (vz - z) ** 2;
        if (squared < 121) land = MathUtils.lerp(y, land, smooth(squared, 39, 121));
      }
    }
    // Keep the fill below the road, including the triangles spanning the edge of the wall.
    const shore = -0.16 - (11 + folds * 4) * smooth(-d, 12.5, 19);
    position.setY(i, track.cut.contains({ x, z }, 4) ? -0.1 : MathUtils.lerp(shore, land, smooth(d, 13.7, 16.4)));
  }

  geometry.computeVertexNormals();
  const normals = geometry.getAttribute("normal");
  const grass = new Color("#839234");
  const olive = new Color("#495d1b");
  const sand = new Color("#dfaf85");
  const stone = new Color("#a57564");
  const tint = new Color();
  const vegetation = new Color();
  const colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const variation = noise.noise(position.getX(i) / 8, 0.73, position.getZ(i) / 8) * 0.8 + 0.5;
    const flat = smooth(normals.getY(i), 0.69, 0.94);
    tint.copy(stone).lerp(sand, variation).lerp(vegetation.copy(olive).lerp(grass, variation), flat);
    colors.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  const map = canvasTexture(256, 256, (ctx) =>
    paintSpeckledSurface(ctx, { base: "#f6eee7", specks: ["#fffdf9", "#c8bcb4", "#ddd5ce"] }, 2600, 7, seededRandom(12)),
  );
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set((columns * cell) / 7, (rows * cell) / 7);
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ map, vertexColors: true, roughness: 1 }));
  mesh.receiveShadow = true;
  root.add(mesh, outcrops(track));

  // Interpolate on the same diagonal as PlaneGeometry, so plants follow the rendered surface.
  function sample(x: number, z: number, field: (i: number) => number) {
    const u = MathUtils.clamp((x - west) / cell, 0, columns - 0.001);
    const v = MathUtils.clamp((z - north) / cell, 0, rows - 0.001);
    const i = Math.floor(v) * (columns + 1) + Math.floor(u);
    const a = u - Math.floor(u);
    const b = v - Math.floor(v);
    const right = field(i + 1);
    const down = field(i + columns + 1);
    return a + b <= 1
      ? (1 - a - b) * field(i) + a * right + b * down
      : (a + b - 1) * field(i + columns + 2) + (1 - a) * down + (1 - b) * right;
  }
  const altitude = (i: number) => position.getY(i);
  const offset = (i: number) => distance[i]!;
  return { root, heightAt: (x, z) => sample(x, z, altitude), inland: (x, z) => sample(x, z, offset) };
}

/** Tilted, broken limestone strata above the retaining wall and at the waterline. */
function outcrops(track: Track): InstancedMesh {
  const random = seededRandom(514);
  const geometry = new DodecahedronGeometry(1);
  const vertices = geometry.getAttribute("position");
  const p = new Vector3();
  for (let i = 0; i < vertices.count; i++) {
    p.fromBufferAttribute(vertices, i);
    p.x *= 1 + 0.18 * Math.sin(8 * p.z + p.y);
    p.z += p.y * 0.22;
    vertices.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  const count = Math.ceil(track.length / 2.5);
  const rocks = new InstancedMesh(geometry, new MeshStandardMaterial({ flatShading: true, roughness: 1 }), count * 2);
  const stone = new Color("#bb8a70");
  const highlight = new Color("#ffddb0");
  let instance = 0;
  for (let i = 0; i < count; i++) {
    const { point, right, forward } = sampleAt(track, (track.sampleCount * i) / count);
    const yaw = Math.atan2(forward.x, forward.z);
    for (const sea of [false, true]) {
      if (!sea && Math.sin(i * 0.17) + Math.cos(i * 0.073) < -0.2) continue;
      const offset = sea ? -15 - random() * 2 : 19 + random() * 3;
      const { x, z } = p.copy(point).addScaledVector(right, offset);
      if (track.cut.contains({ x, z }, 7) || Math.hypot(x - 14, z - 44) < 14 || (!sea && nearVilla(x, z, 10))) continue;
      const height = sea ? 2 + random() * 3.9 : 6 + random() * 5;
      const y = sea ? -6.6 : 4;
      rocks.setMatrixAt(
        instance,
        poseMatrix({
          position: [x, y, z],
          rotation: [random() * 0.22, yaw + random() * 0.25, 0.12 + random() * 0.24],
          scale: [3.2, height, 2.1 + random() * 2.2],
        }),
      );
      rocks.setColorAt(instance++, stone.clone().lerp(highlight, random() * 0.82));
    }
  }
  rocks.count = instance;
  rocks.receiveShadow = rocks.castShadow = true;
  return rocks;
}
