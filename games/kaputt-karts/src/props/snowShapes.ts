import {
  BoxGeometry,
  Color,
  ConeGeometry,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  type BufferGeometry,
  type Group,
} from "three";
import { poseMatrix, type Triple } from "../poseMatrix";

type Shape = "box" | "peak" | "rock" | "lamp" | "ice";
interface Instance {
  matrix: Matrix4;
  color: string;
}

export const timber = "#813c29";
export const chocolate = "#452037";
export const powder = "#f4fbff";
export const red = "#e02436";
export const gold = "#ffc535";
export const spruce = "#006469";
export const navy = "#142f55";

/** Static details share one draw per primitive, even across buildings. */
export class SnowShapes {
  private readonly batches = new Map<Shape, Instance[]>();
  private readonly frame = new Matrix4();

  origin(position: Triple = [0, 0, 0], yaw = 0, scale = 1): void {
    poseMatrix({ position, rotation: [0, yaw, 0], scale }, this.frame);
  }

  add(shape: Shape, color: string, position: Triple, scale: Triple, rotation?: Triple) {
    const matrix = poseMatrix({ position, scale, rotation }).premultiply(this.frame);
    let batch = this.batches.get(shape);
    if (!batch) {
      batch = [];
      this.batches.set(shape, batch);
    }
    batch.push({ matrix, color });
  }

  box(color: string, position: Triple, scale: Triple, roll = 0) {
    this.add("box", color, position, scale, [0, 0, roll]);
  }

  build(root: Group) {
    const shapes: Record<Shape, () => BufferGeometry> = {
      box: () => new BoxGeometry(),
      lamp: () => new BoxGeometry(),
      peak: () => new ConeGeometry(1, 1, 7),
      rock: () => new IcosahedronGeometry(),
      ice: () => new ConeGeometry(1, 1, 5).rotateX(Math.PI),
    };
    const matte = new MeshLambertMaterial({ flatShading: true });
    const glow = new MeshLambertMaterial({ emissive: "#ff941f", emissiveIntensity: 1.15 });
    const color = new Color();
    for (const [shape, batch] of this.batches) {
      const mesh = new InstancedMesh(shapes[shape](), shape === "lamp" ? glow : matte, batch.length);
      batch.forEach(({ matrix, color: hex }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color.set(hex));
      });
      mesh.castShadow = shape !== "lamp" && shape !== "ice";
      mesh.receiveShadow = true;
      root.add(mesh);
    }
  }
}
