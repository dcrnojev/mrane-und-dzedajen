import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  Vector3,
} from "three";

export type HatStyle = "party" | "top" | "propeller" | "crown";

export interface Pupil {
  mesh: Mesh;
  rest: Vector3;
}

export interface KartModel {
  /** Squashes, leans and tilts; holds everything but the wheels. */
  body: Group;
  pupils: Pupil[];
  /** Spins all the time; only the propeller hat has one. */
  propeller: Object3D | null;
  root: Group;
  wheels: Mesh[];
}

const wheelRadius = 0.45;

export function buildKartModel(color: string, hat: HatStyle): KartModel {
  const root = new Group();
  const body = new Group();
  root.add(body);

  const paint = new MeshStandardMaterial({
    color,
    roughness: 0.45,
    metalness: 0.1,
  });
  const dark = new MeshStandardMaterial({ color: "#222222", roughness: 0.8 });
  const skin = new MeshStandardMaterial({ color: "#f2c9a0", roughness: 0.7 });
  const white = new MeshStandardMaterial({ color: "#ffffff", roughness: 0.3 });

  addPart(body, new BoxGeometry(1.7, 0.55, 2.7), paint, 0, 0.7, 0);
  addPart(body, new BoxGeometry(1.3, 0.4, 0.9), paint, 0, 0.6, 1.6);
  addPart(body, new BoxGeometry(1.9, 0.12, 0.5), dark, 0, 1.45, -1.3);
  addPart(body, new BoxGeometry(0.12, 0.5, 0.12), dark, -0.6, 1.15, -1.3);
  addPart(body, new BoxGeometry(0.12, 0.5, 0.12), dark, 0.6, 1.15, -1.3);

  addPart(body, new CylinderGeometry(0.42, 0.5, 0.8, 12), paint, 0, 1.3, -0.2);
  const headY = 2.05;
  addPart(body, new SphereGeometry(0.5, 20, 16), skin, 0, headY, -0.2);

  const pupils: Pupil[] = [];

  for (const side of [-1, 1]) {
    addPart(
      body,
      new SphereGeometry(0.2, 14, 10),
      white,
      side * 0.2,
      headY + 0.12,
      0.22,
    );
    const pupil = addPart(
      body,
      new SphereGeometry(0.09, 10, 8),
      dark,
      side * 0.2,
      headY + 0.12,
      0.38,
    );
    pupils.push({ mesh: pupil, rest: pupil.position.clone() });
  }

  const propeller = addHat(body, hat, headY + 0.42);

  const wheels: Mesh[] = [];
  const wheelGeometry = new CylinderGeometry(wheelRadius, wheelRadius, 0.4, 16);
  wheelGeometry.rotateZ(Math.PI / 2);

  for (const [x, z] of [
    [-0.95, 1.0],
    [0.95, 1.0],
    [-0.95, -1.0],
    [0.95, -1.0],
  ] as const) {
    wheels.push(addPart(root, wheelGeometry, dark, x, wheelRadius, z));
  }

  return { body, pupils, propeller, root, wheels };
}

export function wheelSpin(distance: number): number {
  return distance / wheelRadius;
}

function addHat(body: Group, hat: HatStyle, y: number): Object3D | null {
  switch (hat) {
    case "party": {
      const cone = addPart(
        body,
        new ConeGeometry(0.3, 0.8, 14),
        new MeshStandardMaterial({ color: "#ff4fa3" }),
        0,
        y + 0.3,
        -0.2,
      );
      cone.rotation.z = 0.25;
      addPart(
        body,
        new SphereGeometry(0.1, 8, 6),
        new MeshStandardMaterial({ color: "#ffe14d" }),
        -0.17,
        y + 0.68,
        -0.2,
      );
      return null;
    }
    case "top": {
      const black = new MeshStandardMaterial({
        color: "#151515",
        roughness: 0.5,
      });
      addPart(
        body,
        new CylinderGeometry(0.55, 0.55, 0.06, 20),
        black,
        0,
        y - 0.05,
        -0.2,
      );
      addPart(
        body,
        new CylinderGeometry(0.33, 0.33, 0.7, 20),
        black,
        0,
        y + 0.3,
        -0.2,
      );
      addPart(
        body,
        new CylinderGeometry(0.335, 0.335, 0.12, 20),
        new MeshStandardMaterial({ color: "#c0392b" }),
        0,
        y + 0.05,
        -0.2,
      );
      return null;
    }
    case "propeller": {
      addPart(
        body,
        new SphereGeometry(0.45, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        new MeshStandardMaterial({ color: "#3a7bd5" }),
        0,
        y - 0.25,
        -0.2,
      );
      const hub = addPart(
        body,
        new CylinderGeometry(0.04, 0.04, 0.25, 6),
        new MeshStandardMaterial({ color: "#ffe14d" }),
        0,
        y + 0.3,
        -0.2,
      );
      const blades = new Group();
      blades.position.set(0, 0.12, 0);
      hub.add(blades);
      addPart(
        blades,
        new BoxGeometry(1.1, 0.03, 0.14),
        new MeshStandardMaterial({ color: "#e74c3c" }),
        0,
        0,
        0,
      );
      return blades;
    }
    case "crown": {
      const gold = new MeshStandardMaterial({
        color: "#f5c542",
        metalness: 0.7,
        roughness: 0.3,
      });
      addPart(
        body,
        new CylinderGeometry(0.36, 0.36, 0.25, 16, 1, true),
        gold,
        0,
        y + 0.02,
        -0.2,
      );

      for (let spike = 0; spike < 5; spike++) {
        const angle = (spike / 5) * Math.PI * 2;
        addPart(
          body,
          new ConeGeometry(0.09, 0.25, 6),
          gold,
          Math.sin(angle) * 0.34,
          y + 0.26,
          -0.2 + Math.cos(angle) * 0.34,
        );
      }

      return null;
    }
  }
}

function addPart(
  parent: Object3D,
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
