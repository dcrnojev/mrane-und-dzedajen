import { Group, LatheGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, Vector2, type Matrix4 } from "three";
import { canvasTexture } from "../canvasTexture";
import { poseMatrix } from "../poseMatrix";
import { seededRandom } from "../seededRandom";
import { sampleAt, type Track } from "../track";
import { ParkBatch, parkDuck } from "./meadowModels";
import type { Placement } from "./placement";

const timber = "#794127";
const cream = "#fff6d8";
const raspberry = "#dd2545";
const turquoise = "#037b86";
const gold = "#ffb415";
const tau = Math.PI * 2;

function windmill(batch: ParkBatch, base: Matrix4) {
  batch.add("cylinder", "#b75831", [0, 2, 0], [8, 4, 8], undefined, base);
  batch.add("cylinder", cream, [0, 12, 0], [6.4, 17, 6.4], undefined, base);
  batch.add("cylinder", timber, [0, 20, 0], [7, 1.3, 7], undefined, base);
  batch.add("cone", raspberry, [0, 24, 0], [8, 8, 8], undefined, base);
  batch.add("dome", gold, [0, 28, 0], 1, undefined, base);
  for (let i = 0; i < 16; i++) {
    const yaw = (i * tau) / 16;
    const transform = poseMatrix({ position: [0, 0, 0], rotation: [0, yaw, 0] }).premultiply(base);
    batch.add("timber", timber, [0, 7.6, 7.9], [0.2, 2, 0.2], undefined, transform);
    batch.add("timber", timber, [0, 8.5, 7.9], [3.25, 0.23, 0.25], undefined, transform);
    if (i % 2 !== 0) continue;
    batch.add("timber", turquoise, [0, 12, 6.37], [1.65, 3, 0.24], undefined, transform);
    batch.add("timber", cream, [0, 12, 6.51], [0.16, 3, 0.12], undefined, transform);
    batch.add("timber", cream, [0, 12, 6.51], [1.65, 0.16, 0.12], undefined, transform);
    batch.add("timber", timber, [0, 10.5, 6.41], [2.25, 0.28, 0.6], undefined, transform);
  }
  batch.add("cylinder", timber, [0, 6.45, 0], [8.6, 0.65, 8.6], undefined, base);
  batch.add("cylinder", raspberry, [0, 3.8, 0], [8.4, 0.4, 8.4], undefined, base);
  const sails = new ParkBatch();
  for (let side = 0; side < 4; side++) {
    const local = poseMatrix({ position: [0, 0, 0], rotation: [0, 0, (side * Math.PI) / 2] });
    sails.add("timber", timber, [0, 7.7, 0], [0.57, 15.4, 0.46], undefined, local);
    sails.add("timber", cream, [1.55, 9.7, 0], [3, 11.3, 0.26], undefined, local);
    sails.add("timber", timber, [3.05, 9.7, 0], [0.26, 11.5, 0.3], undefined, local);
    for (const y of [4, 6, 8, 10, 12, 14, 15.2]) {
      sails.add("timber", raspberry, [1.56, y, 0], [3, 0.36, 0.27], undefined, local);
    }
  }
  sails.add("dome", gold, [0, 0, 0], 1.6);
  const shaft = new Group();
  shaft.applyMatrix4(poseMatrix({ position: [0, 18, 8.8] }).premultiply(base));
  const rotor = sails.build();
  shaft.add(rotor);
  return { shaft, rotor };
}

function carousel(batch: ParkBatch, base: Matrix4) {
  batch.add("cylinder", turquoise, [0, 0.75, 0], [12, 1.6, 12], undefined, base);
  batch.add("cylinder", gold, [0, 1.54, 0], [12.15, 0.25, 12.15], undefined, base);
  batch.add("cylinder", raspberry, [0, 6, 0], [2.5, 9, 2.5], undefined, base);
  batch.add("cylinder", gold, [0, 10.5, 0], [12.5, 1.5, 12.5], undefined, base);
  batch.add("cone", raspberry, [0, 14, 0], [13, 6, 13], undefined, base);
  parkDuck(batch, poseMatrix({ position: [0, 16.3, 0], scale: 2.9 }).premultiply(base));
  const ride = new ParkBatch();
  for (let i = 0; i < 24; i++) {
    const angle = (tau * i) / 24;
    const turn = poseMatrix({ position: [0, 0, 0], rotation: [0, angle, 0] });
    const local = turn.clone().premultiply(base);
    batch.add("dome", i % 2 === 0 ? cream : raspberry, [0, 10.35, 12.32], [1.8, 1.58, 0.56], undefined, local);
    batch.add("dome", gold, [0, 10.45, 12.95], 0.48, undefined, local);
    if (i % 3 !== 0) continue;
    batch.add("timber", cream, [0, 14, 6.45], [0.65, 0.2, 14.4], [0.43, 0, 0], local);
    ride.add("cylinder", gold, [0, 5.9, 8.3], [0.17, 8.5, 0.17], undefined, turn);
    parkDuck(
      ride,
      poseMatrix({ position: [0, i % 2 === 0 ? 2.45 : 3.85, 8.3], rotation: [0, Math.PI / 2, 0], scale: 1.55 }).premultiply(turn),
    );
  }
  const spinner = ride.build();
  spinner.applyMatrix4(base);
  return spinner;
}

function picnic(batch: ParkBatch, base: Matrix4) {
  batch.add("timber", turquoise, [0, 1.25, 0], [8, 2.6, 5], undefined, base);
  batch.add("timber", cream, [0, 2.6, 0], [8.6, 0.36, 5.5], undefined, base);
  for (const x of [-3.6, 3.6]) {
    batch.add("timber", timber, [x, 4, 0], [0.32, 4, 0.32], undefined, base);
  }
  for (let i = -5; i <= 5; i++) {
    const color = i % 2 === 0 ? raspberry : cream;
    batch.add("timber", color, [i * 0.88, 6, 0], [0.88, 0.4, 7], [0.21, 0, 0], base);
    batch.add("dome", color, [i * 0.88, 5.23, 3.36], [0.45, 0.55, 0.38], undefined, base);
  }
  batch.add("cone", "#df8034", [0, 8, 0], [1.48, 4.2, 1.48], [Math.PI, 0, 0], base);
  for (const [x, y, tint] of [
    [-0.8, 10.35, "#75d97f"],
    [0.8, 10.35, cream],
    [0, 11.7, "#ff6c92"],
  ] as const) {
    batch.add("bud", tint, [x, y, 0], 1.24, undefined, base);
  }
  for (const side of [-1, 1]) {
    const x = side * 10;
    batch.add("timber", "#c6753b", [x, 1.52, 0], [6, 0.28, 2.8], undefined, base);
    batch.add("cylinder", cream, [x, 3, 0], [0.16, 6, 0.16], undefined, base);
    batch.add("cone", side > 0 ? turquoise : gold, [x, 5.6, 0], [4.3, 2.2, 4.3], undefined, base);
    for (const z of [-2.4, 2.4]) {
      batch.add("timber", timber, [x, 0.9, z], [6, 0.25, 0.95], undefined, base);
      for (const dx of [-2, 2]) {
        batch.add("timber", timber, [x + dx, 0.42, z], [0.32, 0.86, 0.36], undefined, base);
        batch.add("timber", timber, [x + dx, 0.72, z * 0.48], [0.32, 1.56, 0.36], undefined, base);
      }
    }
  }
}

function grandstand(batch: ParkBatch, base: Matrix4, track: Track) {
  const random = seededRandom(557);
  for (let i = 0; i < 4; i++) {
    const z = 4 - i * 2.35;
    batch.add("timber", i % 2 === 0 ? turquoise : cream, [0, (i + 1) * 0.63, z], [34, (i + 1) * 1.26, 2.35], undefined, base);
    for (let x = -15; x <= 15; x += 2.1) {
      const tint = track.theme.crowdColors[Math.floor(random() * track.theme.crowdColors.length)]!;
      const y = (i + 1) * 1.26 + 0.65 + random() * 0.32;
      batch.add("dome", tint, [x, y, z], [0.82, 1, 0.82], undefined, base);
      batch.add("bud", cream, [x, y + 0.86, z], 0.5, undefined, base);
    }
  }
  for (const x of [-16, 0, 16]) {
    batch.add("timber", timber, [x, 5, -4], [0.42, 10, 0.42], undefined, base);
  }
  for (const x of [-16, 16]) {
    batch.add("timber", timber, [x, 4.4, 4.9], [0.44, 8.9, 0.44], undefined, base);
    batch.add("timber", gold, [x, 6.6, 4.9], [0.68, 0.48, 0.68], undefined, base);
  }
  batch.add("timber", turquoise, [0, 8.55, 5.75], [35.7, 1.05, 0.48], undefined, base);
  for (let i = -8; i <= 8; i++) {
    const color = i % 2 === 0 ? cream : turquoise;
    batch.add("timber", color, [i * 2.1, 9.5, 0], [2.1, 0.4, 12], [0.14, 0, 0], base);
    batch.add("dome", color, [i * 2.1, 8.66, 5.9], [1.05, 0.85, 0.38], undefined, base);
  }
}

function startGate(batch: ParkBatch, base: Matrix4, mirror: boolean) {
  const sky = canvasTexture(768, 96, (ctx) => {
    if (mirror) {
      ctx.translate(768, 0);
      ctx.scale(-1, 1);
    }
    ctx.fillStyle = turquoise;
    ctx.fillRect(0, 0, 768, 96);
    for (const start of [0, 696])
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 4; j++) {
          ctx.fillStyle = (i + j) % 2 === 0 ? cream : "#162838";
          ctx.fillRect(start + i * 24, j * 24, 24, 24);
        }
    ctx.fillStyle = cream;
    ctx.textAlign = "center";
    ctx.font = "italic 1000 68px system-ui";
    ctx.fillText("DUCKPOND PARK", 384, 72, 570);
  });
  const title = new Mesh(
    new PlaneGeometry(23, 2.9),
    new MeshStandardMaterial({ map: sky, emissiveMap: sky, emissive: "#ffffff", emissiveIntensity: 0.23 }),
  );
  title.applyMatrix4(poseMatrix({ position: [0, 8.7, 0.61] }).premultiply(base));
  batch.add("timber", turquoise, [0, 8.7, 0], [38.5, 3, 1.15], undefined, base);
  for (const y of [7.2, 10.2]) batch.add("timber", gold, [0, y, 0], [39, 0.36, 1.35], undefined, base);
  for (const side of [-1, 1]) {
    const x = side * 18.9;
    batch.add("timber", timber, [x, 5.2, 0], [1.3, 10.4, 1.3], undefined, base);
    batch.add("cone", raspberry, [x, 11.3, 0], [1.8, 3, 1.8], undefined, base);
    batch.add("dome", gold, [x, 12.95, 0], 0.55, undefined, base);
    for (let i = 0; i < 5; i++) batch.add("dome", gold, [side * (12.5 + i * 1.24), 8.7, 0.6], 0.38, undefined, base);
  }
  parkDuck(batch, poseMatrix({ position: [0, 10.3, 0], scale: 2.6 }).premultiply(base));
  return title;
}

function balloons() {
  const envelope = new LatheGeometry(
    [
      [1.8, 0],
      [2, 1],
      [6.8, 7],
      [8, 10],
      [8, 12],
      [7, 15],
      [5, 17],
      [2.4, 18],
      [0, 18.3],
    ].map(([r, h]) => new Vector2(r, h)),
    24,
  );
  const spots = [
    [170, 41, 2, raspberry],
    [145, 29, 116, turquoise],
    [-119, 31, -172, "#ff5aa3"],
    [-197, 45, 124, "#ec7130"],
  ] as const;
  return spots.map(([x, y, z, color]) => {
    const stripes = canvasTexture(128, 64, (ctx) => {
      ctx.fillStyle = cream;
      ctx.fillRect(0, 0, 128, 64);
      ctx.fillStyle = color;
      for (let i = 0; i < 128; i += 16) ctx.fillRect(i, 0, 8, 64);
      ctx.fillStyle = gold;
      ctx.fillRect(0, 38, 128, 4);
    });
    const balloon = new Mesh(envelope, new MeshStandardMaterial({ map: stripes }));
    const gondola = new ParkBatch();
    gondola.add("timber", timber, [0, -3.3, 0], [3.1, 2.4, 3.1]);
    for (const side of [-1, 1]) gondola.add("timber", timber, [side * 1.45, -1.15, 0], [0.21, 2.5, 0.21]);
    balloon.add(gondola.build());
    balloon.position.set(x, y, z);
    return { balloon, x, y };
  });
}

export function parkFestival(track: Track, placement: Placement, batch: ParkBatch) {
  const root = new Group();
  const place = (x: number, z: number, yaw: number, clearance: number) => {
    placement.reserve(x, z, clearance);
    return poseMatrix({ position: [x, 0, z], rotation: [0, yaw, 0] });
  };
  const { point, forward } = sampleAt(track, 0);
  const gate = startGate(batch, place(point.x, point.z, Math.atan2(-forward.x, -forward.z), 5), track.mirror);
  const { shaft, rotor } = windmill(batch, place(46, 37, -1.18, 13));
  const ride = carousel(batch, place(127, 0, 0.15, 15));
  grandstand(batch, place(-95, 94, 2.86, 19), track);
  picnic(batch, place(-94, 26, 0.27, 16));
  picnic(batch, place(-114, -31, -1.93, 16));
  picnic(batch, place(128, -98, 0.35, 16));
  const fleet = balloons();
  root.add(shaft, ride, gate, ...fleet.map(({ balloon }) => balloon));
  return {
    root,
    animate(t: number) {
      rotor.rotation.z = t * 0.58 + 0.6;
      ride.rotation.y = t * 0.59;
      fleet.forEach(({ balloon, x, y }, i) => {
        balloon.position.x = x + Math.sin(t * 0.06 + i) * 19;
        balloon.position.y = y + Math.cos(t * 0.25 + i) * 3.2;
      });
    },
  };
}
