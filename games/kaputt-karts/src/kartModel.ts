import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  EquirectangularReflectionMapping,
  Group,
  Mesh,
  MeshStandardMaterial,
  MeshBasicMaterial,
  PlaneGeometry,
  Object3D,
  SphereGeometry,
  Vector3,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import type { Outfit } from "./progress";
import { canvasTexture } from "./canvasTexture";
import roadsterUrl from "../assets/roadster.glb";

export type HatStyle = "helmet" | "party" | "top" | "propeller" | "crown";

interface Pupil {
  mesh: Object3D;
  rest: Vector3;
}

export interface KartModel {
  driver: Object3D;
  frame: Group;
  contactShadow: Object3D;
  exhausts: Object3D[];
  pupils: Pupil[];
  propeller: Object3D | null;
  root: Group;
  wheels: Object3D[];
}

const wheelRadius = 0.46;

// Broad highlights give the curved panels a readable silhouette even against a flat sky.
function paintReflections() {
  const map = canvasTexture(512, 256, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, "#41618c");
    sky.addColorStop(0.46, "#6282a0");
    sky.addColorStop(0.5, "#303540");
    sky.addColorStop(0.62, "#151623");
    sky.addColorStop(1, "#613f36");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = "#fffef4";
    for (let x = 0; x < 512; x += 128) {
      ctx.fillRect(x + 8, 55, 88, 14);
      ctx.fillRect(x + 13, 77, 69, 3);
      ctx.fillRect(x + 91, 92, 8, 35);
    }
  });
  map.mapping = EquirectangularReflectionMapping;
  return map;
}

export async function loadRoadster(): Promise<Group> {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(roadsterUrl);
  const reflections = paintReflections();
  scene.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    part.castShadow = true;
    const finish = part.material;
    if (finish instanceof MeshStandardMaterial && ["Enamel", "Helmet", "Polished", "Visor"].includes(finish.name)) {
      finish.envMap = reflections;
      finish.envMapIntensity = 2.1;
    }
  });
  scene.add(contactShadow());
  return scene;
}

function contactShadow() {
  // Soft contact under the chassis and each tyre, including when shadow maps are off.
  const texture = canvasTexture(128, 128, (ctx) => {
    function shade(x: number, y: number, w: number, h: number) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(w, h);
      const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      gradient.addColorStop(0, "#090421cc");
      gradient.addColorStop(0.52, "#09042188");
      gradient.addColorStop(1, "#09042100");
      ctx.fillStyle = gradient;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    shade(64, 64, 53, 64);
    for (const x of [30, 98]) for (const y of [30, 98]) shade(x, y, 19, 17);
  });
  const contact = new Mesh(
    new PlaneGeometry(3.84, 3.84),
    new MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.name = "Contact";
  contact.position.y = 0.045;
  return contact;
}

export function buildKartModel(template: Group, color: string, hat: HatStyle, outfit?: Outfit): KartModel {
  const frame = template.clone();
  const root = new Group().add(frame);
  function part(name: string): Object3D {
    const object = root.getObjectByName(name);
    if (!object) throw new Error(`Roadster missing part ${name}`);
    return object;
  }

  // Clones share geometry and finishes. Only the livery changes per racer.
  const finishes = new Map<string, MeshStandardMaterial>();
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const material = object.material;
    if (!(material instanceof MeshStandardMaterial)) return;
    const { name } = material;
    if (name !== "Enamel" && (name !== "Helmet" || hat === "helmet")) return;
    let finish = finishes.get(name);
    if (!finish) {
      finish = material.clone();
      finish.color.set(color);
      finishes.set(name, finish);
    }
    object.material = finish;
  });

  const wheels = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"].map(part);
  for (const wheel of wheels) wheel.rotation.order = "YXZ";
  if (outfit) {
    const accent = new MeshStandardMaterial({ color, metalness: 0.22, roughness: 0.36 });
    const trim = new MeshStandardMaterial({ color: "#16243b", metalness: 0.4, roughness: 0.32 });
    if (outfit.body === "Aero") {
      for (const side of [-1, 1]) addPart(frame, new BoxGeometry(0.1, 0.63, 0.24), trim, 0.71 * side, 1.27, -1.23);
      addPart(frame, new BoxGeometry(2.6, 0.14, 0.56), accent, 0, 1.61, -1.28).rotation.x = 0.12;
      for (const side of [-1, 1]) addPart(frame, new BoxGeometry(0.09, 0.4, 0.65), trim, 1.27 * side, 1.62, -1.28);
    } else if (outfit.body === "Rally") {
      for (const side of [-1, 1]) {
        addPart(frame, new BoxGeometry(0.16, 0.19, 2.45), trim, side * 0.93, 0.53, 0);
        addPart(
          frame,
          new BoxGeometry(0.32, 0.23, 0.17),
          new MeshStandardMaterial({ color: "#fff9ce", emissive: "#ffee66" }),
          0.44 * side,
          1,
          1.47,
        );
      }
      addPart(frame, new BoxGeometry(2.05, 0.21, 0.23), trim, 0, 0.49, 1.61);
    }
    for (const wheel of wheels) {
      if (outfit.wheels === "Monster") wheel.scale.multiplyScalar(1.18);
      if (outfit.wheels !== "Classic") {
        const cap = addPart(
          wheel,
          new CylinderGeometry(0.29, 0.29, 0.12, 14),
          outfit.wheels === "Sport" ? accent : trim,
          Math.sign(wheel.position.x) * 0.24,
          0,
          0,
        );
        cap.rotation.z = Math.PI / 2;
      }
    }
  }
  const pupils = ["Eye_L", "Eye_R"].map(part).map((mesh) => ({ mesh, rest: mesh.position.clone() }));
  return {
    root,
    frame,
    driver: part("Driver"),
    contactShadow: part("Contact"),
    pupils,
    propeller: hat === "helmet" ? null : addHat(part("Hat"), hat),
    wheels,
    exhausts: ["Pipe_L", "Pipe_R"].map(part),
  };
}

export function wheelSpin(distance: number): number {
  return distance / wheelRadius;
}

function addHat(body: Object3D, hat: Exclude<HatStyle, "helmet">): Object3D | null {
  switch (hat) {
    case "party": {
      const cone = addPart(body, new ConeGeometry(0.3, 0.8, 14), new MeshStandardMaterial({ color: "#ff4fa3" }), 0, 0.3, 0);
      cone.rotation.z = 0.25;
      addPart(body, new SphereGeometry(0.1, 8, 6), new MeshStandardMaterial({ color: "#ffe14d" }), -0.17, 0.68, 0);
      return null;
    }
    case "top": {
      const black = new MeshStandardMaterial({
        color: "#151515",
        roughness: 0.5,
      });
      addPart(body, new CylinderGeometry(0.55, 0.55, 0.06, 20), black, 0, -0.05, 0);
      addPart(body, new CylinderGeometry(0.33, 0.33, 0.7, 20), black, 0, 0.3, 0);
      addPart(body, new CylinderGeometry(0.335, 0.335, 0.12, 20), new MeshStandardMaterial({ color: "#c0392b" }), 0, 0.05, 0);
      return null;
    }
    case "propeller": {
      addPart(
        body,
        new SphereGeometry(0.45, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        new MeshStandardMaterial({ color: "#3a7bd5" }),
        0,
        -0.18,
        0,
      );
      const hub = addPart(body, new CylinderGeometry(0.04, 0.04, 0.28, 6), new MeshStandardMaterial({ color: "#ffe14d" }), 0, 0.3, 0);
      const blades = new Group();
      blades.position.set(0, 0.12, 0);
      hub.add(blades);
      addPart(blades, new BoxGeometry(1.1, 0.03, 0.14), new MeshStandardMaterial({ color: "#e74c3c" }), 0, 0, 0);
      return blades;
    }
    case "crown": {
      const gold = new MeshStandardMaterial({
        color: "#ffcf40",
        metalness: 0.6,
        roughness: 0.2,
      });
      addPart(body, new CylinderGeometry(0.36, 0.36, 0.25, 16, 1, true), gold, 0, 0.02, 0);

      for (let spike = 0; spike < 5; spike++) {
        const angle = (spike / 5) * Math.PI * 2;
        addPart(body, new ConeGeometry(0.09, 0.25, 6), gold, Math.sin(angle) * 0.34, 0.26, Math.cos(angle) * 0.34);
      }

      return null;
    }
  }
}

function addPart(parent: Object3D, geometry: BufferGeometry, material: MeshStandardMaterial, x: number, y: number, z: number): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
