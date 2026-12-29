import { InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from "three";
import { canvasTexture } from "../canvasTexture";
import { isAirborne, type Kart } from "../kart";
import { sampleAt, wallLimit, type Track } from "../track";
import { pushKartOut, swing } from "./crossing";
import type { Hazards } from "./index";

const ballRadius = 1.8;
const swingPeriodSeconds = 6.5;
/** Seconds a kart ignores further bounces after one, so it isn't launched again while still touching the ball. */
const bounceCooldownSeconds = 0.6;
const stripeColors = ["#ff4d4d", "#ffffff", "#2f80ed", "#ffd21f", "#ffffff", "#27ae60"];

/** Giant beach balls rolling back and forth across the road. Touching one bounces the kart away and into the air. */
export function createBeachBalls(track: Track): Hazards {
  const swingAmplitude = wallLimit(track, ballRadius);
  const crossings = track.hazardIndexes.map((index, order) => ({
    phaseSeconds: order * 2.3,
    sample: sampleAt(track, index),
  }));
  const balls = new InstancedMesh(
    new SphereGeometry(ballRadius, 24, 16),
    new MeshStandardMaterial({ map: stripedTexture(), roughness: 0.35 }),
    crossings.length,
  );
  balls.castShadow = true;
  // Its bounding sphere is computed once, from where the balls happen to be at that moment.
  balls.frustumCulled = false;

  const lastBounceSeconds = new Map<Kart, number>();
  const matrix = new Matrix4();
  const spin = new Quaternion();
  const position = new Vector3();
  const scale = new Vector3(1, 1, 1);

  const obstacles = crossings.map(() => ({ x: 0, z: 0, radius: ballRadius }));
  return {
    obstacles,
    root: balls,

    update(karts, elapsedSeconds) {
      crossings.forEach(({ phaseSeconds, sample }, index) => {
        const time = elapsedSeconds + phaseSeconds;
        const { lateral, speed } = swing(time, swingAmplitude, swingPeriodSeconds);
        const hop = Math.abs(Math.sin(time * 2.6)) * 0.7;
        position
          .copy(sample.point)
          .addScaledVector(sample.right, lateral)
          .setY(ballRadius + hop);
        // Rolling sideways turns the ball around the track's forward axis, by the distance rolled over its radius.
        obstacles[index]!.x = position.x;
        obstacles[index]!.z = position.z;
        spin.setFromAxisAngle(sample.forward, lateral / ballRadius);
        balls.setMatrixAt(index, matrix.compose(position, spin, scale));

        for (const kart of karts) {
          if (kart.position.y > position.y + ballRadius * 0.5) continue;

          const normal = pushKartOut(kart, position.x, position.z, ballRadius);

          if (!normal) continue;

          const previous = lastBounceSeconds.get(kart) ?? -Infinity;

          if (elapsedSeconds - previous < bounceCooldownSeconds) continue;

          lastBounceSeconds.set(kart, elapsedSeconds);

          const ballSpeedTowardsKart = speed * (sample.right.x * normal.x + sample.right.z * normal.z);
          const kartSpeedTowardsBall = -(kart.velocity.x * normal.x + kart.velocity.z * normal.z);
          const impact = Math.max(0, ballSpeedTowardsKart + kartSpeedTowardsBall);
          const push = 10 + impact * 0.8;
          kart.velocity.x += normal.x * push;
          kart.velocity.z += normal.z * push;
          kart.squashVelocity += 3.5;

          if (!isAirborne(kart)) kart.verticalSpeed = 7;
        }
      });

      balls.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Coloured segments from pole to pole, with white caps. */
function stripedTexture() {
  return canvasTexture(256, 128, (context) => {
    const segmentWidth = 256 / stripeColors.length;
    stripeColors.forEach((color, index) => {
      context.fillStyle = color;
      context.fillRect(index * segmentWidth, 0, segmentWidth + 1, 128);
    });
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 256, 12);
    context.fillRect(0, 116, 256, 12);
  });
}
