import { BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Points, ShaderMaterial, Vector3, Color } from "three";
import { poseMatrix, type Triple } from "../poseMatrix";
import { seededRandom } from "../seededRandom";
import { sampleAt, type Track } from "../track";
import { chocolate, gold, navy, powder, red, SnowShapes, spruce, timber } from "./snowShapes";
import { elevation } from "./snowTerrain";

function chalet(s: SnowShapes, color: string, tower: boolean) {
  s.box("#715266", [0, -2.5, 0], [12, 7, 9]);
  s.box(color, [0, 4.8, 0], [11.5, 8, 8.5]);
  s.box(powder, [0, 4.6, 0], [11.8, 0.42, 8.9]);
  s.box(timber, [0, 8.58, 0], [11.8, 0.48, 8.9]);
  s.box(chocolate, [0, 2.1, 4.31], [2.5, 4.4, 0.23]);
  s.box(timber, [0, 4.35, 4.88], [11.8, 0.32, 2]);
  s.box(red, [0, 5.3, 5.83], [11.8, 1.3, 0.22]);
  s.box(powder, [0, 5.99, 5.83], [12, 0.19, 0.3]);
  for (const side of [-1, 1]) {
    const x = side * 3.58;
    s.box(chocolate, [side * 5.61, 4.66, 4.2], [0.44, 8.2, 0.45]);
    for (const y of [2.4, 6.6]) {
      s.box(chocolate, [x, y, 4.35], [2.55, 2.68, 0.21]);
      s.add("lamp", gold, [x, y, 4.51], [2.09, 2.24, 0.17]);
      s.box(timber, [x, y, 4.62], [0.17, 2.39, 0.14]);
      s.box(powder, [x, y + 1.39, 4.51], [2.94, 0.21, 0.66]);
    }
    for (const z of [-2, 1.86]) {
      s.box(chocolate, [side * 5.76, 6.7, z], [0.15, 2.6, 2.4]);
      s.add("lamp", gold, [side * 5.86, 6.7, z], [0.15, 2.1, 1.94]);
    }
    s.box(timber, [side * 2.7, 9.12, 0], [6.36, 2.5, 8.5], -side * 0.42);
    s.box(chocolate, [side * 3.29, 10.45, 0], [7.64, 0.76, 11.86], -side * 0.42);
    s.box(powder, [side * 3.43, 11.04, 0], [7.84, 0.67, 12.16], -side * 0.42);
  }
  s.box(chocolate, [0, 9.8, 4.38], [1.94, 1.94, 0.36], 0.785);
  s.add("lamp", gold, [0, 9.8, 4.54], [1.37, 1.37, 0.3], [0, 0, 0.785]);
  s.box(timber, [3.87, 11.71, -1.34], [1.6, 5, 1.74]);
  s.box(powder, [3.87, 14.3, -1.34], [2, 0.44, 2.04]);
  if (!tower) return;
  s.box("#ef8b4e", [-3, 14, -1], [5, 11, 5]);
  s.box(navy, [-3, 19.5, -1], [6, 0.5, 6]);
  s.add("peak", spruce, [-3, 25, -1], [4.4, 11, 4.4]);
  s.add("peak", powder, [-3, 27, -1], [3.3, 8.7, 3.3]);
  s.add("lamp", gold, [-3, 31, -1], [0.64, 1.23, 0.64]);
  for (const side of [-1, 1]) {
    s.add("lamp", gold, [-3 + side * 2.54, 16.9, -1], [0.25, 3, 1.45]);
    s.add("lamp", gold, [-3 + side, 16.9, 1.55], [1.24, 3, 0.25]);
  }
}

function snowman(shapes: SnowShapes) {
  shapes.add("rock", powder, [0, 1.3, 0], [2.43, 2.38, 2.43]);
  shapes.add("rock", powder, [0, 4.4, 0], [1.84, 1.81, 1.84]);
  shapes.add("rock", red, [0, 3.47, 0], [2.14, 0.65, 2.06]);
  shapes.box(red, [0.58, 2.97, 1.8], [0.7, 1.8, 0.32], 0.13);
  shapes.add("peak", "#ff7b08", [0, 4.38, 1.96], [0.41, 1.82, 0.4], [Math.PI / 2, 0, 0]);
  shapes.box(navy, [0, 5.74, 0], [3.82, 0.27, 3.1], 0.16);
  shapes.box(navy, [-0.14, 6.53, 0], [2.1, 1.56, 2], 0.16);
  shapes.box(gold, [-0.1, 6.11, 0], [2.18, 0.44, 2.1], 0.16);
  for (const side of [-1, 1]) {
    shapes.add("rock", navy, [side * 0.49, 4.88, 1.46], [0.24, 0.27, 0.23]);
    shapes.box(chocolate, [side * 2.52, 2.92, 0], [3.1, 0.26, 0.34], side * 0.51);
  }
}

function forest(shapes: SnowShapes, track: Track, detailed: boolean) {
  const random = seededRandom(117);
  const colors = ["#064967", "#006968", "#157373"];
  for (const [index, side] of [
    [48, 1],
    [147, -1],
    [297, -1],
    [505, -1],
    [606, -1],
    [701, -1],
    [770, -1],
    [885, 1],
    [964, 1],
  ] as const) {
    const { point, right, forward } = sampleAt(track, index);
    const p = point.clone().addScaledVector(right, side * 22.2);
    shapes.origin([p.x, elevation(p.x, p.z), p.z], Math.atan2(-forward.x - right.x * side, -forward.z - right.z * side), 1.32);
    snowman(shapes);
  }
  const treeCount = detailed ? 325 : 220;
  for (let i = 0; i < treeCount; i++) {
    const index = Math.floor(random() * track.sampleCount);
    const { point, right } = sampleAt(track, index);
    const side = random() < 0.5 ? -1 : 1;
    const distance = 24 + random() ** 2 * 53;
    const { x, z } = point.clone().addScaledVector(right, side * distance);
    if (index >= 394 && index <= 482) continue;
    if (z < -132 && z > -194 && Math.abs(x) < 133) continue;
    if (x < -95 && Math.abs(z - 20) < 48) continue;
    if (x < 0 && x > -106 && z > 8 && z < 107) continue;
    const y = elevation(x, z);
    if (y < -0.07 || y > 32) continue;
    if (track.samples.some(({ point }) => (point.x - x) ** 2 + (point.z - z) ** 2 < 24 ** 2)) continue;
    shapes.origin([x, y - 0.8, z], random() * 6.28, 0.77 + random() * 1.08);
    if (i % 2 === 0) shapes.add("rock", "#c1d9f9", [0, -0.65, 0], [5.2, 3, 5.2]);
    shapes.box(chocolate, [0, 1.9, 0], [0.78, 4.8, 0.78]);
    for (let j = 0; j < 3; j++) {
      const r = 3.12 - j * 0.57;
      const h = 3.96 + j * 2.42;
      shapes.add("peak", colors[i % colors.length]!, [0, h, 0], [r, 5.4, r]);
      shapes.add("peak", powder, [0, h + 1.04, 0], [r * 0.81, 4.57, r * 0.81]);
    }
  }
  shapes.origin();
}

function cableCar() {
  const s = new SnowShapes();
  const model = new Group();
  s.box(red, [0, 0, 0], [4.3, 3.98, 4.8]);
  s.box(navy, [0, 0.41, 0], [4.4, 2.02, 4.91]);
  s.box("#3a8baf", [0, 0.51, 0], [4.44, 1.31, 4.96]);
  s.box(gold, [0, -0.98, 0], [4.39, 0.24, 4.89]);
  for (const side of [-1, 1]) s.box(red, [side * 1.89, 0.33, 0], [0.46, 2.23, 5]);
  s.box(navy, [0, 0.5, 0], [4.48, 2.04, 0.28]);
  s.box(powder, [0, 2.03, 0], [4.62, 0.36, 5.15]);
  s.box(chocolate, [0, 3.23, 0], [0.34, 2.5, 0.36]);
  s.box(chocolate, [0, 4.45, 0], [0.34, 0.45, 2.1]);
  s.build(model);
  return model;
}

function skiLift(root: Group, s: SnowShapes) {
  const from = new Vector3(3, 34, -191);
  const to = new Vector3(204, 24, 49);
  const yaw = Math.atan2(to.x - from.x, to.z - from.z);
  const sample = (t: number, side: number, p = new Vector3()) => {
    p.copy(from).lerp(to, t);
    p.y -= 5 * Math.sin(Math.PI * t * 2) ** 2;
    p.x += side * 3.6 * Math.cos(yaw);
    p.z -= side * 3.6 * Math.sin(yaw);
    return p;
  };
  for (const t of [0, 0.5, 1]) {
    const p = sample(t, 0);
    s.origin([p.x, p.y, p.z], yaw);
    s.box(navy, [0, -19, t === 0.5 ? 0 : t === 0 ? -5 : 5], [1.23, 38, 1.25]);
    s.box(red, [0, -0.38, 0], [10, 0.86, 1.21]);
    if (t !== 0.5) {
      s.box(navy, [0, 0.3, 0], [12, 0.8, 11]);
      s.box(powder, [0, 0.92, 0], [12.6, 0.52, 11.5]);
      s.box(timber, [0, -7.2, 0], [12, 1.1, 11]);
      s.box(red, [0, -4, t === 0 ? -5 : 5], [12, 7, 0.7]);
    }
    if (t === 0.5) for (const side of [-1, 1]) s.box(navy, [side * 1.88, -2.3, 0], [0.48, 5, 0.6], -side * 0.76);
  }
  const count = 10;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 32; i++) {
      const a = sample(i / 32, side);
      const b = sample((i + 1) / 32, side);
      const mid = a.clone().lerp(b, 0.5);
      s.origin([mid.x, mid.y, mid.z], yaw);
      s.add("box", chocolate, [0, 0, 0], [0.14, 0.14, a.distanceTo(b) + 0.1], [Math.asin((a.y - b.y) / a.distanceTo(b)), 0, 0]);
    }
  }
  s.origin();
  const car = cableCar();
  const parts = car.children.map((child) => {
    const mesh = child as InstancedMesh;
    const instances = new InstancedMesh(mesh.geometry, mesh.material, count * mesh.count);
    instances.frustumCulled = false;
    const matrix = new Matrix4();
    const local = Array.from({ length: mesh.count }, (_, i) => {
      mesh.getMatrixAt(i, matrix);
      return matrix.clone();
    });
    const color = new Color();
    for (let i = 0; i < instances.count; i++) {
      mesh.getColorAt(i % mesh.count, color);
      instances.setColorAt(i, color);
    }
    root.add(instances);
    return { instances, local };
  });
  const transform = new Matrix4();
  const part = new Matrix4();
  const p = new Vector3();
  return (now: number) => {
    for (let i = 0; i < count; i++) {
      const progress = (now * 0.023 + (i * 2) / count) % 2;
      const t = 1 - Math.abs(1 - progress);
      const side = (progress < 1 ? 1 : -1) * Math.min(1, t * 48, (1 - t) * 48);
      sample(t, side, p);
      poseMatrix({ position: [p.x, p.y - 4.45, p.z], rotation: [0, yaw, Math.sin(i + now) * 0.035] }, transform);
      for (const { instances, local } of parts) {
        local.forEach((base, j) => instances.setMatrixAt(i * local.length + j, part.multiplyMatrices(transform, base)));
        instances.instanceMatrix.needsUpdate = true;
      }
    }
  };
}

export function resort(root: Group, shapes: SnowShapes, track: Track, detailed: boolean) {
  const colors = ["#d86038", "#8b3c2c", "#eda241", "#117879", "#d73442"];
  const random = seededRandom(341);
  const vents: Triple[] = [];
  const build = (x: number, z: number, yaw: number, scale: number, id: number, tower = false) => {
    const y = elevation(x, z);
    shapes.origin([x, y, z], yaw, scale);
    chalet(shapes, colors[id % colors.length]!, tower);
    const p = new Vector3(3.87, 14.56, -1.34).multiplyScalar(scale).applyAxisAngle(new Vector3(0, 1, 0), yaw);
    vents.push([x + p.x, y + p.y, z + p.z]);
  };
  for (let i = 0; i < 10; i++) {
    build(-97 + i * 22, -150 - random() * 3, -0.3 + random() * 0.32, 1 + random() * 0.26, i, i === 5);
    if (detailed || i % 2 === 0) build(-112 + i * 25, -182 - random() * 10, -0.38, 1.2, i + 3, i === 8);
  }
  for (let i = 0; i < 5; i++) {
    build(190 - 18 * i, 113 + i * 9, -2.46, 1.17, i, i === 2);
    build(-116 - i * 21, -140 + i * 18, 1.3, 1.21, i + 2, i === 3);
  }
  shapes.origin();
  forest(shapes, track, detailed);
  const cabins = skiLift(root, shapes);
  const mist = smoke(root, vents);
  return (now: number) => {
    cabins(now);
    mist.value = now;
  };
}

function smoke(root: Group, vents: Triple[]) {
  const points = [];
  for (const vent of vents) for (let j = 0; j < 6; j++) points.push(...vent);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  const time = { value: 0 };
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time },
    vertexShader: `
    uniform float time;
    varying float opacity;
    void main() {
      float t=fract(float(gl_VertexID)/6.0+time*0.26);
      vec3 p=position+vec3(t*t*4.0, t*8.0, sin(t*6.28)*0.5);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
      gl_PointSize=clamp((1.0+t*1.8)*500.0/gl_Position.w,1.0,88.0);
      opacity=(1.0-t)*0.56;
    }
   `,
    fragmentShader: `
    varying float opacity;
    void main(){
      gl_FragColor=vec4(0.94,0.97,1.,opacity*(1.0-smoothstep(0.17,0.5,length(gl_PointCoord-0.5))));
    }
   `,
  });
  root.add(new Points(geometry, material));
  return time;
}
