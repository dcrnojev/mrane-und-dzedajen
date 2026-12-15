import {
  Color,
  ConeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  SphereGeometry,
} from "three";
import { isAirborne } from "../kart";
import { poseMatrix, type Pose } from "../poseMatrix";
import { sampleAt, trackHalfWidth, type Track } from "../track";
import { pushKartOut, swing } from "./crossing";
import type { Hazards } from "./index";

const penguinsPerLine = 3;
/** Seconds each penguin trails the one in front. */
const followSeconds = 0.45;
const penguinScale = 1.3;
const hitRadius = 1.1 * penguinScale;
const swingAmplitude = trackHalfWidth + 4;
const swingPeriodSeconds = 7;
const spinOutSeconds = 1.1;
const turnRate = 6;

const black = new Color("#1b1b22");
const white = new Color("#f7f7f7");
const orange = new Color("#ff9f1c");

/** Built lying on its belly, sliding towards +z, with its origin on the ground. */
const bodyParts: (Pose & { color: Color })[] = [
  { color: black, position: [0, 0.45, 0], scale: [0.55, 0.42, 1] },
  { color: white, position: [0, 0.32, 0.05], scale: [0.5, 0.3, 0.92] },
  { color: black, position: [0, 0.58, 1.02], scale: 0.42 },
  { color: white, position: [0, 0.56, 1.2], scale: [0.32, 0.3, 0.25] },
  { color: white, position: [-0.15, 0.74, 1.33], scale: 0.12 },
  { color: white, position: [0.15, 0.74, 1.33], scale: 0.12 },
  { color: black, position: [-0.15, 0.76, 1.44], scale: 0.06 },
  { color: black, position: [0.15, 0.76, 1.44], scale: 0.06 },
  {
    color: black,
    position: [-0.62, 0.38, 0.1],
    rotation: [0, 0, 0.3],
    scale: [0.36, 0.08, 0.6],
  },
  {
    color: black,
    position: [0.62, 0.38, 0.1],
    rotation: [0, 0, -0.3],
    scale: [0.36, 0.08, 0.6],
  },
  { color: orange, position: [-0.2, 0.32, -1], scale: [0.16, 0.07, 0.3] },
  { color: orange, position: [0.2, 0.32, -1], scale: [0.16, 0.07, 0.3] },
];
const partMatrices = bodyParts.map((part) => poseMatrix(part));
const beakMatrix = poseMatrix({ position: [0, 0.56, 1.5] });

/** Lines of penguins sliding back and forth across the road on their bellies. Hitting one spins the kart out. */
export function createPenguins(track: Track): Hazards {
  const lines = track.hazardIndexes.map((index, order) => ({
    phaseSeconds: order * 2.9,
    sample: sampleAt(track, index),
  }));
  const penguinCount = lines.length * penguinsPerLine;
  const bodies = new InstancedMesh(
    new SphereGeometry(1, 14, 10),
    new MeshStandardMaterial({ roughness: 0.45 }),
    penguinCount * bodyParts.length,
  );
  const beaks = new InstancedMesh(
    new ConeGeometry(0.13, 0.4, 8).rotateX(Math.PI / 2),
    new MeshStandardMaterial({ color: orange }),
    penguinCount,
  );

  for (let penguin = 0; penguin < penguinCount; penguin++) {
    bodyParts.forEach((part, index) =>
      bodies.setColorAt(penguin * bodyParts.length + index, part.color),
    );
  }

  for (const mesh of [bodies, beaks]) {
    mesh.castShadow = true;
    // Its bounding sphere is computed once, from where the penguins happen to be at that moment.
    mesh.frustumCulled = false;
  }

  const root = new Group();
  root.add(bodies, beaks);

  const facing = new Array<number | null>(penguinCount).fill(null);
  const pose = new Matrix4();
  const part = new Matrix4();
  let previousSeconds: number | null = null;

  return {
    root,

    update(karts, elapsedSeconds) {
      const deltaSeconds =
        previousSeconds === null ? 0 : elapsedSeconds - previousSeconds;
      previousSeconds = elapsedSeconds;

      lines.forEach(({ phaseSeconds, sample }, line) => {
        for (let place = 0; place < penguinsPerLine; place++) {
          const penguin = line * penguinsPerLine + place;
          const { lateral, speed } = swing(
            elapsedSeconds + phaseSeconds - place * followSeconds,
            swingAmplitude,
            swingPeriodSeconds,
          );
          const x = sample.point.x + sample.right.x * lateral;
          const z = sample.point.z + sample.right.z * lateral;

          const direction = speed >= 0 ? 1 : -1;
          const targetYaw = Math.atan2(
            sample.right.x * direction,
            sample.right.z * direction,
          );
          const currentYaw = facing[penguin] ?? targetYaw;
          const turn = Math.atan2(
            Math.sin(targetYaw - currentYaw),
            Math.cos(targetYaw - currentYaw),
          );
          const yaw =
            currentYaw + turn * (1 - Math.exp(-turnRate * deltaSeconds));
          facing[penguin] = yaw;

          const wobble = Math.sin(elapsedSeconds * 9 + penguin) * 0.12;
          poseMatrix(
            {
              position: [x, 0, z],
              rotation: [0, yaw, wobble],
              scale: penguinScale,
            },
            pose,
          );

          partMatrices.forEach((partMatrix, index) =>
            bodies.setMatrixAt(
              penguin * bodyParts.length + index,
              part.multiplyMatrices(pose, partMatrix),
            ),
          );
          beaks.setMatrixAt(penguin, part.multiplyMatrices(pose, beakMatrix));

          for (const kart of karts) {
            if (kart.position.y > penguinScale) continue;

            const normal = pushKartOut(kart, x, z, hitRadius);

            if (!normal || kart.spinSeconds > 0 || isAirborne(kart)) continue;

            kart.spinSeconds = spinOutSeconds;
            kart.velocity.multiplyScalar(0.45);
            kart.velocity.x += normal.x * 4;
            kart.velocity.z += normal.z * 4;
            kart.squashVelocity -= 2.5;
          }
        }
      });

      bodies.instanceMatrix.needsUpdate = true;
      beaks.instanceMatrix.needsUpdate = true;
    },
  };
}
