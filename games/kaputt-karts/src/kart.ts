import { Vector3 } from "three";
import type { ItemKind } from "./items";
import {
  buildKartModel,
  wheelSpin,
  type HatStyle,
  type KartModel,
} from "./kartModel";
import {
  findNearestIndex,
  lateralOffset,
  passedIndex,
  trackHalfWidth,
  wallDistance,
  wrapIndex,
  type Track,
} from "./track";

export interface KartControls {
  /** -1 (brake, then reverse) to 1 (full gas). */
  throttle: number;
  /** -1 (left) to 1 (right). */
  steer: number;
  useItem: boolean;
}

export interface Kart {
  boostSeconds: number;
  color: string;
  finishSeconds: number | null;
  /** Radians; 0 faces +Z. */
  heading: number;
  isPlayer: boolean;
  item: ItemKind | null;
  lapsCompleted: number;
  model: KartModel;
  name: string;
  position: Vector3;
  spinSeconds: number;
  squash: number;
  squashVelocity: number;
  steer: number;
  /** Multiplies top speed: AI skill and catch-up. */
  topSpeedFactor: number;
  trackIndex: number;
  velocity: Vector3;
  verticalSpeed: number;
}

export interface KartSetup {
  color: string;
  hat: HatStyle;
  isPlayer: boolean;
  name: string;
}

export const kartRadius = 1.3;
export const baseTopSpeed = 36;

const acceleration = 24;
const boostAcceleration = 60;
const brakeDeceleration = 45;
const reverseTopSpeed = 10;
const rollingDrag = 6;
const grip = 7;
const spinGrip = 1.2;
const turnRate = 2.3;
const gravity = 34;
const rampLaunchSpeed = 13;
const boostPadSeconds = 1.2;
const offTrackSpeedFactor = 0.55;

export function createKart(
  setup: KartSetup,
  track: Track,
  trackIndex: number,
  lateral: number,
): Kart {
  const sample = track.samples[trackIndex]!;
  const position = sample.point.clone().addScaledVector(sample.right, lateral);

  return {
    boostSeconds: 0,
    color: setup.color,
    finishSeconds: null,
    heading: Math.atan2(sample.forward.x, sample.forward.z),
    isPlayer: setup.isPlayer,
    item: null,
    lapsCompleted: -1,
    model: buildKartModel(setup.color, setup.hat),
    name: setup.name,
    position,
    spinSeconds: 0,
    squash: 0,
    squashVelocity: 0,
    steer: 0,
    topSpeedFactor: 1,
    trackIndex,
    velocity: new Vector3(),
    verticalSpeed: 0,
  };
}

/** Laps driven, as a number that grows past each lap: 1.5 is halfway round the second lap. */
export function raceProgress(kart: Kart, track: Track): number {
  return kart.lapsCompleted + kart.trackIndex / track.sampleCount;
}

export function forwardSpeed(kart: Kart): number {
  return (
    kart.velocity.x * Math.sin(kart.heading) +
    kart.velocity.z * Math.cos(kart.heading)
  );
}

export function isAirborne(kart: Kart): boolean {
  return kart.position.y > 0.01 || kart.verticalSpeed > 0;
}

export function updateKart(
  kart: Kart,
  controls: KartControls,
  track: Track,
  deltaSeconds: number,
): void {
  const forward = new Vector3(
    Math.sin(kart.heading),
    0,
    Math.cos(kart.heading),
  );
  const right = new Vector3(-forward.z, 0, forward.x);
  let along = kart.velocity.dot(forward);
  let across = kart.velocity.dot(right);

  const onGround = !isAirborne(kart);
  const offTrack =
    Math.abs(lateralOffset(track, kart.position, kart.trackIndex)) >
    trackHalfWidth;
  const boosting = kart.boostSeconds > 0;
  const topSpeed =
    baseTopSpeed *
    kart.topSpeedFactor *
    (boosting ? 1.45 : 1) *
    (offTrack && !boosting ? offTrackSpeedFactor : 1);
  const spinning = kart.spinSeconds > 0;
  const throttle = spinning ? 0 : controls.throttle;

  kart.steer = spinning ? 0 : controls.steer;
  kart.boostSeconds = Math.max(0, kart.boostSeconds - deltaSeconds);
  kart.spinSeconds = Math.max(0, kart.spinSeconds - deltaSeconds);

  if (onGround) {
    if (boosting) along += boostAcceleration * deltaSeconds;
    else if (throttle > 0) along += acceleration * throttle * deltaSeconds;
    else if (throttle < 0)
      along -=
        (along > 0 ? brakeDeceleration : acceleration) *
        -throttle *
        deltaSeconds;
    else
      along -=
        Math.sign(along) *
        Math.min(Math.abs(along), rollingDrag * deltaSeconds);

    if (along > topSpeed)
      along -= (along - topSpeed) * Math.min(1, 3 * deltaSeconds);

    along = Math.max(along, -reverseTopSpeed);
    across *= Math.exp(-(spinning ? spinGrip : grip) * deltaSeconds);
  }

  kart.velocity
    .copy(forward)
    .multiplyScalar(along)
    .addScaledVector(right, across);

  if (spinning) kart.heading += 14 * deltaSeconds;
  else {
    const steerStrength = onGround
      ? Math.max(-1, Math.min(1, along / 10))
      : 0.35;
    kart.heading -= kart.steer * turnRate * steerStrength * deltaSeconds;
  }

  kart.position.addScaledVector(kart.velocity, deltaSeconds);

  if (!onGround) {
    kart.verticalSpeed -= gravity * deltaSeconds;
    kart.position.y += kart.verticalSpeed * deltaSeconds;

    if (kart.position.y <= 0) {
      if (kart.verticalSpeed < -6)
        kart.squashVelocity += kart.verticalSpeed * 0.18;

      kart.position.y = 0;
      kart.verticalSpeed = 0;
    }
  }

  const previousIndex = kart.trackIndex;
  kart.trackIndex = findNearestIndex(track, kart.position, previousIndex);

  keepInsideWalls(kart, track);
  countLaps(kart, track, previousIndex);
  applyTrackFeatures(kart, track, previousIndex, along);
}

/** Pushes overlapping karts apart and trades some speed, bumper-car style. */
export function resolveKartCollisions(karts: Kart[]): void {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i]!;
      const b = karts[j]!;
      const dx = b.position.x - a.position.x;
      const dz = b.position.z - a.position.z;
      const distance = Math.hypot(dx, dz);

      if (
        distance === 0 ||
        distance > kartRadius * 2 ||
        Math.abs(a.position.y - b.position.y) > 1.5
      )
        continue;

      const nx = dx / distance;
      const nz = dz / distance;
      const overlap = kartRadius * 2 - distance;
      a.position.x -= nx * overlap * 0.5;
      a.position.z -= nz * overlap * 0.5;
      b.position.x += nx * overlap * 0.5;
      b.position.z += nz * overlap * 0.5;

      const closingSpeed =
        (a.velocity.x - b.velocity.x) * nx + (a.velocity.z - b.velocity.z) * nz;

      if (closingSpeed <= 0) continue;

      const impulse = closingSpeed * 0.9;
      a.velocity.x -= nx * impulse;
      a.velocity.z -= nz * impulse;
      b.velocity.x += nx * impulse;
      b.velocity.z += nz * impulse;
      a.squashVelocity += Math.min(closingSpeed, 20) * 0.08;
      b.squashVelocity += Math.min(closingSpeed, 20) * 0.08;
    }
  }
}

/** Moves the model to the physics state and plays the cartoon wobbles. */
export function syncKartModel(
  kart: Kart,
  deltaSeconds: number,
  elapsedSeconds: number,
): void {
  const { body, pupils, propeller, root, wheels } = kart.model;
  const along = forwardSpeed(kart);

  root.position.copy(kart.position);
  root.rotation.y = kart.heading;

  kart.squashVelocity +=
    (-160 * kart.squash - 7 * kart.squashVelocity) * deltaSeconds;
  kart.squash = Math.max(
    -0.45,
    Math.min(0.45, kart.squash + kart.squashVelocity * deltaSeconds),
  );
  body.scale.set(1 - kart.squash * 0.5, 1 + kart.squash, 1 - kart.squash * 0.5);

  const targetLean =
    kart.steer * Math.min(1, Math.abs(along) / baseTopSpeed) * 0.22;
  body.rotation.z +=
    (targetLean - body.rotation.z) * Math.min(1, 8 * deltaSeconds);
  body.rotation.x = Math.max(
    -0.35,
    Math.min(0.35, -kart.verticalSpeed * 0.025),
  );

  for (const wheel of wheels)
    wheel.rotation.x += wheelSpin(along * deltaSeconds);

  const jiggle = 0.03 + Math.min(0.06, Math.abs(kart.squashVelocity) * 0.02);
  pupils.forEach(({ mesh, rest }, index) => {
    mesh.position.x =
      rest.x + Math.sin(elapsedSeconds * 11 + index * 2.1) * jiggle;
    mesh.position.y = rest.y + Math.cos(elapsedSeconds * 13 + index) * jiggle;
  });

  if (propeller)
    propeller.rotation.y += (6 + Math.abs(along) * 0.6) * deltaSeconds;
}

function keepInsideWalls(kart: Kart, track: Track): void {
  const lateral = lateralOffset(track, kart.position, kart.trackIndex);
  const limit = trackHalfWidth + wallDistance;

  if (Math.abs(lateral) <= limit) return;

  const right = track.samples[kart.trackIndex]!.right;
  const outward = Math.sign(lateral);
  kart.position.addScaledVector(right, (limit - Math.abs(lateral)) * outward);

  const speedIntoWall = kart.velocity.dot(right) * outward;

  if (speedIntoWall > 0) {
    kart.velocity.addScaledVector(right, -speedIntoWall * 1.5 * outward);
    kart.velocity.multiplyScalar(0.8);
    kart.squashVelocity += Math.min(speedIntoWall, 20) * 0.1;
  }
}

function countLaps(kart: Kart, track: Track, previousIndex: number): void {
  const nearEnd = track.sampleCount * 0.9;
  const nearStart = track.sampleCount * 0.1;

  if (previousIndex > nearEnd && kart.trackIndex < nearStart)
    kart.lapsCompleted++;
  else if (previousIndex < nearStart && kart.trackIndex > nearEnd)
    kart.lapsCompleted--;
}

function applyTrackFeatures(
  kart: Kart,
  track: Track,
  previousIndex: number,
  along: number,
): void {
  if (previousIndex === kart.trackIndex) return;

  const lateral = lateralOffset(track, kart.position, kart.trackIndex);

  for (const pad of track.boostPads) {
    if (
      !isAirborne(kart) &&
      Math.abs(lateral - pad.lateral) < 2.6 &&
      passedIndex(track, previousIndex, kart.trackIndex, pad.index)
    ) {
      kart.boostSeconds = Math.max(kart.boostSeconds, boostPadSeconds);
    }
  }

  for (const rampIndex of track.rampIndexes) {
    if (
      !isAirborne(kart) &&
      Math.abs(lateral) < trackHalfWidth - 1 &&
      passedIndex(track, previousIndex, kart.trackIndex, rampIndex)
    ) {
      kart.verticalSpeed = rampLaunchSpeed + Math.max(0, along) * 0.12;
    }
  }
}

export interface GridSlot {
  index: number;
  lateral: number;
}

export function startingSlot(track: Track, slot: number): GridSlot {
  const row = Math.floor(slot / 2);
  const index = wrapIndex(
    track,
    -Math.round((5 + row * 6) * track.samplesPerUnit),
  );
  return { index, lateral: slot % 2 === 0 ? -3.5 : 3.5 };
}
