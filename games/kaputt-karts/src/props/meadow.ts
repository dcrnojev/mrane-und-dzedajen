import { DoubleSide, Group, InstancedMesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from "three";
import { canvasTexture } from "../canvasTexture";
import { poseMatrix } from "../poseMatrix";
import { loadQuality } from "../quality";
import type { Scenery } from "../scenery";
import { seededRandom } from "../seededRandom";
import { sampleAt, trackHalfWidth, wallDistance, type Track } from "../track";
import { horizon } from "./horizon";
import { parkFestival } from "./meadowFestival";
import { onLand, parkLakes } from "./meadowLake";
import { ParkBatch, parkDuck, contactShadows } from "./meadowModels";
import { createPlacement, type Placement } from "./placement";

const timber = "#a75b2f";
const ivory = "#fff2c2";
const wall = trackHalfWidth + wallDistance + 0.9;

export function createPark(track: Track): Scenery {
  const root = new Group();
  const random = seededRandom(329);
  const placement = createPlacement(track, random, onLand);
  const low = loadQuality() === "low";
  const batch = new ParkBatch();
  const festival = parkFestival(track, placement, batch);
  const lakes = parkLakes(track, batch);
  placement.reserve(55, -64, 40);
  placement.reserve(83, -85, 20);
  placement.reserve(24, -79, 20);
  bendMarkers(batch, track);
  const flowerBeds = fences(batch, track, placement, low);
  groves(batch, placement, low);
  root.add(footprintShadows(placement), batch.build(), festival.root, lakes.root, flowerBeds, horizon("meadow"));
  let elapsed = 0;
  function animate(deltaSeconds: number) {
    elapsed += deltaSeconds;
    festival.animate(elapsed);
    lakes.animate(elapsed);
  }
  animate(0);
  return { root, animate };
}

function footprintShadows(placement: Placement) {
  const patches = placement.footprints().filter(({ radius }) => radius < 20);
  const shadows = contactShadows(patches.length);
  patches.forEach(({ x, z, radius }, i) =>
    shadows.setMatrixAt(i, poseMatrix({ position: [x - radius * 0.18, 0.012, z - radius * 0.18], scale: radius * 3 })),
  );
  return shadows;
}

function groves(batch: ParkBatch, placement: Placement, low: boolean) {
  const { random } = placement;
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2;
    const x = Math.cos(a) * (244 + random() * 32);
    const z = Math.sin(a) * (206 + random() * 32);
    placement.reserve(x, z, 50);
    batch.add("hill", i % 2 === 0 ? "#95cc4c" : "#5eb94f", [x, -10, z], [57, 22 + random() * 31, 54]);
  }
  const colors = ["#258553", "#59ac36", "#98c139", "#ef7295", "#278352", "#7db832"];
  for (let i = 0; i < (low ? 210 : 345); i++) {
    const x = (random() - 0.5) * 483;
    const z = (random() - 0.5) * 382;
    if (!placement.isFree(x, z, 5)) continue;
    const size = 0.8 + random() * 1.04;
    placement.reserve(x, z, 3.8 * size);
    const color = colors[i % colors.length]!;
    batch.add("timber", "#7a4726", [x, 2.7 * size, z], [1.15 * size, 5.6 * size, 1.15 * size]);
    if (i % 3 === 0) {
      batch.add("dome", color, [x, 7.4 * size, z], [2.5 * size, 6.3 * size, 2.5 * size]);
    } else {
      batch.add("dome", color, [x, 7.1 * size, z], [4.3 * size, 4.4 * size, 4.3 * size]);
      for (const side of [-1, 1]) {
        batch.add("dome", color, [x + side * 2.7 * size, 5.5 * size, z + side * 1.6 * size], [2.8 * size, 2.7 * size, 2.8 * size]);
      }
    }
    if (i % 4 === 0) batch.add("dome", "#81be42", [x, -1.85, z], [7.3, 3.7, 7.3]);
  }
}

function bendMarkers(batch: ParkBatch, track: Track) {
  for (const fraction of [0.304, 0.409, 0.444, 0.536, 0.68, 0.861, 0.92]) {
    const index = fraction * track.sampleCount;
    const direction = Math.sign(sampleAt(track, index + 18).forward.dot(sampleAt(track, index - 18).right));
    for (const offset of [-9, 0, 9]) {
      const { point, right, forward } = sampleAt(track, index + offset * track.samplesPerUnit);
      const center = point.clone().addScaledVector(right, -direction * (wall + 0.7));
      const yaw = Math.atan2(direction * right.x - forward.x, direction * right.z - forward.z);
      const pose = poseMatrix({ position: [center.x, 0, center.z], rotation: [0, yaw, 0] });
      batch.add("timber", timber, [0, 1.9, 0], [0.44, 3.8, 0.44], undefined, pose);
      batch.add("timber", ivory, [0, 3.4, 0], [3.5, 3.4, 0.32], undefined, pose);
      batch.add("timber", "#056c74", [0, 3.4, 0.18], [3.2, 3.1, 0.13], undefined, pose);
      for (const side of [-1, 1])
        batch.add("timber", "#ffe82c", [0, 3.4 + side * 0.52, 0.29], [1.84, 0.57, 0.17], [0, 0, -direction * side * 0.72], pose);
    }
  }
}

function fences(batch: ParkBatch, track: Track, placement: Placement, low: boolean) {
  const { random } = placement;
  const flowers = [];
  const posts = Math.ceil(track.length / 5);
  for (const side of [-1, 1]) {
    for (let i = 0; i < posts; i++) {
      const fraction = i / posts;
      if (side === 1 && fraction >= track.cut.from / track.sampleCount && fraction <= track.cut.to / track.sampleCount) continue;
      const { point, right } = sampleAt(track, fraction * track.sampleCount);
      const start = point.clone().addScaledVector(right, wall * side);
      const next = sampleAt(track, ((i + 1) / posts) * track.sampleCount);
      const end = next.point.clone().addScaledVector(next.right, wall * side);
      const center = new Vector3().lerpVectors(start, end, 0.5);
      const yaw = Math.atan2(end.x - start.x, end.z - start.z);
      const { x, z } = start;
      const bridge = !onLand(x, z);
      batch.add("timber", timber, [x, bridge ? -0.26 : 0.86, z], [0.59, bridge ? 4 : 1.75, 0.59], [0, yaw, 0]);
      batch.add("timber", i % 3 === 0 ? "#ffb517" : ivory, [x, 1.8, z], [0.67, 0.26, 0.67], [0, yaw, 0]);
      if (side === 1 && (i + 1) / posts >= track.cut.from / track.sampleCount && fraction < track.cut.from / track.sampleCount) continue;
      for (const height of [0.57, 1.31]) {
        batch.add(
          "timber",
          bridge ? "#c37338" : "#ae6031",
          [center.x, height, center.z],
          [0.28, 0.36, start.distanceTo(end) + 0.05],
          [0, yaw, 0],
        );
      }
      if (bridge || !placement.isFree(x + right.x * side * 3, z + right.z * side * 3, 1.5)) continue;
      if (i % 7 === 0) {
        batch.add("timber", ivory, [x, 3, z], [0.15, 5.7, 0.15]);
        batch.add(
          "timber",
          track.theme.flagColors[i % track.theme.flagColors.length]!,
          [x + right.x * side, 5, z + right.z * side],
          [2.16, 1.34, 0.12],
          [0, yaw, 0],
        );
      }
      if (Math.sin(i * 0.69) + Math.sin(i * 0.17) < -0.7) continue;
      const height = 0.9 + random() * 1.2;
      batch.add(
        "bud",
        i % 2 === 0 ? "#57a82a" : "#418c27",
        [x + right.x * 3.1 * side, 0, z + right.z * 3.1 * side],
        [2.55, height, 3.4],
        [0, yaw, 0],
      );
      if (!low || i % 3 !== 0) {
        flowers.push(
          poseMatrix({
            position: [x + right.x * side * 1.15, height * 0.69, z + right.z * side * 1.15],
            rotation: [-0.12, yaw + Math.PI / 2, 0],
            scale: [5.3, 3.2, 1],
          }),
        );
      }
    }
  }
  for (let i = 0; i < (low ? 42 : 78); i++) {
    const sample = sampleAt(track, random() * track.sampleCount);
    const center = sample.point.clone().addScaledVector(sample.right, (i % 2 === 0 ? -1 : 1) * (25 + random() * 11));
    if (!placement.isFree(center.x, center.z, 4)) continue;
    const yaw = Math.atan2(sample.right.x, sample.right.z);
    for (let j = 0; j < 4; j++) {
      if (!placement.isFree(center.x + sample.forward.x * j * 4.5, center.z + sample.forward.z * j * 4.5, 3)) continue;
      flowers.push(
        poseMatrix({
          position: [center.x + sample.forward.x * j * 4.5, 0.3, center.z + sample.forward.z * j * 4.5],
          rotation: [0, yaw + Math.sin(j) * 0.45, 0],
          scale: [6.5, 2.1, 1],
        }),
      );
    }
  }
  for (const index of track.hazardIndexes) {
    const { point, right, forward } = sampleAt(track, index - 19 * track.samplesPerUnit);
    for (const side of [-1, 1]) {
      const { x, z } = point.clone().addScaledVector(right, side * 18.62);
      if (track.cut.contains({ x, z }, 3)) continue;
      const yaw = Math.atan2(-forward.x, -forward.z);
      batch.add("timber", timber, [x, 2, z], [0.38, 4, 0.38]);
      batch.add("timber", "#ffc327", [x, 4, z], [2.96, 2.96, 0.26], [0, yaw, Math.PI / 4]);
      const sign = poseMatrix({ position: [x - forward.x * 0.42, 3.11, z - forward.z * 0.42], scale: 0.83, rotation: [0, yaw + 1.32, 0] });
      parkDuck(batch, sign);
    }
  }

  const map = canvasTexture(192, 96, (ctx) => {
    for (let i = 0; i < 87; i++) {
      const x = 6 + random() * 180;
      const y = 29 + random() * 53;
      ctx.fillStyle = i % 2 === 0 ? "#397c1d" : "#70b423";
      ctx.beginPath();
      ctx.ellipse(x, y, 5, 12, random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 22; i++) {
      const x = 11 + random() * 170;
      const y = 12 + random() * 48;
      ctx.fillStyle = ["#ff5078", "#fffbea", "#fa8c17"][i % 3]!;
      for (let j = 0; j < 5; j++) {
        const a = j * Math.PI * 0.4;
        ctx.beginPath();
        ctx.arc(x + Math.sin(a) * 5, y + Math.cos(a) * 5, 4.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#ffcc0c";
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const mesh = new InstancedMesh(
    new PlaneGeometry(),
    new MeshStandardMaterial({ map, side: DoubleSide, alphaTest: 0.42, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 0.28 }),
    flowers.length,
  );
  flowers.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
  return mesh;
}
