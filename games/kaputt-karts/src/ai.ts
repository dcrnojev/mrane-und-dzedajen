import { forwardSpeed, raceProgress, type Kart, type KartControls } from "./kart";
import { sampleAt, type Track } from "./track";
import { laserHasTarget } from "./weapons";

export interface AiDriver {
  /** Seconds spent cornering hard; pays out a short boost on the corner exit, standing in for a mini-turbo. */
  cornerSeconds: number;
  /** Seconds until it fires the item it holds. */
  itemDelaySeconds: number;
  laneOffset: number;
  /** Top speed relative to the player's kart. */
  skill: number;
  weavePhase: number;
}

const cornerSteer = 0.45;
const cornerMinSpeed = 18;
const cornerExitSteer = 0.2;
const cornerBoostMinSeconds = 0.6;
/** Boost seconds per second of cornering, scaled by skill. */
const cornerBoostRate = 0.7;
const cornerBoostMaxSeconds = 1;

export function createAiDriver(skill: number): AiDriver {
  return {
    cornerSeconds: 0,
    itemDelaySeconds: randomItemDelay(),
    laneOffset: (Math.random() - 0.5) * 8,
    skill,
    weavePhase: Math.random() * Math.PI * 2,
  };
}

export function aiControls(
  kart: Kart,
  driver: AiDriver,
  track: Track,
  player: Kart,
  karts: readonly Kart[],
  elapsedSeconds: number,
  deltaSeconds: number,
): KartControls {
  const speed = forwardSpeed(kart);
  const lookAheadSamples = (7 + Math.max(0, speed) * 0.45) * track.samplesPerUnit;
  const target = sampleAt(track, kart.trackIndex + lookAheadSamples);
  const lane = driver.laneOffset + Math.sin(elapsedSeconds * 0.6 + driver.weavePhase) * 2.5;
  const targetX = target.point.x + target.right.x * lane;
  const targetZ = target.point.z + target.right.z * lane;

  const desiredHeading = Math.atan2(targetX - kart.position.x, targetZ - kart.position.z);
  const headingError = wrapAngle(desiredHeading - kart.heading);
  const steer = Math.max(-1, Math.min(1, -headingError * 2.5));
  const throttle = Math.abs(headingError) > 0.6 && speed > 18 ? 0.2 : 1;

  // Catch up when far behind the player, ease off when far ahead, so the pack stays close.
  const gapToPlayer = raceProgress(player, track) - raceProgress(kart, track);
  kart.topSpeedFactor = driver.skill * (1 + Math.max(-0.1, Math.min(0.2, gapToPlayer * 1.2)));

  boostOutOfCorners(kart, driver, steer, speed, deltaSeconds);

  let useItem = false;

  if (kart.item) {
    driver.itemDelaySeconds -= deltaSeconds;

    // A laser is held until someone is in its line, unless the AI has waited far too long already.
    const holdLaser = kart.item === "laser" && !laserHasTarget(kart, karts) && driver.itemDelaySeconds > -6;

    if (driver.itemDelaySeconds <= 0 && !holdLaser) {
      useItem = true;
      driver.itemDelaySeconds = randomItemDelay();
    }
  }

  return { drift: false, steer, throttle, trick: false, useItem };
}

function boostOutOfCorners(kart: Kart, driver: AiDriver, steer: number, speed: number, deltaSeconds: number): void {
  if (Math.abs(steer) > cornerSteer && speed > cornerMinSpeed) {
    driver.cornerSeconds += deltaSeconds;
    return;
  }

  if (Math.abs(steer) > cornerExitSteer) return;

  if (driver.cornerSeconds >= cornerBoostMinSeconds)
    kart.boostSeconds = Math.max(kart.boostSeconds, Math.min(cornerBoostMaxSeconds, driver.cornerSeconds * cornerBoostRate * driver.skill));

  driver.cornerSeconds = 0;
}

function randomItemDelay(): number {
  return 1 + Math.random() * 4;
}

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
