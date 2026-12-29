import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  type Group,
  type CanvasTexture,
  type Vector3,
} from "three";
import { canvasTexture, paintSpeckledSurface } from "../canvasTexture";
import { seededRandom } from "../seededRandom";
import { ribbonGeometry, sampleAt, trackHalfWidth, wallDistance, type Track } from "../track";
import { chocolate, gold, navy, powder, red, timber, type SnowShapes } from "./snowShapes";

const railOffset = trackHalfWidth + wallDistance + 0.65;

function planks() {
  const random = seededRandom(211);
  return canvasTexture(256, 128, (ctx) => {
    ctx.fillStyle = "#442134";
    ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = ["#bc6637", "#c5783d", "#ba6037", "#b4562e"][i % 4]!;
      ctx.fillRect(0, i * 16, 256, 15);
      for (let j = 0; j < 20; j++) {
        ctx.fillStyle = j % 2 ? "#823c284f" : "#ffd2794d";
        ctx.fillRect(random() * 256, random() * 14 + i * 16, random() * 75, 1);
      }
      for (const x of [5, 60, 196, 251]) {
        ctx.fillStyle = "#432c37";
        ctx.fillRect(x, i * 16 + 6, 3, 3);
      }
    }
  });
}

function blackIce() {
  const random = seededRandom(557);
  return canvasTexture(256, 256, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 256, 0);
    gradient.addColorStop(0, "#cefbff");
    gradient.addColorStop(0.3, "#60c2e3");
    gradient.addColorStop(0.6, "#74e3f7");
    gradient.addColorStop(1, "#e6fcff");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "#ffffff9c";
    for (let j = 0; j < 20; j++) {
      ctx.beginPath();
      const x = random() * 256;
      const y = random() * 256;
      ctx.moveTo(x, y);
      ctx.lineTo(x + 12, y - 11);
      ctx.lineTo(x + 16, y - 8);
      ctx.lineTo(x + 32, y - 17);
      ctx.stroke();
    }
    for (let j = 0; j < 10; j++) {
      ctx.fillStyle = "#ffffff50";
      ctx.beginPath();
      ctx.moveTo(0, j * 32);
      ctx.lineTo(256, j * 32 - 90);
      ctx.lineTo(256, j * 32 - 87 + random() * 11);
      ctx.closePath();
      ctx.fill();
    }
  });
}

function crossing(track: Track, start: number, end: number, width: number, texture: CanvasTexture, tileLength: number) {
  const points: number[] = [];
  const uvs: number[] = [];
  const faces: number[] = [];
  for (let i = start; i <= end; i++) {
    const { point, right } = sampleAt(track, i);
    for (const s of [-1, 1]) {
      points.push(point.x + s * width * right.x, 0.034, point.z + s * width * right.z);
      uvs.push((s + 1) * 0.5, (i - start) / (tileLength * track.samplesPerUnit));
    }
    const v = (i - start) * 2;
    if (i < end) faces.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
  }
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const mesh = new Mesh(
    geometry,
    new MeshStandardMaterial({
      map: texture,
      roughness: width === trackHalfWidth ? 0.17 : 0.87,
      polygonOffset: true,
      polygonOffsetUnits: -1,
    }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

function railPoint(track: Track, i: number, side: number): Vector3 {
  const { point, right } = sampleAt(track, i);
  return point.clone().addScaledVector(right, side * railOffset);
}

function fences(shapes: SnowShapes, track: Track) {
  for (const side of [-1, 1]) {
    const spacing = 6;
    for (let i = 0; i < track.sampleCount; i += spacing) {
      if (side > 0 && i >= 618 && i < 720) continue;
      const a = railPoint(track, i, side);
      const b = railPoint(track, Math.min(i + spacing, track.sampleCount), side);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const mid = a.clone().lerp(b, 0.5);
      const span = b.distanceTo(a) + 0.12;
      const bridge = i >= 798 && i <= 855;
      const cave = i >= 396 && i <= 477;
      const lake = side > 0 && ((i > 0 && i < 100) || (i > 186 && i < 352));
      const striped = i % 24 === 0 && !bridge && !cave;
      shapes.origin([mid.x, lake ? -0.82 : 0, mid.z], yaw);
      shapes.box(cave ? "#3d759e" : chocolate, [0, 0.74, 0], [0.48, 0.98, span]);
      shapes.box(cave ? "#7fffff" : powder, [0, 1.27, 0], [0.58, 0.16, span]);
      shapes.origin([a.x, lake ? -0.82 : 0, a.z], yaw);
      shapes.box(bridge ? timber : striped ? red : navy, [0, 0.82, 0], [0.82, 1.9, 0.78]);
      shapes.box(powder, [0, 1.82, 0], [0.91, 0.2, 0.88]);
      if (striped) {
        shapes.box(red, [0, 2.4, 0], [0.18, 2, 0.18]);
        shapes.box(gold, [0, 3.2, 0.76], [0.16, 0.84, 1.52]);
        shapes.box(red, [0, 3.2, 0.45], [0.18, 0.84, 0.44]);
      }
      if (side === -1 && [156, 288, 372, 504, 564, 636, 708, 756, 882, 942].includes(i)) {
        const before = sampleAt(track, i);
        const turn = sampleAt(track, i + 28).forward.dot(before.right);
        const outside = turn > 0 ? -1 : 1;
        if (i < 618 || i >= 720 || outside < 0) {
          const anchor = railPoint(track, i, outside);
          shapes.origin([anchor.x, 3.8, anchor.z], Math.atan2(-before.forward.x, -before.forward.z) - outside * 0.68);
          shapes.box(navy, [0, 0, 0], [4.4, 3.22, 0.24]);
          shapes.box(timber, [0, -2.16, -0.36], [0.44, 4.2, 0.46]);
          for (const direction of [-1, 1]) {
            for (const x of [-0.86, 0.86]) shapes.box(gold, [x, direction * 0.48, 0.18], [1.6, 0.55, 0.15], outside * direction * 0.74);
          }
        }
      }
      if (bridge) {
        shapes.origin([a.x, 0, a.z], yaw);
        shapes.box(timber, [0, 2.3, 0], [1.1, 4.6, 1]);
        shapes.add("lamp", gold, [0, 5, 0], [1.22, 1.12, 1.22]);
        shapes.box(navy, [0, 5.75, 0], [1.7, 0.5, 1.7]);
        shapes.add("peak", powder, [0, 6.35, 0], [1.38, 1.1, 1.38]);
      }
    }
  }
  shapes.origin();
}

function startArch(root: Group, shapes: SnowShapes, track: Track) {
  const { point, forward } = sampleAt(track, 0);
  const yaw = Math.atan2(-forward.x, -forward.z);
  shapes.origin([point.x, 0, point.z], yaw);
  for (const side of [-1, 1]) {
    shapes.box(chocolate, [side * 18.6, 4.7, 0], [2.5, 10, 2.5]);
    shapes.box(red, [side * 18.6, 2.1, 0], [2.9, 4.2, 2.9]);
    shapes.box(powder, [side * 18.6, 3.3, 0], [3, 0.78, 3]);
    shapes.box(timber, [side * 15.8, 5.9, 0], [7.7, 0.95, 1.45], -side * 0.68);
    shapes.add("lamp", gold, [side * 18.6, 11.2, 0], [1.8, 1.8, 1.8]);
    shapes.add("peak", powder, [side * 18.6, 12.6, 0], [2.15, 1.8, 2.15]);
  }
  shapes.box(timber, [0, 8.52, 0], [40, 3.4, 2.4]);
  shapes.box(chocolate, [0, 10.1, 0], [41, 0.49, 3.35]);
  shapes.box(powder, [0, 10.56, 0], [41.4, 0.6, 3.5]);
  for (let i = -16; i <= 16; i++) shapes.add("lamp", gold, [i * 1.12, 6.7, 0.8], [0.34, 0.4, 0.36]);
  shapes.origin();
  const banner = canvasTexture(768, 96, (ctx) => {
    ctx.fillStyle = navy;
    ctx.fillRect(0, 0, 768, 96);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(384, 48);
      ctx.scale(side, 1);
      for (const x of [270, 328]) {
        ctx.fillStyle = x === 270 ? gold : red;
        ctx.beginPath();
        ctx.moveTo(x, -48);
        ctx.lineTo(x + 56, 0);
        ctx.lineTo(x, 48);
        ctx.lineTo(x + 53, 48);
        ctx.lineTo(x + 109, 0);
        ctx.lineTo(x + 53, -48);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.fillStyle = powder;
    ctx.font = "italic 1000 60px Arial";
    ctx.textAlign = "center";
    if (track.mirror) {
      ctx.translate(768, 0);
      ctx.scale(-1, 1);
    }
    ctx.fillText("FROSTBITE PASS", 384, 69, 504);
  });
  const sign = new Mesh(new PlaneGeometry(23, 2.875), new MeshStandardMaterial({ map: banner, emissiveMap: banner, emissive: "#777777" }));
  sign.rotation.y = yaw;
  sign.position.copy(point).addScaledVector(forward, -1.23).setY(8.42);
  root.add(sign);
}

export function snowRoad(root: Group, shapes: SnowShapes, track: Track) {
  const map = canvasTexture(128, 128, (ctx) => paintSpeckledSurface(ctx, track.theme.ground, 340, 2, seededRandom(914)));
  map.wrapT = RepeatWrapping;
  map.anisotropy = 4;
  const snow = new MeshStandardMaterial({ map });
  for (const side of [-1, 1]) {
    const verge = new Mesh(ribbonGeometry(track, side > 0 ? 10 : -18, side > 0 ? 18 : -10, 0), snow);
    verge.receiveShadow = true;
    root.add(verge);
  }
  const shade = canvasTexture(16, 128, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 128);
    gradient.addColorStop(0, "#06459000");
    gradient.addColorStop(0.18, "#064590a8");
    gradient.addColorStop(0.82, "#064590a8");
    gradient.addColorStop(1, "#06459000");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 16, 128);
  });
  const roofShade = crossing(track, 391, 483, 17.4, shade, 92 / track.samplesPerUnit);
  roofShade.material.transparent = true;
  roofShade.material.depthWrite = false;
  roofShade.position.y = 0.005;
  root.add(roofShade);
  const ice = blackIce();
  root.add(
    crossing(track, 238, 274, trackHalfWidth, ice, 21),
    crossing(track, 463, 499, trackHalfWidth, ice, 21),
    crossing(track, 799, 855, 17.9, planks(), 6),
  );
  fences(shapes, track);
  startArch(root, shapes, track);
}
