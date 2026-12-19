import type { Scene } from "three";
import type { Noise } from "./guards";
import type { TileMap } from "./map";
import { createThiefModel } from "./models";
import { turnTowards } from "./vision";

const walkSpeed = 3.3;
const sneakSpeed = 1.6;
const bodyRadius = 0.3;
/** How far footsteps carry on the yard; sneaking steps only count where the ground is loud. */
const walkNoise = 2.6;
const sneakNoise = 0.7;
const quietestHeardNoise = 1;

export interface MoveInput {
  /** Up to length 1, in world x and z. */
  x: number;
  z: number;
  sneaking: boolean;
}

export interface Footstep {
  noise: Noise | null;
  /** 0..1, for the footstep sound. */
  loudness: number;
  surface: "brine" | "gravel" | "soft";
}

export class Player {
  x = 0;
  z = 0;
  facing = -Math.PI / 2;
  sneaking = false;
  carryingLump = false;
  /** Seconds left of the blink after a capture, when guards ignore the player. */
  shieldSeconds = 0;

  private readonly model = createThiefModel();
  private readonly map: TileMap;
  private stepTimer = 0;
  private walkClock = 0;

  constructor(scene: Scene, map: TileMap) {
    this.map = map;
    scene.add(this.model.root);
  }

  placeAt(x: number, z: number): void {
    this.x = x;
    this.z = z;
    this.stepTimer = 0;
  }

  setCarrying(carrying: boolean): void {
    this.carryingLump = carrying;
    this.model.lump.visible = carrying;
  }

  /** Moves the player; returns a footstep when one lands this frame. */
  update(dt: number, input: MoveInput, elapsedSeconds: number): Footstep | null {
    this.sneaking = input.sneaking;
    this.shieldSeconds = Math.max(0, this.shieldSeconds - dt);

    const amount = Math.min(1, Math.hypot(input.x, input.z));
    const traits = this.map.traitsAtPoint(this.x, this.z);
    let footstep: Footstep | null = null;

    if (amount > 0.05) {
      const speed = (this.sneaking ? sneakSpeed : walkSpeed) * traits.speed * amount;
      this.map.slide(this, (input.x / amount) * speed * dt, (input.z / amount) * speed * dt, bodyRadius);
      this.facing = turnTowards(this.facing, Math.atan2(input.z, input.x), 14 * dt);
      this.walkClock += dt * speed * 2.4;

      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = this.sneaking ? 0.48 : 0.32;
        const radius = (this.sneaking ? sneakNoise : walkNoise) * traits.noise * amount;
        footstep = {
          noise: radius >= quietestHeardNoise ? { x: this.x, z: this.z, radius } : null,
          loudness: Math.min(1, radius / 5),
          surface: traits.speed < 1 ? "brine" : traits.noise > 1.5 ? "gravel" : "soft",
        };
      }
    } else {
      this.stepTimer = 0;
    }

    const { root, body } = this.model;
    root.position.set(this.x, 0, this.z);
    root.rotation.y = -this.facing;
    body.scale.y = this.sneaking ? 0.72 : 1;
    body.position.y = amount > 0.05 ? Math.abs(Math.sin(this.walkClock * Math.PI)) * 0.08 : 0;
    root.visible = this.shieldSeconds <= 0 || Math.sin(elapsedSeconds * 30) > 0;
    return footstep;
  }
}
