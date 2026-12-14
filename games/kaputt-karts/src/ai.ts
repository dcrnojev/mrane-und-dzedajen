import {
  forwardSpeed,
  raceProgress,
  type Kart,
  type KartControls,
} from "./kart";
import { sampleAt, type Track } from "./track";

export interface AiDriver {
  /** Seconds until it fires the item it holds. */
  itemDelaySeconds: number;
  laneOffset: number;
  /** Top speed relative to the player's kart. */
  skill: number;
  weavePhase: number;
}

export function createAiDriver(skill: number): AiDriver {
  return {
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
  elapsedSeconds: number,
  deltaSeconds: number,
): KartControls {
  const speed = forwardSpeed(kart);
  const lookAheadSamples =
    (7 + Math.max(0, speed) * 0.45) * track.samplesPerUnit;
  const target = sampleAt(track, kart.trackIndex + lookAheadSamples);
  const lane =
    driver.laneOffset +
    Math.sin(elapsedSeconds * 0.6 + driver.weavePhase) * 2.5;
  const targetX = target.point.x + target.right.x * lane;
  const targetZ = target.point.z + target.right.z * lane;

  const desiredHeading = Math.atan2(
    targetX - kart.position.x,
    targetZ - kart.position.z,
  );
  const headingError = wrapAngle(desiredHeading - kart.heading);
  const steer = Math.max(-1, Math.min(1, -headingError * 2.5));
  const throttle = Math.abs(headingError) > 0.6 && speed > 18 ? 0.2 : 1;

  // Catch up when far behind the player, ease off when far ahead, so the pack stays close.
  const gapToPlayer = raceProgress(player, track) - raceProgress(kart, track);
  kart.topSpeedFactor =
    driver.skill * (1 + Math.max(-0.12, Math.min(0.15, gapToPlayer * 0.9)));

  let useItem = false;

  if (kart.item) {
    driver.itemDelaySeconds -= deltaSeconds;

    if (driver.itemDelaySeconds <= 0) {
      useItem = true;
      driver.itemDelaySeconds = randomItemDelay();
    }
  }

  return { steer, throttle, useItem };
}

function randomItemDelay(): number {
  return 1 + Math.random() * 4;
}

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
