import {
  BufferAttribute,
  CircleGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Path,
  NoColorSpace,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  Vector2,
} from "three";
import { canvasTexture, paintSpeckledSurface } from "../canvasTexture";
import { poseMatrix } from "../poseMatrix";
import { seededRandom } from "../seededRandom";
import { ribbonGeometry, type Track } from "../track";
import { createFlock, type ParkBatch } from "./meadowModels";

const ponds = [
  { x: -14, z: 64, rx: 25, rz: 68, from: 0.065, to: 0.146 },
  { x: -88, z: -99, rx: 18, rz: 58, from: 0.703, to: 0.777 },
];
const waterLevel = -0.7;

export function onLand(x: number, z: number) {
  return ponds.every((p) => ((x - p.x) / (p.rx + 3)) ** 2 + ((z - p.z) / (p.rz + 3)) ** 2 > 1);
}

function lawn(track: Track) {
  const garden = new Shape();
  garden.moveTo(-410, -410);
  garden.lineTo(-410, 410);
  garden.lineTo(410, 410);
  garden.lineTo(410, -410);
  garden.closePath();
  for (const pond of ponds) {
    const hole = new Path();
    hole.absellipse(pond.x, -pond.z, pond.rx, pond.rz, 0, Math.PI * 2, false, 0);
    garden.holes.push(hole);
  }
  const map = canvasTexture(128, 128, (ctx) => {
    paintSpeckledSurface(ctx, track.theme.ground, 780, 3, seededRandom(727));
    ctx.fillStyle = "rgb(16 85 48 / 12%)";
    ctx.fillRect(0, 0, 64, 128);
  });
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.setScalar(1 / 10);
  const geometry = new ShapeGeometry(garden, 36).rotateX(-Math.PI / 2);
  const grass = new Mesh(geometry, new MeshStandardMaterial({ map }));
  grass.receiveShadow = true;
  return grass;
}

function decks(track: Track, root: Group) {
  const grain = seededRandom(431);
  const map = canvasTexture(512, 256, (ctx) => {
    for (let i = 0; i < 16; i++) {
      const y = i * 16;
      ctx.fillStyle = i % 3 === 0 ? "#ba7746" : "#ce9058";
      ctx.fillRect(0, y, 512, 16);
      ctx.fillStyle = "#854827";
      ctx.fillRect(0, y, 512, 1.5);
      ctx.fillStyle = "#ffe7ac";
      ctx.fillRect(0, y + 1.5, 512, 1.2);
      ctx.fillStyle = "rgb(101 42 21/23%)";
      for (let j = 0; j < 20; j++) ctx.fillRect(grain() * 512, y + 3 + grain() * 12, grain() * 84, 0.84);
      for (const x of [126, 386]) {
        ctx.fillStyle = "#603c33";
        ctx.fillRect(x, y + 7, 2.4, 2.4);
      }
    }
    for (const x of [105, 402]) {
      ctx.fillStyle = "#fff4cc";
      ctx.fillRect(x, 0, 5, 256);
    }
  });
  map.wrapT = RepeatWrapping;
  map.anisotropy = 4;
  const material = new MeshStandardMaterial({ map, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const deck = ribbonGeometry(track, -18.5, 18.5, 0.033);
  const fullLap = deck.getIndex()!;
  const sections = ponds.flatMap(({ from, to }) =>
    Array.from(fullLap.array.slice(6 * Math.round(from * track.sampleCount), 6 * Math.round(to * track.sampleCount))),
  );
  deck.setIndex(sections);
  const mesh = new Mesh(deck, material);
  mesh.receiveShadow = true;
  root.add(mesh);
}

export function parkLakes(track: Track, batch: ParkBatch) {
  const root = new Group();
  root.add(lawn(track));
  decks(track, root);
  const random = seededRandom(6588);
  const ripples = canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = "#7f7fff";
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#6a53ff" : "#a8b7ff";
      ctx.fillRect(random() * 128, random() * 128, random() * 17, random() * 2);
    }
  });
  ripples.wrapS = ripples.wrapT = RepeatWrapping;
  ripples.colorSpace = NoColorSpace;
  const glints = canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = "#12b3c5";
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = i % 4 === 0 ? "#95efe9" : "#41cdd6";
      ctx.fillRect(random() * 128, random() * 128, random() * 25 + 4, random() * 2 + 1);
    }
  });
  glints.wrapS = glints.wrapT = RepeatWrapping;
  const material = new MeshStandardMaterial({
    map: glints,
    metalness: 0.22,
    roughness: 0.25,
    normalMap: ripples,
    normalScale: new Vector2(0.52, 0.45),
  });
  const circle = new CircleGeometry(1, 72).rotateX(-Math.PI / 2);
  const vertex = circle.getAttribute("position");
  const uv = new Float32Array(vertex.count * 2);
  for (let i = 0; i < vertex.count; i++) {
    uv[i * 2] = vertex.getX(i) * 3;
    uv[i * 2 + 1] = vertex.getZ(i) * 9;
  }
  circle.setAttribute("uv", new BufferAttribute(uv, 2));
  for (const pond of ponds) {
    const lake = new Mesh(circle, material);
    lake.scale.set(pond.rx + 2, 1, pond.rz + 5);
    lake.position.set(pond.x, waterLevel, pond.z);
    root.add(lake);
    for (let i = 0; i < 80; i++) {
      const angle = (Math.PI * i) / 40;
      const x = Math.cos(angle) * pond.rx;
      const z = Math.sin(angle) * pond.rz;
      if (track.samples.some(({ point }, i) => i % 8 === 0 && (point.x - pond.x - x) ** 2 + (point.z - pond.z - z) ** 2 < 24 ** 2))
        continue;
      batch.add("bud", i % 2 === 0 ? "#bbce5e" : "#a6bd56", [pond.x + x, -0.83, pond.z + z], [2.5, 1, 3.8]);
      if (random() < 0.6) continue;
      const tx = pond.x + x * 0.88;
      const tz = pond.z + z * 0.88;
      for (let j = 0; j < 2; j++) {
        batch.add("bud", "#648c2a", [tx + 0.52 * j, 0.1, tz + j], [0.12, 1 + random(), 0.12], [0, 0, 0.15 * (1 - j)]);
        batch.add("bud", "#8b431e", [tx + 0.72 * j - 0.18, 1.1, tz + j], [0.18, 0.49, 0.18]);
      }
      const lilyX = pond.x + x * 0.65;
      const lilyZ = pond.z + z * 0.74;
      batch.add("bud", "#41973e", [lilyX, waterLevel, lilyZ], [1.56, 0.15, 1.52]);
      batch.add("bud", "#f894bd", [lilyX, waterLevel + 0.35, lilyZ], [0.64, 0.4, 0.64]);
      batch.add("bud", "#fffabd", [lilyX, waterLevel + 0.64, lilyZ], [0.39, 0.32, 0.39]);
    }
  }
  const swimmers = [
    [-12, 32, 3.7],
    [-25, 103, 2.4],
    [-87, -65, 2.9],
    [-82, -134, 2.5],
  ] as const;
  const flock = createFlock(swimmers.length);
  const matrix = new Matrix4();
  root.add(flock.mesh);
  return {
    root,
    animate(t: number) {
      glints.offset.set(-t * 0.024, t * 0.031);
      ripples.offset.set(0.045 * t, 0.032 * t);
      swimmers.forEach(([x, z, scale], i) => {
        const a = t * 0.22 + i;
        const position = [x + Math.sin(a) * 4, waterLevel - 0.46 + Math.sin(t * 1.6 + i) * 0.15, z + Math.cos(a) * 4] as const;
        poseMatrix({ position, rotation: [0, a + Math.PI / 2, Math.sin(t + i) * 0.05], scale }, matrix);
        flock.pose(i, matrix);
      });
    },
  };
}
