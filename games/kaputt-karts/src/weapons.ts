import {
  AdditiveBlending,
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type Scene,
} from "three";
import { kartRadius, type Kart } from "./kart";
import { findNearestIndex, sampleAt, type Track } from "./track";

/** What the weapons tell the rest of the game, so sounds and effects can follow them. */
export interface WeaponListener {
  /** A rocket blew up at `position`; `victim` is the kart it hit, if any. */
  exploded(position: Vector3, victim: Kart | null): void;
  /** A rocket's tail, once per frame while it flies; `direction` is where it is heading. */
  rocketFlying(position: Vector3, direction: Vector3): void;
  /** A laser beam hit `victim` at `position`. */
  zapped(victim: Kart, position: Vector3): void;
}

export interface Weapons {
  /** Launches a rocket that follows the road and homes in on `target` once close, or just follows the road without one. */
  fireRocket(shooter: Kart, target: Kart | null, style: RocketStyle): void;
  /** A straight beam out of the kart's nose for `laserSeconds`. */
  fireLaser(shooter: Kart): void;
  update(karts: readonly Kart[], deltaSeconds: number): void;
}

/** "chaser" skims the road after the kart ahead; "leader" flies high over the pack and dives on first place. */
export type RocketStyle = "chaser" | "leader";

interface Rocket {
  ageSeconds: number;
  direction: Vector3;
  mesh: Group;
  position: Vector3;
  shooter: Kart;
  style: RocketStyle;
  target: Kart | null;
  trackIndex: number;
}

interface Laser {
  beam: Group;
  secondsLeft: number;
  shooter: Kart;
  zapped: Set<Kart>;
}

export const laserSeconds = 1;
export const laserRange = 70;
const laserHitRadius = 1.8;
/** Above the kart's nose, high enough to show over the driver's helmet from the chase camera. */
const beamHeight = 1.5;

const rocketStats: Record<RocketStyle, { cruiseHeight: number; lifetimeSeconds: number; speed: number }> = {
  chaser: { cruiseHeight: 1.3, lifetimeSeconds: 9, speed: 68 },
  leader: { cruiseHeight: 6, lifetimeSeconds: 30, speed: 82 },
};
/** How far ahead along the road a rocket aims while it is following the track. */
const rocketLookAhead = 14;
/** Straight-line distance at which a rocket stops following the road and dives at its target. */
const rocketHomingDistance = 24;
const rocketTurnRate = 5;
const rocketHomingTurnRate = 10;
const rocketHitDistance = kartRadius + 1;
const kartMiddleHeight = 0.6;

const up = new Vector3(0, 1, 0);

export function createWeapons(scene: Scene, track: Track, listener: WeaponListener): Weapons {
  const rockets: Rocket[] = [];
  const lasers: Laser[] = [];
  const rocketParts = rocketMeshParts();
  const beamParts = beamMeshParts();
  const aim = new Vector3();
  const desired = new Vector3();
  const middle = new Vector3();
  const hitPoint = new Vector3();
  const quaternion = new Quaternion();

  const removeRocket = (index: number, victim: Kart | null) => {
    const rocket = rockets[index]!;
    listener.exploded(rocket.position, victim);
    scene.remove(rocket.mesh);
    rockets.splice(index, 1);
  };

  const steerRocket = (rocket: Rocket, deltaSeconds: number) => {
    const stats = rocketStats[rocket.style];
    rocket.trackIndex = findNearestIndex(track, rocket.position, rocket.trackIndex);

    const target = rocket.target;
    const homing =
      target !== null &&
      target.finishSeconds === null &&
      rocket.position.distanceTo(middleOf(target, middle)) < rocketHomingDistance &&
      // A rocket that has only just left a kart right behind its target would otherwise turn back for it.
      rocket.ageSeconds > 0.15;

    if (homing) aim.copy(middle);
    else {
      const ahead = sampleAt(track, rocket.trackIndex + rocketLookAhead * track.samplesPerUnit);
      const lateral = target ? Math.max(-6, Math.min(6, sideOf(target, track))) : 0;
      // Climbs to its cruising height over the first moments, instead of jumping there.
      const height = Math.min(stats.cruiseHeight, rocketStats.chaser.cruiseHeight + rocket.ageSeconds * 8);
      aim
        .copy(ahead.point)
        .addScaledVector(ahead.right, lateral)
        .setY(ahead.point.y + height);
    }

    desired.subVectors(aim, rocket.position).normalize();
    const turn = Math.min(1, (homing ? rocketHomingTurnRate : rocketTurnRate) * deltaSeconds);
    rocket.direction.lerp(desired, turn).normalize();
    rocket.position.addScaledVector(rocket.direction, stats.speed * deltaSeconds);
    rocket.mesh.position.copy(rocket.position);
    rocket.mesh.quaternion.setFromUnitVectors(forwardAxis, rocket.direction);
    rocket.mesh.rotateZ(rocket.ageSeconds * 9);
  };

  const updateRockets = (karts: readonly Kart[], deltaSeconds: number) => {
    for (let index = rockets.length - 1; index >= 0; index--) {
      const rocket = rockets[index]!;
      rocket.ageSeconds += deltaSeconds;

      if (rocket.target && rocket.target.finishSeconds !== null) rocket.target = null;

      steerRocket(rocket, deltaSeconds);
      listener.rocketFlying(rocket.position, rocket.direction);

      const victim = karts.find(
        (kart) =>
          kart !== rocket.shooter && kart.finishSeconds === null && rocket.position.distanceTo(middleOf(kart, middle)) < rocketHitDistance,
      );

      if (victim) {
        blast(victim);
        removeRocket(index, victim);
      } else if (rocket.ageSeconds > rocketStats[rocket.style].lifetimeSeconds) removeRocket(index, null);
    }
  };

  const updateLasers = (karts: readonly Kart[], deltaSeconds: number) => {
    for (let index = lasers.length - 1; index >= 0; index--) {
      const laser = lasers[index]!;
      laser.secondsLeft -= deltaSeconds;

      if (laser.secondsLeft <= 0) {
        scene.remove(laser.beam);
        lasers.splice(index, 1);
        continue;
      }

      const { shooter } = laser;
      const pitch = shooter.groundPitch;
      desired.set(Math.sin(shooter.heading) * Math.cos(pitch), Math.sin(pitch), Math.cos(shooter.heading) * Math.cos(pitch));
      aim
        .copy(shooter.position)
        .addScaledVector(desired, 1.6)
        .setY(shooter.position.y + beamHeight + desired.y * 1.6);

      // Fades in fast, then flickers and thins out over its last moments.
      const life = laser.secondsLeft / laserSeconds;
      const thickness = Math.min(1, (1 - life) * 12) * Math.min(1, life * 4) * (0.85 + Math.random() * 0.3);
      laser.beam.position.copy(aim).addScaledVector(desired, laserRange / 2);
      laser.beam.quaternion.copy(quaternion.setFromUnitVectors(up, desired));
      laser.beam.scale.set(thickness, laserRange, thickness);

      for (const kart of karts) {
        if (kart === shooter || laser.zapped.has(kart) || kart.finishSeconds !== null) continue;

        middleOf(kart, middle).sub(aim);
        const along = middle.dot(desired);

        if (along < 0 || along > laserRange || middle.addScaledVector(desired, -along).length() > laserHitRadius) continue;

        laser.zapped.add(kart);
        hitPoint.copy(aim).addScaledVector(desired, along);
        zap(kart);
        listener.zapped(kart, hitPoint);
      }
    }
  };

  return {
    fireRocket(shooter, target, style) {
      const direction = new Vector3(Math.sin(shooter.heading), 0, Math.cos(shooter.heading));
      const position = shooter.position
        .clone()
        .addScaledVector(direction, 2.2)
        .setY(shooter.position.y + rocketStats.chaser.cruiseHeight);
      direction.addScaledVector(up, 0.15).normalize();
      const mesh = new Group().add(...rocketParts.map((part) => part.clone()));
      mesh.scale.setScalar(style === "leader" ? 1.35 : 1);
      mesh.position.copy(position);
      scene.add(mesh);
      rockets.push({ ageSeconds: 0, direction, mesh, position, shooter, style, target, trackIndex: shooter.trackIndex });
    },

    fireLaser(shooter) {
      const beam = new Group().add(...beamParts.map((part) => part.clone()));
      beam.scale.set(0, laserRange, 0);
      scene.add(beam);
      lasers.push({ beam, secondsLeft: laserSeconds, shooter, zapped: new Set() });
    },

    update(karts, deltaSeconds) {
      updateRockets(karts, deltaSeconds);
      updateLasers(karts, deltaSeconds);
    },
  };
}

/** Whether a laser fired now from `shooter` would cross another kart: the AI waits for a shot. */
export function laserHasTarget(shooter: Kart, karts: readonly Kart[]): boolean {
  const forwardX = Math.sin(shooter.heading);
  const forwardZ = Math.cos(shooter.heading);

  return karts.some((kart) => {
    if (kart === shooter || kart.finishSeconds !== null || kart.starSeconds > 0) return false;

    const dx = kart.position.x - shooter.position.x;
    const dz = kart.position.z - shooter.position.z;
    const along = dx * forwardX + dz * forwardZ;
    return along > 3 && along < laserRange * 0.8 && Math.abs(dx * forwardZ - dz * forwardX) < laserHitRadius * 0.8;
  });
}

const forwardAxis = new Vector3(0, 0, 1);

/** Thrown up and spun round; a star shrugs it off. */
function blast(kart: Kart): void {
  if (kart.starSeconds > 0) return;

  kart.spinSeconds = Math.max(kart.spinSeconds, 1.4);
  kart.verticalSpeed = Math.max(kart.verticalSpeed, 11);
  kart.velocity.multiplyScalar(0.25);
  kart.boostSeconds = 0;
  kart.squashVelocity -= 3;
  kart.impactStrength = Math.max(kart.impactStrength, 0.9);
}

function zap(kart: Kart): void {
  if (kart.starSeconds > 0) return;

  kart.spinSeconds = Math.max(kart.spinSeconds, 1);
  kart.verticalSpeed = Math.max(kart.verticalSpeed, 5);
  kart.velocity.multiplyScalar(0.5);
  kart.boostSeconds = 0;
  kart.squashVelocity -= 2;
  kart.impactStrength = Math.max(kart.impactStrength, 0.5);
}

function middleOf(kart: Kart, target: Vector3): Vector3 {
  return target.copy(kart.position).setY(kart.position.y + kartMiddleHeight);
}

/** Signed distance of a kart from the centre line, using its own nearest sample. */
function sideOf(kart: Kart, track: Track): number {
  const sample = track.samples[kart.trackIndex]!;
  return (kart.position.x - sample.point.x) * sample.right.x + (kart.position.z - sample.point.z) * sample.right.z;
}

/** A red rocket pointing along +z, with a white nose, fins and a glowing tail flame. */
function rocketMeshParts(): Mesh[] {
  const red = new MeshStandardMaterial({ color: "#e8322b", roughness: 0.4, metalness: 0.2 });
  const white = new MeshStandardMaterial({ color: "#f4f4f4", roughness: 0.5 });
  const flameMaterial = new MeshBasicMaterial({ blending: AdditiveBlending, color: "#ffb347", depthWrite: false, transparent: true });

  const body = new Mesh(new CylinderGeometry(0.24, 0.24, 1.3, 12).rotateX(Math.PI / 2), red);
  const nose = new Mesh(new ConeGeometry(0.24, 0.55, 12).rotateX(Math.PI / 2).translate(0, 0, 0.92), white);
  const flame = new Mesh(new SphereGeometry(0.3, 10, 8).scale(1, 1, 2).translate(0, 0, -0.95), flameMaterial);
  const fins = [0, 1, 2, 3].map((quarter) => {
    const fin = new Mesh(finGeometry(), white);
    fin.rotation.z = (quarter * Math.PI) / 2;
    return fin;
  });

  for (const part of [body, nose, ...fins]) part.castShadow = true;

  return [body, nose, flame, ...fins];
}

/** A thin plate sticking up from the body near the tail. */
function finGeometry(): BoxGeometry {
  return new BoxGeometry(0.05, 0.42, 0.45).translate(0, 0.36, -0.5);
}

/** A unit-tall beam standing on +y, scaled to length when fired: a white-hot core in a red glow. */
function beamMeshParts(): Mesh[] {
  const layer = (radius: number, color: string, opacity: number) =>
    new Mesh(
      new CylinderGeometry(radius, radius, 1, 12, 1, true),
      new MeshBasicMaterial({ blending: AdditiveBlending, color, depthWrite: false, opacity, transparent: true }),
    );
  return [layer(0.3, "#ffffff", 1), layer(0.75, "#ff3355", 0.7), layer(1.6, "#ff1f4a", 0.25)];
}
