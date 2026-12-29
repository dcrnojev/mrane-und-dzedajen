import {
  BoxGeometry,
  Color,
  ConeGeometry,
  Float32BufferAttribute,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  MeshBasicMaterial,
  PlaneGeometry,
  SphereGeometry,
} from "three";
import { canvasTexture } from "../canvasTexture";
import { poseMatrix, type Triple } from "../poseMatrix";

const primitives = {
  timber: () => new BoxGeometry(),
  dome: () => new SphereGeometry(1, 7, 5),
  bud: () => new SphereGeometry(1, 5, 3),
  hill: () => new SphereGeometry(1, 13, 8),
  cylinder: () => new CylinderGeometry(1, 1, 1, 12),
  cone: () => new ConeGeometry(1, 1, 14),
};
type Shape = keyof typeof primitives;

export class ParkBatch {
  private parts = new Map<Shape, { matrix: Matrix4; color: string }[]>();

  add(shape: Shape, color: string, position: Triple, scale: Triple | number, rotation?: Triple, parent?: Matrix4) {
    const matrix = poseMatrix({ position, rotation, scale });
    if (parent) matrix.premultiply(parent);
    const instances = this.parts.get(shape) ?? [];
    instances.push({ matrix, color });
    this.parts.set(shape, instances);
  }

  build() {
    const root = new Group();
    const material = new MeshStandardMaterial({ roughness: 0.83, vertexColors: true });
    const tint = new Color();
    for (const [shape, parts] of this.parts) {
      const geometry = primitives[shape]();
      const position = geometry.getAttribute("position");
      const colors = new Float32Array(position.count * 3);
      for (let i = 0; i < position.count; i++) {
        const shade = position.getY(i);
        colors.set([0.89 + 0.36 * shade, 0.93 + 0.29 * shade, 0.95 + 0.16 * shade], i * 3);
      }
      geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
      const mesh = new InstancedMesh(geometry, material, parts.length);
      for (const [i, part] of parts.entries()) {
        mesh.setMatrixAt(i, part.matrix);
        mesh.setColorAt(i, tint.set(part.color));
      }
      mesh.castShadow = mesh.receiveShadow = true;
      root.add(mesh);
    }
    this.parts.clear();
    return root;
  }
}

export function contactShadows(count: number) {
  const map = canvasTexture(32, 32, (ctx) => {
    const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, "#1726359a");
    gradient.addColorStop(0.7, "#232c3a56");
    gradient.addColorStop(1, "#303a3f00");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
  });
  return new InstancedMesh(
    new PlaneGeometry().rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
    count,
  );
}

const yellow = "#ffca12";
const duck = [
  [yellow, [0, 0.63, 0], [1, 0.7, 1.22]],
  ["#ffdc19", [0, 1.48, 0.65], [0.71, 0.68, 0.7]],
  ["#ff6717", [0, 1.36, 1.35], [0.48, 0.16, 0.43]],
  [yellow, [0, 0.96, -1], [0.38, 0.31, 0.53]],
  ...[-1, 1].flatMap(
    (side) =>
      [
        ["#ffed52", [side * 0.84, 0.74, 0], [0.28, 0.43, 0.78]],
        ["#301a2e", [side * 0.39, 1.59, 1.16], 0.136],
        ["#ffffff", [side * 0.4, 1.645, 1.253], 0.045],
      ] as const,
  ),
] as const;

export function parkDuck(batch: ParkBatch, transform: Matrix4) {
  for (const [color, position, scale] of duck) batch.add("dome", color, position, scale, undefined, transform);
}

/** One sphere batch for the whole flock, including eyes, bills and wings. */
export function createFlock(count: number) {
  const mesh = new InstancedMesh(new SphereGeometry(1, 7, 5), new MeshStandardMaterial({ roughness: 0.4 }), count * duck.length);
  const parts = duck.map(([, position, scale]) => poseMatrix({ position, scale }));
  const matrix = new Matrix4();
  for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, new Color(duck[i % duck.length]![0]));
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return {
    mesh,
    pose(index: number, transform: Matrix4) {
      parts.forEach((part, i) => mesh.setMatrixAt(index * parts.length + i, matrix.multiplyMatrices(transform, part)));
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
