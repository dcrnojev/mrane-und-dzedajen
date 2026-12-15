import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
} from "three";
import { poseMatrix } from "../poseMatrix";
import { trackHalfWidth, wallDistance, type Track } from "../track";
import type { TrackTheme } from "../tracks";
import { groundSize, type Placement } from "./placement";

const palmCount = 120;
const frondsPerPalm = 7;
const umbrellaCount = 36;
const sandcastleCount = 10;

/** Where the sand ends and the sea starts: past the track's northern (+z) edge. */
export function shorelineZ(track: Track): number {
  const northernmost = Math.max(
    ...track.samples.map((sample) => sample.point.z),
  );
  return northernmost + trackHalfWidth + wallDistance + 30;
}

/** Palm trees, beach umbrellas with towels, giant sandcastles and the sea. */
export function beachProps(track: Track, placement: Placement): Group {
  const group = new Group();
  group.add(sea(shorelineZ(track)));
  group.add(sandcastles(placement));
  group.add(umbrellas(track.theme, placement));
  group.add(palms(placement));
  return group;
}

function sea(shoreline: number): Group {
  const group = new Group();
  const depth = groundSize / 2 - shoreline;
  const layers = [
    { color: "#cdb27a", from: shoreline - 8, to: shoreline, y: 0.04 },
    { color: "#2ec4d6", from: shoreline, to: shoreline + depth, y: 0.08 },
    { color: "#ffffff", from: shoreline, to: shoreline + 1.6, y: 0.1 },
  ];

  for (const layer of layers) {
    const strip = new Mesh(
      new PlaneGeometry(groundSize, layer.to - layer.from),
      new MeshStandardMaterial({
        color: layer.color,
        roughness: layer.color === "#2ec4d6" ? 0.25 : 0.9,
      }),
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, layer.y, (layer.from + layer.to) / 2);
    strip.receiveShadow = true;
    group.add(strip);
  }

  return group;
}

function palms(placement: Placement): Group {
  const { random } = placement;
  const group = new Group();
  const trunks = new InstancedMesh(
    new CylinderGeometry(0.3, 0.5, 1, 7).translate(0, 0.5, 0),
    new MeshStandardMaterial({ color: "#9c7a4c", roughness: 1 }),
    palmCount,
  );
  const fronds = new InstancedMesh(
    new SphereGeometry(1, 8, 5).scale(0.6, 0.08, 2.5).translate(0, 0, 2.3),
    new MeshStandardMaterial({ roughness: 0.8 }),
    palmCount * frondsPerPalm,
  );
  const coconuts = new InstancedMesh(
    new SphereGeometry(0.32, 8, 6),
    new MeshStandardMaterial({ color: "#6b4a2b" }),
    palmCount * 3,
  );
  const greens = ["#2f9e44", "#37b24d", "#2b8a3e", "#40c057"].map(
    (hex) => new Color(hex),
  );

  for (let palm = 0; palm < palmCount; palm++) {
    const spot = placement.freeSpot(4);
    const height = 6 + random() * 4;
    const leanAngle = 0.12 + random() * 0.25;
    const yaw = random() * Math.PI * 2;

    trunks.setMatrixAt(
      palm,
      poseMatrix({
        position: [spot.x, 0, spot.z],
        rotation: [leanAngle, yaw, 0],
        scale: [1, height, 1],
      }),
    );

    const topX = spot.x + Math.sin(leanAngle) * Math.sin(yaw) * height;
    const topY = Math.cos(leanAngle) * height;
    const topZ = spot.z + Math.sin(leanAngle) * Math.cos(yaw) * height;
    const green = greens[palm % greens.length] ?? new Color();

    for (let frond = 0; frond < frondsPerPalm; frond++) {
      const index = palm * frondsPerPalm + frond;
      fronds.setMatrixAt(
        index,
        poseMatrix({
          position: [topX, topY, topZ],
          rotation: [
            0.35 + random() * 0.3,
            (frond / frondsPerPalm) * Math.PI * 2 + random() * 0.4,
            0,
          ],
        }),
      );
      fronds.setColorAt(index, green);
    }

    for (let coconut = 0; coconut < 3; coconut++) {
      const angle = (coconut / 3) * Math.PI * 2 + yaw;
      coconuts.setMatrixAt(
        palm * 3 + coconut,
        poseMatrix({
          position: [
            topX + Math.sin(angle) * 0.45,
            topY - 0.35,
            topZ + Math.cos(angle) * 0.45,
          ],
        }),
      );
    }
  }

  for (const mesh of [trunks, fronds, coconuts]) {
    mesh.castShadow = true;
    group.add(mesh);
  }

  return group;
}

function umbrellas(theme: TrackTheme, placement: Placement): Group {
  const { random } = placement;
  const group = new Group();
  const poles = new InstancedMesh(
    new CylinderGeometry(0.06, 0.06, 2.8, 6).translate(0, 1.4, 0),
    new MeshStandardMaterial({ color: "#f5f5f5" }),
    umbrellaCount,
  );
  const canopies = new InstancedMesh(
    new ConeGeometry(1.9, 0.8, 12),
    new MeshStandardMaterial({ roughness: 0.7 }),
    umbrellaCount,
  );
  const towels = new InstancedMesh(
    new BoxGeometry(1.1, 0.05, 2.1),
    new MeshStandardMaterial({ roughness: 1 }),
    umbrellaCount,
  );
  const color = new Color();
  const pick = () =>
    theme.flagColors[Math.floor(random() * theme.flagColors.length)] ??
    "#ffffff";

  for (let umbrella = 0; umbrella < umbrellaCount; umbrella++) {
    const spot = placement.freeSpot(3);
    const tilt = (random() - 0.5) * 0.3;
    const yaw = random() * Math.PI * 2;
    poles.setMatrixAt(
      umbrella,
      poseMatrix({ position: [spot.x, 0, spot.z], rotation: [tilt, yaw, 0] }),
    );
    canopies.setMatrixAt(
      umbrella,
      poseMatrix({
        position: [
          spot.x + Math.sin(tilt) * Math.sin(yaw) * 2.9,
          2.9,
          spot.z + Math.sin(tilt) * Math.cos(yaw) * 2.9,
        ],
        rotation: [tilt, yaw, 0],
      }),
    );
    canopies.setColorAt(umbrella, color.set(pick()));
    towels.setMatrixAt(
      umbrella,
      poseMatrix({
        position: [
          spot.x + Math.cos(yaw) * 1.4,
          0.03,
          spot.z - Math.sin(yaw) * 1.4,
        ],
        rotation: [0, yaw, 0],
      }),
    );
    towels.setColorAt(umbrella, color.set(pick()));
    placement.reserve(spot.x, spot.z, 3);
  }

  for (const mesh of [poles, canopies]) {
    mesh.castShadow = true;
    group.add(mesh);
  }

  towels.receiveShadow = true;
  group.add(towels);
  return group;
}

/** Giant castles: a block keep with a round tower and cone roof at each corner. */
function sandcastles(placement: Placement): Group {
  const { random } = placement;
  const group = new Group();
  const sand = new MeshStandardMaterial({ color: "#d9bc78", roughness: 1 });
  const keeps = new InstancedMesh(
    new BoxGeometry(3, 1.6, 3),
    sand,
    sandcastleCount,
  );
  const towers = new InstancedMesh(
    new CylinderGeometry(0.55, 0.65, 2.6, 10),
    sand,
    sandcastleCount * 4,
  );
  const roofs = new InstancedMesh(
    new ConeGeometry(0.75, 1, 10),
    sand,
    sandcastleCount * 4,
  );
  const castle = new Matrix4();
  const part = new Matrix4();

  for (let index = 0; index < sandcastleCount; index++) {
    const spot = placement.freeSpot(10);
    const size = 2 + random() * 2;
    poseMatrix(
      {
        position: [spot.x, 0, spot.z],
        rotation: [0, random() * Math.PI * 2, 0],
        scale: size,
      },
      castle,
    );
    keeps.setMatrixAt(
      index,
      part.multiplyMatrices(castle, poseMatrix({ position: [0, 0.8, 0] })),
    );

    for (let corner = 0; corner < 4; corner++) {
      const x = corner % 2 === 0 ? -1.5 : 1.5;
      const z = corner < 2 ? -1.5 : 1.5;
      towers.setMatrixAt(
        index * 4 + corner,
        part.multiplyMatrices(castle, poseMatrix({ position: [x, 1.3, z] })),
      );
      roofs.setMatrixAt(
        index * 4 + corner,
        part.multiplyMatrices(castle, poseMatrix({ position: [x, 3.1, z] })),
      );
    }

    placement.reserve(spot.x, spot.z, 3 * size);
  }

  for (const mesh of [keeps, towers, roofs]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return group;
}
