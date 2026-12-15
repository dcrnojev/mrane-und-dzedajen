import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  SphereGeometry,
} from "three";
import { poseMatrix, type Triple } from "../poseMatrix";
import type { Placement } from "./placement";

const pineCount = 240;
const tiersPerPine = 3;
const snowmanCount = 8;
const moundCount = 60;

/** Snow-capped pines, giant snowmen and snowdrifts. */
export function snowProps(placement: Placement): Group {
  const group = new Group();
  group.add(snowmen(placement));
  group.add(pines(placement));
  group.add(mounds(placement));
  return group;
}

function pines(placement: Placement): Group {
  const { random } = placement;
  const group = new Group();
  const trunks = new InstancedMesh(
    new CylinderGeometry(0.35, 0.5, 2.4, 7),
    new MeshStandardMaterial({ color: "#6b4a2f" }),
    pineCount,
  );
  const tiers = new InstancedMesh(
    new ConeGeometry(2.4, 3.2, 9),
    new MeshStandardMaterial({ roughness: 0.9 }),
    pineCount * tiersPerPine,
  );
  // Same slope as a tier and raised slightly above its tip, so it covers only the top of the tier.
  const caps = new InstancedMesh(
    new ConeGeometry(1.16, 1.55, 9),
    new MeshStandardMaterial({ color: "#f7fbff", roughness: 0.8 }),
    pineCount * tiersPerPine,
  );
  const greens = ["#1f5f3a", "#25704a", "#1a5233", "#2d6e4e"].map(
    (hex) => new Color(hex),
  );

  for (let pine = 0; pine < pineCount; pine++) {
    const spot = placement.freeSpot(4);
    const size = 0.8 + random() * 0.9;
    const yaw = random() * Math.PI * 2;
    trunks.setMatrixAt(
      pine,
      poseMatrix({ position: [spot.x, 1.2 * size, spot.z], scale: size }),
    );

    for (let tier = 0; tier < tiersPerPine; tier++) {
      const tierScale = size * (1 - tier * 0.22);
      const centreY = size * (3.4 + tier * 1.9);
      const index = pine * tiersPerPine + tier;
      tiers.setMatrixAt(
        index,
        poseMatrix({
          position: [spot.x, centreY, spot.z],
          rotation: [0, yaw, 0],
          scale: tierScale,
        }),
      );
      tiers.setColorAt(index, greens[pine % greens.length] ?? new Color());
      caps.setMatrixAt(
        index,
        poseMatrix({
          position: [spot.x, centreY + 0.925 * tierScale, spot.z],
          rotation: [0, yaw, 0],
          scale: tierScale,
        }),
      );
    }
  }

  for (const mesh of [trunks, tiers, caps]) {
    mesh.castShadow = true;
    group.add(mesh);
  }

  return group;
}

/** Three stacked balls with coal eyes and buttons, a carrot nose and a top hat. */
function snowmen(placement: Placement): Group {
  const { random } = placement;
  const group = new Group();
  const ballsPerSnowman = 7;
  const balls = new InstancedMesh(
    new SphereGeometry(1, 18, 12),
    new MeshStandardMaterial({ roughness: 0.85 }),
    snowmanCount * ballsPerSnowman,
  );
  const noses = new InstancedMesh(
    new ConeGeometry(0.1, 0.6, 8).rotateX(Math.PI / 2),
    new MeshStandardMaterial({ color: "#f77f00" }),
    snowmanCount,
  );
  const hats = new InstancedMesh(
    new CylinderGeometry(1, 1, 1, 14),
    new MeshStandardMaterial({ color: "#1c1c22" }),
    snowmanCount * 2,
  );
  const snow = new Color("#f7fbff");
  const coal = new Color("#1c1c22");
  const ballParts: { color: Color; position: Triple; scale: number }[] = [
    { color: snow, position: [0, 1, 0], scale: 1.05 },
    { color: snow, position: [0, 2.45, 0], scale: 0.75 },
    { color: snow, position: [0, 3.55, 0], scale: 0.52 },
    { color: coal, position: [-0.2, 3.72, 0.44], scale: 0.07 },
    { color: coal, position: [0.2, 3.72, 0.44], scale: 0.07 },
    { color: coal, position: [0, 2.65, 0.72], scale: 0.08 },
    { color: coal, position: [0, 2.3, 0.74], scale: 0.08 },
  ];
  const body = new Matrix4();
  const part = new Matrix4();

  for (let snowman = 0; snowman < snowmanCount; snowman++) {
    const spot = placement.freeSpot(14);
    poseMatrix(
      {
        position: [spot.x, 0, spot.z],
        rotation: [0, random() * Math.PI * 2, 0],
        scale: 2.5 + random() * 2,
      },
      body,
    );

    ballParts.forEach((ball, index) => {
      const instance = snowman * ballsPerSnowman + index;
      balls.setMatrixAt(
        instance,
        part.multiplyMatrices(
          body,
          poseMatrix({ position: ball.position, scale: ball.scale }),
        ),
      );
      balls.setColorAt(instance, ball.color);
    });

    noses.setMatrixAt(
      snowman,
      part.multiplyMatrices(body, poseMatrix({ position: [0, 3.55, 0.75] })),
    );
    hats.setMatrixAt(
      snowman * 2,
      part.multiplyMatrices(
        body,
        poseMatrix({ position: [0, 3.98, 0], scale: [0.62, 0.06, 0.62] }),
      ),
    );
    hats.setMatrixAt(
      snowman * 2 + 1,
      part.multiplyMatrices(
        body,
        poseMatrix({ position: [0, 4.3, 0], scale: [0.38, 0.62, 0.38] }),
      ),
    );
    placement.reserve(spot.x, spot.z, 5);
  }

  for (const mesh of [balls, noses, hats]) {
    mesh.castShadow = true;
    group.add(mesh);
  }

  return group;
}

/** Low, half-buried drifts that break up the flat snowfield. */
function mounds(placement: Placement): InstancedMesh {
  const { random } = placement;
  const drifts = new InstancedMesh(
    new SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new MeshStandardMaterial({ color: "#eef3f9", roughness: 0.95 }),
    moundCount,
  );

  for (let index = 0; index < moundCount; index++) {
    const spot = placement.freeSpot(3);
    const width = 3 + random() * 6;
    drifts.setMatrixAt(
      index,
      poseMatrix({
        position: [spot.x, 0, spot.z],
        rotation: [0, random() * Math.PI, 0],
        scale: [width, 0.8 + random() * 1.4, width * (0.5 + random() * 0.4)],
      }),
    );
  }

  drifts.receiveShadow = true;
  return drifts;
}
