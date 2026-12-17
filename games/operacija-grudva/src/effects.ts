import { Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry, type Scene } from "three";
import type { Noise } from "./guards";
import type { TileMap } from "./map";

const ringCount = 12;
const ringSeconds = 0.6;
const pebbleFlightSeconds = 0.55;
const throwDistance = 5.5;

/** Expanding rings that show how far a sound carried. */
export class NoiseRings {
  private readonly rings: { mesh: Mesh; material: MeshBasicMaterial; age: number; radius: number }[] = [];
  private next = 0;

  constructor(scene: Scene) {
    const geometry = new RingGeometry(0.92, 1, 28);
    geometry.rotateX(-Math.PI / 2);
    for (let index = 0; index < ringCount; index++) {
      const material = new MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false });
      const mesh = new Mesh(geometry, material);
      mesh.visible = false;
      mesh.renderOrder = 2;
      scene.add(mesh);
      this.rings.push({ mesh, material, age: ringSeconds, radius: 1 });
    }
  }

  show(noise: Noise, color: string): void {
    const ring = this.rings[this.next];
    this.next = (this.next + 1) % ringCount;
    if (!ring) return;
    ring.age = 0;
    ring.radius = noise.radius;
    ring.material.color.set(color);
    ring.mesh.position.set(noise.x, 0.06, noise.z);
    ring.mesh.visible = true;
  }

  update(dt: number): void {
    for (const ring of this.rings) {
      if (!ring.mesh.visible) continue;
      ring.age += dt;
      const t = ring.age / ringSeconds;
      if (t >= 1) {
        ring.mesh.visible = false;
        continue;
      }
      ring.mesh.scale.setScalar(Math.max(0.05, ring.radius * (0.3 + 0.7 * t)));
      ring.material.opacity = 0.55 * (1 - t);
    }
  }
}

/** A lump of rock salt thrown to make guards look the other way. */
export class Pebble {
  private readonly mesh: Mesh;
  private flight = Infinity;
  private fromX = 0;
  private fromZ = 0;
  private toX = 0;
  private toZ = 0;

  constructor(scene: Scene) {
    this.mesh = new Mesh(new SphereGeometry(0.09, 6, 4), new MeshBasicMaterial({ color: "#ffffff" }));
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  get flying(): boolean {
    return this.flight < pebbleFlightSeconds;
  }

  /** Throws from (x, z) along `facing`, stopping short of walls. */
  throw(map: TileMap, x: number, z: number, facing: number): void {
    const directionX = Math.cos(facing);
    const directionZ = Math.sin(facing);
    const distance = Math.max(0.5, map.rayLength(x, z, directionX, directionZ, throwDistance) - 0.3);
    this.fromX = x;
    this.fromZ = z;
    this.toX = x + directionX * distance;
    this.toZ = z + directionZ * distance;
    this.flight = 0;
    this.mesh.visible = true;
  }

  /** Moves the pebble; returns where it landed on the frame it lands. */
  update(dt: number): Noise | null {
    if (!this.flying) return null;
    this.flight += dt;
    const t = Math.min(1, this.flight / pebbleFlightSeconds);
    this.mesh.position.set(
      this.fromX + (this.toX - this.fromX) * t,
      0.9 + Math.sin(t * Math.PI) * 1.6 - t * 0.8,
      this.fromZ + (this.toZ - this.fromZ) * t,
    );
    if (t < 1) return null;
    this.mesh.visible = false;
    return { x: this.toX, z: this.toZ, radius: 5.5 };
  }
}
