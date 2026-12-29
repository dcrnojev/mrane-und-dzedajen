import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
  type Group,
} from "three";
import { seededRandom } from "../seededRandom";
import { sampleAt, type Track } from "../track";
import { navy, powder, type SnowShapes } from "./snowShapes";

const lakes = [
  { x: 120, z: 8, rx: 43, rz: 75 },
  { x: -18, z: -82, rx: 82, rz: 17 },
];

function lakeDistance(x: number, z: number) {
  let nearest = Infinity;
  for (const lake of lakes) nearest = Math.min(nearest, ((x - lake.x) / lake.rx) ** 2 + ((z - lake.z) / lake.rz) ** 2);
  return nearest;
}

export function elevation(x: number, z: number): number {
  const uphill = Math.max(0, -z - 144, z - 141, -x - 211, x - 212);
  const slope = uphill * (0.34 + 0.1 * Math.sin(x * 0.062) + 0.08 * Math.sin(z * 0.07));
  const gorge = Math.min(1, Math.max(0, (42 - Math.abs(z - 20)) / 16), Math.max(0, (77 - Math.abs(x + 176)) / 18));
  return -0.06 + slope - 55 * gorge - Math.max(0, 1.1 - lakeDistance(x, z)) * 4;
}

export function snowTerrain(root: Group, shapes: SnowShapes, track: Track) {
  const random = seededRandom(2026);
  const ground = new PlaneGeometry(660, 500, 82, 62).rotateX(-Math.PI / 2);
  const points = ground.getAttribute("position");
  const colors = [];
  const color = new Color();
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i);
    const z = points.getZ(i);
    const y = elevation(x, z);
    points.setY(i, y);
    color.set(y < -6 ? "#586899" : "#dfedff").multiplyScalar(0.91 + random() * 0.09);
    colors.push(color.r, color.g, color.b);
  }
  ground.setAttribute("color", new Float32BufferAttribute(colors, 3));
  ground.computeVertexNormals();
  const snow = new Mesh(ground, new MeshLambertMaterial({ vertexColors: true }));
  snow.receiveShadow = true;
  root.add(snow);

  const ice = new MeshStandardMaterial({ color: "#45bcd6", roughness: 0.11, metalness: 0.4, envMapIntensity: 1.55 });
  for (const lake of lakes) {
    const sheet = new Mesh(new PlaneGeometry(lake.rx * 2.35, lake.rz * 2.35).rotateX(-Math.PI / 2), ice);
    sheet.position.set(lake.x, -0.23, lake.z);
    root.add(sheet);
    for (let i = 0; i < 36; i++) {
      const a = i * 2.4;
      const r = Math.sqrt(random()) * 0.92;
      shapes.add(
        "rock",
        i % 3 === 0 ? "#a8ffff" : "#83dced",
        [lake.x + Math.cos(a) * r * lake.rx, -0.225, lake.z + Math.sin(a) * r * lake.rz],
        [random() * 6 + 2, 0.015, 0.1 + random() * 0.27],
        [0, 0.12, 0],
      );
    }
  }
  for (const [x, z, r] of [
    [-96, 170, 28],
    [-58, 164, 22],
    [-71, 184, 30],
    [-155, 160, 20],
    [225, -70, 38],
    [258, -14, 32],
    [215, -108, 24],
    [28, 143, 23],
    [6, 136, 18],
  ] as const) {
    const y = elevation(x, z);
    shapes.add("rock", "#486692", [x, y - 5, z], [r, 1.38 * r, 0.94 * r]);
    shapes.add("rock", "#c2e3ff", [x, y + 0.9 * r - 5, z], [r * 0.86, 0.55 * r, 0.81 * r]);
    shapes.add("rock", powder, [x, y + 1.27 * r - 5, z], [r * 0.71, 0.37 * r, 0.66 * r]);
  }
  root.add(mountains());
  root.add(glacier(track, shapes));

  // The track stays level while the ground drops away beneath the viaduct.
  for (let i = 791; i < 864; i += 4) {
    const { point, forward } = sampleAt(track, i);
    shapes.origin([point.x, -0.45, point.z], Math.atan2(forward.x, forward.z));
    shapes.box("#60403d", [0, 0, 0], [36, 0.88, 5.4]);
    if ((i - 791) % 16 === 0)
      for (const side of [-1, 1]) {
        shapes.box("#55445c", [15 * side, -29, 0], [2.5, 58, 3]);
        shapes.add("box", "#79432c", [15 * side, -10, 0], [1.3, 25, 1.3], [0.83, 0, 0]);
      }
  }
  shapes.origin();
  for (const x of [-231, -208, -129, -111]) {
    const h = random() * 18 + 12;
    shapes.add("rock", "#465d8b", [x, -22, 35], [18, h + 30, 30]);
    shapes.add("rock", "#d2edff", [x, h + 2, 35], [15, 8, 22]);
  }
}

/** Two uneven folds of rock, each with a broken snow line below the crests. */
function mountains() {
  const random = seededRandom(999);
  const positions: number[] = [];
  const colors: number[] = [];
  const faces: number[] = [];
  const segments = 150;
  const color = new Color();
  for (const distant of [true, false]) {
    const offset = positions.length / 3;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const ridge = Math.sin(a * 7 + Number(distant)) * 0.22 + Math.cos(a * 13) * 0.19 + Math.cos(a * 23) * 0.09;
      const h = (distant ? 165 : 100) * (1 + ridge + random() * 0.22);
      const depth = (distant ? 515 : 338) + random() * 56;
      const cap = 0.46 + random() * 0.34;
      const rows = [-0.8, 0.22, cap - 0.08, cap, 1];
      rows.forEach((rise, j) => {
        const r = depth + rise * 86 + random() * 22;
        positions.push(Math.cos(a) * r, rise * h, Math.sin(a) * r);
        color.set(j === 4 ? powder : j === 3 ? "#c5ddff" : j === 2 ? "#5b77a5" : "#334970").multiplyScalar(0.8 + random() * 0.24);
        colors.push(color.r, color.g, color.b);
        if (!j) return;
        const at = offset + i * rows.length + j;
        const next = offset + ((i + 1) % segments) * rows.length + j;
        faces.push(at - 1, next - 1, at, at, next - 1, next);
      });
    }
  }
  return faceted(positions, colors, faces);
}

function faceted(positions: number[], colors: number[], faces: number[]) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, flatShading: true }));
}

function glacier(track: Track, shapes: SnowShapes) {
  const random = seededRandom(116);
  const positions: number[] = [];
  const colors: number[] = [];
  const faces: number[] = [];
  const color = new Color();
  const sections = 16;
  const arch = [
    [-37, -2, navy],
    [-33, 19, "#477ac2"],
    [-20, 32, powder],
    [0, 37, powder],
    [21, 31, powder],
    [33, 20, "#477ac2"],
    [37, -2, navy],
    [19, -2, "#1263ad"],
    [19, 7, "#52e9ff"],
    [14, 13, "#34aada"],
    [6, 15, "#156cc1"],
    [-7, 15, "#1774c5"],
    [-14, 13, "#54dfff"],
    [-19, 7, "#36c1e6"],
    [-19, -2, "#105d9b"],
  ] as const;
  for (let i = 0; i <= sections; i++) {
    const { point, right } = sampleAt(track, 397 + 5 * i);
    const base = i * arch.length;
    arch.forEach(([lateral, height, tint], j) => {
      const p = point.clone().addScaledVector(right, lateral + Math.sign(lateral) * random() * 2);
      positions.push(p.x, height + (random() - 0.45) * (j <= 6 ? 8 : 3), p.z);
      color.set(tint).multiplyScalar(0.7 + random() * 0.4);
      colors.push(color.r, color.g, color.b);
      const v = base + j;
      if (i && j) faces.push(v - 1, v, v - arch.length, v - 1, v - arch.length, v - arch.length - 1);
    });
    if (i === 0 || i === sections) {
      const mouths = [0, 1, 2, 2, 3, 3, 4, 4, 5, 6];
      for (let j = 1; j < mouths.length; j++) {
        const a = base + mouths[j - 1]!;
        const b = base + mouths[j]!;
        const c = base + 14 - Math.round((j * 7) / (mouths.length - 1));
        const d = base + 14 - Math.round(((j - 1) * 7) / (mouths.length - 1));
        if (a !== b) faces.push(a, b, d);
        if (c !== d) faces.push(b, c, d);
      }
    }
    for (let j = 0; j < 7; j++) {
      const p = new Vector3().copy(point).addScaledVector(right, random() * 29 - 14.5);
      if (i === 0 || i === sections) p.addScaledVector(sampleAt(track, 397 + 5 * i).forward, i === 0 ? 2 : -2);
      shapes.add("ice", j % 2 ? "#c1ffff" : "#65d6ff", [p.x, 14.4, p.z], [0.5 + random(), 5.8 + random() * 5, 0.6 + random()]);
    }
    if (i % 2 === 0)
      for (const side of [-1, 1]) {
        const p = point.clone().addScaledVector(right, side * 19);
        shapes.add("rock", "#69ddff", [p.x, 2, p.z], [2.2, 6 + random() * 5, 2.1], [0.21, 0, 0.06]);
      }
  }
  return faceted(positions, colors, faces);
}
