import { Color, Float32BufferAttribute, IcosahedronGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, type Group } from "three";
import { isAirborne, type Kart } from "../kart";
import { poseMatrix } from "../poseMatrix";
import { sampleAt, type Track } from "../track";
import { pushKartOut, swing } from "./crossing";

const radius = 1.65;

export function createSnowballs(track: Track, root: Group) {
  const crossings = [0.378, 0.902].map((fraction) => sampleAt(track, fraction * track.sampleCount));
  const obstacles = crossings.map(() => ({ x: 0, z: 0, radius }));
  const sphere = new IcosahedronGeometry(radius, 2);
  const position = sphere.getAttribute("position");
  const colors = [];
  const snow = new Color("#ffffff");
  const ice = new Color("#70bde7");
  for (let i = 0; i < position.count; i++) {
    const patch = Math.sin(position.getZ(i) * 3 + position.getX(i)) * Math.cos(position.getY(i) * 3.2) > 0.49;
    const c = patch ? ice : snow;
    colors.push(c.r, c.g, c.b);
  }
  sphere.setAttribute("color", new Float32BufferAttribute(colors, 3));
  const balls = new InstancedMesh(sphere, new MeshStandardMaterial({ vertexColors: true, flatShading: true }), crossings.length);
  balls.frustumCulled = false;
  balls.castShadow = true;
  root.add(balls);
  const matrix = new Matrix4();

  return {
    obstacles,
    update(karts: Kart[], seconds: number) {
      crossings.forEach(({ point, right }, i) => {
        const { lateral, speed } = swing(seconds + i * 1.7, 15.2, 5.5 + i * 0.8);
        const obstacle = obstacles[i]!;
        obstacle.x = point.x + lateral * right.x;
        obstacle.z = point.z + lateral * right.z;
        const yaw = Math.atan2(right.x, right.z);
        poseMatrix({ position: [obstacle.x, radius, obstacle.z], rotation: [lateral / radius, yaw, 0] }, matrix);
        balls.setMatrixAt(i, matrix);
        for (const kart of karts) {
          if (kart.position.y > radius * 2) continue;
          const normal = pushKartOut(kart, obstacle.x, obstacle.z, radius);
          if (!normal || isAirborne(kart)) continue;
          kart.velocity.multiplyScalar(0.55);
          kart.velocity.addScaledVector(right, speed * 0.62);
          kart.verticalSpeed = 6;
          kart.squashVelocity = -4;
        }
      });
      balls.instanceMatrix.needsUpdate = true;
    },
  };
}
