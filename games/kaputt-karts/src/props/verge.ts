import { Color, Group, IcosahedronGeometry, InstancedMesh, MeshStandardMaterial, SphereGeometry } from "three";
import { poseMatrix } from "../poseMatrix";
import { seededRandom } from "../seededRandom";
import { trackHalfWidth, wallDistance, type Track } from "../track";
import type { Placement } from "./placement";

/** Leave gaps between banks for the grandstand, signs and views across the infield. */
export function vergeBanks(track: Track, placement: Placement): Group {
  const random = seededRandom(12);
  const snow = track.theme.props === "snow";
  const group = new Group();
  const capacity = Math.ceil(track.length / 5) * 2;
  const banks = new InstancedMesh(new SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), new MeshStandardMaterial(), capacity);
  const shades = (snow ? ["#d0e0f6", "#e7f2ff", "#c5ddf3"] : ["#358e44", "#609f28", "#3caa55"]).map((hex) => new Color(hex));
  const blooms = ["#fff4ca", "#ffc327", "#ff6780"].map((hex) => new Color(hex));
  const flowers = snow ? null : new InstancedMesh(new IcosahedronGeometry(0.35), new MeshStandardMaterial(), capacity * 6);
  let count = 0;
  let flowerCount = 0;

  for (const side of [-1, 1]) {
    for (let i = 0; i < capacity / 2; i++) {
      if (Math.sin(i * 0.39 + side * 2) + random() < 0.1) continue;

      const sample = track.samples[Math.floor((i * 2 * track.sampleCount) / capacity)]!;
      const distance = side * (trackHalfWidth + wallDistance + 8 + random() * 5);
      const { x, z } = sample.point.clone().addScaledVector(sample.right, distance);
      if (!placement.isFree(x, z, 6)) continue;

      const height = 1.8 + random() * 2.7;
      const width = 4 + random() * 2;
      const yaw = Math.atan2(sample.forward.x, sample.forward.z);
      banks.setMatrixAt(count, poseMatrix({ position: [x, 0, z], rotation: [0, yaw, 0], scale: [3.8, height, width] }));
      banks.setColorAt(count, shades[count % shades.length]!);
      count++;
      if (!flowers || random() < 0.3) continue;

      const color = blooms[Math.floor(random() * blooms.length)]!;
      for (let j = 0; j < 6; j++) {
        const along = random() - 0.5;
        const inward = 0.3 + random() * 0.45;
        const flower = sample.point.clone().addScaledVector(sample.forward, width * along);
        flower.addScaledVector(sample.right, distance - side * inward * 3.8);
        flower.y = height * Math.sqrt(1 - along ** 2 - inward ** 2);
        flowers.setMatrixAt(flowerCount, poseMatrix({ position: [flower.x, flower.y, flower.z] }));
        flowers.setColorAt(flowerCount++, color);
      }
    }
  }
  banks.count = count;
  banks.receiveShadow = true;
  group.add(banks);
  if (flowers) {
    flowers.count = flowerCount;
    group.add(flowers);
  }
  return group;
}
