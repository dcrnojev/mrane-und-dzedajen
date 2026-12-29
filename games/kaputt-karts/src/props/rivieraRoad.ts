import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  type CanvasTexture,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { canvasTexture } from "../canvasTexture";
import { poseMatrix, type Pose } from "../poseMatrix";
import { loadQuality } from "../quality";
import { seededRandom } from "../seededRandom";
import { coastWall, sampleAt, trackHalfWidth, type Track } from "../track";

type Section = readonly [lateral: number, height: number, v: number][];
type Random = () => number;

export function rivieraRoad(track: Track): Group {
  const group = new Group();
  const shoulder: Section = [
    [trackHalfWidth, 0.02, 0],
    [9.07, 0.1, 0.08],
    [10.26, 0.14, 0.52],
    [10.32, 0.08, 0.56],
    [12.55, 0.08, 1],
  ];
  const seaward: Section = shoulder.map(([lateral, y, v]): Section[number] => [-lateral, y, v]).reverse();
  group.add(
    sweep(
      track,
      asphalt(),
      27,
      [[-trackHalfWidth, -8.6, -4, 4, 8.6, trackHalfWidth].map((x) => [x, 0.02, 0.5 + x / (2 * trackHalfWidth)])],
      1,
      true,
    ),
    sweep(track, paving(), 4.5, [shoulder, seaward]),
    sweep(track, masonry(), 9.6, [
      [
        [coastWall, 0, 0],
        [13.35, 4.35, 1],
      ],
    ]),
    sweep(
      track,
      limestone(),
      1.65,
      [
        // Coping above the retaining wall.
        [
          [13.38, 4.29, 0],
          [13.15, 4.34, 0.15],
          [13.15, 4.59, 0.6],
          [13.22, 4.65, 0.72],
          [14.15, 4.65, 1],
        ],
        // Plinth below the openings and the handrail.
        [
          [-12.31, -0.3, 0],
          [-12.31, 0.27, 0.2],
          [-12.26, 0.32, 0.25],
          [-11.56, 0.32, 0.55],
          [-coastWall, 0.26, 0.65],
          [-coastWall, 0, 1],
        ],
        [
          [-12.16, 0.95, 0],
          [-12.16, 1.22, 0.22],
          [-12.1, 1.28, 0.28],
          [-11.7, 1.28, 0.63],
          [-11.64, 1.22, 0.69],
          [-11.64, 0.95, 0.95],
          [-12.16, 0.95, 1],
        ],
      ],
      2,
    ),
  );
  addBalusters(group, track);
  addChevrons(group, track);
  return group;
}

/** Signed turn in radians, positive towards the driver's right. */
function bend(track: Track, index: number, distance: number): number {
  const reach = distance * track.samplesPerUnit;
  const before = sampleAt(track, index - reach).forward;
  const after = sampleAt(track, index + reach).forward;
  return Math.atan2(before.x * after.z - before.z * after.x, before.dot(after));
}

/** Run a cross section around the circuit. Each face has its own normals across bevels but shares the smooth tangent along the bend. */
function sweep(track: Track, map: CanvasTexture, tileLength: number, sections: Section[], step = 1, racingLine = false): Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (const section of sections) {
    const centre = (section[0]![0] + section.at(-1)![0]) / 2;
    const distance = [0];
    const previous = sampleAt(track, 0).point.clone().addScaledVector(sampleAt(track, 0).right, centre);
    const point = previous.clone();

    for (let i = step; i <= track.sampleCount; i += step) {
      const sample = sampleAt(track, i);
      point.copy(sample.point).addScaledVector(sample.right, centre);
      distance.push(distance.at(-1)! + previous.distanceTo(point));
      previous.copy(point);
    }

    const length = distance.at(-1)!;
    const repeats = Math.round(length / tileLength);
    for (let i = 0; i < distance.length; i++) {
      const index = i * step;
      const { point, right } = sampleAt(track, index);
      const u = (distance[i]! / length) * repeats;
      // Worn tyre paths cut towards the apex, then spread back across the exit.
      const offset = racingLine ? 2.8 * Math.tanh(bend(track, index, 18) * 1.8) - 0.32 * Math.sin(u * Math.PI * 2) : 0;
      const stride = 2 * (section.length - 1);
      const atOpening = centre >= coastWall && track.cut.contains({ x: point.x + right.x * centre, z: point.z + right.z * centre }, 2.4);

      for (let j = 1; j < section.length; j++) {
        const a = section[j - 1]!;
        const b = section[j]!;
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const size = Math.hypot(dx, dy);
        const first = positions.length / 3;
        for (const [lateral, y, v] of [a, b]) {
          const x = lateral + (Math.abs(lateral) <= 4 ? offset : 0);
          const px = point.x + right.x * x;
          const pz = point.z + right.z * x;
          const kerbAtJunction = centre > 0 && centre < coastWall && track.cut.contains({ x: px, z: pz }, 1.7);
          positions.push(px, kerbAtJunction ? 0.02 : y, pz);
          normals.push((-right.x * dy) / size, dx / size, (-right.z * dy) / size);
          uvs.push(u, v);
        }

        if (i + 1 < distance.length && !atOpening) {
          const next = first + stride;
          indices.push(first, first + 1, next, next, first + 1, next + 1);
        }
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  map.wrapS = RepeatWrapping;
  map.anisotropy = 8;
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ map, roughness: 0.9 }));
  mesh.receiveShadow = true;
  mesh.castShadow = sections.some((section) => section.some(([, height]) => height > 0.2));
  return mesh;
}

function grain(context: CanvasRenderingContext2D, random: Random, strength: number): void {
  const { width, height } = context.canvas;
  const image = context.getImageData(0, 0, width, height);
  const pixels = image.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const variation = strength * (random() + random() - 1);
    pixels[i] = pixels[i]! + variation;
    pixels[i + 1] = pixels[i + 1]! + variation;
    pixels[i + 2] = pixels[i + 2]! + variation;
  }
  context.putImageData(image, 0, 0);
}

function asphalt(): CanvasTexture {
  const size = loadQuality() === "low" ? 512 : 1024;
  return canvasTexture(size, size, (context) => {
    context.scale(size / 1024, size / 1024);
    const random = seededRandom(357);
    context.fillStyle = "#725f5a";
    context.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 22000; i++) {
      context.fillStyle = i % 3 === 0 ? "#ffc49265" : "#462c2b54";
      context.fillRect(random() * 1024, random() * 1024, 0.5 + random() * 2, 0.5 + random() * 2);
    }

    // Stroke one lap of a periodic curve so even the fine tyre grooves join across texture repeats.
    for (const centre of [290, 420, 584, 714]) {
      for (let pass = 0; pass < 24; pass++) {
        const base = centre + (random() + random() - 1) * 80;
        const phase = random() * Math.PI * 2;
        const amplitude = random() * 42;
        context.lineWidth = pass < 6 ? 26 + random() * 18 : 1 + random() * 4;
        context.strokeStyle = pass < 6 ? "#201a2412" : "#201a2433";
        context.beginPath();
        for (let x = -16; x <= 1040; x += 8) {
          const angle = (x * Math.PI) / 512;
          context.lineTo(x, base + amplitude * Math.sin(angle + phase) + 10 * Math.cos(2 * angle + phase));
        }
        context.stroke();
      }
    }

    context.fillStyle = "#f2dec5";
    for (const edge of [4, 1012]) context.fillRect(0, edge, 1024, 8);
    grain(context, random, 28);
  });
}

function paving(): CanvasTexture {
  return canvasTexture(512, 256, (context) => {
    const random = seededRandom(42);
    context.fillStyle = "#927460";
    context.fillRect(0, 0, 512, 256);
    for (let x = 0; x < 512; x += 128) {
      context.fillStyle = "#d5b698";
      context.fillRect(x + 1, 10, 126, 102);
      context.fillStyle = x % 256 === 0 ? "#da352e" : "#fcf2e7";
      context.fillRect(x + 1, 113, 126, 143);
      context.fillStyle = "#ffffff61";
      context.fillRect(x + 1, 113, 3, 143);
      context.fillRect(x, 232, 128, 4);
      context.fillStyle = "#33192255";
      context.fillRect(x, 236, 128, 20);
    }
    const shade = context.createLinearGradient(0, 0, 0, 105);
    shade.addColorStop(0, "#361728b0");
    shade.addColorStop(1, "#36172800");
    context.fillStyle = shade;
    context.fillRect(0, 0, 512, 105);
    grain(context, random, 19);
  });
}

function masonry(): CanvasTexture {
  const size = loadQuality() === "low" ? 512 : 1024;
  return canvasTexture(size, size / 2, (context) => {
    context.scale(size / 1024, size / 1024);
    const random = seededRandom(773);
    context.fillStyle = "#805748";
    context.fillRect(0, 0, 1024, 512);
    for (let row = 0; row < 6; row++) {
      const height = 512 / 6;
      const y = height * row;
      const blocks = row % 2 ? 7 : 6;
      const start = -random() * 145;
      let edge = start;
      for (let i = 0; i < blocks; i++) {
        const next = start + ((i + 1) * 1024) / blocks + (i + 1 < blocks ? (random() - 0.5) * 54 : 0);
        const tone = 177 + Math.floor(random() * 45);
        const face = context.createLinearGradient(0, y, 0, y + height);
        face.addColorStop(0, "#ffdfb8");
        face.addColorStop(0.1, `rgb(${tone + 15},${tone - 17},${tone - 42})`);
        face.addColorStop(0.88, `rgb(${tone},${tone - 38},${tone - 57})`);
        face.addColorStop(1, "#926455");
        const radius = 7 + random() * 13;
        for (const x of [edge, edge + 1024]) {
          context.beginPath();
          context.roundRect(x + 1, y + 1, next - edge - 2, height - 2, radius);
          context.fillStyle = face;
          context.fill();
          context.lineWidth = 2;
          context.strokeStyle = "#62392955";
          context.stroke();
        }
        edge = next;
      }
    }

    weatherStone(context, random);
    const shade = context.createLinearGradient(0, 0, 0, 512);
    shade.addColorStop(0, "#3d1a26ad");
    shade.addColorStop(0.12, "#3d1a2600");
    shade.addColorStop(0.88, "#3d1a2600");
    shade.addColorStop(1, "#50302c73");
    context.fillStyle = shade;
    context.fillRect(0, 0, 1024, 512);
    grain(context, random, 28);
  });
}

function weatherStone(context: CanvasRenderingContext2D, random: Random): void {
  const { width, height } = context.canvas;
  for (let i = 0; i < (width * height) / 145; i++) {
    const x = random() * width;
    const y = random() * height;
    const radius = 1 + random() * 6;
    context.fillStyle = i % 2 === 0 ? "#fff6cb28" : "#5325141c";
    context.beginPath();
    context.ellipse(x, y, radius, radius * 0.55, random() * Math.PI, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#57311d54";
    context.fillRect(x, y, 1 + random() * 2, 1 + random() * 2);
  }
}

function limestone(): CanvasTexture {
  return canvasTexture(256, 128, (context) => {
    const random = seededRandom(301);
    context.fillStyle = "#e9c59e";
    context.fillRect(0, 0, 256, 128);
    context.fillStyle = "#ffe1bf";
    context.fillRect(2, 0, 4, 128);
    context.fillStyle = "#c69b76";
    context.fillRect(0, 0, 2, 128);
    context.fillRect(254, 0, 2, 128);
    weatherStone(context, random);
    grain(context, random, 36);
  });
}

function instances(geometry: BufferGeometry, material: MeshStandardMaterial, poses: Pose[]): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, poses.length);
  poses.forEach((pose, index) => mesh.setMatrixAt(index, poseMatrix(pose)));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addBalusters(group: Group, track: Track): void {
  const posts: Pose[] = [];
  const caps: Pose[] = [];
  const count = track.sampleCount / 2;
  for (let i = 0; i < count; i++) {
    const sample = sampleAt(track, (i / count) * track.sampleCount);
    const { x, z } = sample.point.clone().addScaledVector(sample.right, -11.9);
    const yaw = Math.atan2(sample.forward.x, sample.forward.z);
    const pillar = i % 4 === 0;
    posts.push({
      position: [x, pillar ? 0.8 : 0.64, z],
      rotation: [0, yaw, 0],
      scale: pillar ? [0.68, 1.14, 0.71] : [0.38, 0.78, 0.43],
    });
    if (pillar) {
      posts.push({ position: [x, 0.365, z], rotation: [0, yaw, 0], scale: [0.8, 0.21, 0.94] });
      posts.push({ position: [x, 1.26, z], rotation: [0, yaw, 0], scale: [0.76, 0.09, 0.82] });
      caps.push({ position: [x, 1.45, z], rotation: [0, yaw, 0], scale: [0.8, 0.34, 1] });
    }
  }
  const stone = limestone();
  const material = new MeshStandardMaterial({ map: stone, roughness: 0.94 });
  const capMaterial = new MeshStandardMaterial({ map: stone, color: "#f8e4d7", roughness: 0.85 });
  group.add(instances(new BoxGeometry(), material, posts), instances(new RoundedBoxGeometry(1, 1, 1, 1, 0.2), capMaterial, caps));
}

function addChevrons(group: Group, track: Track): void {
  const signs: Pose[] = [];
  const supports: Pose[] = [];
  // Each warning faces the approach. Here the first right-hander starts gently, before the tighter cliff bend.
  for (const fraction of [
    0.032, 0.09, 0.112, 0.132, 0.171, 0.194, 0.219, 0.279, 0.302, 0.321, 0.362, 0.385, 0.444, 0.574, 0.595, 0.704, 0.731, 0.773, 0.8, 0.913,
    0.94,
  ]) {
    const index = Math.round(fraction * track.sampleCount);
    const { point, right, forward } = sampleAt(track, index);
    const turnRight = bend(track, index, 25) > 0;
    const onRail = turnRight && fraction > 0.04;
    const { x, z } = point.clone().addScaledVector(right, onRail ? -12.28 : 12.33);
    const heading = Math.atan2(forward.x, forward.z);
    const yaw = onRail ? heading - Math.PI / 2 - 0.27 : heading + Math.PI / 2 + 0.08;
    signs.push({ position: [x, onRail ? 2.66 : 2.44, z], rotation: [onRail ? 0 : -0.4, yaw, turnRight ? Math.PI : 0] });
    if (onRail) supports.push({ position: [x, 1.48, z], rotation: [0, yaw, 0], scale: [0.22, 0.88, 0.4] });
    else {
      const mount = point.clone().addScaledVector(right, 12.6);
      supports.push({ position: [mount.x, 2.44, mount.z], rotation: [-0.4, yaw, 0], scale: [2.4, 1.35, 0.67] });
    }
  }
  const map = canvasTexture(512, 256, (context) => {
    context.fillStyle = "#19151c";
    context.fillRect(0, 0, 512, 256);
    context.fillStyle = "#ffc05d";
    context.fillRect(9, 9, 494, 238);
    context.fillStyle = "#ffca12";
    context.fillRect(12, 12, 488, 232);
    context.fillStyle = "#261c20";
    for (const left of [28, 183, 338]) {
      context.beginPath();
      context.moveTo(left, 128);
      context.lineTo(left + 65, 12);
      context.lineTo(left + 146, 12);
      context.lineTo(left + 81, 128);
      context.lineTo(left + 146, 244);
      context.lineTo(left + 65, 244);
      context.closePath();
      context.fill();
    }
    for (const x of [23, 489]) {
      for (const y of [23, 233]) {
        context.beginPath();
        context.arc(x, y, 6, 0, Math.PI * 2);
        context.fill();
      }
    }
  });
  const board = new BoxGeometry(5.1, 2.34, 0.2);
  const uv = board.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    if (board.getAttribute("normal").getZ(i) !== 1) uv.setXY(i, 0, 0);
  }
  const material = new MeshStandardMaterial({ map, roughness: 0.6, emissiveMap: map, emissive: "#ffeaac", emissiveIntensity: 0.24 });
  group.add(instances(board, material, signs), instances(new BoxGeometry(), new MeshStandardMaterial({ color: "#786657" }), supports));
}
