import { kartRadius, type Kart } from "../kart";

export interface ContactNormal {
  /** Unit direction from the obstacle's centre to the kart, on the ground plane. */
  x: number;
  z: number;
}

/** Moves a kart out of a round obstacle it overlaps. Returns the push direction, or null when they don't touch. */
export function pushKartOut(kart: Kart, obstacleX: number, obstacleZ: number, obstacleRadius: number): ContactNormal | null {
  if (kart.starSeconds > 0) return null;

  const dx = kart.position.x - obstacleX;
  const dz = kart.position.z - obstacleZ;
  const distance = Math.hypot(dx, dz);
  const reach = obstacleRadius + kartRadius;

  if (distance >= reach || distance === 0) return null;

  if (kart.shield) {
    kart.shield = false;
    kart.starSeconds = 0.65;
    return null;
  }
  kart.impactStrength = 1;
  const normal = { x: dx / distance, z: dz / distance };
  kart.position.x += normal.x * (reach - distance);
  kart.position.z += normal.z * (reach - distance);
  return normal;
}

/** Back-and-forth motion across the road: lateral offset and its speed at `seconds`. */
export function swing(seconds: number, amplitude: number, periodSeconds: number): { lateral: number; speed: number } {
  const angle = (seconds / periodSeconds) * Math.PI * 2;
  return {
    lateral: amplitude * Math.sin(angle),
    speed: ((amplitude * Math.PI * 2) / periodSeconds) * Math.cos(angle),
  };
}
