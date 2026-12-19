import {
  BoxGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  IcosahedronGeometry,
  InstancedMesh,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NearestFilter,
  Object3D,
  PlaneGeometry,
  PointLight,
  SRGBColorSpace,
  type BufferGeometry,
  type Material,
  type Scene,
} from "three";
import { groundLabels, lampTiles, wallAreas, type TileCoords } from "./level";
import { createLampModel } from "./models";
import type { TileKind, TileMap } from "./map";
import { seededRandom } from "#shared/math/seededRandom";

const pixelsPerTile = 8;
const wallHeight = 2.2;

export interface World {
  /** Removes the locked museum door so the tiles can be walked through. */
  openDoor(): void;
  update(elapsedSeconds: number): void;
}

const groundColors: Record<string, readonly [string, string]> = {
  yard: ["#4b4e57", "#555862"],
  grass: ["#355c34", "#41703d"],
  hole: ["#355c34", "#41703d"],
  path: ["#a89470", "#b6a27c"],
  gravel: ["#7d7569", "#958c7f"],
  floor: ["#8f7f68", "#9c8b73"],
  brine: ["#bcd6d2", "#d7e9e5"],
  fence: ["#4b4e57", "#555862"],
};

export function buildWorld(scene: Scene, map: TileMap): World {
  const random = seededRandom(7);
  scene.add(buildGround(map, random));

  const byKind = new Map<TileKind, TileCoords[]>();
  for (let row = 0; row < map.height; row++) {
    for (let col = 0; col < map.width; col++) {
      const kind = map.kindAt(col, row);
      const list = byKind.get(kind) ?? [];
      list.push([col, row]);
      byKind.set(kind, list);
    }
  }
  const tilesOf = (kind: TileKind) => byKind.get(kind) ?? [];

  const placer = new Object3D();
  function instances(
    geometry: BufferGeometry,
    material: Material | Material[],
    tiles: readonly TileCoords[],
    place: (tile: TileCoords, index: number) => void,
    colorOf?: (tile: TileCoords) => Color,
  ): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, Math.max(tiles.length, 1));
    mesh.count = tiles.length;
    tiles.forEach((tile, index) => {
      placer.position.set(tile[0] + 0.5, 0, tile[1] + 0.5);
      placer.rotation.set(0, 0, 0);
      placer.scale.set(1, 1, 1);
      place(tile, index);
      placer.updateMatrix();
      mesh.setMatrixAt(index, placer.matrix);
      if (colorOf) mesh.setColorAt(index, colorOf(tile));
    });
    scene.add(mesh);
    return mesh;
  }

  // Walls: lighter tops so building outlines read from above.
  const wallSide = new MeshLambertMaterial({ color: "#a8a8a8" });
  const wallTop = new MeshLambertMaterial({ color: "#ffffff" });
  const wallColor = (tile: TileCoords) => {
    const area = [...wallAreas]
      .reverse()
      .find(({ from, to }) => tile[0] >= from[0] && tile[0] <= to[0] && tile[1] >= from[1] && tile[1] <= to[1]);
    return new Color(area?.color ?? "#9a948a").multiplyScalar(0.92 + random() * 0.08);
  };
  instances(
    new BoxGeometry(1, wallHeight, 1),
    [wallSide, wallSide, wallTop, wallSide, wallSide, wallSide],
    tilesOf("wall"),
    () => (placer.position.y = wallHeight / 2),
    wallColor,
  );

  // Chain-link fence: a see-through panel along the run, plus a post.
  const fenceMaterial = new MeshLambertMaterial({ color: "#9aa3ad", transparent: true, opacity: 0.45, side: DoubleSide });
  instances(new PlaneGeometry(1, 1.4), fenceMaterial, tilesOf("fence"), ([col, row]) => {
    placer.position.y = 0.7;
    if (map.kindAt(col, row - 1) === "fence" || map.kindAt(col, row + 1) === "fence") placer.rotation.y = Math.PI / 2;
  });
  instances(new BoxGeometry(0.08, 1.5, 0.08), new MeshLambertMaterial({ color: "#5d646b" }), tilesOf("fence"), () => {
    placer.position.y = 0.75;
    placer.position.x -= 0.5;
  });

  instances(new CylinderGeometry(0.12, 0.16, 1.2, 5), new MeshLambertMaterial({ color: "#4a3426" }), tilesOf("tree"), () => {
    placer.position.y = 0.6;
  });
  instances(new IcosahedronGeometry(0.85, 0), new MeshLambertMaterial({ color: "#2c5530", flatShading: true }), tilesOf("tree"), () => {
    placer.position.y = 1.8 + random() * 0.4;
    placer.rotation.y = random() * Math.PI;
    placer.scale.setScalar(0.9 + random() * 0.35);
  });

  instances(
    new ConeGeometry(0.62, 0.85, 7),
    new MeshLambertMaterial({ color: "#f3f0e8", emissive: "#3b3a40", flatShading: true }),
    tilesOf("saltPile"),
    () => {
      placer.position.y = 0.42;
      placer.rotation.y = random() * Math.PI;
      placer.scale.set(1, 0.85 + random() * 0.4, 1);
    },
  );
  instances(new BoxGeometry(0.88, 0.8, 0.88), new MeshLambertMaterial({ color: "#8d6237" }), tilesOf("crate"), () => {
    placer.position.y = 0.4;
    placer.rotation.y = (random() - 0.5) * 0.3;
  });
  instances(new BoxGeometry(0.8, 0.45, 0.6), new MeshLambertMaterial({ color: "#d3c39b" }), tilesOf("sacks"), () => {
    placer.position.y = 0.23;
    placer.rotation.y = (random() - 0.5) * 0.6;
  });
  instances(new CylinderGeometry(0.3, 0.36, 0.75, 8), new MeshLambertMaterial({ color: "#5b7b8e" }), tilesOf("well"), () => {
    placer.position.y = 0.38;
  });
  instances(new BoxGeometry(0.16, 0.5, 0.7), new MeshLambertMaterial({ color: "#c23b2b" }), tilesOf("well"), () => {
    placer.position.y = 0.95;
  });
  instances(new CylinderGeometry(0.2, 0.2, 1, 8), new MeshLambertMaterial({ color: "#8b9097" }), tilesOf("pipe"), () => {
    placer.position.y = 0.4;
    placer.rotation.z = Math.PI / 2;
  });
  instances(new BoxGeometry(0.92, 1.0, 0.92), new MeshLambertMaterial({ color: "#454d59" }), tilesOf("machine"), () => {
    placer.position.y = 0.5;
  });
  instances(new BoxGeometry(0.95, 0.42, 0.42), new MeshLambertMaterial({ color: "#7a5230" }), tilesOf("bench"), () => {
    placer.position.y = 0.21;
  });
  instances(new BoxGeometry(0.86, 0.5, 0.86), new MeshLambertMaterial({ color: "#5a3d2b" }), tilesOf("showcase"), () => {
    placer.position.y = 0.25;
  });
  instances(
    new BoxGeometry(0.8, 0.5, 0.8),
    new MeshLambertMaterial({ color: "#bfe6f2", transparent: true, opacity: 0.45 }),
    tilesOf("showcase"),
    () => (placer.position.y = 0.75),
  );
  instances(new CylinderGeometry(0.5, 0.62, 9, 10), new MeshLambertMaterial({ color: "#8c3a2c" }), tilesOf("chimney"), () => {
    placer.position.y = 4.5;
  });

  const brineMaterial = new MeshBasicMaterial({ color: "#7fd1c9", transparent: true, opacity: 0.35, depthWrite: false });
  instances(new PlaneGeometry(1, 1), brineMaterial, tilesOf("brine"), () => {
    placer.position.y = 0.03;
    placer.rotation.x = -Math.PI / 2;
  });

  const doorMaterial = new MeshLambertMaterial({ color: "#d3a63c", emissive: "#3d2a00" });
  const doorGeometry = new BoxGeometry(1, wallHeight, 0.4);
  const doors = tilesOf("door").map(([col, row]) => {
    const door = new Mesh(doorGeometry, doorMaterial);
    door.position.set(col + 0.5, wallHeight / 2, row + 0.5);
    scene.add(door);
    return door;
  });

  for (const tile of lampTiles) {
    const lamp = createLampModel();
    lamp.position.set(tile[0] + 0.5, 0, tile[1] + 0.5);
    scene.add(lamp);
    const light = new PointLight("#ffcf87", 9, 9, 1.4);
    light.position.set(tile[0] + 0.5, 2.6, tile[1] + 0.5);
    scene.add(light);
  }

  for (const label of groundLabels) scene.add(createGroundLabel(label.text, label.at[0], label.at[1], label.width));

  let doorOpen = false;
  return {
    openDoor() {
      if (doorOpen) return;
      doorOpen = true;
      for (const door of doors) scene.remove(door);
      doorGeometry.dispose();
      doorMaterial.dispose();
      for (const [col, row] of tilesOf("door")) map.setKind(col, row, "floor");
    },
    update(elapsedSeconds) {
      brineMaterial.opacity = 0.3 + Math.sin(elapsedSeconds * 1.3) * 0.06;
    },
  };
}

/** One canvas, eight pixels per tile, with a little noise per pixel so the ground reads as pixel art. */
function buildGround(map: TileMap, random: () => number): Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = map.width * pixelsPerTile;
  canvas.height = map.height * pixelsPerTile;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2D canvas is not available.");

  for (let row = 0; row < map.height; row++) {
    for (let col = 0; col < map.width; col++) {
      const colors = groundColors[groundKindAt(map, col, row)] ?? groundColors.yard;
      if (!colors) continue;
      for (let py = 0; py < pixelsPerTile; py++) {
        for (let px = 0; px < pixelsPerTile; px++) {
          context.fillStyle = random() < 0.22 ? colors[1] : colors[0];
          context.fillRect(col * pixelsPerTile + px, row * pixelsPerTile + py, 1, 1);
        }
      }
      if (map.kindAt(col, row) === "floor") {
        context.fillStyle = "rgb(0 0 0 / 18%)";
        context.fillRect(col * pixelsPerTile, row * pixelsPerTile, pixelsPerTile, 1);
        context.fillRect(col * pixelsPerTile, row * pixelsPerTile, 1, pixelsPerTile);
      }
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.colorSpace = SRGBColorSpace;
  const ground = new Mesh(new PlaneGeometry(map.width, map.height), new MeshLambertMaterial({ map: texture }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(map.width / 2, 0, map.height / 2);
  return ground;
}

/** What to paint under a tile: obstacles show the ground of the walkable tile beside them. */
function groundKindAt(map: TileMap, col: number, row: number): string {
  const kind = map.kindAt(col, row);
  if (kind in groundColors) return kind;
  for (const [dc, dr] of [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
  ] as const) {
    const neighbour = map.kindAt(col + dc, row + dr);
    if (neighbour in groundColors && neighbour !== "brine") return neighbour;
  }
  return "floor";
}

function createGroundLabel(text: string, x: number, z: number, width: number): Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (context) {
    context.font = "bold 44px monospace";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "rgb(255 255 255 / 55%)";
    context.fillText(text, 256, 34, 500);
  }
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearFilter;
  texture.colorSpace = SRGBColorSpace;
  const label = new Mesh(
    new PlaneGeometry(width, width / 8),
    new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  label.rotation.x = -Math.PI / 2;
  label.position.set(x, 0.02, z);
  return label;
}
