import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SphereGeometry,
  type CanvasTexture,
  type Material,
} from "three";
import { canvasTexture } from "../canvasTexture";
import { poseMatrix } from "../poseMatrix";
import { seededRandom } from "../seededRandom";
import {
  sampleAt,
  trackHalfWidth,
  wallDistance,
  type Track,
  type TrackSample,
} from "../track";
import type { TrackTheme } from "../tracks";
import type { Placement } from "./placement";

/** Outer edge of the tyre stacks. */
const wallOuterEdge = trackHalfWidth + wallDistance + 1.8;
const bannerText = "KAPUTT KARTS";
const bannerAspect = 8;
const grandstandLength = 34;
const tierCount = 4;
const tierDepth = 2.2;
const tierStep = 1.1;
const bannerWidth = 12;
const flagPoleHeight = 4.5;

/** The start arch, a grandstand with a crowd, sponsor banners and flags. Reserves their footprints in `placement`. */
export function createTrackside(track: Track, placement: Placement): Group {
  const group = new Group();
  const bannerTexture = createBannerTexture(track.theme);

  group.add(startArch(track, placement, bannerTexture));

  const stand = grandstand(track, placement, bannerTexture);

  if (stand) group.add(stand);

  group.add(banners(track, placement, bannerTexture));
  group.add(flags(track, placement));
  return group;
}

/** Faces of a `BoxGeometry` in order: +x, -x, +y, -y, +z, -z. Only the two big faces carry the banner. */
function bannerMaterials(
  theme: TrackTheme,
  texture: CanvasTexture,
  repeat: number,
): Material[] {
  const edge = new MeshStandardMaterial({
    color: theme.bannerColors.background,
  });
  const repeated = texture.clone();
  repeated.wrapS = RepeatWrapping;
  repeated.repeat.set(repeat, 1);
  const face = new MeshStandardMaterial({ map: repeated, roughness: 0.7 });
  return [edge, edge, edge, edge, face, face];
}

function createBannerTexture(theme: TrackTheme): CanvasTexture {
  const width = 1024;
  const height = width / bannerAspect;

  return canvasTexture(width, height, (context) => {
    context.fillStyle = theme.bannerColors.background;
    context.fillRect(0, 0, width, height);

    const cell = height / 4;

    for (const left of [0, width - cell * 2]) {
      for (let column = 0; column < 2; column++) {
        for (let row = 0; row < 4; row++) {
          context.fillStyle = (column + row) % 2 === 0 ? "#ffffff" : "#111111";
          context.fillRect(left + column * cell, row * cell, cell, cell);
        }
      }
    }

    context.font = `italic 900 ${height * 0.62}px system-ui, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineWidth = height * 0.08;
    context.lineJoin = "round";
    context.strokeStyle = "rgb(0 0 0 / 55%)";
    context.strokeText(bannerText, width / 2, height * 0.54);
    context.fillStyle = theme.bannerColors.text;
    context.fillText(bannerText, width / 2, height * 0.54);
  });
}

/** Yaw that turns an object's local +z towards the direction (x, z). */
function yawTowards(x: number, z: number): number {
  return Math.atan2(x, z);
}

function startArch(
  track: Track,
  placement: Placement,
  bannerTexture: CanvasTexture,
): Group {
  const arch = new Group();
  const sample = sampleAt(track, 0);
  const postLateral = wallOuterEdge + 1;
  const postMaterial = new MeshStandardMaterial({ color: "#3a3a44" });

  for (const side of [-1, 1]) {
    const x = sample.point.x + sample.right.x * side * postLateral;
    const z = sample.point.z + sample.right.z * side * postLateral;
    const post = new Mesh(new BoxGeometry(0.9, 10.5, 0.9), postMaterial);
    post.position.set(x, 5.25, z);
    post.castShadow = true;
    arch.add(post);
    placement.reserve(x, z, 3);
  }

  const span = postLateral * 2 + 0.9;
  const banner = new Mesh(
    new BoxGeometry(span, 2.6, 0.3),
    bannerMaterials(
      track.theme,
      bannerTexture,
      Math.max(1, Math.round(span / (2.6 * bannerAspect))),
    ),
  );
  banner.position.copy(sample.point).setY(9.2);
  // Turns local +z to face the karts driving towards the line.
  banner.rotation.y = yawTowards(-sample.forward.x, -sample.forward.z);
  banner.castShadow = true;
  arch.add(banner);
  return arch;
}

/** Tiered seats beside the start straight, on whichever side has room, packed with googly-eyed blobs. */
function grandstand(
  track: Track,
  placement: Placement,
  bannerTexture: CanvasTexture,
): Group | null {
  const depth = tierCount * tierDepth + 0.5;
  const frontLateral = wallOuterEdge + 3;

  for (const fraction of [0.03, 0.97, 0.07, 0.93]) {
    const sample = sampleAt(track, fraction * track.sampleCount);

    for (const side of [1, -1]) {
      const corners = [-1, 1].flatMap((end) =>
        [frontLateral, frontLateral + depth].map((lateral) =>
          offsetPoint(sample, end * (grandstandLength / 2), side * lateral),
        ),
      );

      if (!corners.every(([x, z]) => placement.isFree(x, z, 0))) continue;

      const [centreX, centreZ] = offsetPoint(
        sample,
        0,
        side * (frontLateral + depth / 2),
      );
      placement.reserve(centreX, centreZ, grandstandLength / 2 + 3);

      const stand = buildGrandstand(track.theme, bannerTexture);
      const [frontX, frontZ] = offsetPoint(sample, 0, side * frontLateral);
      stand.position.set(frontX, 0, frontZ);
      stand.rotation.y = yawTowards(
        sample.right.x * side,
        sample.right.z * side,
      );
      return stand;
    }
  }

  return null;
}

/** Built facing -z, with its front edge on the origin and the seats rising towards +z. */
function buildGrandstand(
  theme: TrackTheme,
  bannerTexture: CanvasTexture,
): Group {
  const stand = new Group();
  const concrete = new MeshStandardMaterial({
    color: "#c9c9d1",
    roughness: 0.95,
  });
  const trim = new MeshStandardMaterial({
    color: theme.bannerColors.background,
  });
  const roofHeight = 8.6;
  const depth = tierCount * tierDepth + 0.5;

  const solids: Mesh[] = [];

  for (let tier = 0; tier < tierCount; tier++) {
    const height = (tier + 1) * tierStep;
    const step = new Mesh(
      new BoxGeometry(grandstandLength, height, tierDepth),
      concrete,
    );
    step.position.set(0, height / 2, tier * tierDepth + tierDepth / 2);
    solids.push(step);
  }

  const backWall = new Mesh(
    new BoxGeometry(grandstandLength, roofHeight, 0.5),
    concrete,
  );
  backWall.position.set(0, roofHeight / 2, depth - 0.25);
  solids.push(backWall);

  const roof = new Mesh(
    new BoxGeometry(grandstandLength + 1, 0.35, depth + 1),
    trim,
  );
  roof.position.set(0, roofHeight, depth / 2 - 0.5);
  solids.push(roof);

  for (const x of [
    -grandstandLength / 2 + 0.4,
    0,
    grandstandLength / 2 - 0.4,
  ]) {
    const post = new Mesh(
      new CylinderGeometry(0.22, 0.22, roofHeight, 8),
      trim,
    );
    post.position.set(x, roofHeight / 2, 0.3);
    solids.push(post);
  }

  const fascia = new Mesh(
    new BoxGeometry(grandstandLength + 1, 1.5, 0.25),
    bannerMaterials(
      theme,
      bannerTexture,
      Math.max(1, Math.round((grandstandLength + 1) / (1.5 * bannerAspect))),
    ),
  );
  fascia.position.set(0, roofHeight - 0.85, -0.6);
  solids.push(fascia);

  for (const solid of solids) {
    solid.castShadow = true;
    solid.receiveShadow = true;
    stand.add(solid);
  }

  stand.add(crowd(theme));
  return stand;
}

function crowd(theme: TrackTheme): Group {
  const group = new Group();
  const random = seededRandom(19);
  const seatSpacing = 1.3;
  const seatsPerRow = Math.floor((grandstandLength - 1) / seatSpacing);
  const capacity = seatsPerRow * tierCount;
  const sphere = new SphereGeometry(1, 12, 9);
  const bodies = new InstancedMesh(
    sphere,
    new MeshStandardMaterial({ roughness: 0.5 }),
    capacity,
  );
  const eyes = new InstancedMesh(
    sphere,
    new MeshStandardMaterial({ color: "#ffffff", roughness: 0.3 }),
    capacity * 2,
  );
  const pupils = new InstancedMesh(
    sphere,
    new MeshStandardMaterial({ color: "#111111" }),
    capacity * 2,
  );
  const color = new Color();
  let fans = 0;

  for (let tier = 0; tier < tierCount; tier++) {
    for (let seat = 0; seat < seatsPerRow; seat++) {
      if (random() < 0.15) continue;

      const size = 0.85 + random() * 0.35;
      const x =
        -grandstandLength / 2 + 1 + seat * seatSpacing + (random() - 0.5) * 0.3;
      const y = (tier + 1) * tierStep + 0.6 * size;
      const z = tier * tierDepth + tierDepth / 2 + (random() - 0.5) * 0.4;

      bodies.setMatrixAt(
        fans,
        poseMatrix({
          position: [x, y, z],
          scale: [0.5 * size, 0.62 * size, 0.5 * size],
        }),
      );
      bodies.setColorAt(
        fans,
        color.set(
          theme.crowdColors[Math.floor(random() * theme.crowdColors.length)] ??
            "#ffffff",
        ),
      );

      for (const eye of [0, 1]) {
        const eyeX = x + (eye === 0 ? -0.17 : 0.17) * size;
        const eyeY = y + 0.25 * size;
        const index = fans * 2 + eye;
        eyes.setMatrixAt(
          index,
          poseMatrix({
            position: [eyeX, eyeY, z - 0.42 * size],
            scale: 0.16 * size,
          }),
        );
        pupils.setMatrixAt(
          index,
          poseMatrix({
            position: [
              eyeX + (random() - 0.5) * 0.06,
              eyeY - 0.02,
              z - 0.55 * size,
            ],
            scale: 0.075 * size,
          }),
        );
      }

      fans++;
    }
  }

  bodies.count = fans;
  eyes.count = fans * 2;
  pupils.count = fans * 2;
  bodies.castShadow = true;
  group.add(bodies, eyes, pupils);
  return group;
}

/** Sponsor banners on two poles behind the tyre walls, every eighth of a lap, alternating sides. */
function banners(
  track: Track,
  placement: Placement,
  bannerTexture: CanvasTexture,
): Group {
  const group = new Group();
  const spots = 8;
  const panels = new InstancedMesh(
    new BoxGeometry(bannerWidth, bannerWidth / bannerAspect, 0.15),
    bannerMaterials(track.theme, bannerTexture, 1),
    spots,
  );
  const poles = new InstancedMesh(
    new CylinderGeometry(0.12, 0.12, 3.4, 6),
    new MeshStandardMaterial({
      color: "#d8d8de",
      metalness: 0.4,
      roughness: 0.5,
    }),
    spots * 2,
  );
  const lateral = wallOuterEdge + 1.5;
  let placed = 0;

  for (let spot = 0; spot < spots; spot++) {
    const sample = sampleAt(track, ((spot + 0.5) / spots) * track.sampleCount);
    const preferredSide = spot % 2 === 0 ? 1 : -1;
    const side = [preferredSide, -preferredSide].find((candidate) =>
      [-1, 0, 1].every((end) => {
        const [x, z] = offsetPoint(
          sample,
          (end * bannerWidth) / 2,
          candidate * lateral,
        );
        return placement.isFree(x, z, 1);
      }),
    );

    if (side === undefined) continue;

    const [x, z] = offsetPoint(sample, 0, side * lateral);
    const yaw = yawTowards(-sample.right.x * side, -sample.right.z * side);
    panels.setMatrixAt(
      placed,
      poseMatrix({ position: [x, 2.6, z], rotation: [0, yaw, 0] }),
    );

    for (const end of [-1, 1]) {
      // Local +x of the panel, turned by `yaw`.
      const poleX = x + Math.cos(yaw) * end * (bannerWidth / 2 - 0.4);
      const poleZ = z - Math.sin(yaw) * end * (bannerWidth / 2 - 0.4);
      poles.setMatrixAt(
        placed * 2 + (end + 1) / 2,
        poseMatrix({ position: [poleX, 1.7, poleZ] }),
      );
    }

    placement.reserve(x, z, bannerWidth / 2 + 1);
    placed++;
  }

  panels.count = placed;
  poles.count = placed * 2;
  panels.castShadow = true;
  group.add(panels, poles);
  return group;
}

/** Pennants on poles behind the walls on both sides, streaming back along the track. */
function flags(track: Track, placement: Placement): Group {
  const group = new Group();
  const spots = 36;
  const capacity = spots * 2;
  const poles = new InstancedMesh(
    new CylinderGeometry(0.08, 0.08, flagPoleHeight, 6),
    new MeshStandardMaterial({ color: "#eeeeee" }),
    capacity,
  );
  const pennants = new InstancedMesh(
    pennantGeometry(),
    new MeshStandardMaterial({ side: DoubleSide, roughness: 0.8 }),
    capacity,
  );
  const color = new Color();
  const lateral = wallOuterEdge + 0.8;
  let placed = 0;

  for (let spot = 0; spot < spots; spot++) {
    const sample = sampleAt(track, ((spot + 0.25) / spots) * track.sampleCount);
    // Turns local +x to point back down the track.
    const yaw = Math.atan2(sample.forward.z, -sample.forward.x);

    for (const side of [-1, 1]) {
      const [x, z] = offsetPoint(sample, 0, side * lateral);

      if (!placement.isFree(x, z, 0)) continue;

      poles.setMatrixAt(
        placed,
        poseMatrix({ position: [x, flagPoleHeight / 2, z] }),
      );
      pennants.setMatrixAt(
        placed,
        poseMatrix({ position: [x, flagPoleHeight, z], rotation: [0, yaw, 0] }),
      );
      pennants.setColorAt(
        placed,
        color.set(
          track.theme.flagColors[
            (spot + (side + 1) / 2) % track.theme.flagColors.length
          ] ?? "#ffffff",
        ),
      );
      placement.reserve(x, z, 1.5);
      placed++;
    }
  }

  poles.count = placed;
  pennants.count = placed;
  pennants.castShadow = true;
  group.add(poles, pennants);
  return group;
}

function pennantGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute([0, 0, 0, 0, -1.1, 0, 1.8, -0.5, 0], 3),
  );
  geometry.computeVertexNormals();
  return geometry;
}

/** World (x, z) at `along` units ahead of a sample and `lateral` units to its right. */
function offsetPoint(
  sample: TrackSample,
  along: number,
  lateral: number,
): [number, number] {
  return [
    sample.point.x + sample.forward.x * along + sample.right.x * lateral,
    sample.point.z + sample.forward.z * along + sample.right.z * lateral,
  ];
}
