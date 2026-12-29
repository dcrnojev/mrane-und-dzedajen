import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Matrix4,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { ModelLibrary } from "../models";
import { poseMatrix, type Triple } from "../poseMatrix";
import { seededRandom } from "../seededRandom";
import { villas } from "./rivieraLayout";

const cream = "#fff1ce";
const stone = "#e5ba95";
const iron = "#343447";
const red = "#db3226";
const tau = Math.PI * 2;

/** Bake the stonework and foliage into one draw per landmark. The library keeps repeated models instanced. */
export class Masonry {
  private pieces: BufferGeometry[] = [];
  private leaf = new DodecahedronGeometry();
  private blossom = new IcosahedronGeometry();

  add(geometry: BufferGeometry, tint: string, position: Triple, scale: Triple, rotation?: Triple) {
    const piece = geometry.index ? geometry.toNonIndexed() : geometry;
    piece.deleteAttribute("uv");
    const color = new Color(tint);
    const colors = new Float32Array(piece.getAttribute("position").count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    piece.setAttribute("color", new Float32BufferAttribute(colors, 3));
    this.pieces.push(piece.applyMatrix4(poseMatrix({ position, scale, rotation })));
  }

  block(color: string, position: Triple, dimensions: Triple, yaw = 0) {
    this.add(new BoxGeometry(), color, position, dimensions, [0, yaw, 0]);
  }

  flowers(x: number, y: number, z: number, random: () => number) {
    const color = random() < 0.65 ? "#fa2981" : "#ffd221";
    for (let i = 0; i < 4; i++) {
      const pz = z + i - 1.5;
      const py = y + random() * 0.7;
      this.add(this.leaf.clone(), i % 2 ? "#53832a" : "#38632c", [x, py, pz], [1.73, 1.23, 1.64]);
      this.add(this.blossom.clone(), color, [x - 1.25, py + 0.53, pz], [0.83, 0.67, 0.8]);
    }
  }

  mesh(): Mesh {
    const mesh = new Mesh(mergeGeometries(this.pieces), new MeshStandardMaterial({ vertexColors: true, roughness: 0.94 }));
    mesh.receiveShadow = true;
    return mesh;
  }
}

export function rivieraVillage(library: ModelLibrary): Group {
  const group = new Group();
  const village = new Masonry();
  const random = seededRandom(841);
  const models = new Map<string, Matrix4[]>();
  const place = (name: string, position: Triple, scale: number, yaw = 0) => {
    const instances = models.get(name) ?? [];
    instances.push(poseMatrix({ position, scale, rotation: [0, yaw, 0] }));
    models.set(name, instances);
  };

  headland(village, random);
  gallery(village);
  outcrops(village);

  // The rooflines step uphill away from the start straight, with gaps for the cypresses.
  const houses = [
    ["wide", 87, 16, -3, 1.16],
    ["tall", 85, 16, 11, 1.04],
    ["wide", 88, 16, 24, 1.12],
    ["tall", 94, 16, 34, 0.93],
    ["wide", 110, 16, -11, 0.86],
    ["tall", 111, 16, 38, 0.84],
    ["tall", 107, 24, -2, 1.08],
    ["wide", 103, 24, 12, 1.31],
    ["wide", 106, 24, 27, 1.08],
    ["tall", 127, 24, -7, 0.98],
    ["tall", 120, 30, 11, 1.08],
    ["wide", 124, 30, 22, 0.97],
    ["tall", 138, 24, 4, 0.91],
    ["wide", 140, 24, 18, 1.06],
    ["wide", 148, 16, 27, 1.05],
    ["tall", 149, 16, 1, 1.07],
    ["wide", 79, 19, 42, 0.96],
    ["tall", 90, 14, 43, 0.9],
    ["wide", 97, 8, -20, 0.91],
  ] as const;
  for (const [type, x, y, z, size] of houses) {
    const yaw = ((x > 132 ? 1 : -1) * Math.PI) / 2 + (random() - 0.5) * 0.48;
    place("house_" + type, [x, y, z], size, yaw);
    const roof = y + (type === "tall" ? 9 : 6) * size;
    village.block(cream, [x, roof + 1, z + 1.6], [0.76, 3, 0.76], yaw);
    village.block("#ad4b2a", [x, roof + 2.5, z + 1.6], [1, 0.32, 1], yaw);
  }

  for (const [x, y, z, size] of [
    [83, 15.8, 4, 1.23],
    [84, 15.8, 6, 0.95],
    [91, 15.8, 17, 1.48],
    [95, 15.8, -8, 1.13],
    [103, 23.8, 4, 1.51],
    [109, 23.8, 5, 1.27],
    [104, 23.8, 20, 1.37],
    [111, 23.8, 33, 1.14],
    [123, 29.8, 4, 1.17],
    [126, 29.8, 2, 0.84],
    [132, 29.8, 17, 0.88],
    [134, 23.8, 28, 1.17],
    [136, 23.8, 30, 0.94],
    [153, 15.8, 11, 1.3],
    [72, 18.7, 45, 1.22],
    [76, 18.7, 36, 1.49],
    [73, 18.7, 35, 1.09],
    [92, 7.7, -15, 1.04],
  ] as const)
    place("cypress_1", [x, y, z], size);

  for (const [x, y, z, size] of [
    [78, 12.6, -9, 1.35],
    [81, 13, 32, 1.13],
    [94, 15.8, 8, 1.35],
    [100, 15.8, 35, 1.51],
    [117, 23.8, -5, 1.14],
    [143, 15.8, -4, 1.45],
    [151, 15.8, 20, 1.07],
    [64, 13.7, 33, 1.31],
    [66, 13.7, 47, 1.5],
    [90, 7.7, -22, 0.91],
    [12, 14.8, 35.6, 1.09],
    [15, 14.8, 52, 1.42],
  ] as const)
    place("umbrella_pine_1", [x, y, z], size, random() * tau);

  for (const [x, z, y, degrees, style] of villas) {
    const yaw = (degrees * Math.PI) / 180;
    place("house_" + style, [x, y, z], 1, yaw);
    place("cypress_1", [x + Math.cos(yaw) * 6, y - 0.8, z - Math.sin(yaw) * 6], 0.8 + random() * 0.5);
  }
  for (const [name, instances] of models) group.add(library.instanced(name, instances, { castShadow: false }));
  group.add(village.mesh(), lighthouse());
  return group;
}

function headland(village: Masonry, random: () => number) {
  const limestone = ["#ae887c", "#e7b994", "#c79a84", "#f0cfac", "#cbae9c", "#e3ae81"];
  const leaves = ["#526f2d", "#8ba22d", "#375f2c", "#6e912c"];
  for (const [x, y, z, width, depth] of [
    [119, 8, 12, 49, 31],
    [118, 16, 12, 43, 30],
    [123, 24, 13, 27, 23],
    [125, 30, 14, 12, 14],
  ] as const) {
    const height = y === 8 ? 18 : 10;
    village.add(new CylinderGeometry(0.94, 1, 1, 28), "#ae826e", [x, y - height / 2, z], [width, height, depth]);
    village.add(new CylinderGeometry(0.96, 0.96, 1, 28), stone, [x, y - 0.5, z], [width, 1.1, depth]);
    const count = Math.ceil(width * 1.4);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * tau;
      const dx = Math.cos(angle);
      const dz = Math.sin(angle);
      const px = x + dx * width * 0.94;
      const pz = z + dz * depth * 0.94;
      if (dx < 0 && y <= 16 && pz > -7 && pz < 29) continue;

      const h = height - random() * 2.4;
      const radius = 2.1 + random() * 1.25;
      const slope = 0.14 + random() * 0.17;
      const color = limestone[Math.floor(random() * limestone.length)]!;
      const rock = new CylinderGeometry(0.78, 1.05, 1, 6).toNonIndexed();
      rock.computeVertexNormals();
      village.add(rock, color, [px + dx, y - height + h / 2, pz + dz], [radius, h, radius], [0, -angle, slope]);
      village.add(new IcosahedronGeometry(1), leaves[i % leaves.length]!, [px, y, pz], [radius, random() + 0.75, radius]);
      if (y === 8 || i % 3) continue;
      village.add(new IcosahedronGeometry(1), i % 2 ? "#f34287" : "#ffd038", [px + dx, y + 1, pz + dz], [1.65, 0.77, 1.5]);
    }
  }
}

function outcrops(village: Masonry) {
  const random = seededRandom(374);
  const stoneColors = ["#ae806c", "#e7b994", "#c79a84", "#ffe4c5", "#c19d90", "#e3ae81"];
  const rock = (x: number, z: number, top: number, width: number) => {
    const height = top + 10;
    const tint = stoneColors[Math.floor(random() * stoneColors.length)]!;
    const shape = new CylinderGeometry(0.7, 1.2, 1, 5).toNonIndexed();
    shape.computeVertexNormals();
    const rotation: Triple = [random() * 0.23, random() * 0.6, 0.11 + random() * 0.3];
    const position: Triple = [x, top - height / 2, z];
    village.add(shape, tint, position, [width, height, width], rotation);
    return new Vector3(0, height / 2, 0).applyMatrix4(poseMatrix({ position, rotation }));
  };
  // The headlands taper in different directions so the arcade sits in the hillside.
  for (const [x, z, y, radius] of [
    [97, -19, 8, 12],
    [87, -13, 10, 9],
    [104, -25, 4, 8],
    [78, 41, 19, 11],
    [88, 42, 14, 9],
    [68, 40, 14, 12],
    [73, 51, 10, 8],
    [63, 31, 8, 7],
  ] as const) {
    village.add(new CylinderGeometry(0.8, 1.25, 1, 10), "#aa7866", [x, (y - 10) / 2, z], [radius, y + 10, radius]);
    for (let i = 0; i < 16; i++) {
      const angle = (tau * i) / 16;
      const px = x + Math.cos(angle) * radius * 0.86;
      const pz = z + Math.sin(angle) * radius * 0.86;
      rock(px, pz, y - random() * 3, 2.4 + random() * 1.6);
      if (i % 2 === 0) village.flowers(x + (px - x) * 0.9, y - 0.2, z + (pz - z) * 0.9, random);
    }
  }
  for (let i = 0; i < 44; i++) {
    const z = i * 1.22 - 17;
    const top = 5 + 2.4 * Math.cos(i * 0.56) + random() * 2;
    const tip = rock(71 - random() * 3, z, top, 2.8);
    village.add(
      new DodecahedronGeometry(),
      stoneColors[i % stoneColors.length]!,
      [64 + random() * 3, -6, z],
      [3, 2 + random() * 6, 2.7],
      [0, i, 0.3],
    );
    if (i % 4 === 1) village.flowers(tip.x, tip.y - 0.2, tip.z, random);
  }
  for (const z of [-6, 1, 8, 22, 26]) village.flowers(73, 16.4, z, random);
}

function gallery(village: Masonry) {
  const span = 7.2;
  const radius = 2.8;
  const spring = 11;
  const half = span / 2;
  // Local +X runs along the parapet. The extruded faces look west over the bay.
  const arch = new Shape();
  arch.moveTo(-half, 0);
  arch.lineTo(-radius, 0);
  arch.absarc(0, 0, radius, Math.PI, 0, true);
  arch.lineTo(half, 0);
  arch.lineTo(half, 4.8);
  arch.lineTo(-half, 4.8);
  arch.closePath();
  // Cliff spurs under the pines anchor both ends of the arcade in the water.
  for (const [x, z] of [
    [78, -9],
    [81, 32],
  ] as const) {
    const rock = new CylinderGeometry(0.68, 1, 1, 9).toNonIndexed();
    rock.computeVertexNormals();
    village.add(rock, "#cd977b", [x, 2, z], [11, 23, 8]);
    village.add(new IcosahedronGeometry(1), "#50813b", [x, 13.42, z], [7, 1.59, 5]);
    village.add(new IcosahedronGeometry(1), "#e8a685", [x - 6, 1, z], [5, 11, 5], [0, 0, -0.21]);
  }
  village.block("#493338", [77, 11, 11], [3, 8, 36]);
  village.block(cream, [76, 15.87, 11], [10, 0.26, 36]);
  village.block(stone, [71.8, 16.4, 11], [0.8, 0.8, 36]);
  for (let i = 0; i <= 5; i++) {
    const z = i * span - 7;
    village.block("#eac5a0", [73.5, 5.5, z], [4, 11, 1.6]);
    village.add(new IcosahedronGeometry(1), i % 2 ? stone : "#be8b71", [73, -1.5, z], [5, 9, 4.7], [0, 0, -0.18]);
    village.block(cream, [73.5, spring, z], [4.5, 0.48, 2.1]);
    village.block(cream, [71.8, 16.6, z], [1.35, 1.35, 1.35]);
    village.block(stone, [71.8, 17.32, z], [1.6, 0.24, 1.6]);
    if (i === 5) continue;
    const center = z + half;
    const face = new ExtrudeGeometry(arch, { depth: 4, bevelEnabled: false, curveSegments: 8 });
    village.add(face, "#e5bb94", [75.5, spring, center], [1, 1, 1], [0, -Math.PI / 2, 0]);
    for (let j = 0; j < 11; j++) {
      const angle = ((j + 0.5) / 11) * Math.PI;
      const r = radius + 0.26;
      const position: Triple = [71.45, spring + r * Math.sin(angle), center + r * Math.cos(angle)];
      village.add(new BoxGeometry(), j % 2 ? "#f2cca2" : cream, position, [0.3, j === 5 ? 0.86 : 0.6, 0.83], [Math.PI / 2 - angle, 0, 0]);
    }
  }
}

function lighthouse(): Group {
  const group = new Group();
  group.position.set(14, 15, 44);
  const tower = new Masonry();
  const drum = (color: string, y: number, height: number, bottom: number, top = bottom) =>
    tower.add(new CylinderGeometry(top, bottom, height, 32), color, [0, y + height / 2, 0], [1, 1, 1]);
  drum("#c18d70", -15, 15.7, 5.95, 5.78);
  drum(stone, 0.7, 0.3, 5.78, 6.03);
  drum(cream, 1, 0.35, 6.12);
  drum("#c49172", 1.35, 0.38, 4.45);
  for (let i = 0; i < 4; i++) {
    const y = 1.73 + i * 3.08;
    const r = 3.94 - i * 0.32;
    drum(i % 2 ? red : cream, y, 3.08, r, r - 0.32);
    for (let j = 0; j < 6; j++) {
      const angle = (j / 6) * tau - 0.1;
      const x = Math.sin(angle) * (r - 0.18);
      const z = Math.cos(angle) * (r - 0.18);
      tower.block(iron, [x, y + 1.23, z], [0.68, 0.94, 0.3], angle);
      tower.add(new CylinderGeometry(0.34, 0.34, 0.29, 10), iron, [x, y + 1.7, z], [1, 1, 1], [Math.PI / 2, angle, 0]);
      tower.block("#c7926f", [x, y + 0.73, z], [0.92, 0.13, 0.48], angle);
    }
  }
  drum("#b9694f", 14.05, 0.5, 2.7, 3.7);
  drum(cream, 14.55, 0.46, 3.82);
  drum(red, 15.01, 0.44, 2.23);
  for (let i = 0; i < 16; i++) {
    const angle = (i * tau) / 16;
    const x = Math.sin(angle);
    const z = Math.cos(angle);
    tower.block(iron, [x * 3.5, 15.61, z * 3.5], [0.1, 1.2, 0.1]);
    if (i % 2 === 0) tower.block(iron, [x * 2.02, 16.68, z * 2.02], [0.14, 2.5, 0.14]);
  }
  tower.add(new TorusGeometry(3.5, 0.09, 6, 32), iron, [0, 16.2, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  drum(iron, 17.9, 0.24, 2.63);
  tower.add(new SphereGeometry(1, 24, 8, 0, tau, 0, Math.PI / 2), red, [0, 18.14, 0], [2.59, 1.46, 2.59]);
  drum(iron, 19.55, 0.72, 0.18, 0.08);
  tower.add(new SphereGeometry(0.29, 12, 8), red, [0, 20.25, 0], [1, 1, 1]);
  const lantern = new Mesh(
    new CylinderGeometry(1.95, 1.95, 2.45, 24),
    new MeshBasicMaterial({ color: new Color("#ffdf92").multiplyScalar(3) }),
  );
  lantern.position.y = 16.675;
  group.add(tower.mesh(), lantern);
  return group;
}
