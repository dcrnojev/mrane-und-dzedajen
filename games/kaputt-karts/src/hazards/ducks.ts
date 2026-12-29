import { Group, Matrix4 } from "three";
import { isAirborne } from "../kart";
import { poseMatrix } from "../poseMatrix";
import { createFlock, contactShadows } from "../props/meadowModels";
import { sampleAt, type Track } from "../track";
import { pushKartOut } from "./crossing";
import type { Hazards } from "./index";

export function createDucks(track: Track): Hazards {
  const family = [1.32, 0.88, 0.75];
  const flock = createFlock(track.hazardIndexes.length * family.length);
  const crossings = track.hazardIndexes.map((index) => sampleAt(track, index));
  const obstacles = crossings.flatMap(() => family.map((radius) => ({ x: 0, z: 0, radius })));
  const transform = new Matrix4();
  const shadows = contactShadows(obstacles.length);
  shadows.frustumCulled = false;
  const root = new Group();
  root.add(flock.mesh, shadows);
  const hazards: Hazards = {
    root,
    obstacles,
    update(karts, seconds) {
      crossings.forEach(({ point, right }, line) => {
        const phase = seconds * 0.65 + line * 2.7;
        const turn = Math.PI * (0.5 - 0.5 * Math.tanh(Math.cos(phase) * 6));
        const facing = Math.atan2(right.x, right.z) + turn;
        family.forEach((size, i) => {
          const index = line * family.length + i;
          const duck = obstacles[index]!;
          const step = seconds * 12 + i;
          const offset = 11.2 * Math.sin(phase) + (1 - i) * 3.05 * Math.cos(turn);
          const spacing = (1 - i) * 3.05 * Math.sin(turn);
          duck.x = point.x + right.x * offset + right.z * spacing;
          duck.z = point.z + right.z * offset - right.x * spacing;
          poseMatrix(
            { position: [duck.x, Math.abs(Math.sin(step)) * 0.16, duck.z], rotation: [0, facing, Math.sin(step) * 0.18], scale: size },
            transform,
          );
          flock.pose(index, transform);
          transform.makeScale(size * 2.7, 1, size * 2.7).setPosition(duck.x, 0.052, duck.z);
          shadows.setMatrixAt(index, transform);
          for (const kart of karts) {
            if (isAirborne(kart)) continue;
            const normal = pushKartOut(kart, duck.x, duck.z, size);
            if (!normal) continue;
            kart.velocity.multiplyScalar(0.55);
            kart.velocity.x += normal.x * 5;
            kart.velocity.z += normal.z * 5;
            kart.verticalSpeed = 5.5;
            kart.squashVelocity -= 3;
          }
        });
      });
      shadows.instanceMatrix.needsUpdate = true;
    },
  };
  hazards.update([], 0);
  return hazards;
}
