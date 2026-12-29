import { Vector3 } from "three";
import { isAirborne, kartRadius, type Kart } from "./kart";
import { lateralOffset, trackHalfWidth, wallLimit as kartWallLimit, type Track } from "./track";

/** What a kart is doing this frame, worked out by comparing it with the frame before. */
export interface KartState {
  readonly kart: Kart;
  /** Ground speed, ignoring the vertical part. */
  groundSpeed: number;
  /** 0 to 1, shared by tyre marks, smoke and screech. */
  skidStrength: number;
  offRoad: boolean;
  onGround: boolean;
}

/** Contact points are scratch vectors, only valid during the call. */
export interface KartWatchListener {
  bumped?(kart: Kart, other: Kart, closingSpeed: number, contact: Vector3): void;
  finished?(kart: Kart): void;
  hitWall?(kart: Kart, speedIntoWall: number, contact: Vector3): void;
  landed?(kart: Kart, fallSpeed: number): void;
}

export interface KartWatch {
  readonly karts: readonly Kart[];
  /** In the same order as `karts`. */
  readonly states: readonly KartState[];
  subscribe(listener: KartWatchListener): void;
  /** Call once per frame, after physics, collisions and items have moved the karts. */
  update(deltaSeconds: number): void;
}

interface History {
  finished: boolean;
  velocity: Vector3;
  verticalSpeed: number;
  wallCooldownSeconds: number;
  wasAirborne: boolean;
}

const minLandingFallSpeed = 3;
const minWallHitSpeed = 3;
const wallHitCooldownSeconds = 0.3;
const wallContactTolerance = 0.05;
const minBumpSpeed = 2.5;
const bumpCooldownSeconds = 0.35;
const bumpContactTolerance = 0.1;
const maxBumpHeightGap = 1.5;
const skidSlip = 8.5;
const fullSkidSlip = 15;
const driftSkid = 0.55;

/** Spots landings, wall hits, bumps and finishes from kart state alone, so effects and sounds never touch the physics. */
export function createKartWatch(track: Track, karts: readonly Kart[]): KartWatch {
  const listeners: KartWatchListener[] = [];
  const states: KartState[] = karts.map((kart) => ({
    groundSpeed: 0,
    kart,
    skidStrength: 0,
    offRoad: false,
    onGround: true,
  }));
  const histories: History[] = karts.map((kart) => ({
    finished: kart.finishSeconds !== null,
    velocity: kart.velocity.clone(),
    verticalSpeed: kart.verticalSpeed,
    wallCooldownSeconds: 0,
    wasAirborne: isAirborne(kart),
  }));
  const bumpCooldowns = new Float32Array(karts.length * karts.length);
  const contact = new Vector3();
  const wallLimit = kartWallLimit(track, kartRadius);

  const watchKart = (index: number, deltaSeconds: number) => {
    const kart = karts[index];
    const state = states[index];
    const history = histories[index];

    if (!kart || !state || !history) return;

    const sample = track.samples[kart.trackIndex];
    const lateral = lateralOffset(track, kart.position, kart.trackIndex);
    const airborne = isAirborne(kart);

    state.groundSpeed = Math.hypot(kart.velocity.x, kart.velocity.z);
    state.offRoad = !track.cut.contains(kart.position) && Math.abs(lateral) > trackHalfWidth;
    state.onGround = !airborne;

    const slip = Math.abs(-kart.velocity.x * Math.cos(kart.heading) + kart.velocity.z * Math.sin(kart.heading));
    const skid = (slip - skidSlip) / (fullSkidSlip - skidSlip);
    state.skidStrength = airborne || state.offRoad ? 0 : Math.min(1, Math.max(kart.driftDirection ? driftSkid : 0, skid));

    if (history.wasAirborne && !airborne) {
      const fallSpeed = Math.max(0, -history.verticalSpeed);

      if (fallSpeed >= minLandingFallSpeed) for (const listener of listeners) listener.landed?.(kart, fallSpeed);
    }

    history.wallCooldownSeconds = Math.max(0, history.wallCooldownSeconds - deltaSeconds);

    if (
      !track.cut.contains(kart.position) &&
      sample &&
      kart.starSeconds === 0 &&
      history.wallCooldownSeconds === 0 &&
      Math.abs(lateral) >= wallLimit - wallContactTolerance
    ) {
      const outward = Math.sign(lateral);
      const previousSpeedIntoWall = history.velocity.dot(sample.right) * outward;
      const speedIntoWall = kart.velocity.dot(sample.right) * outward;

      if (previousSpeedIntoWall >= minWallHitSpeed && speedIntoWall < previousSpeedIntoWall * 0.5) {
        history.wallCooldownSeconds = wallHitCooldownSeconds;
        contact
          .copy(kart.position)
          .addScaledVector(sample.right, outward * kartRadius)
          .setY(kart.position.y + 0.5);

        for (const listener of listeners) listener.hitWall?.(kart, previousSpeedIntoWall, contact);
      }
    }

    const finished = kart.finishSeconds !== null;

    if (finished && !history.finished) for (const listener of listeners) listener.finished?.(kart);

    history.finished = finished;
  };

  const watchPair = (i: number, j: number, deltaSeconds: number) => {
    const a = karts[i];
    const b = karts[j];
    const aHistory = histories[i];
    const bHistory = histories[j];

    if (!a || !b || !aHistory || !bHistory) return;

    const pair = i * karts.length + j;
    const cooldown = Math.max(0, (bumpCooldowns[pair] ?? 0) - deltaSeconds);
    bumpCooldowns[pair] = cooldown;

    const dx = b.position.x - a.position.x;
    const dz = b.position.z - a.position.z;
    const distance = Math.hypot(dx, dz);

    if (
      cooldown > 0 ||
      a.starSeconds > 0 ||
      b.starSeconds > 0 ||
      distance === 0 ||
      distance > kartRadius * 2 + bumpContactTolerance ||
      Math.abs(a.position.y - b.position.y) > maxBumpHeightGap
    )
      return;

    const closingSpeed = ((aHistory.velocity.x - bHistory.velocity.x) * dx + (aHistory.velocity.z - bHistory.velocity.z) * dz) / distance;

    if (closingSpeed < minBumpSpeed) return;

    bumpCooldowns[pair] = bumpCooldownSeconds;
    contact
      .copy(a.position)
      .add(b.position)
      .multiplyScalar(0.5)
      .setY(Math.max(a.position.y, b.position.y) + 0.6);

    for (const listener of listeners) listener.bumped?.(a, b, closingSpeed, contact);
  };

  return {
    karts,
    states,

    subscribe(listener) {
      listeners.push(listener);
    },

    update(deltaSeconds) {
      for (let index = 0; index < karts.length; index++) watchKart(index, deltaSeconds);

      for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) watchPair(i, j, deltaSeconds);

      karts.forEach((kart, index) => {
        const history = histories[index];

        if (!history) return;

        history.velocity.copy(kart.velocity);
        history.verticalSpeed = kart.verticalSpeed;
        history.wasAirborne = isAirborne(kart);
      });
    },
  };
}
