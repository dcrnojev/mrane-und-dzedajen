import { Vector3 } from "three";
import type { ItemKind } from "./items";
import { wheelSpin, type HatStyle, type KartModel } from "./kartModel";
import { findNearestIndex, lateralOffset, passedIndex, roadHeightAt, trackHalfWidth, wallDistance, wrapIndex, type Track } from "./track";

export interface KartControls {
  /** -1 (brake, then reverse) to 1 (full gas). */
  throttle: number;
  /** -1 (left) to 1 (right). */
  steer: number;
  useItem: boolean;
  /** Held: drifts while steering on the ground, and fires a mini-turbo when let go. */
  drift: boolean;
  /** Pressed this frame: starts an air trick while airborne. */
  trick: boolean;
}

export interface AirTrick {
  /** 1 or -1, the way a spin turns, matching `steer`. */
  direction: number;
  elapsedSeconds: number;
  style: "flip" | "spin";
}

export interface Kart {
  boostSeconds: number;
  color: string;
  /** -1 drifting left, 1 drifting right, 0 not drifting. */
  driftDirection: number;
  /** How long the current drift has charged; sets the mini-turbo tier (see `driftTier`). */
  driftSeconds: number;
  finishSeconds: number | null;
  /** Height of the ground under the kart: the road, plus a ramp's top face where one stands. */
  groundHeight: number;
  /** Nose-up angle of the road under the kart, from hills and ramps. */
  groundPitch: number;
  /**
   * How fast the road (not counting ramps, which launch karts their own way) carried the kart up or down on the last
   * frame it touched it; a crest throws it off at this speed.
   */
  groundRiseSpeed: number;
  /** How far the ground under the kart is raised by a ramp's top face, or 0 off ramps. */
  rampHeight: number;
  /** Radians; 0 faces +Z. */
  heading: number;
  /** 0 to 1: how hard the last landing, wall hit or bump jolted the kart; fades out over time. */
  impactStrength: number;
  starSeconds: number;
  isPlayer: boolean;
  item: ItemKind | null;
  lapsCompleted: number;
  model: KartModel;
  name: string;
  position: Vector3;
  /** Seconds left of a rival's slowdown item; cuts top speed while above 0. */
  slowSeconds: number;
  /** 0 to 1: how full the slipstream charge is from tailing another kart; at 1 the kart slingshots forward. */
  slipstreamCharge: number;
  /** The kart being tailed close enough to charge the slipstream this frame, or null. */
  slipstreamLeader: Kart | null;
  spinSeconds: number;
  squash: number;
  squashVelocity: number;
  /** Smoothed steering, -1 to 1, following `KartControls.steer`. */
  steer: number;
  /** Multiplies top speed: AI skill and catch-up. */
  topSpeedFactor: number;
  trackIndex: number;
  /** The air trick being played, until the kart lands. */
  trick: AirTrick | null;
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
const lowSpeedTurnFactor = 1.15;
const topSpeedTurnFactor = 0.75;
/** Speed at which steering reaches full strength, so a kart that is barely rolling turns gently. */
const fullSteerSpeed = 6;
const airTurnFactor = 0.35;
/** Per second: steering eases in, but snaps back to centre and across to the other side quickly. */
const steerInRate = 6;
const steerReturnRate = 14;
const gravity = 34;
const boostPadSeconds = 1.2;
const offTrackSpeedFactor = 0.55;
const slowedSpeedFactor = 0.68;

/** Seconds of tailing another kart that fill the slipstream charge. */
export const slipstreamChargeSeconds = 1.1;
const slipstreamMinGap = 2.4;
const slipstreamMaxGap = 17;
/** Sideways room in the slipstream right behind the leader; it widens a little with distance. */
const slipstreamHalfWidth = 2.2;
const slipstreamMinSpeed = 20;
const slipstreamDrainRate = 0.7;
/** Top speed bonus while tucked in behind, before the slingshot fires. */
const slipstreamSpeedFactor = 1.06;
const slingshotBoostSeconds = 1.5;

const driftMinSpeed = 14;
const driftHopSpeed = 4.5;
const driftGrip = 4.5;
const driftTurnRate = 2.3;
/** Share of the drift turn kept with the stick centred; steering into the drift adds the rest, steering out takes it away. */
const driftNeutralTurn = 0.55;
const driftBodyYaw = 0.35;
/** Drift time that charges each mini-turbo tier, and the boost it pays out. */
export const miniTurboTiers = [
  { chargeSeconds: 0.45, boostSeconds: 0.35 },
  { chargeSeconds: 0.9, boostSeconds: 0.65 },
  { chargeSeconds: 1.5, boostSeconds: 1 },
];

// The ramp's top face, matching the wedge mesh in `createTrackMeshes` (track.ts): a box 5 long and 0.3 thick, centred
// 1.5 behind the ramp's sample at height 0.55 and pitched up 0.22 rad toward the direction of travel.
const rampPitch = 0.22;
const rampHalfLength = 2.5;
const rampHalfThickness = 0.15;
const rampCentreBehind = 1.5;
const rampCentreHeight = 0.55;
const rampHalfWidth = trackHalfWidth - 1;
const rampLipHeight = rampCentreHeight + rampHalfThickness * Math.cos(rampPitch) + rampHalfLength * Math.sin(rampPitch);
/** Vertical launch speed per unit of forward speed off a ramp's lip: steeper than the wedge, for arcade air. */
const rampKick = 0.42;

const trickSeconds = 0.4;
const trickBoostSeconds = 0.7;
const trickMinHeight = 0.6;
const trickMinRiseSpeed = 6;
const botchedTrickSpeedFactor = 0.75;
const flipPivotHeight = 0.9;

const landingJoltSpeed = 8;
const impactFadeRate = 5;

export function createKart(setup: KartSetup, track: Track, trackIndex: number, lateral: number, model: KartModel): Kart {
  const sample = track.samples[trackIndex]!;
  const position = sample.point.clone().addScaledVector(sample.right, lateral);
  // Yaw first, then pitch, so ramp tilts and flips turn around the kart's own sideways axis.
  model.root.rotation.order = "YXZ";

  return {
    boostSeconds: 0,
    color: setup.color,
    driftDirection: 0,
    driftSeconds: 0,
    finishSeconds: null,
    groundHeight: position.y,
    groundPitch: 0,
    groundRiseSpeed: 0,
    rampHeight: 0,
    heading: Math.atan2(sample.forward.x, sample.forward.z),
    impactStrength: 0,
    starSeconds: 0,
    isPlayer: setup.isPlayer,
    slowSeconds: 0,
    slipstreamCharge: 0,
    slipstreamLeader: null,
    item: null,
    lapsCompleted: -1,
    model,
    name: setup.name,
    position,
    spinSeconds: 0,
    squash: 0,
    squashVelocity: 0,
    steer: 0,
    topSpeedFactor: 1,
    trackIndex,
    trick: null,
    velocity: new Vector3(),
    verticalSpeed: 0,
  };
}

/** Laps driven, as a number that grows past each lap: 1.5 is halfway round the second lap. */
export function raceProgress(kart: Kart, track: Track): number {
  return kart.lapsCompleted + kart.trackIndex / track.sampleCount;
}

/** Karts in race order: finishers by time, then everyone else by how far round the race they are. */
export function standingsOf(karts: readonly Kart[], track: Track): Kart[] {
  return [...karts].sort((a, b) => {
    if (a.finishSeconds !== null && b.finishSeconds !== null) return a.finishSeconds - b.finishSeconds;

    if (a.finishSeconds !== null) return -1;

    if (b.finishSeconds !== null) return 1;

    return raceProgress(b, track) - raceProgress(a, track);
  });
}

export function forwardSpeed(kart: Kart): number {
  return kart.velocity.x * Math.sin(kart.heading) + kart.velocity.z * Math.cos(kart.heading);
}

export function isAirborne(kart: Kart): boolean {
  return kart.position.y > kart.groundHeight + 0.01 || kart.verticalSpeed > 0;
}

/** 0 while not drifting or not charged yet, then 1 to 3 as the mini-turbo charges. */
export function driftTier(kart: Kart): number {
  return chargedTiers(kart).length;
}

export function updateKart(kart: Kart, controls: KartControls, track: Track, deltaSeconds: number): void {
  const forward = new Vector3(Math.sin(kart.heading), 0, Math.cos(kart.heading));
  const right = new Vector3(-forward.z, 0, forward.x);
  let along = kart.velocity.dot(forward);
  let across = kart.velocity.dot(right);

  const onGround = !isAirborne(kart);
  kart.starSeconds = Math.max(0, kart.starSeconds - deltaSeconds);
  const offTrack = Math.abs(lateralOffset(track, kart.position, kart.trackIndex)) > trackHalfWidth;
  const boosting = kart.boostSeconds > 0;
  const topSpeed =
    baseTopSpeed *
    kart.topSpeedFactor *
    (boosting ? 1.45 : 1) *
    (offTrack && !boosting ? offTrackSpeedFactor : 1) *
    (kart.slowSeconds > 0 ? slowedSpeedFactor : 1) *
    (kart.slipstreamLeader ? slipstreamSpeedFactor : 1);
  const spinning = kart.spinSeconds > 0;
  const throttle = spinning ? 0 : controls.throttle;

  kart.steer = followSteerInput(kart.steer, spinning ? 0 : controls.steer, deltaSeconds);
  kart.boostSeconds = Math.max(0, kart.boostSeconds - deltaSeconds);
  kart.spinSeconds = Math.max(0, kart.spinSeconds - deltaSeconds);
  kart.slowSeconds = Math.max(0, kart.slowSeconds - deltaSeconds);
  kart.impactStrength *= Math.exp(-impactFadeRate * deltaSeconds);

  if (kart.trick) kart.trick.elapsedSeconds += deltaSeconds;
  else if (controls.trick && !onGround) startTrick(kart, controls.steer);

  updateDrift(kart, controls, along, onGround, offTrack, deltaSeconds);

  if (onGround) {
    if (boosting) along += boostAcceleration * deltaSeconds;
    else if (throttle > 0) along += acceleration * throttle * deltaSeconds;
    else if (throttle < 0) along -= (along > 0 ? brakeDeceleration : acceleration) * -throttle * deltaSeconds;
    else along -= Math.sign(along) * Math.min(Math.abs(along), rollingDrag * deltaSeconds);

    if (along > topSpeed) along -= (along - topSpeed) * Math.min(1, 3 * deltaSeconds);

    along = Math.max(along, -reverseTopSpeed);

    if (kart.driftDirection !== 0) {
      // A drift slides wide without scrubbing speed: grip turns the sideways speed back into forward speed.
      const speed = Math.min(Math.hypot(along, across), Math.max(along, topSpeed));
      across *= Math.exp(-driftGrip * deltaSeconds);
      along = Math.sqrt(Math.max(0, speed ** 2 - across ** 2));
    } else across *= Math.exp(-(spinning ? spinGrip : grip) * deltaSeconds);
  }

  kart.velocity.copy(forward).multiplyScalar(along).addScaledVector(right, across);

  if (spinning) kart.heading += 14 * deltaSeconds;
  else kart.heading -= turnSpeed(kart, along, onGround) * deltaSeconds;

  kart.position.addScaledVector(kart.velocity, deltaSeconds);

  const previousIndex = kart.trackIndex;
  kart.trackIndex = findNearestIndex(track, kart.position, previousIndex);
  followGround(kart, track, along, onGround, deltaSeconds);

  keepInsideWalls(kart, track);
  countLaps(kart, track, previousIndex);
  applyBoostPads(kart, track, previousIndex);
}

/** Pushes overlapping karts apart and trades some speed, bumper-car style. */
export function resolveKartCollisions(karts: Kart[]): void {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i]!;
      const b = karts[j]!;
      if (a.starSeconds > 0 || b.starSeconds > 0) continue;

      const dx = b.position.x - a.position.x;
      const dz = b.position.z - a.position.z;
      const distance = Math.hypot(dx, dz);

      if (distance === 0 || distance > kartRadius * 2 || Math.abs(a.position.y - b.position.y) > 1.5) continue;

      const nx = dx / distance;
      const nz = dz / distance;
      const overlap = kartRadius * 2 - distance;
      a.position.x -= nx * overlap * 0.5;
      a.position.z -= nz * overlap * 0.5;
      b.position.x += nx * overlap * 0.5;
      b.position.z += nz * overlap * 0.5;

      const closingSpeed = (a.velocity.x - b.velocity.x) * nx + (a.velocity.z - b.velocity.z) * nz;

      if (closingSpeed <= 0) continue;

      const impulse = closingSpeed * 0.9;
      a.velocity.x -= nx * impulse;
      a.velocity.z -= nz * impulse;
      b.velocity.x += nx * impulse;
      b.velocity.z += nz * impulse;
      a.squashVelocity += Math.min(closingSpeed, 20) * 0.08;
      b.squashVelocity += Math.min(closingSpeed, 20) * 0.08;
      jolt(a, closingSpeed / 25);
      jolt(b, closingSpeed / 25);
    }
  }
}

/** Moves the model to the physics state and plays the cartoon wobbles. */
export function syncKartModel(kart: Kart, deltaSeconds: number, elapsedSeconds: number): void {
  const { driver, frame, pupils, propeller, root, wheels } = kart.model;
  kart.model.contactShadow.visible = !isAirborne(kart);
  const along = forwardSpeed(kart);

  const trickAngle = kart.trick ? Math.PI * 2 * (1 - (1 - Math.min(1, kart.trick.elapsedSeconds / trickSeconds)) ** 3) : 0;
  const flipAngle = kart.trick?.style === "flip" ? trickAngle : 0;
  const spinAngle = kart.trick?.style === "spin" ? -kart.trick.direction * trickAngle : 0;

  // A flip turns around the kart's middle rather than its wheels, so the root shifts to keep that point in place.
  root.position.copy(kart.position);
  root.position.y += flipPivotHeight * (1 - Math.cos(flipAngle));
  root.position.x -= Math.sin(kart.heading) * flipPivotHeight * Math.sin(flipAngle);
  root.position.z -= Math.cos(kart.heading) * flipPivotHeight * Math.sin(flipAngle);
  root.rotation.set(-kart.groundPitch + flipAngle, kart.heading + spinAngle, 0);

  kart.squashVelocity += (-160 * kart.squash - 7 * kart.squashVelocity) * deltaSeconds;
  kart.squash = Math.max(-0.45, Math.min(0.45, kart.squash + kart.squashVelocity * deltaSeconds));
  driver.scale.set(1 - kart.squash * 0.5, 1 + kart.squash, 1 - kart.squash * 0.5);

  const targetLean = kart.steer * Math.min(1, Math.abs(along) / baseTopSpeed) * 0.22;
  driver.rotation.z += (targetLean - driver.rotation.z) * Math.min(1, 8 * deltaSeconds);
  driver.rotation.x = Math.max(-0.35, Math.min(0.35, -kart.verticalSpeed * 0.025));
  frame.rotation.y += (-kart.driftDirection * driftBodyYaw - frame.rotation.y) * Math.min(1, 10 * deltaSeconds);

  for (const wheel of wheels) {
    if (wheel.position.z > 0) wheel.rotation.y = -kart.steer * 0.27 - frame.rotation.y;
    wheel.rotation.x += wheelSpin(along * deltaSeconds);
  }

  const jiggle = 0.009 + Math.min(0.033, Math.abs(kart.squashVelocity) * 0.01);
  pupils.forEach(({ mesh, rest }, index) => {
    mesh.position.x = rest.x + Math.sin(elapsedSeconds * 11 + index * 2.1) * jiggle;
    mesh.position.y = rest.y + Math.cos(elapsedSeconds * 13 + index) * jiggle;
  });

  if (propeller) propeller.rotation.y += (6 + Math.abs(along) * 0.6) * deltaSeconds;
}

function followSteerInput(current: number, target: number, deltaSeconds: number): number {
  const turningIn = current * target >= 0 && Math.abs(target) > Math.abs(current);
  const step = (turningIn ? steerInRate : steerReturnRate) * deltaSeconds;
  return current + Math.max(-step, Math.min(step, target - current));
}

/** Radians per second the kart turns; positive turns right. */
function turnSpeed(kart: Kart, along: number, onGround: boolean): number {
  const airFactor = onGround ? 1 : airTurnFactor;

  if (kart.driftDirection !== 0) {
    const steerIntoDrift = kart.steer * kart.driftDirection;
    return kart.driftDirection * driftTurnRate * (driftNeutralTurn + (1 - driftNeutralTurn) * steerIntoDrift) * airFactor;
  }

  if (!onGround) return kart.steer * turnRate * airFactor;

  const speedRatio = Math.min(1, Math.abs(along) / baseTopSpeed);
  const speedFactor = lowSpeedTurnFactor + (topSpeedTurnFactor - lowSpeedTurnFactor) * speedRatio;
  const rollingFactor = Math.max(-1, Math.min(1, along / fullSteerSpeed));
  return kart.steer * turnRate * speedFactor * rollingFactor;
}

function updateDrift(kart: Kart, controls: KartControls, along: number, onGround: boolean, offTrack: boolean, deltaSeconds: number): void {
  const spinning = kart.spinSeconds > 0;

  if (kart.driftDirection === 0) {
    if (controls.drift && onGround && !spinning && along >= driftMinSpeed && Math.abs(controls.steer) > 0.3) {
      kart.driftDirection = Math.sign(controls.steer);
      kart.driftSeconds = 0;
      kart.verticalSpeed = driftHopSpeed;
      kart.squashVelocity += 1.5;
    }

    return;
  }

  if (spinning || along < driftMinSpeed * 0.6) endDrift(kart, false);
  else if (!controls.drift) endDrift(kart, true);
  else if (onGround && !offTrack) kart.driftSeconds += deltaSeconds;
}

function endDrift(kart: Kart, firesMiniTurbo: boolean): void {
  const tier = chargedTiers(kart).at(-1);

  if (firesMiniTurbo && tier) kart.boostSeconds = Math.max(kart.boostSeconds, tier.boostSeconds);

  kart.driftDirection = 0;
  kart.driftSeconds = 0;
}

function chargedTiers(kart: Kart): typeof miniTurboTiers {
  if (kart.driftDirection === 0) return [];

  return miniTurboTiers.filter((tier) => kart.driftSeconds >= tier.chargeSeconds);
}

function startTrick(kart: Kart, steer: number): void {
  const heightAboveGround = kart.position.y - kart.groundHeight;

  if (heightAboveGround < trickMinHeight && kart.verticalSpeed < trickMinRiseSpeed) return;

  kart.trick = {
    direction: Math.sign(steer) || 1,
    elapsedSeconds: 0,
    style: Math.abs(steer) > 0.3 ? "spin" : "flip",
  };
}

/**
 * Keeps a grounded kart on the road surface, launches it off a ramp's lip or over a crest that falls away faster than
 * it would fall, and flies and lands it when airborne.
 */
function followGround(kart: Kart, track: Track, along: number, wasOnGround: boolean, deltaSeconds: number): void {
  const previousRamp = kart.rampHeight;
  const previousRoad = kart.groundHeight - previousRamp;
  const ramp = rampHeightAt(track, kart.position.x, kart.position.z);
  const road = roadHeightAt(track, kart.trackIndex, kart.position.x, kart.position.z);
  kart.rampHeight = ramp;
  kart.groundHeight = road + ramp;
  kart.groundPitch = 0;

  if (wasOnGround && kart.verticalSpeed <= 0) {
    const offRampLip = previousRamp > 0.05 && ramp < previousRamp - 0.01;
    // Where the kart would be if it left the road now; while the road stays above that, the kart rides it.
    const freeFallHeight = previousRoad + kart.groundRiseSpeed * deltaSeconds - 0.5 * gravity * deltaSeconds ** 2;

    if (!offRampLip && road >= freeFallHeight - 0.001) {
      kart.groundRiseSpeed = deltaSeconds > 0 ? (road - previousRoad) / deltaSeconds : 0;
      kart.position.y = kart.groundHeight;
      kart.groundPitch = groundPitchAt(track, kart);
      return;
    }

    // Scaled by the height it rolled off, so the lip launches fully and slipping off a low edge barely hops.
    kart.verticalSpeed = offRampLip ? Math.max(0, along) * rampKick * (previousRamp / rampLipHeight) : kart.groundRiseSpeed;
  }

  kart.groundRiseSpeed = 0;
  kart.verticalSpeed -= gravity * deltaSeconds;
  kart.position.y += kart.verticalSpeed * deltaSeconds;

  if (kart.position.y <= kart.groundHeight) land(kart);
}

function land(kart: Kart): void {
  const landingSpeed = -kart.verticalSpeed;

  if (landingSpeed > 6) kart.squashVelocity -= landingSpeed * 0.18;

  if (landingSpeed > landingJoltSpeed) jolt(kart, landingSpeed / 30);

  kart.position.y = kart.groundHeight;
  kart.verticalSpeed = 0;
  kart.groundRiseSpeed = 0;

  const trick = kart.trick;
  kart.trick = null;

  if (!trick) return;

  if (trick.elapsedSeconds >= trickSeconds) {
    kart.boostSeconds = Math.max(kart.boostSeconds, trickBoostSeconds);
    kart.squashVelocity += 2;
  } else {
    kart.velocity.multiplyScalar(botchedTrickSpeedFactor);
    kart.squashVelocity -= 3;
    jolt(kart, 0.5);
  }
}

/** How far a ramp's top face rises above the road at a point, or 0 off every ramp. */
function rampHeightAt(track: Track, x: number, z: number): number {
  let height = 0;

  for (const rampIndex of track.rampIndexes) {
    const sample = track.samples[rampIndex];

    if (!sample) continue;

    const dx = x - sample.point.x;
    const dz = z - sample.point.z;
    const lateral = dx * sample.right.x + dz * sample.right.z;

    if (Math.abs(lateral) > rampHalfWidth) continue;

    const alongRamp = dx * sample.forward.x + dz * sample.forward.z;
    const alongFace = (alongRamp + rampCentreBehind + rampHalfThickness * Math.sin(rampPitch)) / Math.cos(rampPitch);

    if (Math.abs(alongFace) > rampHalfLength) continue;

    height = Math.max(height, rampCentreHeight + rampHalfThickness * Math.cos(rampPitch) + alongFace * Math.sin(rampPitch));
  }

  return height;
}

function groundPitchAt(track: Track, kart: Kart): number {
  const probeDistance = 1;
  const dx = Math.sin(kart.heading) * probeDistance;
  const dz = Math.cos(kart.heading) * probeDistance;
  const heightAt = (x: number, z: number) => roadHeightAt(track, kart.trackIndex, x, z) + rampHeightAt(track, x, z);
  const ahead = heightAt(kart.position.x + dx, kart.position.z + dz);
  const behind = heightAt(kart.position.x - dx, kart.position.z - dz);
  return Math.atan2(ahead - behind, probeDistance * 2);
}

function jolt(kart: Kart, strength: number): void {
  kart.impactStrength = Math.max(kart.impactStrength, Math.min(1, strength));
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
    if (kart.starSeconds > 0) {
      // Slide along the boundary without the usual bounce, drag or camera jolt.
      kart.velocity.addScaledVector(right, -speedIntoWall * outward);
      return;
    }

    kart.velocity.addScaledVector(right, -speedIntoWall * 1.5 * outward);
    kart.velocity.multiplyScalar(0.8);
    kart.squashVelocity += Math.min(speedIntoWall, 20) * 0.1;
    jolt(kart, speedIntoWall / 25);
  }
}

function countLaps(kart: Kart, track: Track, previousIndex: number): void {
  const nearEnd = track.sampleCount * 0.9;
  const nearStart = track.sampleCount * 0.1;

  if (previousIndex > nearEnd && kart.trackIndex < nearStart) kart.lapsCompleted++;
  else if (previousIndex < nearStart && kart.trackIndex > nearEnd) kart.lapsCompleted--;
}

function applyBoostPads(kart: Kart, track: Track, previousIndex: number): void {
  if (previousIndex === kart.trackIndex || isAirborne(kart)) return;

  const lateral = lateralOffset(track, kart.position, kart.trackIndex);

  for (const pad of track.boostPads) {
    if (Math.abs(lateral - pad.lateral) < 2.6 && passedIndex(track, previousIndex, kart.trackIndex, pad.index)) {
      kart.boostSeconds = Math.max(kart.boostSeconds, boostPadSeconds);
    }
  }
}

/**
 * Charges the slipstream of every kart tucked in close behind another, and slingshots it forward with a boost once the
 * charge is full. Call once per frame after the karts moved; returns the karts that slingshotted this frame.
 */
export function updateSlipstreams(karts: readonly Kart[], deltaSeconds: number): Kart[] {
  const slung: Kart[] = [];

  for (const kart of karts) {
    kart.slipstreamLeader = findSlipstreamLeader(kart, karts);

    if (!kart.slipstreamLeader) {
      kart.slipstreamCharge = Math.max(0, kart.slipstreamCharge - slipstreamDrainRate * deltaSeconds);
      continue;
    }

    kart.slipstreamCharge += deltaSeconds / slipstreamChargeSeconds;

    if (kart.slipstreamCharge < 1) continue;

    kart.slipstreamCharge = 0;
    kart.boostSeconds = Math.max(kart.boostSeconds, slingshotBoostSeconds);
    kart.squashVelocity += 2.5;
    slung.push(kart);
  }

  return slung;
}

function findSlipstreamLeader(kart: Kart, karts: readonly Kart[]): Kart | null {
  if (isAirborne(kart) || kart.spinSeconds > 0 || kart.finishSeconds !== null || forwardSpeed(kart) < slipstreamMinSpeed) return null;

  const forwardX = Math.sin(kart.heading);
  const forwardZ = Math.cos(kart.heading);
  let leader: Kart | null = null;
  let nearestGap = Infinity;

  for (const other of karts) {
    if (other === kart || Math.abs(other.position.y - kart.position.y) > 2) continue;

    const dx = other.position.x - kart.position.x;
    const dz = other.position.z - kart.position.z;
    const gap = dx * forwardX + dz * forwardZ;
    const sideways = Math.abs(dx * forwardZ - dz * forwardX);
    const sameWay = Math.sin(other.heading) * forwardX + Math.cos(other.heading) * forwardZ > 0.7;

    if (gap < slipstreamMinGap || gap > slipstreamMaxGap || sideways > slipstreamHalfWidth + gap * 0.06 || !sameWay) continue;

    if (forwardSpeed(other) < slipstreamMinSpeed * 0.75 || gap >= nearestGap) continue;

    leader = other;
    nearestGap = gap;
  }

  return leader;
}

export interface GridSlot {
  index: number;
  lateral: number;
}

export function startingSlot(track: Track, slot: number): GridSlot {
  const row = Math.floor(slot / 2);
  const index = wrapIndex(track, -Math.round((5 + row * 6) * track.samplesPerUnit));
  return { index, lateral: slot % 2 === 0 ? -3.5 : 3.5 };
}
