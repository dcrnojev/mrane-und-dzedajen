import {
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
} from "three";
import { canvasTexture, paintSpeckledSurface } from "./canvasTexture";
import { createCoastScenery } from "./props/coast";
import { horizon } from "./props/horizon";
import { meadowProps } from "./props/meadow";
import { createPlacement, groundSize } from "./props/placement";
import { snowProps } from "./props/snow";
import { createTrackside } from "./props/trackside";
import { vergeBanks } from "./props/verge";
import { seededRandom } from "./seededRandom";
import { trackHalfWidth, wallDistance, type Track } from "./track";
import type { TrackTheme } from "./tracks";

/** Width of ground one tile of the grass, sand or snow texture covers. */
const groundTileSize = 6;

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
    group.add(tyreWalls(track));
    group.add(createTrackside(track, placement));
    group.add(theme.props === "meadow" ? meadowProps(placement) : snowProps(placement));
    group.add(vergeBanks(track, placement));
    group.add(horizon(theme.props));
  }

  return { animate, root: group };
}

function ground(theme: TrackTheme): Mesh {
  const texture = canvasTexture(256, 256, (context) => {
    paintSpeckledSurface(context, theme.ground, 2200, 4, seededRandom(5));
    if (theme.props === "meadow") {
      context.fillStyle = "rgb(16 85 48 / 12%)";
      context.fillRect(0, 0, 128, 256);
    }
  });
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.setScalar(groundSize / groundTileSize);
  texture.anisotropy = 8;

  const mesh = new Mesh(new PlaneGeometry(groundSize, groundSize), new MeshStandardMaterial({ map: texture, roughness: 1 }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return mesh;
}

function tyreWalls(track: Track): InstancedMesh {
  // The outside of a bend is longer than its centre line. Space stacks by each wall's own length.
  const radius = 0.9;
  const walls = [-1, 1].map((side) => {
    const lateral = side * (trackHalfWidth + wallDistance + radius);
    const points = track.samples.map(({ point, right }) => point.clone().addScaledVector(right, lateral));
    const wall = new CatmullRomCurve3(points, true);
    wall.arcLengthDivisions = points.length;
    return wall.getSpacedPoints(Math.ceil(wall.getLength() / (2 * radius))).slice(0, -1);
  });
  const count = walls.reduce((sum, wall) => sum + wall.length, 0);
  const rubber = canvasTexture(32, 128, (context) => {
    const sidewall = context.createLinearGradient(0, 0, 0, 128);
    for (let layer = 0; layer < 3; layer++) {
      sidewall.addColorStop(layer / 3, "#454545");
      sidewall.addColorStop((layer + 0.12) / 3, "#ffffff");
      sidewall.addColorStop((layer + 0.75) / 3, "#ededed");
      sidewall.addColorStop((layer + 1) / 3, "#454545");
    }
    context.fillStyle = sidewall;
    context.fillRect(0, 0, 32, 128);
  });
  const tyres = new InstancedMesh(
    new CylinderGeometry(radius, radius, 1.3, 12),
    new MeshStandardMaterial({ map: rubber, roughness: 0.9 }),
    count,
  );
  const matrix = new Matrix4();
  const [plain, ...accents] = track.theme.wallColors.map((hex) => new Color(hex));
  let instance = 0;

  for (const [side, wall] of walls.entries()) {
    for (const [index, point] of wall.entries()) {
      tyres.setMatrixAt(instance, matrix.makeTranslation(point.x, 0.65, point.z));
      tyres.setColorAt(instance, index % 4 === 0 ? accents[side]! : plain!);
      instance++;
    }
  }

  tyres.castShadow = true;
  tyres.receiveShadow = true;
  return tyres;
}
