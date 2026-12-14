import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";
import { trackHalfWidth, wallDistance, type Track } from "./track";

const groundSize = 900;
const treeCount = 260;
const duckCount = 6;

export function createScenery(track: Track): Group {
  const group = new Group();
  const random = seededRandom(7);

  const ground = new Mesh(
    new PlaneGeometry(groundSize, groundSize),
    new MeshStandardMaterial({ color: "#7cb352", roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  group.add(tyreWalls(track));

  const freeSpot = (clearance: number) => {
    for (;;) {
      const x = (random() - 0.5) * groundSize * 0.7;
      const z = (random() - 0.5) * groundSize * 0.6;

      if (
        distanceToTrack(track, x, z) >
        trackHalfWidth + wallDistance + clearance
      )
        return new Vector3(x, 0, z);
    }
  };

  group.add(
    trees(
      Array.from({ length: treeCount }, () => freeSpot(4)),
      random,
    ),
  );

  for (let index = 0; index < duckCount; index++) {
    const duck = rubberDuck();
    duck.position.copy(freeSpot(14));
    duck.rotation.y = random() * Math.PI * 2;
    duck.scale.setScalar(4 + random() * 5);
    group.add(duck);
  }

  for (let index = 0; index < 14; index++) {
    const cloud = puffyCloud(random);
    cloud.position.set(
      (random() - 0.5) * 700,
      60 + random() * 40,
      (random() - 0.5) * 600,
    );
    group.add(cloud);
  }

  return group;
}

function tyreWalls(track: Track): InstancedMesh {
  const spacing = Math.max(1, Math.round(2 * track.samplesPerUnit));
  const count = Math.floor(track.sampleCount / spacing) * 2;
  const tyres = new InstancedMesh(
    new CylinderGeometry(0.9, 0.9, 1.3, 12),
    new MeshStandardMaterial({ roughness: 0.9 }),
    count,
  );
  const matrix = new Matrix4();
  const colors = [
    new Color("#1d1d1d"),
    new Color("#d9342b"),
    new Color("#f2f2f2"),
  ];
  let instance = 0;

  for (
    let index = 0;
    index + spacing <= track.sampleCount && instance < count;
    index += spacing
  ) {
    const sample = track.samples[index]!;

    for (const side of [-1, 1]) {
      const lateral = side * (trackHalfWidth + wallDistance + 0.9);
      matrix.makeTranslation(
        sample.point.x + sample.right.x * lateral,
        0.65,
        sample.point.z + sample.right.z * lateral,
      );
      tyres.setMatrixAt(instance, matrix);
      tyres.setColorAt(
        instance,
        colors[(index / spacing) % 4 === 0 ? 1 + (instance % 2) : 0]!,
      );
      instance++;
    }
  }

  tyres.count = instance;
  tyres.castShadow = true;
  tyres.receiveShadow = true;
  return tyres;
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
  const greens = [
    new Color("#2e7d32"),
    new Color("#388e3c"),
    new Color("#558b2f"),
    new Color("#1b5e20"),
  ];
  const matrix = new Matrix4();
  const rotation = new Quaternion();

  spots.forEach((spot, index) => {
    const size = 0.8 + random() * 0.9;
    const scale = new Vector3(size, size, size);
    matrix.compose(new Vector3(spot.x, 1.5 * size, spot.z), rotation, scale);
    trunks.setMatrixAt(index, matrix);
    matrix.compose(new Vector3(spot.x, 5.5 * size, spot.z), rotation, scale);
    crowns.setMatrixAt(index, matrix);
    crowns.setColorAt(index, greens[index % greens.length]!);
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

function puffyCloud(random: () => number): Group {
  const cloud = new Group();
  const material = new MeshStandardMaterial({
    color: "#ffffff",
    roughness: 1,
    emissive: "#ffffff",
    emissiveIntensity: 0.3,
  });

  for (let puff = 0; puff < 5; puff++) {
    const mesh = new Mesh(
      new SphereGeometry(6 + random() * 5, 12, 10),
      material,
    );
    mesh.position.set(puff * 8 - 16, random() * 3, (random() - 0.5) * 8);
    cloud.add(mesh);
  }

  return cloud;
}

function distanceToTrack(track: Track, x: number, z: number): number {
  let nearest = Infinity;

  for (let index = 0; index < track.sampleCount; index += 5) {
    const point = track.samples[index]!.point;
    nearest = Math.min(nearest, Math.hypot(point.x - x, point.z - z));
  }

  return nearest;
}

/** Same scenery on every visit. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}
