import { DoubleSide, Group, InstancedMesh, LatheGeometry, MeshStandardMaterial, PlaneGeometry, Vector2, type Matrix4 } from "three";
import { canvasTexture } from "../canvasTexture";
import { poseMatrix } from "../poseMatrix";
import { seededRandom } from "../seededRandom";
import { sampleAt, type Track } from "../track";

/** Flowering vines spill over the coping in clumps, leaving bare stone between gardens. */
export function rivieraGardens(track: Track): Group {
  const group = new Group();
  const random = seededRandom(782);
  const pots: Matrix4[] = [];
  const pink: Matrix4[] = [];
  const gold: Matrix4[] = [];
  const count = Math.floor(track.length / 1.65);
  for (let i = 0; i < count; i++) {
    const fraction = i / count;
    const { point, right, forward } = sampleAt(track, fraction * track.sampleCount);
    if (track.cut.contains({ x: point.x + 13 * right.x, z: point.z + 13 * right.z }, 4)) continue;
    const yaw = Math.atan2(-right.x, -right.z);
    const bed = Math.sin(i * 0.22) + Math.sin(i * 0.073) + random() * 0.6;
    if (bed < 0.3 && fraction > 0.14) continue;
    const height = 1.6 + random() * 1.8;
    const flowers = Math.sin(i * 0.76) > 0.68 ? gold : pink;
    for (const side of [-1, 0, 1]) {
      const { x, z } = point
        .clone()
        .addScaledVector(right, 13.04)
        .addScaledVector(forward, side * 0.53);
      flowers.push(
        poseMatrix({
          position: [x, 4.77 + random() * 0.5, z],
          rotation: [-0.39, yaw + side * 0.83, (random() - 0.5) * 0.45],
          scale: [2.3 + random(), height * (0.8 + random() * 0.35), 1],
        }),
      );
    }
  }

  for (const fraction of [
    0.989, 0.015, 0.024, 0.06, 0.11, 0.21, 0.23, 0.35, 0.39, 0.453, 0.53, 0.54, 0.625, 0.705, 0.787, 0.833, 0.915, 0.92,
  ]) {
    const { point, right } = sampleAt(track, fraction * track.sampleCount);
    const { x, z } = point.clone().addScaledVector(right, -11.95);
    pots.push(poseMatrix({ position: [x, 1.27, z] }));
    for (let i = 0; i < 4; i++) {
      pink.push(poseMatrix({ position: [x, 2.52, z], rotation: [-0.25, (i * Math.PI) / 2, random() * 0.4 - 0.2], scale: [1.9, 1.5, 1] }));
    }
  }
  const profile = [
    [0.38, 0],
    [0.44, 0.08],
    [0.55, 0.73],
    [0.63, 0.74],
    [0.63, 0.91],
    [0.6, 0.95],
    [0.5, 0.95],
    [0.49, 0.76],
    [0, 0.76],
  ];
  const clay = new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    16,
  );
  const planters = new InstancedMesh(clay, new MeshStandardMaterial({ color: "#d96530", roughness: 0.83 }), pots.length);
  pots.forEach((matrix, index) => planters.setMatrixAt(index, matrix));
  planters.castShadow = planters.receiveShadow = true;
  group.add(planters, vines(pink, ["#ca1165", "#f51987", "#fb47ac", "#ff95cf"]), vines(gold, ["#db5608", "#ff9f06", "#ffda14", "#fff598"]));
  return group;
}

function vines(transforms: Matrix4[], palette: string[]): InstancedMesh {
  const random = seededRandom(39);
  const map = canvasTexture(256, 256, (ctx) => {
    const leaves = ["#193c10", "#36720e", "#53950f", "#88ab1e", "#abc71e"];
    function oval(x: number, y: number, w: number, h: number, color: string) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 28; i++) {
      const x = 22 + random() * 212;
      const length = (1 - Math.abs(x - 128) / 150) * (80 + random() * 102);
      const start = 52 + random() * 42;
      for (let j = 0; j < 20; j++) {
        const y = start + (length * j) / 20;
        const leafX = x + Math.sin(j * 0.55 + i) * 8;
        const shade = Math.floor(random() * 2) + Math.floor(Math.max(0, 1 - y / 200) * 3);
        oval(leafX, y, 5, 11, leaves[shade]!);
      }
    }
    for (let i = 0; i < 45; i++) {
      const x = 28 + random() * 200;
      const y = 30 + random() * 69 + Math.abs(x - 128) * 0.22;
      const r = 9 + random() * 18;
      for (let j = 0; j < 28; j++) {
        const angle = random() * Math.PI * 2;
        const dx = r * Math.sin(angle) * random();
        const dy = r * Math.cos(angle) * random();
        const shade = Math.min(3, Math.max(0, Math.floor(1.6 + random() * 1.5 - (2 * dy) / r) - 1));
        oval(x + dx, y + dy, 5, 7, palette[shade]!);
        if (j % 5 === 0) oval(x + dx, y + dy - 2, 1.8, 2, "#fff4aa");
      }
    }
  });
  map.anisotropy = 4;
  const material = new MeshStandardMaterial({
    map,
    emissiveMap: map,
    emissive: "#ffffff",
    emissiveIntensity: 0.26,
    side: DoubleSide,
    alphaTest: 0.43,
    roughness: 1,
  });
  const mesh = new InstancedMesh(new PlaneGeometry(), material, transforms.length);
  transforms.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
