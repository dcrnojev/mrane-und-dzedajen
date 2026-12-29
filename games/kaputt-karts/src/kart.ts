import { Vector3 } from "three";
import type { ItemKind } from "./items";
import { wheelSpin, type HatStyle, type KartModel } from "./kartModel";
import { findNearestIndex, lateralOffset, passedIndex, trackHalfWidth, wallLimit, wrapIndex, type Track } from "./track";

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
  shield: boolean;
  magnetSeconds: number;
  empSeconds: number;
  oilSeconds: number;
  boostSeconds: number;
  color: string;
  /** -1 drifting left, 1 drifting right, 0 not drifting. */
  driftDirection: number;
  /** How long the current drift has charged; sets the mini-turbo tier (see `driftTier`). */
  driftSeconds: number;
  finishSeconds: number | null;
  /** Height of the road under the kart: 0, or a ramp's top face. */
  groundHeight: number;
  /** Nose-up angle of the road under the kart while it drives on a ramp. */
  groundPitch: number;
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

const acceleration = 24;
const limiterRate = 3.15;
export const cruiseSpeed = 36;
/** Full throttle balances the limiter's drag at this speed. */
export const baseTopSpeed = cruiseSpeed + acceleration / limiterRate;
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
const surfaceSpeed = { meadow: 0.62, coast: 0.49, snow: 0.54 };

const driftMinSpeed = 14;
const driftHopSpeed = 4.5;
const driftGrip = 4.5;
const driftTurnRate = 2.3;
/** Share of the drift turn kept with the stick centred; steering into the drift adds the rest, steering out takes it away. */
const driftNeutralTurn = 0.55;
const driftBodyYaw = 0.35;
const miniTurboTiers = [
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
const trickBoostSeconds = 1.15;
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
    shield: false,
    magnetSeconds: 0,
    empSeconds: 0,
    oilSeconds: 0,
    boostSeconds: 0,
    color: setup.color,
    driftDirection: 0,
    driftSeconds: 0,
    finishSeconds: null,
    groundHeight: 0,
    groundPitch: 0,
    heading: Math.atan2(sample.forward.x, sample.forward.z),
    impactStrength: 0,
    starSeconds: 0,
    isPlayer: setup.isPlayer,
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

export function updateKart(kart: Kart, controls: KartControls, track: Track, deltaSeconds: number, speedFactor = 1): void {
  const forward = new Vector3(Math.sin(kart.heading), 0, Math.cos(kart.heading));
  const right = new Vector3(-forward.z, 0, forward.x);
  let along = kart.velocity.dot(forward);
  let across = kart.velocity.dot(right);

  const onGround = !isAirborne(kart);
  kart.starSeconds = Math.max(0, kart.starSeconds - deltaSeconds);
  const offTrack = !track.cut.contains(kart.position) && Math.abs(lateralOffset(track, kart.position, kart.trackIndex)) > trackHalfWidth;
  const boosting = kart.boostSeconds > 0;
  const limiterStart =
    cruiseSpeed *
    speedFactor *
    (kart.empSeconds > 0 ? 0.5 : 1) *
    kart.topSpeedFactor *
    (boosting ? 1.45 : 1) *
    (offTrack && !boosting ? surfaceSpeed[track.theme.props] : 1);
  const spinStep = Math.min(kart.spinSeconds, deltaSeconds);
  const spinning = spinStep > 0;
  const throttle = spinning ? 0 : controls.throttle;

  kart.steer = followSteerInput(kart.steer, spinning ? 0 : controls.steer, deltaSeconds);
  kart.boostSeconds = Math.max(0, kart.boostSeconds - deltaSeconds);
  kart.spinSeconds = Math.max(0, kart.spinSeconds - deltaSeconds);
  kart.impactStrength *= Math.exp(-impactFadeRate * deltaSeconds);

  if (kart.trick) kart.trick.elapsedSeconds += deltaSeconds;
  else if (controls.trick && !onGround) startTrick(kart, controls.steer);

  updateDrift(kart, controls, along, onGround, offTrack, deltaSeconds);

  if (onGround) {
    // Measure drag before accelerating so longer frames don't lower the top speed.
    const drag = Math.max(0, along - limiterStart) * limiterRate;
    if (boosting) along += boostAcceleration * deltaSeconds;
    else if (throttle > 0) along += acceleration * throttle * deltaSeconds;
    else if (throttle < 0) along -= (along > 0 ? brakeDeceleration : acceleration) * -throttle * deltaSeconds;
    else along -= Math.sign(along) * Math.min(Math.abs(along), rollingDrag * deltaSeconds);

    along = Math.max(along - drag * deltaSeconds, -reverseTopSpeed);

    const icy =
      track.theme.props === "snow" &&
      ((kart.trackIndex >= 238 && kart.trackIndex <= 274) || (kart.trackIndex >= 463 && kart.trackIndex <= 499));
    const traction = (kart.oilSeconds > 0 ? 0.17 : 1) * (icy ? 0.43 : offTrack ? 0.76 : 1);
    if (kart.driftDirection !== 0) {
      // A drift slides wide without scrubbing speed: grip turns the sideways speed back into forward speed.
      const speed = Math.min(Math.hypot(along, across), Math.max(along, limiterStart));
      across *= Math.exp(-driftGrip * traction * deltaSeconds);
      along = Math.sqrt(Math.max(0, speed ** 2 - across ** 2));
    } else across *= Math.exp(-(spinning ? spinGrip : grip * traction) * deltaSeconds);
  }

  kart.velocity.copy(forward).multiplyScalar(along).addScaledVector(right, across);

  if (spinning) kart.heading += 14 * spinStep;
  else kart.heading -= turnSpeed(kart, along, onGround) * deltaSeconds;

  const before = track.cut.distance(kart.position);
  kart.position.addScaledVector(kart.velocity, deltaSeconds);
  if (
    track.theme.props === "snow" &&
    before < 17 &&
    track.cut.distance(kart.position) >= 17 &&
    track.cut.contains(kart.position) &&
    kart.position.y < 0.92
  ) {
    const sample = track.samples[kart.trackIndex]!;
    kart.position.copy(sample.point);
    kart.heading = Math.atan2(sample.forward.x, sample.forward.z);
    kart.velocity.copy(sample.forward).multiplyScalar(15);
    kart.impactStrength = 1;
  }
  followGround(kart, track, along, onGround, deltaSeconds);

  const previousIndex = kart.trackIndex;
  kart.trackIndex = findNearestIndex(track, kart.position, previousIndex);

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
      a.squashVelocity += Math.min(closingSpeed, 20) * 0.14;
      b.squashVelocity += Math.min(closingSpeed, 20) * 0.14;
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

  const jiggle = 0.012 + Math.min(0.052, Math.abs(kart.squashVelocity) * 0.01);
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

  const speedRatio = Math.min(1, Math.abs(along) / cruiseSpeed);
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

/** Keeps a grounded kart on the road surface, launches it off a ramp's lip, and flies and lands it when airborne. */
function followGround(kart: Kart, track: Track, along: number, wasOnGround: boolean, deltaSeconds: number): void {
  const previousGroundHeight = kart.groundHeight;
  kart.groundHeight = groundHeightAt(track, kart.position.x, kart.position.z);
  kart.groundPitch = 0;

  if (wasOnGround && kart.verticalSpeed <= 0) {
    if (kart.groundHeight >= previousGroundHeight - 0.01) {
      kart.position.y = kart.groundHeight;
      kart.groundPitch = groundPitchAt(track, kart);
      return;
    }

    // Scaled by the height it rolled off, so the lip launches fully and slipping off a low edge barely hops.
    kart.verticalSpeed = Math.max(0, along) * rampKick * (previousGroundHeight / rampLipHeight);
  }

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

/** Height of the road at a point: a ramp's top face where one stands, else 0. */
function groundHeightAt(track: Track, x: number, z: number): number {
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
  const ahead = groundHeightAt(track, kart.position.x + dx, kart.position.z + dz);
  const behind = groundHeightAt(track, kart.position.x - dx, kart.position.z - dz);
  return Math.atan2(ahead - behind, probeDistance * 2);
}

function jolt(kart: Kart, strength: number): void {
  kart.impactStrength = Math.max(kart.impactStrength, Math.min(1, strength));
}

export function keepInsideWalls(kart: Kart, track: Track): void {
  const lateral = lateralOffset(track, kart.position, kart.trackIndex);
  const limit = wallLimit(track, kartRadius);

  const cut = track.cut;
  if (lateral > limit && cut.contains(kart.position, Math.min(5, Math.abs(kart.velocity.dot(cut.right)) * 0.1 + 1.4))) {
    const side = cut.side(kart.position);
    const inner = 4 - kartRadius;
    if (Math.abs(side) > inner) {
      const sign = Math.sign(side);
      kart.position.addScaledVector(cut.right, sign * inner - side);
      kart.velocity.addScaledVector(cut.right, -sign * Math.max(0, sign * kart.velocity.dot(cut.right)));
    }
    return;
  }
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

export interface GridSlot {
  index: number;
  lateral: number;
}

export function startingSlot(track: Track, slot: number): GridSlot {
  const row = Math.floor(slot / 2);
  const index = wrapIndex(track, -Math.round((5 + row * 6) * track.samplesPerUnit));
  return { index, lateral: slot % 2 === 0 ? -3.5 : 3.5 };
}
