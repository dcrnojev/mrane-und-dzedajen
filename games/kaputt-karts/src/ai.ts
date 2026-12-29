import type { Hazards } from "./hazards";
import { empRadius, type Items } from "./items";
import { forwardSpeed, isAirborne, raceProgress, type Kart, type KartControls } from "./kart";
import type { Class } from "./progress";
import { lateralOffset, sampleAt, wrapIndex, type Track } from "./track";

interface Field {
  cc: Class;
  karts: readonly Kart[];
  items?: Items | null;
  hazards?: Hazards | null;
  shortcut?: { x: number; z: number } | null;
}

interface Personality {
  lane: number;
  defend: number;
  drift: number;
  collect: number;
  reaction: number;
}

const styles: Personality[] = [
  { lane: -2, defend: 2, drift: 0.21, collect: 1, reaction: 0.23 },
  { lane: 2, defend: 1, drift: 0.32, collect: 3, reaction: 0.45 },
  { lane: 0, defend: 4, drift: 0.26, collect: 2, reaction: 0.18 },
  { lane: 5, defend: 1, drift: 0.23, collect: 1.5, reaction: 0.33 },
  { lane: -5, defend: 0, drift: 0.34, collect: 2, reaction: 0.61 },
  { lane: -3, defend: 2, drift: 0.27, collect: 2.5, reaction: 0.53 },
];

export interface AiDriver {
  skill: number;
  style: Personality;
  lane: number;
  nextDecision: number;
  holdingSeconds: number;
  scores: number[];
}

const lanes = [-6, -2, 0, 2, 6];

export function createAiDriver(skill: number, slot: number): AiDriver {
  const style = styles[slot % styles.length]!;
  return { skill, style, lane: style.lane, nextDecision: 0, holdingSeconds: 0, scores: lanes.map(() => 0) };
}

function chooseLane(kart: Kart, driver: AiDriver, track: Track, field: Field, speed: number) {
  const { style, scores } = driver;
  const here = track.samples[kart.trackIndex]!;
  const horizon = 16 + Math.max(0, speed) * 0.55;
  const current = lateralOffset(track, kart.position, kart.trackIndex);
  for (const [i, lane] of lanes.entries()) {
    scores[i] = -0.3 * Math.abs(lane - style.lane) - 0.22 * Math.abs(lane - current) + (lane === driver.lane ? 1.4 : 0);
  }

  function weigh(offset: number, width: number, weight: number) {
    for (const [i, lane] of lanes.entries()) if (Math.abs(lane - offset) < width) scores[i] = scores[i]! + weight;
  }

  // Project nearby actors onto the road near them so a curve does not look like a lane change.
  function weighPosition(x: number, z: number, width: number, weight: number) {
    const dx = x - here.point.x;
    const dz = z - here.point.z;
    const along = dx * here.forward.x + dz * here.forward.z;
    if (along < 1 || along > horizon || dx * dx + dz * dz > (horizon + 5) ** 2) return;
    const road = sampleAt(track, kart.trackIndex + along * track.samplesPerUnit);
    const offset = (x - road.point.x) * road.right.x + (z - road.point.z) * road.right.z;
    weigh(offset, width, weight);
  }

  for (const pad of track.boostPads) {
    const distance = wrapIndex(track, pad.index - kart.trackIndex) / track.samplesPerUnit;
    if (distance > 0 && distance < horizon) weigh(pad.lateral, 2.5, 6);
  }

  if (field.items) {
    if (!kart.item && !kart.magnetSeconds) {
      for (const box of field.items.boxes) {
        if (!box.mesh.visible) continue;
        const { x, z } = box.mesh.position;
        weighPosition(x, z, 1.9, style.collect * 4);
      }
    }
    if (!kart.starSeconds) {
      for (const trap of field.items.traps) {
        const { x, z } = trap.mesh.position;
        weighPosition(x, z, 3, -16);
      }
    }
  }

  if (!kart.starSeconds && field.hazards?.obstacles) {
    for (const { x, z, radius } of field.hazards.obstacles) weighPosition(x, z, radius + 2, -19);
  }

  for (const rival of field.karts) {
    if (rival === kart || rival.finishSeconds !== null || rival.starSeconds) continue;
    const gap = (raceProgress(rival, track) - raceProgress(kart, track)) * track.length;
    const rivalLane = lateralOffset(track, rival.position, rival.trackIndex);
    if (gap >= 0 && gap < 22) weigh(rivalLane, 3.8, -8);
    else if (gap < -5 && gap > -15) weigh(rivalLane, 2.2, style.defend);
  }

  driver.lane = lanes[scores.indexOf(Math.max(...scores))]!;
}

function shouldUse(kart: Kart, driver: AiDriver, track: Track, field: Field, bend: number): boolean {
  if (kart.item === null || kart.spinSeconds > 0 || kart.finishSeconds !== null) return false;
  if (driver.holdingSeconds < driver.style.reaction * (150 / field.cc)) return false;
  const progress = raceProgress(kart, track);
  switch (kart.item) {
    case "magnet":
    case "shield":
      return true;
    case "boing":
    case "turbo":
      return !isAirborne(kart) && !kart.boostSeconds && (Math.abs(bend) < 0.18 || driver.holdingSeconds > 4);
    case "jelly":
    case "oil":
      return (
        !isAirborne(kart) &&
        (driver.holdingSeconds > 3 ||
          field.karts.some((other) => {
            const gap = (progress - raceProgress(other, track)) * track.length;
            return gap > 3 && gap < 32 && Math.abs(driver.lane - lateralOffset(track, other.position, other.trackIndex)) < 4;
          }))
      );
    case "emp":
      return field.karts.some(
        (other) =>
          other !== kart &&
          !other.starSeconds &&
          other.finishSeconds === null &&
          other.position.distanceToSquared(kart.position) < empRadius ** 2,
      );
    case "rocket":
    case "tornado":
      return (
        field.karts.some((other) => {
          const gap = (raceProgress(other, track) - progress) * track.length;
          return !other.starSeconds && other.finishSeconds === null && gap > 0 && gap < (kart.item === "rocket" ? 280 : 60);
        }) ||
        (kart.item === "tornado" && driver.holdingSeconds > 5)
      );
  }
}

export function aiControls(
  kart: Kart,
  driver: AiDriver,
  track: Track,
  player: Kart,
  elapsedSeconds: number,
  deltaSeconds: number,
  field: Field,
): KartControls {
  const speed = forwardSpeed(kart);
  if (elapsedSeconds >= driver.nextDecision) {
    chooseLane(kart, driver, track, field, speed);
    driver.nextDecision = elapsedSeconds + 0.06 + (150 - field.cc) * 0.0014;
  }
  const lookAheadSamples = (7 + Math.max(0, speed) * 0.45) * track.samplesPerUnit;
  const target = sampleAt(track, kart.trackIndex + lookAheadSamples);
  // The snow ramp launches the kart along its incoming velocity. Lead the turn before the wheels leave the road.
  const rampLead = field.shortcut && track.theme.props === "snow" && track.cut.distance(kart.position) < 0 ? Math.min(6, speed * 0.1) : 0;
  const targetX = field.shortcut ? field.shortcut.x + track.cut.right.x * rampLead : target.point.x + target.right.x * driver.lane;
  const targetZ = field.shortcut ? field.shortcut.z + track.cut.right.z * rampLead : target.point.z + target.right.z * driver.lane;
  const desiredHeading = Math.atan2(targetX - kart.position.x, targetZ - kart.position.z);
  const error = desiredHeading - kart.heading;
  const headingError = Math.atan2(Math.sin(error), Math.cos(error));
  const steer = Math.max(-1, Math.min(1, -headingError * 2.5));
  const tightTurn = !field.shortcut && target.forward.dot(track.samples[kart.trackIndex]!.forward) < 0.69;
  const throttle = tightTurn && speed > 39 ? -0.5 : Math.abs(headingError) > 0.6 && speed > 18 ? 0.2 : 1;

  const gap = raceProgress(player, track) - raceProgress(kart, track);
  const catchUp = Math.max(-0.055, Math.min(0.095, gap * 0.75));
  kart.topSpeedFactor = driver.skill * (field.cc === 50 ? 0.81 : field.cc === 100 ? 0.94 : 1.025) * (1 + catchUp);

  const bend = target.forward.dot(track.samples[kart.trackIndex]!.right);
  const drifting = kart.driftDirection !== 0;
  const canDrift = field.cc >= 100 && !field.shortcut && speed > 18 && Math.abs(headingError) < 0.7;
  const drift =
    canDrift &&
    (drifting
      ? kart.driftDirection * bend > 0.11 && kart.driftDirection * steer > -0.36
      : Math.abs(bend) > driver.style.drift && bend * steer > 0.09);
  driver.holdingSeconds = kart.item ? driver.holdingSeconds + deltaSeconds : 0;
  const useItem = shouldUse(kart, driver, track, field, bend);
  if (useItem) driver.holdingSeconds = 0;
  const trick = field.cc === 150 && isAirborne(kart) && kart.verticalSpeed > 8 && !kart.trick;
  return { drift, steer, throttle, trick, useItem };
}
