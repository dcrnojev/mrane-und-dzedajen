import {
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  RepeatWrapping,
  Vector3,
} from "three";
import propsUrl from "../../assets/sunburn-bay-props.glb";
import { canvasTexture } from "../canvasTexture";
import { loadModelLibrary, type ModelLibrary } from "../models";
import { seededRandom } from "../seededRandom";
import {
  ribbonGeometry,
  sampleAt,
  trackHalfWidth,
  wallDistance,
  type Track,
} from "../track";
import {
  createCoast,
  createTerrain,
  createWater,
  waterLevel,
  type Coast,
} from "./coastTerrain";
import { createPlacement, type Placement } from "./placement";
import { createTrackside } from "./trackside";

/** Centre line of the barriers: their road-facing side stands one unit behind the karts' invisible wall. */
const barrierLateral = trackHalfWidth + wallDistance + 1.45;
const barrierModelLength = 4;
const kerbOuterEdge = trackHalfWidth + 1.2;
const houseModels = [
  "house_tall",
  "house_wide",
  "house_small",
  "house_white",
] as const;
const houseRadius = 6;
const villageCount = 8;
const pineCount = 160;
const cypressCount = 110;
const shrubCount = 600;
const seaStackCount = 7;
const sailboatCount = 8;

export interface CoastScenery {
  animate(deltaSeconds: number): void;
  root: Group;
}

/** Sunburn Bay's Riviera: terrain, sea, seafront balustrades, stone walls, a hillside village and a lighthouse. */
export async function createCoastScenery(track: Track): Promise<CoastScenery> {
  const library = await loadModelLibrary(propsUrl);
  const random = seededRandom(23);
  const coast: Coast = createCoast(track, () => placement.footprints());
  const placement: Placement = createPlacement(
    track,
    random,
    (x, z) => coast.seaDistance(x, z) < -7,
  );
  const root = new Group();

  root.add(createTrackside(track, placement));

  const water = createWater(coast);
  root.add(createTerrain(coast), water.mesh, verge(track));
  root.add(barriers(track, coast, library, random));
  root.add(cornerSigns(track, library));
  root.add(village(coast, placement, library, random));
  root.add(trees(coast, placement, library, random));
  root.add(seafrontPalms(track, coast, placement, library, random));
  root.add(lighthouse(track, coast, placement, library));
  root.add(offshore(coast, library, random));

  return { animate: water.animate, root };
}

interface BarrierSegment {
  end: Vector3;
  outward: Vector3;
  side: number;
  start: Vector3;
}

/** Barrier segments about one model long, laid along the offset line so curves stay closed. */
function barrierSegments(track: Track, side: number): BarrierSegment[] {
  const segments: BarrierSegment[] = [];
  let start: Vector3 | null = null;
  let travelled = 0;
  let previous: Vector3 | null = null;

  for (let index = 0; index <= track.sampleCount; index++) {
    const sample = sampleAt(track, index);
    const point = sample.point
      .clone()
      .addScaledVector(sample.right, side * barrierLateral);

    if (!start) start = point;

    if (previous) travelled += previous.distanceTo(point);

    previous = point;

    if (travelled >= barrierModelLength) {
      segments.push({
        end: point,
        outward: sample.right.clone().multiplyScalar(side),
        side,
        start,
      });
      start = point;
      travelled = 0;
    }
  }

  return segments;
}

function barriers(
  track: Track,
  coast: Coast,
  library: ModelLibrary,
  random: () => number,
): Group {
  const walls: Matrix4[] = [];
  const balustrades: Matrix4[] = [];
  const flowers: Matrix4[] = [];

  for (const side of [-1, 1]) {
    barrierSegments(track, side).forEach((segment, index) => {
      const middle = segment.start.clone().add(segment.end).multiplyScalar(0.5);
      const direction = segment.end.clone().sub(segment.start);
      const length = direction.length();
      // Each model's length runs along x and its front (local +z) faces the driver's right, so the right-hand side turns round.
      const yaw =
        Math.atan2(-direction.z, direction.x) + (side > 0 ? Math.PI : 0);
      const matrix = pose(
        middle.x,
        0,
        middle.z,
        yaw,
        length / barrierModelLength,
        1,
      );
      const probe = middle.clone().addScaledVector(segment.outward, 8);
      const facesSea = coast.seaDistance(probe.x, probe.z) > -4;

      if (facesSea) balustrades.push(matrix);
      else {
        walls.push(matrix);

        if (index % 3 === 0)
          flowers.push(
            pose(
              middle.x,
              1.4,
              middle.z,
              random() * Math.PI * 2,
              0.55 + random() * 0.3,
            ),
          );
      }
    });
  }

  const group = new Group();
  group.add(library.instanced("stone_wall", walls));
  group.add(library.instanced("balustrade", balustrades));
  group.add(
    library.instanced("bougainvillea_1", flowers, { castShadow: false }),
  );
  return group;
}

/** Chevron boards on the outside of every tight corner, facing the karts as they arrive. */
function cornerSigns(track: Track, library: ModelLibrary): Group {
  const reach = Math.round(30 * track.samplesPerUnit);
  const pointingRight: Matrix4[] = [];
  const pointingLeft: Matrix4[] = [];
  const turnAt = (index: number) => {
    const before = sampleAt(track, index - reach).forward;
    const after = sampleAt(track, index + reach).forward;
    return Math.atan2(
      before.x * after.z - before.z * after.x,
      before.x * after.x + before.z * after.z,
    );
  };
  const step = Math.round(4 * track.samplesPerUnit);

  for (let index = 0; index < track.sampleCount; index += step) {
    const turn = turnAt(index);

    if (Math.abs(turn) < 0.9) continue;

    const isApex =
      Math.abs(turnAt(index - step)) <= Math.abs(turn) &&
      Math.abs(turnAt(index + step)) < Math.abs(turn);

    if (!isApex) continue;

    // A turn towards the driver's right is a positive cross product here, so the boards go on the left and point right.
    const outerSide = turn > 0 ? -1 : 1;

    for (const offset of [-reach * 0.6, 0, reach * 0.6]) {
      const sample = sampleAt(track, index + offset);
      const lateral = outerSide * (barrierLateral + 1.4);
      const x = sample.point.x + sample.right.x * lateral;
      const z = sample.point.z + sample.right.z * lateral;
      const matrix = pose(
        x,
        0,
        z,
        Math.atan2(-sample.forward.x, -sample.forward.z),
      );
      (turn > 0 ? pointingRight : pointingLeft).push(matrix);
    }
  }

  const group = new Group();
  group.add(library.instanced("chevron_sign_right", pointingRight));
  group.add(library.instanced("chevron_sign_left", pointingLeft));
  return group;
}

/** Clusters of houses on the hills, each house facing downhill towards the road. */
function village(
  coast: Coast,
  placement: Placement,
  library: ModelLibrary,
  random: () => number,
): Group {
  const housesByModel = new Map<string, Matrix4[]>(
    houseModels.map((name) => [name, []]),
  );
  const pots: Matrix4[] = [];
  const centres: Vector3[] = [];

  for (
    let attempt = 0;
    attempt < 4000 && centres.length < villageCount;
    attempt++
  ) {
    const x = (random() - 0.5) * 700;
    const z = (random() - 0.5) * 600;
    const distance = coast.trackDistance(x, z);

    if (distance < 34 || distance > 120) continue;

    if (coast.seaDistance(x, z) > -15) continue;

    if (centres.some((centre) => Math.hypot(centre.x - x, centre.z - z) < 70))
      continue;

    centres.push(new Vector3(x, 0, z));
  }

  for (const centre of centres) {
    let built = 0;

    for (let attempt = 0; attempt < 200 && built < 16; attempt++) {
      const angle = random() * Math.PI * 2;
      const distance = Math.sqrt(random()) * 26;
      const x = centre.x + Math.cos(angle) * distance;
      const z = centre.z + Math.sin(angle) * distance;

      if (coast.trackDistance(x, z) < 30 || !placement.isFree(x, z, 1.5))
        continue;

      const slopeX = coast.heightAt(x + 2, z) - coast.heightAt(x - 2, z);
      const slopeZ = coast.heightAt(x, z + 2) - coast.heightAt(x, z - 2);

      if (Math.hypot(slopeX, slopeZ) > 6) continue;

      const yaw = Math.atan2(-slopeX, -slopeZ) + (random() - 0.5) * 0.5;
      const base = lowestGround(coast, x, z, houseRadius * 0.8) - 0.2;
      const model =
        houseModels[Math.floor(random() * houseModels.length)] ?? "house_small";
      housesByModel.get(model)?.push(pose(x, base, z, yaw));
      placement.reserve(x, z, houseRadius);
      built++;

      if (random() < 0.5) {
        const potX = x + Math.sin(yaw) * 4.5 + Math.cos(yaw) * 2;
        const potZ = z + Math.cos(yaw) * 4.5 - Math.sin(yaw) * 2;
        pots.push(
          pose(potX, coast.heightAt(potX, potZ), potZ, random() * Math.PI),
        );
      }
    }
  }

  const group = new Group();

  for (const [name, matrices] of housesByModel)
    group.add(library.instanced(name, matrices));

  group.add(library.instanced("flower_pot", pots, { castShadow: false }));
  return group;
}

function trees(
  coast: Coast,
  placement: Placement,
  library: ModelLibrary,
  random: () => number,
): Group {
  const plant = (
    count: number,
    clearance: number,
    models: readonly string[],
    minDistance: number,
  ) => {
    const byModel = new Map<string, Matrix4[]>(
      models.map((name) => [name, []]),
    );

    for (
      let planted = 0, attempt = 0;
      planted < count && attempt < count * 40;
      attempt++
    ) {
      const x = (random() - 0.5) * 760;
      const z = (random() - 0.5) * 640;

      if (
        coast.trackDistance(x, z) < minDistance ||
        !placement.isFree(x, z, clearance)
      )
        continue;

      const model = models[planted % models.length] ?? models[0];

      if (!model) break;

      const scale = 0.85 + random() * 0.4;
      byModel
        .get(model)
        ?.push(
          pose(x, coast.heightAt(x, z) - 0.2, z, random() * Math.PI * 2, scale),
        );
      placement.reserve(x, z, clearance);
      planted++;
    }

    return [...byModel].map(([name, matrices]) =>
      library.instanced(name, matrices),
    );
  };

  const group = new Group();
  group.add(...plant(pineCount, 4, ["umbrella_pine_1", "umbrella_pine_2"], 24));
  group.add(...plant(cypressCount, 1.6, ["cypress_1", "cypress_2"], 23));
  group.add(...plant(shrubCount, 1.2, ["shrub_1", "shrub_2"], 21));
  return group;
}

/** A row of palms behind the land-side wall wherever the other side of the road looks out to sea. */
function seafrontPalms(
  track: Track,
  coast: Coast,
  placement: Placement,
  library: ModelLibrary,
  random: () => number,
): Group {
  const palms = new Map<string, Matrix4[]>([
    ["palm_1", []],
    ["palm_2", []],
  ]);
  const step = Math.round(16 * track.samplesPerUnit);

  for (let index = 0; index < track.sampleCount; index += step) {
    const sample = sampleAt(track, index);

    for (const seaSide of [-1, 1]) {
      const probe = sample.point
        .clone()
        .addScaledVector(sample.right, seaSide * (barrierLateral + 8));

      if (coast.seaDistance(probe.x, probe.z) <= -4) continue;

      const lateral = -seaSide * (barrierLateral + 3.5);
      const x = sample.point.x + sample.right.x * lateral;
      const z = sample.point.z + sample.right.z * lateral;

      if (!placement.isFree(x, z, 1.5)) continue;

      const model = index % 2 === 0 ? "palm_1" : "palm_2";
      palms
        .get(model)
        ?.push(
          pose(
            x,
            coast.heightAt(x, z) - 0.2,
            z,
            random() * Math.PI * 2,
            0.9 + random() * 0.3,
          ),
        );
      placement.reserve(x, z, 1.5);
    }
  }

  const group = new Group();

  for (const [name, matrices] of palms)
    group.add(library.instanced(name, matrices));

  return group;
}

/** On the headland nearest the far end of the start straight, so it is in view for most of the opening run. */
function lighthouse(
  track: Track,
  coast: Coast,
  placement: Placement,
  library: ModelLibrary,
): Group {
  const start = sampleAt(track, 0);
  const target = start.point.clone().addScaledVector(start.forward, 220);
  let best: Vector3 | null = null;
  let bestDistance = Infinity;

  for (let x = -600; x <= 600; x += 4) {
    for (let z = -600; z <= 600; z += 4) {
      const fromCoast = coast.seaDistance(x, z);

      if (
        fromCoast < -16 ||
        fromCoast > -9 ||
        coast.trackDistance(x, z) < 34 ||
        !placement.isFree(x, z, 7)
      )
        continue;

      const distance = Math.hypot(x - target.x, z - target.z);

      if (distance < bestDistance) {
        bestDistance = distance;
        best = new Vector3(x, 0, z);
      }
    }
  }

  if (!best) return new Group();

  placement.reserve(best.x, best.z, 7);
  return library.instanced("lighthouse", [
    pose(best.x, lowestGround(coast, best.x, best.z, 3) - 0.3, best.z, 0),
  ]);
}

function offshore(
  coast: Coast,
  library: ModelLibrary,
  random: () => number,
): Group {
  const stacks = new Map<string, Matrix4[]>([
    ["sea_stack_tall", []],
    ["sea_stack_low", []],
  ]);
  const boats: Matrix4[] = [];
  const place = (
    count: number,
    minOut: number,
    maxOut: number,
    minDepth: number,
    add: (x: number, z: number) => void,
  ) => {
    for (
      let placed = 0, attempt = 0;
      placed < count && attempt < count * 200;
      attempt++
    ) {
      const x = (random() - 0.5) * 600;
      const z = 60 + random() * 400;
      const out = coast.seaDistance(x, z);

      if (
        out < minOut ||
        out > maxOut ||
        waterLevel - coast.heightAt(x, z) < minDepth
      )
        continue;

      add(x, z);
      placed++;
    }
  };

  place(seaStackCount, 22, 90, 6, (x, z) => {
    const name = random() < 0.5 ? "sea_stack_tall" : "sea_stack_low";
    stacks
      .get(name)
      ?.push(
        pose(x, waterLevel, z, random() * Math.PI * 2, 0.8 + random() * 0.6),
      );
  });
  place(sailboatCount, 70, 320, 10, (x, z) =>
    boats.push(pose(x, waterLevel, z, random() * Math.PI * 2, 1)),
  );

  const group = new Group();

  for (const [name, matrices] of stacks)
    group.add(library.instanced(name, matrices, { receiveShadow: false }));

  group.add(
    library.instanced("sailboat", boats, {
      castShadow: false,
      receiveShadow: false,
    }),
  );
  return group;
}

/** Limestone paving between the kerbs and the barriers on both sides. */
function verge(track: Track): Group {
  const texture = canvasTexture(256, 256, (context) => {
    const random = seededRandom(31);
    const size = 256;
    const rows = 6;
    const rowHeight = size / rows;
    context.fillStyle = "#b8aa8f";
    context.fillRect(0, 0, size, size);

    for (let row = 0; row < rows; row++) {
      const shift = Math.floor(random() * size);
      let x = 0;

      while (x < size) {
        const width = Math.min(size - x, 34 + Math.floor(random() * 30));
        const warmth = Math.floor(random() * 14);
        const shade = 196 + Math.floor(random() * 18);
        context.fillStyle = `rgb(${shade + warmth}, ${shade + warmth / 2}, ${shade - 16})`;

        for (const wrap of [0, -size]) {
          context.fillRect(
            ((x + shift) % size) + wrap + 1.5,
            row * rowHeight + 1.5,
            width - 3,
            rowHeight - 3,
          );
        }

        x += width;
      }
    }
  });
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(1.6, 3);
  texture.anisotropy = 8;

  const material = new MeshStandardMaterial({ map: texture, roughness: 0.9 });
  const group = new Group();

  for (const side of [-1, 1]) {
    const inner = side * kerbOuterEdge;
    const outer = side * (barrierLateral - 0.4);
    const mesh = new Mesh(
      ribbonGeometry(
        track,
        Math.min(inner, outer),
        Math.max(inner, outer),
        0.012,
      ),
      material,
    );
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return group;
}

function lowestGround(
  coast: Coast,
  x: number,
  z: number,
  radius: number,
): number {
  let lowest = coast.heightAt(x, z);

  for (let step = 0; step < 8; step++) {
    const angle = (step / 8) * Math.PI * 2;
    lowest = Math.min(
      lowest,
      coast.heightAt(
        x + Math.cos(angle) * radius,
        z + Math.sin(angle) * radius,
      ),
    );
  }

  return lowest;
}

const upAxis = new Vector3(0, 1, 0);

function pose(
  x: number,
  y: number,
  z: number,
  yaw: number,
  scaleX = 1,
  scaleRest = scaleX,
): Matrix4 {
  return new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromAxisAngle(upAxis, yaw),
    new Vector3(scaleX, scaleRest, scaleRest),
  );
}
