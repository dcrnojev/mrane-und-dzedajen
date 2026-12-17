import {
  BoxGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NearestFilter,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  type BufferGeometry,
  type Material,
} from "three";

// Models are built facing +x, so `rotation.y = -facing` turns them towards a facing angle.

function part(geometry: BufferGeometry, material: Material, x: number, y: number, z: number): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  return mesh;
}

const lambert = (color: string) => new MeshLambertMaterial({ color });

export interface CharacterModel {
  root: Group;
  /** Bobbed up and down while walking. */
  body: Group;
}

export function createThiefModel(): CharacterModel & { lump: Mesh } {
  const root = new Group();
  const body = new Group();
  root.add(body);

  const hoodie = lambert("#2f3b2c");
  body.add(part(new BoxGeometry(0.34, 0.62, 0.5), hoodie, 0, 0.55, 0));
  body.add(part(new BoxGeometry(0.3, 0.3, 0.3), lambert("#d9a77c"), 0.02, 1.0, 0));
  body.add(part(new BoxGeometry(0.34, 0.16, 0.34), lambert("#151515"), 0, 1.18, 0));
  body.add(part(new BoxGeometry(0.06, 0.08, 0.22), lambert("#151515"), 0.17, 1.02, 0));
  body.add(part(new BoxGeometry(0.22, 0.36, 0.4), lambert("#5a4632"), -0.26, 0.62, 0));
  const legs = lambert("#22252c");
  body.add(part(new BoxGeometry(0.2, 0.3, 0.16), legs, 0, 0.15, 0.13));
  body.add(part(new BoxGeometry(0.2, 0.3, 0.16), legs, 0, 0.15, -0.13));

  const lump = part(new IcosahedronGeometry(0.24, 0), lambert("#fbf6ee"), -0.3, 1.0, 0);
  lump.visible = false;
  body.add(lump);
  return { root, body, lump };
}

export function createGuardModel(): CharacterModel {
  const root = new Group();
  const body = new Group();
  root.add(body);

  body.add(part(new BoxGeometry(0.38, 0.66, 0.54), lambert("#2b4a7e"), 0, 0.6, 0));
  body.add(part(new BoxGeometry(0.32, 0.32, 0.32), lambert("#e0b48f"), 0, 1.08, 0));
  body.add(part(new BoxGeometry(0.4, 0.1, 0.4), lambert("#16233d"), 0.04, 1.27, 0));
  body.add(part(new BoxGeometry(0.16, 0.04, 0.36), lambert("#16233d"), 0.22, 1.23, 0));
  body.add(part(new BoxGeometry(0.4, 0.08, 0.56), lambert("#c7a43c"), 0, 0.33, 0));
  const torch = part(new CylinderGeometry(0.05, 0.07, 0.3, 6), lambert("#3b3b3b"), 0.3, 0.7, 0.24);
  torch.rotation.z = -Math.PI / 2;
  body.add(torch);
  body.add(part(new SphereGeometry(0.07, 6, 4), new MeshBasicMaterial({ color: "#fff3b0" }), 0.46, 0.7, 0.24));
  const legs = lambert("#1a2238");
  body.add(part(new BoxGeometry(0.22, 0.3, 0.18), legs, 0, 0.15, 0.14));
  body.add(part(new BoxGeometry(0.22, 0.3, 0.18), legs, 0, 0.15, -0.14));
  return { root, body };
}

export function createCameraModel(): Group {
  const root = new Group();
  root.add(part(new CylinderGeometry(0.06, 0.06, 2.1, 5), lambert("#5c5c5c"), 0, 1.05, 0));
  const head = new Group();
  head.position.y = 2.15;
  head.add(part(new BoxGeometry(0.5, 0.22, 0.24), lambert("#e8e8e8"), 0.15, 0, 0));
  head.add(part(new SphereGeometry(0.05, 6, 4), new MeshBasicMaterial({ color: "#ff2a2a" }), 0.41, 0.06, 0));
  head.name = "head";
  root.add(head);
  return root;
}

export function createKeyModel(): Group {
  const root = new Group();
  const gold = new MeshLambertMaterial({ color: "#ffd34a", emissive: "#7a5a00" });
  const ring = part(new TorusGeometry(0.14, 0.05, 6, 12), gold, -0.18, 0, 0);
  root.add(ring);
  root.add(part(new BoxGeometry(0.42, 0.07, 0.07), gold, 0.1, 0, 0));
  root.add(part(new BoxGeometry(0.07, 0.14, 0.07), gold, 0.26, -0.08, 0));
  return root;
}

export function createLumpModel(): { root: Group; lump: Mesh } {
  const root = new Group();
  root.add(part(new CylinderGeometry(0.36, 0.42, 0.8, 8), lambert("#6b4a3a"), 0, 0.4, 0));
  root.add(part(new CylinderGeometry(0.42, 0.42, 0.06, 8), lambert("#c9a54d"), 0, 0.82, 0));
  const lump = part(
    new IcosahedronGeometry(0.32, 0),
    new MeshLambertMaterial({ color: "#fff8f0", emissive: "#5c4a52", flatShading: true }),
    0,
    1.22,
    0,
  );
  root.add(lump);
  return { root, lump };
}

export function createBikeModel(): Group {
  const root = new Group();
  const tyre = lambert("#1b1b1b");
  for (const x of [-0.42, 0.42]) {
    root.add(part(new TorusGeometry(0.3, 0.05, 6, 14), tyre, x, 0.32, 0));
  }
  const frame = lambert("#d23a2f");
  const tube = part(new BoxGeometry(0.86, 0.06, 0.06), frame, 0, 0.55, 0);
  tube.rotation.z = 0.15;
  root.add(tube);
  root.add(part(new BoxGeometry(0.06, 0.4, 0.06), frame, -0.15, 0.5, 0));
  root.add(part(new BoxGeometry(0.22, 0.05, 0.12), lambert("#222"), -0.18, 0.74, 0));
  root.add(part(new BoxGeometry(0.05, 0.05, 0.5), lambert("#999"), 0.36, 0.8, 0));
  return root;
}

export function createLampModel(): Group {
  const root = new Group();
  root.add(part(new CylinderGeometry(0.05, 0.07, 2.6, 5), lambert("#2e2e33"), 0, 1.3, 0));
  root.add(part(new SphereGeometry(0.16, 8, 6), new MeshBasicMaterial({ color: "#ffe2a0" }), 0, 2.65, 0));
  return root;
}

export function createExitArrow(): Mesh {
  const arrow = new Mesh(new ConeGeometry(0.22, 0.4, 4), new MeshBasicMaterial({ color: "#7dffb0" }));
  arrow.rotation.x = Math.PI;
  return arrow;
}

function markerTexture(text: string, color: string): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const context = canvas.getContext("2d");
  if (context) {
    context.font = "bold 28px monospace";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineWidth = 5;
    context.strokeStyle = "#111";
    context.strokeText(text, 16, 17);
    context.fillStyle = color;
    context.fillText(text, 16, 17);
  }
  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  return texture;
}

const suspiciousMaterial = new SpriteMaterial({ map: markerTexture("?", "#ffe14a"), depthTest: false });
const alertMaterial = new SpriteMaterial({ map: markerTexture("!", "#ff3b30"), depthTest: false });

export type MarkerKind = "none" | "suspicious" | "alert";

/** The ? or ! that floats over a guard's head. */
export function createMarker(): { sprite: Sprite; show(kind: MarkerKind): void } {
  const sprite = new Sprite(suspiciousMaterial);
  sprite.scale.set(0.9, 0.9, 1);
  sprite.position.y = 2.0;
  sprite.renderOrder = 3;
  sprite.visible = false;
  return {
    sprite,
    show(kind) {
      sprite.visible = kind !== "none";
      sprite.material = kind === "alert" ? alertMaterial : suspiciousMaterial;
    },
  };
}
