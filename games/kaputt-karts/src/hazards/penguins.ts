import {
  Color,
  ConeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
} from "three";
import { canvasTexture } from "../canvasTexture";
import { isAirborne } from "../kart";
import { poseMatrix, type Pose } from "../poseMatrix";
import { sampleAt, trackHalfWidth, type Track } from "../track";
import { pushKartOut, swing } from "./crossing";
import { createSnowballs } from "./snowballs";
import type { Hazards } from "./index";

const penguinsPerLine = 3;
/** Seconds each penguin trails the one in front. */
const followSeconds = 0.45;
const penguinScale = 1.3;
const hitRadius = 1.1 * penguinScale;
const swingAmplitude = trackHalfWidth + 4;
const swingPeriodSeconds = 7;
const spinOutSeconds = (Math.PI / 7) * 2;
const turnRate = 6;

const black = new Color("#1b1b22");
const white = new Color("#f7f7f7");
const orange = new Color("#ff9f1c");

/** Built lying on its belly, sliding towards +z, with its origin on the ground. */
const bodyParts: (Pose & { color: Color })[] = [
  { color: black, position: [0, 0.45, 0], scale: [0.55, 0.42, 1] },
  { color: white, position: [0, 0.32, 0.05], scale: [0.5, 0.3, 0.92] },
  { color: black, position: [0, 0.68, 1.02], scale: 0.52 },
  { color: white, position: [0, 0.67, 1.29], scale: [0.42, 0.37, 0.31] },
  { color: white, position: [-0.15, 0.86, 1.48], scale: 0.15 },
  { color: white, position: [0.15, 0.86, 1.48], scale: 0.15 },
  { color: black, position: [-0.15, 0.88, 1.61], scale: 0.075 },
  { color: black, position: [0.15, 0.88, 1.61], scale: 0.075 },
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
  { color: new Color("#ff244b"), position: [0, 0.64, 0.67], scale: [0.54, 0.48, 0.17] },
];
const partMatrices = bodyParts.map((part) => poseMatrix(part));
const beakMatrix = poseMatrix({ position: [0, 0.66, 1.68] });

/** Lines of penguins sliding back and forth across the road on their bellies. Hitting one spins the kart out. */
export function createPenguins(track: Track): Hazards {
  const lines = track.hazardIndexes.map((index, order) => ({
    phaseSeconds: order * 2.9,
    sample: sampleAt(track, index),
  }));
  const penguinCount = lines.length * penguinsPerLine;
  const bodies = new InstancedMesh(
    new SphereGeometry(1, 9, 6),
    new MeshStandardMaterial({ roughness: 0.45 }),
    penguinCount * bodyParts.length,
  );
  const beaks = new InstancedMesh(
    new ConeGeometry(0.13, 0.4, 8).rotateX(Math.PI / 2),
    new MeshStandardMaterial({ color: orange }),
    penguinCount,
  );

  for (let penguin = 0; penguin < penguinCount; penguin++) {
    bodyParts.forEach((part, index) => bodies.setColorAt(penguin * bodyParts.length + index, part.color));
  }

  for (const mesh of [bodies, beaks]) {
    mesh.castShadow = true;
    // Its bounding sphere is computed once, from where the penguins happen to be at that moment.
    mesh.frustumCulled = false;
  }

  const root = new Group();
  root.add(bodies, beaks);

  const balls = createSnowballs(track, root);
  const penguins = Array.from({ length: penguinCount }, () => ({ x: 0, z: 0, radius: hitRadius }));
  const jumps = new Float32Array(penguinCount);
  const obstacles = [...penguins, ...balls.obstacles];
  const shade = canvasTexture(32, 32, (ctx) => {
    const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, "#0c254ed6");
    gradient.addColorStop(1, "#11254300");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
  });
  const shadows = new InstancedMesh(
    new PlaneGeometry(4.5, 4.5).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetUnits: -2 }),
    obstacles.length,
  );
  shadows.frustumCulled = false;
  root.add(shadows);
  const facing = new Array<number | null>(penguinCount).fill(null);
  const pose = new Matrix4();
  const part = new Matrix4();
  let previousSeconds: number | null = null;

  return {
    root,
    obstacles,

    update(karts, elapsedSeconds) {
      const deltaSeconds = previousSeconds === null ? 0 : elapsedSeconds - previousSeconds;
      previousSeconds = elapsedSeconds;

      balls.update(karts, elapsedSeconds);
      lines.forEach(({ phaseSeconds, sample }, line) => {
        for (let place = 0; place < penguinsPerLine; place++) {
          const penguin = line * penguinsPerLine + place;
          const { lateral, speed } = swing(elapsedSeconds + phaseSeconds - place * followSeconds, swingAmplitude, swingPeriodSeconds);
          const x = sample.point.x + sample.right.x * lateral;
          const z = sample.point.z + sample.right.z * lateral;

          const obstacle = penguins[penguin]!;
          obstacle.x = x;
          obstacle.z = z;
          const direction = speed >= 0 ? 1 : -1;
          const targetYaw = Math.atan2(sample.right.x * direction, sample.right.z * direction);
          const currentYaw = facing[penguin] ?? targetYaw;
          const turn = Math.atan2(Math.sin(targetYaw - currentYaw), Math.cos(targetYaw - currentYaw));
          const yaw = currentYaw + turn * (1 - Math.exp(-turnRate * deltaSeconds));
          facing[penguin] = yaw;

          const jump = Math.max(0, jumps[penguin]! - deltaSeconds * 1.5);
          jumps[penguin] = jump;
          const height = Math.sin(Math.PI * jump);
          obstacle.radius = height > 0.4 ? 0 : hitRadius;
          const wobble = Math.sin(elapsedSeconds * 9 + penguin) * 0.12;
          poseMatrix(
            {
              position: [x, height * 2.7, z],
              rotation: [height * -0.5, yaw + Math.PI * 2 * jump, wobble],
              scale: penguinScale,
            },
            pose,
          );

          partMatrices.forEach((partMatrix, index) => {
            part.multiplyMatrices(pose, partMatrix);
            if (index === 8 || index === 9) {
              const flap = (index === 8 ? 1 : -1) * Math.sin(elapsedSeconds * 14 + penguin);
              part.elements[13]! += flap * 0.16 + height * 0.5;
            }
            bodies.setMatrixAt(penguin * bodyParts.length + index, part);
          });
          beaks.setMatrixAt(penguin, part.multiplyMatrices(pose, beakMatrix));

          if (height > 0.4) continue;
          for (const kart of karts) {
            if (kart.position.y > penguinScale) continue;

            const normal = pushKartOut(kart, x, z, hitRadius);

            if (!normal || kart.spinSeconds > 0 || isAirborne(kart)) continue;

            jumps[penguin] = 1;
            kart.spinSeconds = spinOutSeconds;
            kart.velocity.multiplyScalar(0.45);
            kart.velocity.x += normal.x * 4;
            kart.velocity.z += normal.z * 4;
            kart.squashVelocity -= 2.5;
            break;
          }
        }
      });

      obstacles.forEach(({ x, z }, i) => shadows.setMatrixAt(i, pose.makeTranslation(x, 0.038, z)));
      shadows.instanceMatrix.needsUpdate = true;
      bodies.instanceMatrix.needsUpdate = true;
      beaks.instanceMatrix.needsUpdate = true;
    },
  };
}
