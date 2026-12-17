import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial, type Scene } from "three";
import type { TileMap } from "./map";

export interface Viewpoint {
  x: number;
  z: number;
  /** Radians: 0 looks east (+x), π/2 south (+z). */
  facing: number;
  range: number;
  halfAngle: number;
}

/** The distance at which `viewpoint` sees the point, or null when it is out of view or hidden by cover. */
export function sightDistance(map: TileMap, viewpoint: Viewpoint, x: number, z: number, sneaking: boolean): number | null {
  const dx = x - viewpoint.x;
  const dz = z - viewpoint.z;
  const distance = Math.hypot(dx, dz);
  if (distance > viewpoint.range) return null;

  const angleOff = Math.abs(wrapAngle(Math.atan2(dz, dx) - viewpoint.facing));
  if (distance > 0.6 && angleOff > viewpoint.halfAngle) return null;

  return map.lineClear(viewpoint.x, viewpoint.z, x, z, sneaking) ? distance : null;
}

/** An angle folded into -π..π. */
export function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** Turns `from` towards `to` by at most `maxStep` radians, the short way round. */
export function turnTowards(from: number, to: number, maxStep: number): number {
  const difference = wrapAngle(to - from);
  return from + Math.max(-maxStep, Math.min(maxStep, difference));
}

const rayCount = 30;
const coneHeight = 0.05;

/** The flat fan on the ground that shows where a guard or camera is looking, cut short by walls. */
export class VisionCone {
  readonly mesh: Mesh;
  private readonly positions: Float32Array;
  private readonly material: MeshBasicMaterial;

  constructor(scene: Scene) {
    this.positions = new Float32Array((rayCount + 1) * 3);
    const indices: number[] = [];
    for (let ray = 1; ray < rayCount; ray++) indices.push(0, ray, ray + 1);

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(this.positions, 3));
    geometry.setIndex(indices);

    this.material = new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide });
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
  }

  update(map: TileMap, viewpoint: Viewpoint): void {
    const { positions } = this;
    positions[0] = viewpoint.x;
    positions[1] = coneHeight;
    positions[2] = viewpoint.z;

    for (let ray = 0; ray < rayCount; ray++) {
      const angle = viewpoint.facing - viewpoint.halfAngle + (2 * viewpoint.halfAngle * ray) / (rayCount - 1);
      const directionX = Math.cos(angle);
      const directionZ = Math.sin(angle);
      const length = map.rayLength(viewpoint.x, viewpoint.z, directionX, directionZ, viewpoint.range);
      const offset = (ray + 1) * 3;
      positions[offset] = viewpoint.x + directionX * length;
      positions[offset + 1] = coneHeight;
      positions[offset + 2] = viewpoint.z + directionZ * length;
    }

    const attribute = this.mesh.geometry.getAttribute("position");
    attribute.needsUpdate = true;
  }

  setLook(color: Color | string, opacity: number): void {
    this.material.color.set(color);
    this.material.opacity = opacity;
  }

  setVisible(visible: boolean): void {
    this.mesh.visible = visible;
  }
}
