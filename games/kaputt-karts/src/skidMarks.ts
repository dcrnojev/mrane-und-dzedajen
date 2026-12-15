import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";

/** One wheel's mark in progress. */
export interface SkidTrail {
  hasPrevious: boolean;
  openSegment: number;
  previousCentre: Vector3;
  previousLeft: Vector3;
  previousRight: Vector3;
}

export interface SkidMarks {
  readonly mesh: Mesh;
  /** Ends the wheel's mark; the next `press` starts a new one. */
  lift(trail: SkidTrail): void;
  /** Extends the wheel's mark to `centre`. `across` is a unit vector across the wheel; `strength` 0 to 1 sets darkness. */
  press(
    trail: SkidTrail,
    centre: Vector3,
    across: Vector3,
    strength: number,
    nowSeconds: number,
  ): void;
  update(nowSeconds: number): void;
}

const markHalfWidth = 0.17;
const markHeight = 0.035;
const segmentLength = 0.8;
const markLifeSeconds = 7;
const maxMarkAlpha = 0.55;
const markColor = new Color("#151515");

/** A ring of flat quads on the road; the oldest quad is reused once all are taken. */
export function createSkidMarks(segmentCapacity: number): SkidMarks {
  const vertexCount = segmentCapacity * 4;
  const positions = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 4);
  const strengths = new Float32Array(vertexCount);
  const births = new Float32Array(segmentCapacity).fill(-Infinity);
  const indices = new Uint32Array(segmentCapacity * 6);

  for (let segment = 0; segment < segmentCapacity; segment++) {
    const first = segment * 4;
    indices.set(
      [first, first + 2, first + 1, first + 1, first + 2, first + 3],
      segment * 6,
    );
  }

  for (let vertex = 0; vertex < vertexCount; vertex++)
    colors.set([markColor.r, markColor.g, markColor.b, 0], vertex * 4);

  const geometry = new BufferGeometry();
  const positionAttribute = new BufferAttribute(positions, 3).setUsage(
    DynamicDrawUsage,
  );
  const colorAttribute = new BufferAttribute(colors, 4).setUsage(
    DynamicDrawUsage,
  );
  geometry.setAttribute("position", positionAttribute);
  geometry.setAttribute("color", colorAttribute);
  geometry.setIndex(new BufferAttribute(indices, 1));

  const material = new MeshBasicMaterial({
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
    side: DoubleSide,
    transparent: true,
    vertexColors: true,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;

  const left = new Vector3();
  const right = new Vector3();
  let nextSegment = 0;

  const writeVertex = (vertex: number, point: Vector3, strength: number) => {
    positions[vertex * 3] = point.x;
    positions[vertex * 3 + 1] = markHeight;
    positions[vertex * 3 + 2] = point.z;
    strengths[vertex] = strength;
  };

  return {
    mesh,

    lift(trail) {
      trail.hasPrevious = false;
      trail.openSegment = -1;
    },

    press(trail, centre, across, strength, nowSeconds) {
      left.copy(centre).addScaledVector(across, -markHalfWidth);
      right.copy(centre).addScaledVector(across, markHalfWidth);

      if (!trail.hasPrevious) {
        trail.hasPrevious = true;
        trail.openSegment = -1;
        trail.previousCentre.copy(centre);
        trail.previousLeft.copy(left);
        trail.previousRight.copy(right);
        return;
      }

      if (trail.openSegment === -1) {
        trail.openSegment = nextSegment;
        nextSegment = (nextSegment + 1) % segmentCapacity;
        const first = trail.openSegment * 4;
        writeVertex(first, trail.previousLeft, strength);
        writeVertex(first + 1, trail.previousRight, strength);
      }

      const first = trail.openSegment * 4;
      writeVertex(first + 2, left, strength);
      writeVertex(first + 3, right, strength);
      births[trail.openSegment] = nowSeconds;
      positionAttribute.needsUpdate = true;

      if (centre.distanceTo(trail.previousCentre) < segmentLength) return;

      trail.openSegment = -1;
      trail.previousCentre.copy(centre);
      trail.previousLeft.copy(left);
      trail.previousRight.copy(right);
    },

    update(nowSeconds) {
      let changed = false;

      for (let segment = 0; segment < segmentCapacity; segment++) {
        const age = nowSeconds - (births[segment] ?? -Infinity);

        if (age > markLifeSeconds + 1) continue;

        changed = true;
        const remaining = Math.max(0, 1 - age / markLifeSeconds);
        const fadeOut = remaining * (2 - remaining);

        for (let corner = 0; corner < 4; corner++) {
          const vertex = segment * 4 + corner;
          colors[vertex * 4 + 3] =
            maxMarkAlpha * (strengths[vertex] ?? 0) * fadeOut;
        }
      }

      if (changed) colorAttribute.needsUpdate = true;
    },
  };
}

export function createSkidTrail(): SkidTrail {
  return {
    hasPrevious: false,
    openSegment: -1,
    previousCentre: new Vector3(),
    previousLeft: new Vector3(),
    previousRight: new Vector3(),
  };
}
