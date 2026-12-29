import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, MeshStandardMaterial, type Object3D } from "three";
import { poseMatrix } from "../poseMatrix";
import { loadQuality } from "../quality";
import { seededRandom } from "../seededRandom";
import { sampleAt, wrapIndex, type Track } from "../track";

const spots = [
  0.993, 0.042, 0.148, 0.157, 0.24, 0.29, 0.306, 0.38, 0.46, 0.466, 0.49, 0.57, 0.604, 0.709, 0.72, 0.76, 0.79, 0.866, 0.89, 0.93, 0.944,
];
const height = 8.5;
const bend = 2.25;
const tau = Math.PI * 2;

export function rivieraPalms(track: Track): Object3D {
  const random = seededRandom(916);
  const material = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.82 });
  const palms = new InstancedMesh(palmGeometry(), material, spots.length);
  palms.castShadow = true;
  palms.receiveShadow = true;

  for (const [i, fraction] of spots.entries()) {
    const index = fraction * track.sampleCount;
    const { point, right } = sampleAt(track, index);
    // Keep fronds over the water where a boosted jump can carry the kart above the parapet.
    const landing = track.rampIndexes.some((ramp) => wrapIndex(track, index - ramp) < 120 * track.samplesPerUnit);
    const { x, z } = point.clone().addScaledVector(right, landing ? -14.55 : -13.2);
    const yaw = Math.atan2(-right.z, right.x) + (random() - 0.5) * 0.65 + (landing ? Math.PI : 0);
    const size = i === 0 ? 1.32 : 1.22 + random() * 0.48;
    const width = landing ? 1.1 : size;
    palms.setMatrixAt(
      i,
      poseMatrix({
        position: [x, landing ? -4 : -2, z],
        rotation: [0, yaw, 0],
        scale: [width, landing ? size + 0.3 : size, width * (0.9 + random() * 0.2)],
      }),
    );
  }
  return palms;
}

function palmGeometry(): BufferGeometry {
  const random = seededRandom(27);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  function vertex(x: number, y: number, z: number, color: Color, brightness: number) {
    positions.push(x, y, z);
    colors.push(color.r * brightness, color.g * brightness, color.b * brightness);
    return positions.length / 3 - 1;
  }

  // Successive scars from old fronds form overlapping collars perpendicular to the bent trunk.
  const low = loadQuality() === "low";
  const rings = low ? 9 : 12;
  const sides = 10;
  const bark = new Color("#be7740");
  const profile = [
    [0, 0.9, 0.39],
    [0.07, 1.08, 0.78],
    [0.17, 1.1, 1.18],
    [0.93, 0.94, 0.86],
  ] as const;
  const grain = Array.from({ length: sides }, () => 0.78 + random() * 0.37);
  for (let ring = 0; ring <= rings; ring++) {
    const shade = 0.85 + random() * 0.28;
    for (const [offset, width, light] of profile) {
      if (ring === rings && offset !== 0) break;
      const t = (ring + offset) / rings;
      const tilt = Math.atan2(2 * bend * t, height);
      const radius = (0.39 - t * 0.15) * width;
      const row = positions.length / 3;
      for (let side = 0; side < sides; side++) {
        const angle = (side / sides) * tau;
        const x = radius * Math.cos(angle);
        const y = height * t - x * Math.sin(tilt);
        const a = vertex(bend * t * t + x * Math.cos(tilt), y, radius * Math.sin(angle), bark, light * shade * grain[side]!);
        const b = row + ((side + 1) % sides);
        if (row > 0) indices.push(a - sides, a, b, b, b - sides, a - sides);
      }
    }
  }

  const leaves = ["#437d27", "#5f9026", "#7caa22", "#9eb934"].map((hex) => new Color(hex));
  const stem = new Color("#b7aa48");
  for (let frond = 0; frond < 14; frond++) {
    const upper = frond >= 8;
    const angle = (frond * tau) / (upper ? 6 : 8) + random() * 0.25;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const rise = (upper ? 4.1 : 1.35) + random();
    const fall = rise + (upper ? -0.75 : 1.55) + random() * 0.85;
    const length = (upper ? 3.05 : 4.02) + random() * 0.62;
    const color = leaves[(upper ? 2 : 0) + (frond % 2)]!;
    const blade = (t: number, lateral: number, drop: number, tint: Color, light: number) =>
      vertex(bend + dx * t * length - dz * lateral, height + t * (rise - fall * t) - drop, dz * t * length + dx * lateral, tint, light);

    // Let adjacent leaflets meet at the spine and fan out into individually folded tips.
    const pairs = low ? 8 : 14;
    for (let j = 0; j < pairs; j++) {
      const t = j / pairs;
      const next = (j + 1) / pairs;
      const a = blade(t, -0.048, 0, stem, 0.75);
      const b = blade(t, 0.048, 0, stem, 0.75);
      const c = blade(next, -0.048, 0, stem, 0.89);
      const d = blade(next, 0.048, 0, stem, 0.89);
      indices.push(a, b, c, c, b, d);
      for (const side of [-1, 1]) {
        const width = (0.28 + 0.59 * Math.sin(Math.PI * next)) * (0.85 + random() * 0.25);
        const reach = 0.11 + 0.09 * t;
        const light = 0.74 + random() * 0.48;
        const start = blade(t, 0, 0, color, light * 0.5);
        const end = blade(next, 0, 0, color, light * 0.84);
        const left = blade(t + reach * 0.37, side * width * 0.54, width * 0.23, color, light * 0.76);
        const ridge = blade(t + reach * 0.62, side * width * 0.58, width * 0.14, color, light * 1.33);
        const right = blade(next + reach * 0.38, side * width * 0.54, width * 0.24, color, light);
        const tip = blade(t + reach, side * width, width * 0.71, color, light * 1.17);
        indices.push(start, left, ridge, start, ridge, end, end, ridge, right, left, tip, ridge, ridge, tip, right);
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
