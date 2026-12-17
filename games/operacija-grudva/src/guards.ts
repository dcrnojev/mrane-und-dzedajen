import type { Scene } from "three";
import type { CameraPlan, GuardPlan } from "./level";
import { tileCenter, type TileMap } from "./map";
import { createCameraModel, createGuardModel, createMarker, type CharacterModel, type MarkerKind } from "./models";
import { findPath } from "./pathfinding";
import { sightDistance, turnTowards, VisionCone, type Viewpoint } from "./vision";

export interface Point {
  x: number;
  z: number;
}

/** What guards and cameras look for. */
export interface Target extends Point {
  sneaking: boolean;
  /** False while the player blinks after being caught, so nobody grabs them again at once. */
  visible: boolean;
}

export interface Noise extends Point {
  radius: number;
}

/** The shared alarm that guards and cameras report to. */
export interface AlarmLine {
  readonly active: boolean;
  readonly lastKnown: Point;
  /** Something saw the player clearly: start the alarm, or keep it going. */
  raise(x: number, z: number): void;
  /** Tells the alarm the player was seen again while it already rings. */
  spot(x: number, z: number): void;
  /** A guard just started checking out something odd. */
  noticed(): void;
}

type GuardMode = "patrol" | "investigate" | "alert" | "return";

const speedByMode: Record<GuardMode, number> = { patrol: 1.5, investigate: 1.9, alert: 3.0, return: 1.7 };
const viewRange = 6;
const halfViewAngle = 0.62;
const turnRate = 6;
const searchSeconds = 3.5;

const coneLook = {
  calm: { color: "#ffd84a", opacity: 0.26 },
  wondering: { color: "#ff9a1f", opacity: 0.32 },
  alert: { color: "#ff3b30", opacity: 0.36 },
};

export class Guard {
  x = 0;
  z = 0;
  facing = 0;
  mode: GuardMode = "patrol";
  awareness = 0;
  active = true;

  private readonly model: CharacterModel;
  private readonly cone: VisionCone;
  private readonly marker: ReturnType<typeof createMarker>;
  private readonly plan: GuardPlan;
  private readonly map: TileMap;

  private routeIndex = 0;
  private routeStep = 1;
  private path: Point[] = [];
  private pathGoal: Point | null = null;
  private repathTimer = 0;
  private waitTimer = 0;
  private searchTimer = 0;
  private lookBase = 0;
  private lookClock = 0;
  private walkClock = 0;
  private investigateGoal: Point = { x: 0, z: 0 };

  constructor(scene: Scene, map: TileMap, plan: GuardPlan) {
    this.map = map;
    this.plan = plan;
    this.model = createGuardModel();
    this.marker = createMarker();
    this.model.root.add(this.marker.sprite);
    scene.add(this.model.root);
    this.cone = new VisionCone(scene);
    this.reset();
  }

  get isReinforcement(): boolean {
    return this.plan.reinforcement !== undefined;
  }

  /** Back to the start of the shift: on the route, calm, and reinforcements off duty. */
  reset(): void {
    const start = tileCenter(this.plan.route[0] ?? [0, 0]);
    this.x = start.x;
    this.z = start.z;
    this.mode = "patrol";
    this.awareness = 0;
    this.routeIndex = Math.min(1, this.plan.route.length - 1);
    this.routeStep = 1;
    this.waitTimer = 0;
    this.path = [];
    this.pathGoal = null;
    const next = tileCenter(this.plan.route[this.routeIndex] ?? [0, 0]);
    this.facing = Math.atan2(next.z - this.z, next.x - this.x);
    this.setActive(!this.isReinforcement);
  }

  /** Calls a reinforcement in from its spawn point. */
  callIn(): void {
    if (!this.plan.reinforcement || this.active) return;
    const spawn = tileCenter(this.plan.reinforcement.spawn);
    this.x = spawn.x;
    this.z = spawn.z;
    this.mode = "return";
    this.routeIndex = 0;
    this.setActive(true);
  }

  private setActive(active: boolean): void {
    this.active = active;
    this.model.root.visible = active;
    this.cone.setVisible(active);
  }

  viewpoint(wary: boolean): Viewpoint {
    return { x: this.x, z: this.z, facing: this.facing, range: viewRange + (wary ? 1 : 0), halfAngle: halfViewAngle };
  }

  update(dt: number, target: Target, alarm: AlarmLine, noises: readonly Noise[], wary: boolean): void {
    if (!this.active) return;

    const viewpoint = this.viewpoint(wary);
    const seenAt = target.visible ? sightDistance(this.map, viewpoint, target.x, target.z, target.sneaking) : null;

    if (alarm.active) {
      if (seenAt !== null) {
        alarm.spot(target.x, target.z);
        this.enterAlert();
      }
    } else if (seenAt !== null) {
      const closeness = 1 - seenAt / viewpoint.range;
      this.awareness += dt * (1.1 + 2.6 * closeness) * (target.sneaking ? 0.65 : 1) * (wary ? 1.3 : 1);
      if (this.awareness >= 1) alarm.raise(target.x, target.z);
      else if (this.awareness > 0.35) this.investigate(target.x, target.z, alarm);
    } else {
      this.awareness = Math.max(0, this.awareness - dt * 0.3);
    }

    if (!alarm.active && this.mode !== "alert") {
      for (const noise of noises) {
        const muffled = this.map.lineClear(this.x, this.z, noise.x, noise.z, false) ? 1 : 0.6;
        if (Math.hypot(noise.x - this.x, noise.z - this.z) <= noise.radius * muffled) {
          this.awareness = Math.max(this.awareness, 0.45);
          this.investigate(noise.x, noise.z, alarm);
        }
      }
    }

    this.act(dt, alarm);
    this.syncVisuals();
  }

  enterAlert(): void {
    if (!this.active) return;
    this.mode = "alert";
    this.awareness = 1;
    this.repathTimer = 0;
  }

  /** The alarm ran out: look around where the chase ended, then go back to the route. */
  calmDown(): void {
    this.awareness = 0.3;
    if (this.mode !== "alert") return;
    this.mode = "investigate";
    this.investigateGoal = { x: this.x, z: this.z };
    this.searchTimer = searchSeconds;
  }

  private investigate(x: number, z: number, alarm: AlarmLine): void {
    if (this.mode === "alert") return;
    if (this.mode !== "investigate") alarm.noticed();
    this.mode = "investigate";
    this.investigateGoal = { x, z };
    this.searchTimer = searchSeconds;
  }

  private act(dt: number, alarm: AlarmLine): void {
    const speed = speedByMode[this.mode] * (this.isReinforcement ? 1.1 : 1);

    switch (this.mode) {
      case "patrol": {
        if (this.waitTimer > 0) {
          this.waitTimer -= dt;
          this.lookAround(dt);
          if (this.waitTimer <= 0) this.advanceRoute();
        } else if (this.walkTo(this.routePoint(), speed, dt)) {
          this.waitTimer = this.plan.wait;
          this.beginLookAround();
        }
        break;
      }
      case "investigate": {
        if (this.walkTo(this.investigateGoal, speed, dt)) {
          if (this.searchTimer === searchSeconds) this.beginLookAround();
          this.searchTimer -= dt;
          this.lookAround(dt);
          if (this.searchTimer <= 0) this.mode = "return";
        }
        break;
      }
      case "alert": {
        if (this.walkTo(alarm.lastKnown, speed, dt, 0.25)) this.lookAround(dt);
        break;
      }
      case "return": {
        if (this.walkTo(this.routePoint(), speed, dt)) {
          this.mode = "patrol";
          this.waitTimer = this.plan.wait * 0.5;
          this.beginLookAround();
        }
        break;
      }
    }
  }

  private routePoint(): Point {
    return tileCenter(this.plan.route[this.routeIndex] ?? [0, 0]);
  }

  private advanceRoute(): void {
    const count = this.plan.route.length;
    if (count < 2) return;
    if (this.plan.loop) {
      this.routeIndex = (this.routeIndex + 1) % count;
      return;
    }
    if (this.routeIndex + this.routeStep < 0 || this.routeIndex + this.routeStep >= count) this.routeStep *= -1;
    this.routeIndex += this.routeStep;
  }

  private beginLookAround(): void {
    this.lookBase = this.facing;
    this.lookClock = 0;
  }

  private lookAround(dt: number): void {
    this.lookClock += dt;
    this.facing = turnTowards(this.facing, this.lookBase + Math.sin(this.lookClock * 1.8) * 0.95, turnRate * dt * 0.6);
  }

  /** Steps along a tile path to `goal`; true once there (or when there is no way there). */
  private walkTo(goal: Point, speed: number, dt: number, repathSeconds = Infinity): boolean {
    this.repathTimer -= dt;
    const goalMoved = !this.pathGoal || Math.hypot(goal.x - this.pathGoal.x, goal.z - this.pathGoal.z) > 0.5;
    if (goalMoved || (this.repathTimer <= 0 && repathSeconds !== Infinity)) {
      this.repathTimer = repathSeconds;
      this.pathGoal = { ...goal };
      const tiles = findPath(this.map, [Math.floor(this.x), Math.floor(this.z)], [Math.floor(goal.x), Math.floor(goal.z)]);
      this.path = (tiles ?? []).slice(1).map(tileCenter);
    }

    let budget = speed * dt;
    while (budget > 0) {
      const next = this.path[0];
      if (!next) return true;
      const dx = next.x - this.x;
      const dz = next.z - this.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 0.001) this.facing = turnTowards(this.facing, Math.atan2(dz, dx), turnRate * dt);
      if (distance <= budget) {
        this.x = next.x;
        this.z = next.z;
        this.path.shift();
        budget -= distance;
      } else {
        this.x += (dx / distance) * budget;
        this.z += (dz / distance) * budget;
        budget = 0;
      }
      this.walkClock += dt * speed * 2.2;
    }
    return this.path.length === 0;
  }

  private syncVisuals(): void {
    const { root, body } = this.model;
    root.position.set(this.x, 0, this.z);
    root.rotation.y = -this.facing;
    body.position.y = Math.abs(Math.sin(this.walkClock * Math.PI)) * 0.07;

    this.cone.update(this.map, this.viewpoint(false));
    const look =
      this.mode === "alert" ? coneLook.alert : this.mode === "investigate" || this.awareness > 0.2 ? coneLook.wondering : coneLook.calm;
    this.cone.setLook(look.color, look.opacity);

    let marker: MarkerKind = "none";
    if (this.mode === "alert") marker = "alert";
    else if (this.mode === "investigate" || this.awareness > 0.35) marker = "suspicious";
    this.marker.show(marker);
  }
}

export class SecurityCamera {
  awareness = 0;
  private facing: number;
  private clock = 0;
  private readonly x: number;
  private readonly z: number;
  private readonly plan: CameraPlan;
  private readonly map: TileMap;
  private readonly head;
  private readonly cone: VisionCone;

  constructor(scene: Scene, map: TileMap, plan: CameraPlan) {
    this.map = map;
    this.plan = plan;
    ({ x: this.x, z: this.z } = tileCenter(plan.tile));
    this.facing = plan.angle;
    const model = createCameraModel();
    model.position.set(this.x, 0, this.z);
    scene.add(model);
    this.head = model.getObjectByName("head");
    this.cone = new VisionCone(scene);
  }

  reset(): void {
    this.awareness = 0;
    this.clock = 0;
  }

  update(dt: number, target: Target, alarm: AlarmLine): void {
    this.clock += dt;
    this.facing = this.plan.angle + Math.sin(this.clock * 0.55) * this.plan.sweep;
    const viewpoint: Viewpoint = { x: this.x, z: this.z, facing: this.facing, range: 8, halfAngle: 0.42 };
    const seen = target.visible && sightDistance(this.map, viewpoint, target.x, target.z, target.sneaking) !== null;

    if (seen && alarm.active) alarm.spot(target.x, target.z);
    else if (seen) {
      this.awareness += dt * 1.3;
      if (this.awareness >= 1) alarm.raise(target.x, target.z);
    } else this.awareness = Math.max(0, this.awareness - dt * 0.4);

    if (this.head) this.head.rotation.y = -this.facing;
    this.cone.update(this.map, viewpoint);
    const look = alarm.active ? coneLook.alert : this.awareness > 0 ? coneLook.wondering : { color: "#9fd8ff", opacity: 0.18 };
    this.cone.setLook(look.color, look.opacity);
  }
}
