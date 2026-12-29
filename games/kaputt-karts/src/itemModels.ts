import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
  type Object3D,
  type Scene,
} from "three";

type ItemModel = "jelly" | "oil" | "rocket" | "tornado" | "emp" | "shield" | "magnet";

export function createItemModels(scene: Scene) {
  // Pool by peak simultaneous uses. Clones reuse the first model's geometry and materials throughout the race.
  const pools = new Map<ItemModel, Object3D[]>();
  return (kind: ItemModel): Object3D => {
    const pool = pools.get(kind) ?? [];
    const idle = pool.find((node) => !node.visible);
    if (idle) {
      idle.visible = true;
      return idle;
    }

    const node = pool[0]?.clone() ?? build(kind);
    pool.push(node);
    pools.set(kind, pool);
    scene.add(node);
    return node;
  };
}

function build(kind: ItemModel): Object3D {
  switch (kind) {
    case "jelly": {
      const dome = new Mesh(
        new SphereGeometry(1, 16, 10),
        new MeshStandardMaterial({ color: "#4cd964", roughness: 0.15, transparent: true, opacity: 0.85 }),
      );
      dome.castShadow = true;
      return dome;
    }
    case "oil": {
      const slick = new Group();
      const oil = new Mesh(new SphereGeometry(1, 18, 8), new MeshStandardMaterial({ color: "#1d1043", roughness: 0.06 }));
      oil.scale.set(2.4, 0.1, 1.8);
      const sheen = new Mesh(new RingGeometry(0.82, 1, 24, 1, 0.3, 3.7).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#b088ff" }));
      sheen.position.y = 0.09;
      sheen.scale.set(1.7, 1, 1.3);
      slick.add(oil, sheen);
      return slick;
    }
    case "rocket": {
      const rocket = new Group();
      const red = new MeshStandardMaterial({ color: "#ff1835" });
      const body = new Mesh(new CylinderGeometry(0.44, 0.45, 1.6, 12).rotateX(Math.PI / 2), new MeshStandardMaterial({ color: "#fffdeb" }));
      const nose = new Mesh(new ConeGeometry(0.46, 0.87, 12).rotateX(Math.PI / 2), red);
      nose.position.z = 1.2;
      const fins = new Mesh(new BoxGeometry(1.6, 0.2, 0.56), red);
      fins.position.z = -0.5;
      const flame = new Mesh(new ConeGeometry(0.35, 1.2, 10).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#ffbc18" }));
      flame.position.z = -1.32;
      rocket.add(body, nose, fins, flame);
      return rocket;
    }
    case "tornado": {
      const funnel = new Group();
      const core = new Mesh(
        new CylinderGeometry(2.85, 0.35, 5, 14),
        new MeshBasicMaterial({ color: "#83b3ff", transparent: true, opacity: 0.54, depthWrite: false }),
      );
      core.position.y = 2.5;
      funnel.add(core);
      const wind = new MeshBasicMaterial({ color: "#dbfaff" });
      for (let i = 0; i < 4; i++) {
        const ring = new Mesh(new TorusGeometry(0.94 + i * 0.58, 0.12, 5, 20, 5.1), wind);
        ring.rotation.set(Math.PI / 2 - 0.19, 0, i * 1.6);
        ring.position.y = 1 + i * 1.15;
        funnel.add(ring);
      }
      return funnel;
    }
    case "emp":
      return new Mesh(
        new RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ color: "#91f9ff", transparent: true, opacity: 0.74, depthWrite: false }),
      );
    case "shield": {
      const bubble = new Mesh(
        new SphereGeometry(2.12, 20, 10),
        new MeshStandardMaterial({ color: "#50e9ff", transparent: true, opacity: 0.24, roughness: 0.23, depthWrite: false }),
      );
      bubble.add(new Mesh(new TorusGeometry(2.09, 0.045, 5, 32).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: "#bafaff" })));
      return bubble;
    }
    case "magnet":
      return new Mesh(new TorusGeometry(1.8, 0.13, 5, 28, 4.6).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: "#fe5080" }));
  }
}
