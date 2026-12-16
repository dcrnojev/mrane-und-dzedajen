import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  NormalBlending,
  Points,
  ShaderMaterial,
  Vector2,
  type Blending,
  type Color,
  type Vector3,
} from "three";

export const particleShapes = {
  /** Soft round cloud. */
  puff: 0,
  /** Bright centre fading out; for additive pools. */
  glow: 1,
  /** A paper rectangle that tumbles. */
  confetti: 2,
  /** A solid round drop. */
  blob: 3,
  /** A hot, narrow streak with a soft halo. */
  spark: 4,
} as const;

export type ParticleShape = keyof typeof particleShapes;

export interface ParticleStyle {
  alpha: number;
  /** Each particle starts in one of these, picked at random. */
  colors: readonly Color[];
  /** Fraction of speed lost per second. */
  drag: number;
  /** Colour the particle turns into by the end of its life; null keeps the start colour. */
  endColor: Color | null;
  gravity: number;
  maxLifeSeconds: number;
  minLifeSeconds: number;
  shape: ParticleShape;
  sizeEnd: number;
  sizeStart: number;
}

export interface ParticlePool {
  readonly points: Points;
  spawn(
    style: ParticleStyle,
    position: Vector3,
    velocity: Vector3,
    sizeScale?: number,
  ): void;
  update(deltaSeconds: number): void;
}

const vertexShader = /* glsl */ `
  attribute float size;
  attribute float alpha;
  attribute float shape;
  attribute float angle;
  attribute vec3 tint;
  uniform float viewportHalfHeight;
  varying float vAlpha;
  varying float vShape;
  varying float vAngle;
  varying vec3 vTint;

  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = size * viewportHalfHeight * projectionMatrix[1][1] / max(-viewPosition.z, 0.001);
    vAlpha = alpha;
    vShape = shape;
    vAngle = angle;
    vTint = tint;
  }
`;

const fragmentShader = /* glsl */ `
  varying float vAlpha;
  varying float vShape;
  varying float vAngle;
  varying vec3 vTint;

  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float distanceSquared = dot(p, p);
    float coverage;
    vec3 color = vTint;

    if (vShape < 0.5) {
      coverage = 1.0 - smoothstep(0.25, 1.0, distanceSquared);
    } else if (vShape < 1.5) {
      coverage = 1.0 - smoothstep(0.0, 1.0, distanceSquared);
      color = mix(vTint, vec3(1.0), (1.0 - smoothstep(0.0, 0.25, distanceSquared)) * 0.6);
    } else if (vShape < 2.5) {
      vec2 turned = vec2(cos(vAngle) * p.x - sin(vAngle) * p.y, sin(vAngle) * p.x + cos(vAngle) * p.y);
      float flip = max(abs(cos(vAngle * 1.7)), 0.15);
      coverage = step(abs(turned.x), 0.6) * step(abs(turned.y), 0.35 * flip);
      color *= 0.75 + 0.25 * flip;
    } else if (vShape < 3.5) {
      coverage = 1.0 - smoothstep(0.7, 1.0, distanceSquared);
      color *= 1.0 - 0.25 * smoothstep(0.2, 1.0, distanceSquared);
    } else {
      vec2 streak = vec2(dot(p, vec2(cos(vAngle), sin(vAngle))), dot(p, vec2(-sin(vAngle), cos(vAngle))) * 7.0);
      float core = 1.0 - smoothstep(0.0, 1.0, dot(streak, streak));
      coverage = core + 0.22 * (1.0 - smoothstep(0.0, 1.0, distanceSquared));
      color = vTint * (1.0 + 2.8 * core);
    }

    float opacity = coverage * vAlpha;

    if (opacity < 0.01) discard;

    gl_FragColor = vec4(color, opacity);
    #include <colorspace_fragment>
  }
`;

const confettiSpinRate = 9;

/** A fixed-size particle pool drawn as one `Points` call. When full, new particles replace the oldest. */
export function createParticlePool(
  capacity: number,
  blending: "normal" | "additive",
): ParticlePool {
  const positions = new Float32Array(capacity * 3);
  const tints = new Float32Array(capacity * 3);
  const sizes = new Float32Array(capacity);
  const alphas = new Float32Array(capacity);
  const shapes = new Float32Array(capacity);
  const angles = new Float32Array(capacity);

  const velocities = new Float32Array(capacity * 3);
  const startColors = new Float32Array(capacity * 3);
  const endColors = new Float32Array(capacity * 3);
  const ages = new Float32Array(capacity);
  const lifetimes = new Float32Array(capacity);
  const startSizes = new Float32Array(capacity);
  const endSizes = new Float32Array(capacity);
  const startAlphas = new Float32Array(capacity);
  const gravities = new Float32Array(capacity);
  const drags = new Float32Array(capacity);
  const spinRates = new Float32Array(capacity);

  const geometry = new BufferGeometry();
  const dynamicAttribute = (array: Float32Array, itemSize: number) =>
    new BufferAttribute(array, itemSize).setUsage(DynamicDrawUsage);
  const positionAttribute = dynamicAttribute(positions, 3);
  const tintAttribute = dynamicAttribute(tints, 3);
  const sizeAttribute = dynamicAttribute(sizes, 1);
  const alphaAttribute = dynamicAttribute(alphas, 1);
  const shapeAttribute = dynamicAttribute(shapes, 1);
  const angleAttribute = dynamicAttribute(angles, 1);
  geometry.setAttribute("position", positionAttribute);
  geometry.setAttribute("tint", tintAttribute);
  geometry.setAttribute("size", sizeAttribute);
  geometry.setAttribute("alpha", alphaAttribute);
  geometry.setAttribute("shape", shapeAttribute);
  geometry.setAttribute("angle", angleAttribute);

  const viewportHalfHeight = { value: 400 };
  const blendingMode: Blending =
    blending === "additive" ? AdditiveBlending : NormalBlending;
  const material = new ShaderMaterial({
    blending: blendingMode,
    depthWrite: false,
    fragmentShader,
    transparent: true,
    uniforms: { viewportHalfHeight },
    vertexShader,
  });

  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = blending === "additive" ? 2 : 1;

  const drawingBufferSize = new Vector2();
  points.onBeforeRender = (renderer) => {
    renderer.getDrawingBufferSize(drawingBufferSize);
    viewportHalfHeight.value = drawingBufferSize.y * 0.5;
  };

  let nextIndex = 0;
  let liveCount = 0;

  return {
    points,

    spawn(style, position, velocity, sizeScale = 1) {
      const index = nextIndex;
      nextIndex = (nextIndex + 1) % capacity;
      const offset = index * 3;
      const startColor =
        style.colors[Math.floor(Math.random() * style.colors.length)];
      const endColor = style.endColor ?? startColor;

      if (!startColor || !endColor) return;

      positions[offset] = position.x;
      positions[offset + 1] = position.y;
      positions[offset + 2] = position.z;
      velocities[offset] = velocity.x;
      velocities[offset + 1] = velocity.y;
      velocities[offset + 2] = velocity.z;
      startColors[offset] = startColor.r;
      startColors[offset + 1] = startColor.g;
      startColors[offset + 2] = startColor.b;
      endColors[offset] = endColor.r;
      endColors[offset + 1] = endColor.g;
      endColors[offset + 2] = endColor.b;

      if (lifetimes[index] === 0) liveCount++;

      ages[index] = 0;
      lifetimes[index] =
        style.minLifeSeconds +
        Math.random() * (style.maxLifeSeconds - style.minLifeSeconds);
      startSizes[index] = style.sizeStart * sizeScale;
      endSizes[index] = style.sizeEnd * sizeScale;
      startAlphas[index] = style.alpha;
      gravities[index] = style.gravity;
      drags[index] = style.drag;
      shapes[index] = particleShapes[style.shape];
      angles[index] = Math.random() * Math.PI * 2;
      spinRates[index] =
        style.shape === "confetti"
          ? (Math.random() * 2 - 1) * confettiSpinRate
          : 0;
      shapeAttribute.needsUpdate = true;
    },

    update(deltaSeconds) {
      if (liveCount === 0) return;

      for (let index = 0; index < capacity; index++) {
        const lifetime = lifetimes[index] ?? 0;

        if (lifetime === 0) continue;

        const age = (ages[index] ?? 0) + deltaSeconds;

        if (age >= lifetime) {
          lifetimes[index] = 0;
          sizes[index] = 0;
          alphas[index] = 0;
          liveCount--;
          continue;
        }

        ages[index] = age;
        const offset = index * 3;
        const progress = age / lifetime;
        const slowdown = Math.max(0, 1 - (drags[index] ?? 0) * deltaSeconds);
        const vx = (velocities[offset] ?? 0) * slowdown;
        const vy =
          ((velocities[offset + 1] ?? 0) -
            (gravities[index] ?? 0) * deltaSeconds) *
          slowdown;
        const vz = (velocities[offset + 2] ?? 0) * slowdown;
        velocities[offset] = vx;
        velocities[offset + 1] = vy;
        velocities[offset + 2] = vz;
        positions[offset] = (positions[offset] ?? 0) + vx * deltaSeconds;
        positions[offset + 1] = Math.max(
          0.05,
          (positions[offset + 1] ?? 0) + vy * deltaSeconds,
        );
        positions[offset + 2] =
          (positions[offset + 2] ?? 0) + vz * deltaSeconds;

        for (let channel = 0; channel < 3; channel++) {
          const start = startColors[offset + channel] ?? 0;
          const end = endColors[offset + channel] ?? 0;
          tints[offset + channel] = start + (end - start) * progress;
        }

        const startSize = startSizes[index] ?? 0;
        sizes[index] =
          startSize + ((endSizes[index] ?? 0) - startSize) * progress;
        alphas[index] =
          (startAlphas[index] ?? 0) * fade(shapes[index] ?? 0, progress);
        angles[index] =
          (angles[index] ?? 0) + (spinRates[index] ?? 0) * deltaSeconds;
      }

      positionAttribute.needsUpdate = true;
      tintAttribute.needsUpdate = true;
      sizeAttribute.needsUpdate = true;
      alphaAttribute.needsUpdate = true;
      angleAttribute.needsUpdate = true;
    },
  };
}

/** Opacity over a particle's life: clouds swell in and thin out, paper and drops stay solid until near the end. */
function fade(shape: number, progress: number): number {
  if (shape === particleShapes.puff)
    return Math.min(1, progress * 8) * (1 - progress);

  if (shape === particleShapes.glow || shape === particleShapes.spark)
    return 1 - progress;

  return Math.min(1, (1 - progress) * 4);
}
