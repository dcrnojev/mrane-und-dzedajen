import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
} from "three";
import { poseMatrix } from "../poseMatrix";
import { seededRandom } from "../seededRandom";
import type { PropSet } from "../tracks";

const palettes = {
  meadow: ["#326345", "#70ab44", "#227e72", "#5a9c79"],
  snow: ["#57759b", "#d4e5f7", "#506995", "#eef9ff"],
  coast: ["#64748b", "#499669", "#527394", "#71999d"],
};

/** Two overlapping ridgelines beyond the playable area. The closer one moves faster across the view on bends. */
export function horizon(theme: PropSet): Group {
  const group = new Group();
  const alpine = theme === "snow";
  const coast = theme === "coast";
  const random = seededRandom(42);
  const segments = 256;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const palette = palettes[theme].map((hex) => new Color(hex));

  for (const far of [false, true]) {
    const start = positions.length / 3;
    const radius = (coast ? 540 : 355) + (far ? 205 : 0);
    const height = far ? (alpine ? 158 : coast ? 152 : 108) : alpine ? 41 : 40;
    const phase = random() * Math.PI * 2;
    const rock = far && alpine;
    const base = palette[far ? 2 : 0]!;
    const top = palette[far ? 3 : 1]!;

    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const x = Math.cos(angle);
      const z = Math.sin(angle);
      const broad = Math.sin(angle * 5 + phase) * 0.19 + Math.sin(angle * 9 - phase) * 0.17;
      const crest = Math.sin(angle * 17 + phase) * 0.1 + (random() - 0.5) * (rock || coast ? 0.2 : 0.04);
      const peak = height * (0.72 + broad + crest);
      // Leave open water between headlands on the seaward half of Sunburn Bay.
      const island = coast ? 1 - MathUtils.smoothstep(z, -0.2, 0.32) * (1 - 0.4 * MathUtils.smoothstep(broad, -0.12, 0.08)) : 1;
      const depth = radius + 24 * Math.sin(angle * 7) + (rock ? random() * 38 : 0);
      const cap = rock ? 0.58 + random() * 0.22 : 0.48;
      const profile = [0, 0.32, cap, cap + 0.035, 1];

      for (const [row, rise] of profile.entries()) {
        const distance = depth - (1 - rise) * (far ? 126 : 75);
        const y = (peak + 15) * rise * island - 15;
        positions.push(x * distance, y, z * distance);
        const blend = rock ? (row < 3 ? 0 : 1) : rise;
        const color = base.clone().lerp(top, blend);
        colors.push(color.r, color.g, color.b);
        if (row === 0) continue;

        const a = start + i * profile.length + row;
        const b = start + ((i + 1) % segments) * profile.length + row;
        indices.push(a - 1, b - 1, a, a, b - 1, b);
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  group.add(new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, flatShading: alpine })));
  group.add(clouds());
  return group;
}

function clouds(): InstancedMesh {
  const random = seededRandom(94);
  const geometry = new SphereGeometry(1, 10, 6);
  const vertices = geometry.getAttribute("position");
  const colors: number[] = [];
  const shadow = new Color("#a2c6e9");
  const white = new Color("#ffffff");
  for (let i = 0; i < vertices.count; i++) {
    const color = shadow.clone().lerp(white, MathUtils.smoothstep(vertices.getY(i), -1, 0.25));
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  const count = 19;
  const lobes = 7;
  const mesh = new InstancedMesh(geometry, new MeshBasicMaterial({ vertexColors: true, fog: false }), count * lobes);
  for (let i = 0; i < count; i++) {
    const angle = ((i + random() * 0.5) / count) * Math.PI * 2;
    const radius = 420 + random() * 180;
    const altitude = 95 + random() * 124;
    const size = 0.6 + random() * 0.9;
    for (let j = 0; j < lobes; j++) {
      const lateral = (j - 3) * 15 * size;
      const height = size * (4 - Math.abs(j - 3)) * (3 + random() * 5);
      const offset = radius + random() * 18;
      const x = Math.cos(angle) * offset - Math.sin(angle) * lateral;
      const z = Math.sin(angle) * offset + Math.cos(angle) * lateral;
      mesh.setMatrixAt(i * lobes + j, poseMatrix({ position: [x, altitude + height * 0.6, z], scale: [size * 22, height, size * 22] }));
    }
  }
  return mesh;
}
