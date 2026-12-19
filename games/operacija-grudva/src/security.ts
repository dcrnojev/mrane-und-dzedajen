import type { Scene } from "three";
import { cameraPlans, guardPlans } from "./level";
import type { TileMap } from "./map";
import { Guard, SecurityCamera, type AlarmLine, type Noise, type Point, type Target } from "./guards";

export type SecurityStatus = "hidden" | "suspicious" | "alert";

const alarmSeconds = 12;
const alarmCallRadius = 22;
const catchDistance = 0.7;

export interface SecurityEvents {
  alarm(): void;
  noticed(): void;
}

/** Every guard and camera, and the alarm they share. */
export class Security {
  alarmsRaised = 0;
  private alarmTimer = 0;
  private wary = false;
  private readonly lastKnown: Point = { x: 0, z: 0 };
  private readonly guards: Guard[];
  private readonly cameras: SecurityCamera[];
  private readonly alarm: AlarmLine;

  constructor(scene: Scene, map: TileMap, events: SecurityEvents) {
    this.guards = guardPlans.map((plan) => new Guard(scene, map, plan));
    this.cameras = cameraPlans.map((plan) => new SecurityCamera(scene, map, plan));

    const security = this;
    this.alarm = {
      get active() {
        return security.alarmTimer > 0;
      },
      get lastKnown() {
        return security.lastKnown;
      },
      raise(x, z) {
        const starting = security.alarmTimer <= 0;
        security.alarmTimer = alarmSeconds;
        security.lastKnown.x = x;
        security.lastKnown.z = z;
        if (!starting) return;
        security.alarmsRaised++;
        events.alarm();
        for (const guard of security.guards) {
          if (Math.hypot(guard.x - x, guard.z - z) <= alarmCallRadius) guard.enterAlert();
        }
      },
      spot(x, z) {
        security.alarmTimer = alarmSeconds;
        security.lastKnown.x = x;
        security.lastKnown.z = z;
      },
      noticed: () => events.noticed(),
    };
  }

  get status(): SecurityStatus {
    if (this.alarmTimer > 0) return "alert";
    const wondering =
      this.guards.some((guard) => guard.active && (guard.mode === "investigate" || guard.awareness > 0.2)) ||
      this.cameras.some((camera) => camera.awareness > 0.2);
    return wondering ? "suspicious" : "hidden";
  }

  get alarmSecondsLeft(): number {
    return Math.max(0, this.alarmTimer);
  }

  /** Runs one frame; true when a guard catches the player. */
  update(dt: number, target: Target, noises: readonly Noise[]): boolean {
    const wasRinging = this.alarmTimer > 0;
    for (const camera of this.cameras) camera.update(dt, target, this.alarm);
    for (const guard of this.guards) guard.update(dt, target, this.alarm, noises, this.wary);

    if (this.alarmTimer > 0) {
      this.alarmTimer -= dt;
      if (wasRinging && this.alarmTimer <= 0) for (const guard of this.guards) guard.calmDown();
    }

    if (!target.visible) return false;
    return this.guards.some((guard) => guard.active && Math.hypot(guard.x - target.x, guard.z - target.z) < catchDistance);
  }

  /** The lump is gone: guards look further and the reinforcement comes out. */
  becomeWary(): void {
    this.wary = true;
    for (const guard of this.guards) guard.callIn();
  }

  /** After a capture: everyone back on their route, the alarm off. */
  reset(): void {
    this.alarmTimer = 0;
    for (const guard of this.guards) {
      guard.reset();
      if (this.wary) guard.callIn();
    }
    for (const camera of this.cameras) camera.reset();
  }
}
