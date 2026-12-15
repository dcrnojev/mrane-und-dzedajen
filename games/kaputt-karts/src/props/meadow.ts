import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type Vector3,
} from "three";
import { poseMatrix } from "../poseMatrix";
import type { Placement } from "./placement";

const treeCount = 260;
const duckCount = 6;

/** Pine trees and giant rubber ducks. */
export function meadowProps(placement: Placement): Group {
  const group = new Group();
  const { random } = placement;

  group.add(
    trees(
      Array.from({ length: treeCount }, () => placement.freeSpot(4)),
      random,
    ),
  );

  for (let index = 0; index < duckCount; index++) {
    const duck = rubberDuck();
    duck.position.copy(placement.freeSpot(14));
    duck.rotation.y = random() * Math.PI * 2;
    duck.scale.setScalar(4 + random() * 5);
    group.add(duck);
  }

  return group;
}

function trees(spots: Vector3[], random: () => number): Group {
  const group = new Group();
  const trunks = new InstancedMesh(
    new CylinderGeometry(0.4, 0.55, 3, 8),
    new MeshStandardMaterial({ color: "#7a5230" }),
    spots.length,
  );
  const crowns = new InstancedMesh(
    new ConeGeometry(2.4, 6, 9),
    new MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 }),
    spots.length,
  );
  const greens = ["#2e7d32", "#388e3c", "#558b2f", "#1b5e20"].map(
    (hex) => new Color(hex),
  );

  spots.forEach((spot, index) => {
    const size = 0.8 + random() * 0.9;
    trunks.setMatrixAt(
      index,
      poseMatrix({ position: [spot.x, 1.5 * size, spot.z], scale: size }),
    );
    crowns.setMatrixAt(
      index,
      poseMatrix({ position: [spot.x, 5.5 * size, spot.z], scale: size }),
    );
    crowns.setColorAt(index, greens[index % greens.length] ?? new Color());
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
  const beak = new Mesh(
    new ConeGeometry(0.25, 0.6, 10),
    new MeshStandardMaterial({ color: "#ff8f00" }),
  );
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 1.65, 1.45);

  for (const side of [-1, 1]) {
    const eye = new Mesh(
      new SphereGeometry(0.1, 8, 6),
      new MeshStandardMaterial({ color: "#111111" }),
    );
    eye.position.set(side * 0.28, 1.9, 1.3);
    duck.add(eye);
  }

  for (const part of [body, head, beak]) {
    part.castShadow = true;
    duck.add(part);
  }

  return duck;
}
