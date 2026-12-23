import {
  BoxGeometry,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Material,
} from "three";
import { embankmentReach, raisedRoadHeight, trackHalfWidth, wallDistance, type Track, type TrackSample } from "../track";

/** Lateral edge of the raised ground: just past the tyre walls. */
const deckEdge = trackHalfWidth + wallDistance + 1.8;
const deckThickness = 1.2;
/** Where the shoulders start, tucked under the road ribbon's edge. */
const shoulderInner = trackHalfWidth - 0.5;
/** Slopes and abutments reach a little below the ground plane so no seam shows where they meet it. */
const footHeight = -0.3;
const pillarSpacing = 11;
const pillarLaterals = [-13, 0, 13];
const pillarSize = 1.8;
/** A pillar keeps this far from the centre line of a road that passes under its bridge. */
const pillarClearance = trackHalfWidth + wallDistance + 2.5;
/** Road this much lower than a raised part, close by, runs underneath it: that part becomes a bridge. */
const underpassDrop = 3;

type Point = readonly [number, number, number];

/**
 * The ground a raised road stands on: grassy shoulders and slopes down to the ground, and concrete bridges on pillars
 * where another part of the road passes underneath. `ground` should map its texture by world x and z, like the ground.
 */
export function createEmbankments(track: Track, ground: Material): Group {
  const group = new Group();
  const bridge = findBridges(track);
  const grass: number[] = [];
  const concrete: number[] = [];
  const pillars: Matrix4[] = [];
  const count = track.sampleCount;

  for (let index = 0; index < count; index++) {
    const from = track.samples[index]!;
    const to = track.samples[(index + 1) % count]!;

    if (from.point.y <= raisedRoadHeight && to.point.y <= raisedRoadHeight) continue;

    const onBridge = bridge[index] && bridge[(index + 1) % count];

    for (const side of [-1, 1]) {
      quad(
        onBridge ? concrete : grass,
        at(from, side * shoulderInner, 0),
        at(to, side * shoulderInner, 0),
        at(to, side * deckEdge, 0),
        at(from, side * deckEdge, 0),
      );

      if (onBridge) {
        quad(
          concrete,
          at(from, side * deckEdge, 0),
          at(to, side * deckEdge, 0),
          at(to, side * deckEdge, -deckThickness),
          at(from, side * deckEdge, -deckThickness),
        );
      } else {
        quad(
          grass,
          at(from, side * deckEdge, 0),
          at(to, side * deckEdge, 0),
          foot(to, side * (deckEdge + embankmentReach(to.point.y))),
          foot(from, side * (deckEdge + embankmentReach(from.point.y))),
        );
      }
    }

    if (onBridge) {
      quad(
        concrete,
        at(from, -deckEdge, -deckThickness),
        at(to, -deckEdge, -deckThickness),
        at(to, deckEdge, -deckThickness),
        at(from, deckEdge, -deckThickness),
      );
    }

    // Where a bridge meets its embankment, a wall closes the end of the embankment.
    if (bridge[index] !== bridge[(index + 1) % count]) {
      const end = bridge[index] ? to : from;
      quad(concrete, at(end, -deckEdge, -deckThickness), at(end, deckEdge, -deckThickness), foot(end, deckEdge), foot(end, -deckEdge));

      for (const side of [-1, 1]) {
        triangle(
          grass,
          at(end, side * deckEdge, 0),
          foot(end, side * (deckEdge + embankmentReach(end.point.y))),
          foot(end, side * deckEdge),
        );
      }
    }
  }

  const spacing = Math.max(1, Math.round(pillarSpacing * track.samplesPerUnit));

  for (let index = 0; index < count; index += spacing) {
    const sample = track.samples[index]!;

    if (!bridge[index]) continue;

    for (const lateral of pillarLaterals) {
      const x = sample.point.x + sample.right.x * lateral;
      const z = sample.point.z + sample.right.z * lateral;

      if (blocksRoadBelow(track, x, z, sample.point.y)) continue;

      const height = sample.point.y - deckThickness - footHeight;
      pillars.push(new Matrix4().makeScale(1, height, 1).setPosition(x, footHeight + height / 2, z));
    }
  }

  const concreteMaterial = new MeshStandardMaterial({ color: "#b9b2a6", roughness: 0.9, side: DoubleSide });
  group.add(surface(grass, ground, true), surface(concrete, concreteMaterial, false));

  if (pillars.length > 0) {
    const pillarMesh = new InstancedMesh(new BoxGeometry(pillarSize, 1, pillarSize), concreteMaterial, pillars.length);
    pillars.forEach((matrix, index) => pillarMesh.setMatrixAt(index, matrix));
    pillarMesh.castShadow = true;
    pillarMesh.receiveShadow = true;
    group.add(pillarMesh);
  }

  return group;
}

/** Marks each sample whose road is raised over another, lower part of the track close enough for its slopes to bury it. */
function findBridges(track: Track): boolean[] {
  const count = track.sampleCount;
  // Parts of the track this close along the road are just the same stretch, never an underpass.
  const minimumGap = Math.round(80 * track.samplesPerUnit);

  return track.samples.map((sample, index) => {
    if (sample.point.y <= raisedRoadHeight + underpassDrop) return false;

    const reach = deckEdge * 2 + embankmentReach(sample.point.y) + 2;

    return track.samples.some((other, otherIndex) => {
      const gap = Math.abs(otherIndex - index);

      if (Math.min(gap, count - gap) < minimumGap || other.point.y > sample.point.y - underpassDrop) return false;

      return Math.hypot(other.point.x - sample.point.x, other.point.z - sample.point.z) < reach;
    });
  });
}

/** Whether a pillar at (x, z) under a bridge at `height` would stand on the road passing beneath. */
function blocksRoadBelow(track: Track, x: number, z: number, height: number): boolean {
  return track.samples.some(
    (sample) => sample.point.y < height - underpassDrop && Math.hypot(sample.point.x - x, sample.point.z - z) < pillarClearance,
  );
}

function at(sample: TrackSample, lateral: number, height: number): Point {
  return [sample.point.x + sample.right.x * lateral, sample.point.y + height, sample.point.z + sample.right.z * lateral];
}

function foot(sample: TrackSample, lateral: number): Point {
  return [sample.point.x + sample.right.x * lateral, footHeight, sample.point.z + sample.right.z * lateral];
}

function quad(target: number[], a: Point, b: Point, c: Point, d: Point): void {
  triangle(target, a, b, c);
  triangle(target, a, c, d);
}

function triangle(target: number[], a: Point, b: Point, c: Point): void {
  target.push(...a, ...b, ...c);
}

function surface(positions: number[], material: Material, worldUvs: boolean): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));

  if (worldUvs) {
    const uvs: number[] = [];

    for (let index = 0; index < positions.length; index += 3) uvs.push(positions[index]!, -positions[index + 2]!);

    geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  }

  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
