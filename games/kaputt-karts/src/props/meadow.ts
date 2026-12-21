import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector2,
  type Vector3,
} from "three";
import { canvasTexture } from "../canvasTexture";
import { poseMatrix } from "../poseMatrix";
import type { Placement } from "./placement";

const treeCount = 260;
const duckCount = 6;

/** Broadleaf groves and giant rubber ducks. */
export function meadowProps(placement: Placement): Group {
  const group = new Group();
  const { random } = placement;

  for (let index = 0; index < duckCount; index++) {
    const duck = rubberDuck();
    duck.position.copy(placement.freeSpot(14));
    duck.rotation.y = random() * Math.PI * 2;
    duck.scale.setScalar(4 + random() * 5);
    placement.reserve(duck.position.x, duck.position.z, duck.scale.x * 1.5);
    group.add(duck);
  }

  group.add(
    trees(
      Array.from({ length: treeCount }, () => placement.freeSpot(6)),
      random,
    ),
  );
  group.add(balloons());
  return group;
}

function balloons(): Group {
  const group = new Group();
  const profile = [
    [1.8, 0],
    [2, 1],
    [6.8, 7],
    [8, 10],
    [8, 12],
    [7, 15],
    [5, 17],
    [2.4, 18],
    [0, 18.3],
  ];
  const envelope = new LatheGeometry(
    profile.map(([r, h]) => new Vector2(r, h)),
    32,
  );
  const basket = new CylinderGeometry(1.7, 1.3, 2.4, 8);
  const tether = new CylinderGeometry(0.1, 0.1, 2.5, 4);
  const wicker = new MeshStandardMaterial({ color: "#935021" });
  const spots = [
    [170, 47, 2, "#f34b43"],
    [213, 34, 74, "#0b96bb"],
    [-112, 42, -169, "#ec4b8c"],
    [-197, 50, 124, "#ec7130"],
  ] as const;
  for (const [x, y, z, color] of spots) {
    const stripes = canvasTexture(256, 128, (context) => {
      context.fillStyle = "#fff3c9";
      context.fillRect(0, 0, 256, 128);
      context.fillStyle = color;
      for (let i = 0; i < 256; i += 32) context.fillRect(i, 0, 16, 128);
      context.fillStyle = "#ffc226";
      context.fillRect(0, 82, 256, 9);
    });
    const balloon = new Mesh(envelope, new MeshStandardMaterial({ map: stripes }));
    balloon.position.set(x, y, z);
    const cabin = new Mesh(basket, wicker);
    cabin.position.y = -3.4;
    balloon.add(cabin);
    for (const side of [-1, 1]) {
      const rope = new Mesh(tether, wicker);
      rope.position.set(side * 1.45, -1.1, 0);
      balloon.add(rope);
    }
    group.add(balloon);
  }
  return group;
}

function trees(spots: Vector3[], random: () => number): Group {
  const group = new Group();
  const trunks = new InstancedMesh(new CylinderGeometry(0.38, 0.65, 5, 7), new MeshStandardMaterial({ color: "#925431" }), spots.length);
  const crowns = new InstancedMesh(new SphereGeometry(1, 7, 5), new MeshStandardMaterial({ roughness: 0.9 }), spots.length * 3);
  const greens = ["#4bab43", "#388d49", "#87ba37", "#2c955a", "#75af32"].map((hex) => new Color(hex));

  spots.forEach((spot, index) => {
    const size = 0.8 + random() * 0.75;
    const angle = random() * Math.PI * 2;
    const green = greens[index % greens.length]!;
    trunks.setMatrixAt(index, poseMatrix({ position: [spot.x, 2.5 * size, spot.z], scale: size }));
    for (const side of [-1, 0, 1]) {
      const offset = side * size * 1.8;
      const x = spot.x + Math.cos(angle) * offset;
      const z = spot.z + Math.sin(angle) * offset;
      const radius = (side === 0 ? 2.8 : 2) * size;
      const y = (side === 0 ? 6.2 : 4.5 + random()) * size;
      const instance = index * 3 + side + 1;
      crowns.setMatrixAt(instance, poseMatrix({ position: [x, y, z], scale: [radius, radius * 1.15, radius] }));
      crowns.setColorAt(instance, green.clone().multiplyScalar(side === 0 ? 1.2 : 0.8));
    }
  });

  for (const mesh of [trunks, crowns]) {
    mesh.castShadow = true;
    group.add(mesh);
  }

  return group;
}

function rubberDuck(): Group {
  const duck = new Group();
  const yellow = new MeshStandardMaterial({
    color: "#ffd600",
    roughness: 0.35,
  });
  const body = new Mesh(new SphereGeometry(1, 20, 14), yellow);
  body.scale.set(1.2, 0.8, 1.5);
  body.position.y = 0.7;
  const head = new Mesh(new SphereGeometry(0.6, 18, 12), yellow);
  head.position.set(0, 1.75, 0.8);
  const beak = new Mesh(new ConeGeometry(0.25, 0.6, 10), new MeshStandardMaterial({ color: "#ff8f00" }));
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 1.65, 1.45);

  for (const side of [-1, 1]) {
    const eye = new Mesh(new SphereGeometry(0.1, 8, 6), new MeshStandardMaterial({ color: "#111111" }));
    eye.position.set(side * 0.28, 1.9, 1.3);
    duck.add(eye);
  }

  for (const part of [body, head, beak]) {
    part.castShadow = true;
    duck.add(part);
  }

  return duck;
}
