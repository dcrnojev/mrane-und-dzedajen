import { AdditiveBlending, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, SphereGeometry } from "three";
import { Masonry } from "./rivieraVillage";
import type { Track } from "../track";

const cream = "#fff6dc";
const teal = "#036984";
const paints = ["#ec3750", "#098bc4", "#fcad19", "#06b394"];

function promenade() {
  const dock = new Masonry();
  dock.block("#964730", [-76, -6.12, -36], [3, 0.7, 36]);
  dock.block("#bd7140", [-76, -6.12, -53], [49, 0.72, 3.8]);
  for (let i = 0; i < 6; i++) {
    const x = -99 + i * 9.2;
    dock.block("#da945c", [x, -6, -45], [1.5, 0.4, 14]);
    for (const z of [-55, -39]) {
      dock.add(new CylinderGeometry(0.33, 0.4, 3.9, 8), "#6e3a2a", [x, -6.65, z], [1, 1, 1]);
      dock.add(new CylinderGeometry(0.39, 0.39, 0.33, 8), cream, [x, -4.65, z], [1, 1, 1]);
    }
  }
  for (const x of [-76, -59, -95]) {
    dock.block(cream, [x, -2.8, -53], [0.16, 6, 0.16]);
    dock.block("#fc5d45", [x + 1.25, -0.53, -53], [2.5, 1.3, 0.09]);
  }
  return dock.mesh();
}
function beach() {
  const sand = new Masonry();
  sand.add(new SphereGeometry(1, 32, 12), "#ffda88", [58, -8, 255], [53, 3.8, 25]);
  for (let i = 0; i < 13; i++) {
    const x = 23 + i * 5.6;
    const z = 252 + (i % 3) * 6;
    const y = -8 + 3.8 * Math.sqrt(1 - ((x - 58) / 53) ** 2 - ((z - 255) / 25) ** 2);
    const tint = paints[i % 4]!;
    sand.block(cream, [x, y + 1.55, z], [0.12, 3.2, 0.12]);
    for (let j = 0; j < 8; j++) {
      const sector = new CylinderGeometry(0.14, 2.4, 0.95, 2, 1, false, (j * Math.PI) / 4, Math.PI / 4);
      sand.add(sector, j % 2 ? cream : tint, [x, y + 3.4, z], [1, 1, 1]);
    }
    sand.block(tint, [x + 1.3, y + 0.1, z + 1], [1.2, 0.19, 2.5]);
    const skin = i % 2 ? "#b76e48" : "#efac78";
    sand.add(new IcosahedronGeometry(0.47, 1), skin, [x - 1.6, y + 1.9, z - 2], [1, 1, 1]);
    sand.add(new CylinderGeometry(0.35, 0.47, 1.1, 8), paints[(i + 2) % 4]!, [x - 1.6, y + 0.94, z - 2], [1, 1, 1]);
    sand.block(skin, [x - 1.6, y + 0.2, z - 2], [0.44, 0.9, 0.42]);
  }
  return sand.mesh();
}
function market(track: Track) {
  const street = new Masonry();
  for (let i = 0; i < 7; i++) {
    const z = 14 + i * 9.1;
    const top = 7 + ((i * 5) % 6);
    const tint = ["#ffc56c", "#ffd3ac", "#fa8862", cream][i % 4]!;
    street.block(tint, [7.8, top / 2 - 0.15, z], [6.4, top + 0.3, 9.1]);
    street.block("#bf5838", [7.7, top, z], [6.9, 0.45, 9.3]);
    street.block(cream, [4.45, 3.95, z], [0.46, 0.31, 9]);
    street.block(teal, [4.51, 1.6, z], [0.22, 3.2, 2.7]);
    for (const side of [-1, 1]) {
      street.block(cream, [4.47, 5.64, z + side * 2], [0.36, 2.35, 1.7]);
      street.block(teal, [4.24, 5.64, z + side * 2], [0.19, 1.94, 1.22]);
    }
    for (let j = 0; j < 8; j++) {
      street.add(
        new CylinderGeometry(0.5, 0.5, 0.75, 6),
        j % 2 ? cream : paints[(i + 1) % 4]!,
        [4, 3.27, z - 2.62 + j * 0.75],
        [1.85, 1, 0.75],
        [Math.PI / 2, 0, 0],
      );
    }
  }
  for (const z of [29, 47, 63]) {
    street.block(teal, [4.15, 3.3, z], [0.1, 6.6, 0.1]);
    street.block(teal, [0, 6.6, z], [10, 0.05, 0.05]);
    for (let i = 0; i < 10; i++) street.add(new CylinderGeometry(0.45, 0, 0.74, 3), paints[i % 4]!, [i - 4.5, 6.25, z], [1, 1, 0.19]);
  }
  const row = street.mesh();
  row.scale.x = -1;
  row.position.copy(track.cut.start);
  row.rotation.y = Math.atan2(track.cut.forward.x, track.cut.forward.z);
  return row;
}

export function harbour(track: Track) {
  const root = new Group().add(promenade(), beach(), market(track));
  const beacon = new Group();
  beacon.position.set(14, 31.68, 44);
  const beam = new Mesh(
    new CylinderGeometry(5.5, 0.76, 83, 16, 1, true),
    new MeshBasicMaterial({ color: "#ffeda3", transparent: true, opacity: 0.115, blending: AdditiveBlending, depthWrite: false }),
  );
  beam.rotation.x = Math.PI / 2;
  beam.position.z = 42;
  beacon.add(beam);
  const birds = new Masonry();
  for (let i = 0; i < 9; i++) {
    for (const side of [-1, 1]) {
      const z = Math.cos(i * 1.7) * 6;
      birds.add(new CylinderGeometry(0.13, 0.25, 1.5, 5), cream, [i * 3 + side * 0.66, i % 4, z], [1, 1, 1], [0, 0, -side * 1.18]);
      birds.add(new CylinderGeometry(0, 0.15, 1, 5), teal, [i * 3 + side * 1.74, (i % 4) + 0.14, z], [1, 1, 1], [0, 0, -side * 1.83]);
    }
  }
  const flock = birds.mesh();
  root.add(beacon, flock);
  let time = 0;
  return {
    root,
    animate(delta: number) {
      time += delta;
      beacon.rotation.y = time * 0.78;
      flock.position.set(-49 + Math.sin(time * 0.12) * 92, 13 + Math.sin(time) * 2, -34 + Math.cos(time * 0.12) * 16);
      flock.rotation.y = time * 0.12;
    },
  };
}
