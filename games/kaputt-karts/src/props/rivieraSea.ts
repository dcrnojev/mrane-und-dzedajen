import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DataTexture,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Points,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  Vector3,
} from "three";
import type { ModelLibrary } from "../models";
import { poseMatrix } from "../poseMatrix";
import { seededRandom } from "../seededRandom";
import type { Track } from "../track";
import { outerEdge } from "./rivieraLayout";

const waterLevel = -7;
const depthMapSize = 768;
const offshore = { castShadow: false, receiveShadow: false };
const boats = [
  [-17, -63, 0.56, 0.9],
  [145, -66, 0.55, 0.82],
  [267, 66, 0.18, 1.16],
  [25, 300, 1.28, 1],
  [-159, 265, 1.92, 0.78],
  [-295, 101, -0.5, 1.16],
  [-94.4, -45, 0.02, 0.57],
  [-85.2, -45, -0.08, 0.67],
  [-66.8, -45, 0.08, 0.56],
  [-57.6, -45, 0.12, 0.6],
] as const;

export function rivieraSea(track: Track, library: ModelLibrary) {
  const root = new Group();
  const time = { value: 0 };
  const shore = outerEdge(track, 18).map(({ x, z }) => ({ x, z, radius: 0 }));
  // The headland carrying the arcade projects beyond the main island.
  for (let i = 0; i < 256; i++) {
    const angle = (i / 256) * Math.PI * 2;
    const x = Math.cos(angle);
    shore.push({ x: 119 + x * (x < 0 ? 54 : 49), z: 12 + Math.sin(angle) * 34, radius: 0 });
  }
  shore.push({ x: 72, z: 42, radius: 18 }, { x: 97, z: -19, radius: 14 });
  for (let i = 0; i < 80; i++) {
    const a = (i / 80) * Math.PI * 2;
    shore.push({ x: 58 + 50 * Math.cos(a), z: 255 + 23 * Math.sin(a), radius: 0 });
  }
  const rocks = limestone(library, shore);
  const fleet = library.instanced(
    "sailboat",
    boats.map(() => new Matrix4()),
    offshore,
  );
  const transform = new Matrix4();

  for (const mesh of fleet.children) {
    if (!(mesh instanceof InstancedMesh) || !(mesh.material instanceof MeshStandardMaterial)) continue;
    if (mesh.material.name !== "hull_white" && mesh.material.name !== "sail") continue;
    mesh.material = mesh.material.clone();
    if (mesh.material.name === "sail") mesh.material.emissive.set("#a7c7e4");
    else mesh.material.color.set("#ee5527");
  }

  function animate(deltaSeconds: number) {
    time.value += deltaSeconds;
    for (const [i, [x, z, yaw, scale]] of boats.entries()) {
      const phase = time.value * 1.4 + i * 2;
      poseMatrix(
        {
          position: [x, waterLevel + 0.08 + Math.sin(phase) * 0.14, z + (i < 6 ? Math.sin(time.value * 0.19 + i) * 10 : 0)],
          rotation: [Math.sin(phase * 0.8) * 0.024, yaw, Math.sin(phase + 0.6) * 0.055],
          scale,
        },
        transform,
      );
      for (const mesh of fleet.children) if (mesh instanceof InstancedMesh) mesh.setMatrixAt(i, transform);
    }
    for (const mesh of fleet.children) if (mesh instanceof InstancedMesh) mesh.instanceMatrix.needsUpdate = true;
  }

  animate(0);
  for (const mesh of fleet.children) if (mesh instanceof InstancedMesh) mesh.computeBoundingSphere();
  root.add(water(shore, time), glitter(time), rocks, fleet, islands());
  return { root, animate };
}

interface ShorePoint {
  x: number;
  z: number;
  radius: number;
}

/** One texel per metre around the island. Only the first 40 m from shore need a depth gradient. */
function depthMap(shore: ShorePoint[]) {
  const size = depthMapSize;
  const depths = new Uint8Array(size * size).fill(255);
  for (const { x, z, radius } of shore) {
    const cx = x + size / 2 - 0.5;
    const cz = z + size / 2 - 100 - 0.5;
    const reach = 40 + radius;
    for (let j = Math.max(0, Math.ceil(cz - reach)); j <= Math.min(size - 1, cz + reach); j++)
      for (let i = Math.max(0, Math.ceil(cx - reach)); i <= Math.min(size - 1, cx + reach); i++) {
        const distance = Math.sqrt((i - cx) ** 2 + (j - cz) ** 2) - radius;
        const index = j * size + i;
        depths[index] = Math.min(depths[index]!, Math.max(0, distance) * (255 / 40));
      }
  }
  const texture = new DataTexture(depths, size, size, RedFormat);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function water(shore: ShorePoint[], time: { value: number }) {
  const random = seededRandom(276);
  const ripples = new DataTexture(
    new Uint8Array(128 * 128).map(() => random() * 256),
    128,
    128,
    RedFormat,
  );
  ripples.wrapS = ripples.wrapT = RepeatWrapping;
  ripples.minFilter = LinearMipmapLinearFilter;
  ripples.magFilter = LinearFilter;
  ripples.generateMipmaps = true;
  ripples.anisotropy = 4;
  ripples.needsUpdate = true;
  const material = new ShaderMaterial({
    uniforms: { time, depths: { value: depthMap(shore) }, ripples: { value: ripples } },
    vertexShader: /* glsl */ `
      varying vec2 sea;
      void main() {
        sea = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform sampler2D depths;
      uniform sampler2D ripples;
      varying vec2 sea;

      float wave(vec2 p) {
        return texture2D(ripples, p / 128.0).r;
      }

      void main() {
        vec2 wind = vec2(0.8 * sea.x - 0.6 * sea.y, 0.6 * sea.x + 0.8 * sea.y);
        float swell = wave(wind * vec2(0.26, 0.13) + vec2(time * 0.23, 0.0));
        float folds = wave(wind * vec2(0.82, 0.25) + vec2(time * 0.55 + swell * 1.8, 0.0));
        float detail = wave(sea * vec2(1.4, 0.69) - vec2(time * 0.74, folds));
        float shore = texture2D(depths, (sea - vec2(0.0, 100.0)) / ${depthMapSize.toFixed(1)} + 0.5).r * 40.0;
        float range = distance(cameraPosition.xz, sea);
        float depth = shore + (swell - 0.5) * 8.0;
        vec3 turquoise = vec3(0.012, 0.74, 0.68);
        vec3 blue = mix(vec3(0.004, 0.31, 0.64), vec3(0.005, 0.116, 0.51), smoothstep(65.0, 215.0, range));
        vec3 color = mix(turquoise, blue, smoothstep(0.0, 36.0, depth));
        color *= 0.62 + 0.36 * swell + 0.40 * folds;
        float froth = 0.48*sin(time*1.52+sea.x*.43) +  shore + 1.45 * (folds - 0.5) + 1.1 * (detail - 0.5) + 0.55 * sin(time * 1.6 + swell * 5.0);
        float foam = 1.0 - smoothstep(0.7, 2.3, froth);
        foam += (1.0 - smoothstep(0.0, 0.75, abs(froth - 3.5))) * smoothstep(0.32, 0.7, swell);
        float breaks = wave(sea * vec2(0.51, 0.14) + vec2(swell * 1.6 - time * 0.37, folds * 0.24));
        float crest = smoothstep(0.66, 0.77, breaks * 0.56 + folds * 0.24 + detail * 0.20);
        color = mix(color, vec3(0.86, 1.2, 1.32), max(foam, crest));
        color = mix(color, vec3(0.38, 0.68, 0.95), smoothstep(215.0, 1100.0, range));
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  return new Mesh(new PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2).translate(0, waterLevel, 0), material);
}

function glitter(time: { value: number }) {
  const random = seededRandom(418);
  const positions: number[] = [];
  for (let i = 0; i < 14500; i++) positions.push((random() - 0.5) * 860, waterLevel + 0.07, 100 + (random() - 0.5) * 720);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  const material = new ShaderMaterial({
    uniforms: { time },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float time;
      varying float flash;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * view;
        float phase = dot(position.xz, vec2(0.84, 0.3));
        flash = smoothstep(0.42, 1.0, sin(phase + time * 2.7)) * (1.0 - smoothstep(135.0, 245.0, -view.z));
        gl_PointSize = clamp(470.0 / max(1.0, -view.z), 1.5, 10.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float flash;
      void main() {
        vec2 p = (gl_PointCoord - 0.5) * vec2(2.0, 3.8);
        float strength = flash * max(0.0, 1.0 - dot(p, p));
        gl_FragColor = vec4(3.2, 3.8, 4.0, strength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  return new Points(geometry, material);
}

function limestone(library: ModelLibrary, shore: ShorePoint[]) {
  const tall: Matrix4[] = [];
  const low: Matrix4[] = [];
  const shrubs: Matrix4[] = [];
  const random = seededRandom(38);

  function headland(x: number, z: number, yaw: number, size: number) {
    const frame = poseMatrix({ position: [x, waterLevel, z], rotation: [0, yaw, 0], scale: size });
    function rock(models: Matrix4[], across: number, forward: number, width: number, height: number, lean = 0, lift = 0) {
      const matrix = poseMatrix({
        position: [across, lift, forward],
        rotation: [0, random() * 0.46 - 0.23, lean],
        scale: [width, height, width * 1.14],
      }).premultiply(frame);
      models.push(matrix);
      if (lift > 0) return;
      const base = new Vector3().setFromMatrixPosition(matrix);
      shore.push({ x: base.x, z: base.z, radius: size * width * (models === tall ? 1.96 : 2.45) });
      if (height < 0.74 || models === low) return;
      const crown = new Vector3(-0.2, 15.9, 0.75).applyMatrix4(matrix);
      for (let i = 0; i < 6; i++) {
        const extent = width * size;
        const offset = (random() - 0.5) * extent;
        shrubs.push(
          poseMatrix({
            position: [crown.x + offset * 1.8, crown.y + random() * extent * 0.48, crown.z + offset],
            scale: [extent * 0.73, extent * (0.32 + random() * 0.3), extent * 0.68],
          }),
        );
      }
    }

    // Two leaning piers and a cap leave a real opening through to the horizon.
    rock(tall, -6.5, 0, 1.12, 0.68, -0.13);
    rock(tall, 4, 0, 1.7, 0.98, 0.1);
    rock(low, -1.6, -0.3, 1.55, 0.66, -0.19, 9.45);
    rock(tall, -1.1, -0.6, 1.21, 0.47, 0.19, 9);
    rock(tall, 7.6, -1.5, 1.25, 0.74, 0.12);
    rock(tall, 5.2, 3.2, 0.88, 0.65, 0.18);
    rock(low, 7.3, 2.4, 1.36, 0.83, 0.3);
    rock(low, -9, 0.4, 1.04, 0.67, -0.36);
    rock(low, 2.1, 2.8, 0.72, 0.63, -0.12);
    rock(low, -18, -1.5, 1.26, 1.3, -0.08);
    rock(low, -20.6, -0.3, 0.73, 0.8, -0.25);
    rock(low, -15.5, 0, 0.68, 0.38, 0.35);
    rock(low, -17.9, 0.8, 0.68, 0.66, 0.17);
  }

  headland(53, -60, -1.21, 1);
  headland(181, 291, 0.44, 1.26);
  headland(-312, 6, 1.01, 0.7);
  const scrub = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshStandardMaterial({ roughness: 1 }), shrubs.length);
  shrubs.forEach((matrix, index) => {
    scrub.setMatrixAt(index, matrix);
    scrub.setColorAt(index, new Color("#19624c").lerp(new Color("#8ab645"), random()));
  });
  const stacks = new Group().add(library.instanced("sea_stack_tall", tall, offshore), library.instanced("sea_stack_low", low, offshore));
  const shadow = new Color("#886e85");
  const sun = new Color("#ffe4c8");
  const tint = new Color();
  stacks.traverse((mesh) => {
    if (!(mesh instanceof InstancedMesh)) return;
    mesh.geometry = mesh.geometry.clone();
    const colors = mesh.geometry.getAttribute("color");
    const normals = mesh.geometry.getAttribute("normal");
    for (let i = 0; i < colors.count; i++) {
      const warmth = 0.5 + 0.36 * (normals.getY(i) - normals.getX(i));
      tint
        .copy(shadow)
        .lerp(sun, warmth)
        .multiplyScalar(0.65 + 0.65 * colors.getX(i));
      colors.setXYZ(i, tint.r, tint.g, tint.b);
    }
  });
  return stacks.add(scrub);
}

function islands() {
  const random = seededRandom(71);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const beach = new Color("#cabdb0");
  const ridge = new Color("#6598df");
  const haze = new Color("#a3b9eb");
  for (const [x, z, width, height] of [
    [420, -245, 270, 25],
    [275, -334, 242, 18],
    [-248, -392, 290, 31],
    [-475, 304, 210, 24],
    [55, 601, 380, 39],
    [534, 188, 180, 22],
  ] as const) {
    const yaw = Math.atan2(-x, 100 - z);
    const phase = random() * 6;
    for (let i = 0; i <= 42; i++) {
      const t = i / 42;
      const profile = 0.62 + Math.cos(t * 19 + phase) * 0.2 + Math.sin(t * 36) * 0.08 + random() * 0.12;
      const peak = height * Math.sin(t * Math.PI) * profile;
      const side = (t - 0.5) * width;
      for (const [row, fraction] of [0, 0.16, 0.58, 1].entries()) {
        const forward = (1 - fraction) * (peak * 1.8 + random() * 8);
        const y = waterLevel - 1 + peak * fraction;
        positions.push(x + Math.cos(yaw) * side + Math.sin(yaw) * forward, y, z - Math.sin(yaw) * side + Math.cos(yaw) * forward);
        const color = row === 0 ? beach : ridge.clone().lerp(haze, random() * 0.6);
        colors.push(color.r, color.g, color.b);
        if (row && i) {
          const b = positions.length / 3 - 1;
          indices.push(b - 5, b - 1, b, b - 5, b, b - 4);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, fog: false }));
}
