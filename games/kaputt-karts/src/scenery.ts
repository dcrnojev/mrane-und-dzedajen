import {
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SphereGeometry,
} from "three";
import { canvasTexture, paintSpeckledSurface } from "./canvasTexture";
import { createCoastScenery } from "./props/coast";
import { createEmbankments } from "./props/embankments";
import { meadowProps } from "./props/meadow";
import { createPlacement, groundSize } from "./props/placement";
import { snowProps } from "./props/snow";
import { createTrackside } from "./props/trackside";
import { seededRandom } from "#shared/math/seededRandom";
import { trackHalfWidth, wallDistance, type Track } from "./track";
import type { TrackTheme } from "./tracks";

/** Width of ground one tile of the grass, sand or snow texture covers. */
const groundTileSize = 6;
const cloudCount = 14;

export interface Scenery {
  /** Moves whatever the scenery animates, such as the sea; call once per frame. */
  animate(deltaSeconds: number): void;
  root: Group;
}

export async function createScenery(track: Track): Promise<Scenery> {
  const group = new Group();
  const { theme } = track;
  const random = seededRandom(7);
  let animate = (_deltaSeconds: number) => {};

  if (theme.props === "coast") {
    const coast = await createCoastScenery(track);
    group.add(coast.root);
    animate = coast.animate;
  } else {
    const placement = createPlacement(track, random);
    group.add(ground(theme));
    if (track.elevated) group.add(createEmbankments(track, embankmentMaterial(theme)));
    group.add(tyreWalls(track));
    group.add(createTrackside(track, placement));
    group.add(theme.props === "meadow" ? meadowProps(placement) : snowProps(placement));
  }

  for (let index = 0; index < cloudCount; index++) {
    const cloud = puffyCloud(random);
    cloud.position.set((random() - 0.5) * 700, 60 + random() * 40, (random() - 0.5) * 600);
    group.add(cloud);
  }

  return { animate, root: group };
}

function groundTexture(theme: TrackTheme) {
  const texture = canvasTexture(256, 256, (context) => paintSpeckledSurface(context, theme.ground, 2600, 7, seededRandom(5)));
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function ground(theme: TrackTheme): Mesh {
  const texture = groundTexture(theme);
  texture.repeat.setScalar(groundSize / groundTileSize);

  const mesh = new Mesh(new PlaneGeometry(groundSize, groundSize), new MeshStandardMaterial({ map: texture, roughness: 1 }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return mesh;
}

/** The ground's look for slopes whose texture coordinates are world x and z. */
function embankmentMaterial(theme: TrackTheme): MeshStandardMaterial {
  const texture = groundTexture(theme);
  texture.repeat.setScalar(1 / groundTileSize);
  return new MeshStandardMaterial({ map: texture, roughness: 1, side: DoubleSide });
}

function tyreWalls(track: Track): InstancedMesh {
  const spacing = Math.max(1, Math.round(2 * track.samplesPerUnit));
  const count = Math.floor(track.sampleCount / spacing) * 2;
  const tyres = new InstancedMesh(new CylinderGeometry(0.9, 0.9, 1.3, 12), new MeshStandardMaterial({ roughness: 0.9 }), count);
  const matrix = new Matrix4();
  const [plain, firstAccent, secondAccent] = track.theme.wallColors.map((hex) => new Color(hex));
  let instance = 0;

  for (let index = 0; index + spacing <= track.sampleCount && instance < count; index += spacing) {
    const sample = track.samples[index];

    if (!sample) continue;

    for (const side of [-1, 1]) {
      const lateral = side * (trackHalfWidth + wallDistance + 0.9);
      matrix.makeTranslation(sample.point.x + sample.right.x * lateral, sample.point.y + 0.65, sample.point.z + sample.right.z * lateral);
      tyres.setMatrixAt(instance, matrix);
      const color = (index / spacing) % 4 !== 0 ? plain : instance % 2 === 0 ? firstAccent : secondAccent;

      if (color) tyres.setColorAt(instance, color);

      instance++;
    }
  }

  tyres.count = instance;
  tyres.castShadow = true;
  tyres.receiveShadow = true;
  return tyres;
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
    const mesh = new Mesh(new SphereGeometry(6 + random() * 5, 12, 10), material);
    mesh.position.set(puff * 8 - 16, random() * 3, (random() - 0.5) * 8);
    cloud.add(mesh);
  }

  return cloud;
}
