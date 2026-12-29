import { Color, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, Shape, Vector3, type Scene } from "three";
import type { ItemEvent } from "./items";
import { baseTopSpeed, driftTier, type Kart } from "./kart";
import type { KartState, KartWatch } from "./kartWatch";
import { createParticlePool, type ParticleStyle } from "./particles";
import { createSkidMarks, createSkidTrail, type SkidTrail } from "./skidMarks";

export interface Effects {
  item(event: ItemEvent, kart: Kart): void;
  update(deltaSeconds: number): void;
}

interface WheelSpot {
  x: number;
  z: number;
}

interface KartEmitters {
  stars: Mesh[];
  driftSparkDebt: number;
  dustDebt: number;
  flameDebt: number;
  rearWheels: WheelSpot[];
  smokeDebt: number;
  skidTrails: SkidTrail[];
}

const softCapacity = 1600;
const glowCapacity = 700;
const skidSegmentCapacity = 1800;

const smokePerSecond = 62;
const dustMinSpeed = 4;
const dustPerSecondAtTopSpeed = 34;
const flamesPerPipePerSecond = 52;
const finishCannons: readonly WheelSpot[] = [
  { x: -2.5, z: 1 },
  { x: 2.5, z: 1 },
];
const finishFountainSeconds = 2.6;
const finishConfettiPerSecond = 70;

const confettiColors = ["#ff4757", "#ffa502", "#fff200", "#2ed573", "#1e90ff", "#a55eea", "#ff6bcb"].map((hex) => new Color(hex));

const dirtDust: ParticleStyle = {
  alpha: 0.55,
  colors: [new Color("#b39a68"), new Color("#9a8656"), new Color("#a3a36a")],
  drag: 2.2,
  endColor: null,
  gravity: -0.6,
  maxLifeSeconds: 1,
  minLifeSeconds: 0.6,
  shape: "puff",
  sizeEnd: 2,
  sizeStart: 0.7,
};

const tyreSmoke: ParticleStyle = {
  alpha: 0.52,
  colors: [new Color("#f4f2ff"), new Color("#cdc4ce")],
  drag: 1.8,
  endColor: null,
  gravity: -1,
  maxLifeSeconds: 0.72,
  minLifeSeconds: 0.38,
  shape: "puff",
  sizeEnd: 1.75,
  sizeStart: 0.54,
};

const landingDust: ParticleStyle = {
  alpha: 0.6,
  colors: [new Color("#d9cfb8"), new Color("#c8bca0")],
  drag: 4,
  endColor: null,
  gravity: 0,
  maxLifeSeconds: 0.8,
  minLifeSeconds: 0.5,
  shape: "puff",
  sizeEnd: 2.4,
  sizeStart: 0.9,
};

const sparks: ParticleStyle = {
  alpha: 1,
  colors: [new Color("#fff0a0"), new Color("#ffd36b"), new Color("#ffb020")],
  drag: 1.2,
  endColor: new Color("#ff5a00"),
  gravity: 26,
  maxLifeSeconds: 0.5,
  minLifeSeconds: 0.25,
  shape: "glow",
  sizeEnd: 0.1,
  sizeStart: 0.35,
};

const sparksPerWheelPerSecond = 32;

/** Spark colour per mini-turbo tier, so the player sees the charge grow: blue, then orange, then pink. */
const driftSparksByTier: readonly ParticleStyle[] = ["#5ab4ff", "#ff9a1f", "#ff4fd8"].map((color) => ({
  alpha: 1,
  colors: [new Color("#ffffff"), new Color(color)],
  drag: 2,
  endColor: new Color(color),
  gravity: 14,
  maxLifeSeconds: 0.3,
  minLifeSeconds: 0.11,
  shape: "spark",
  sizeEnd: 0.14,
  sizeStart: 0.52,
}));

const flames: ParticleStyle = {
  alpha: 0.9,
  colors: [new Color("#fff6c0"), new Color("#ffe28a")],
  drag: 3,
  endColor: new Color("#ff3d00"),
  gravity: -4,
  maxLifeSeconds: 0.26,
  minLifeSeconds: 0.14,
  shape: "glow",
  sizeEnd: 0.25,
  sizeStart: 0.62,
};

const jellyBlobs: ParticleStyle = {
  alpha: 0.9,
  colors: [new Color("#4cd964"), new Color("#6ee87f"), new Color("#2fbf4f")],
  drag: 0.8,
  endColor: null,
  gravity: 24,
  maxLifeSeconds: 0.9,
  minLifeSeconds: 0.6,
  shape: "blob",
  sizeEnd: 0.3,
  sizeStart: 0.6,
};

const oilDrops: ParticleStyle = {
  ...jellyBlobs,
  colors: [new Color("#1b1736"), new Color("#724aff")],
  sizeStart: 0.35,
};

const confetti: ParticleStyle = {
  alpha: 1,
  colors: confettiColors,
  drag: 1.6,
  endColor: null,
  gravity: 7,
  maxLifeSeconds: 1.5,
  minLifeSeconds: 1,
  shape: "confetti",
  sizeEnd: 0.4,
  sizeStart: 0.45,
};

const finishConfetti: ParticleStyle = {
  ...confetti,
  drag: 1.2,
  gravity: 5,
  maxLifeSeconds: 3.2,
  minLifeSeconds: 2.4,
  sizeEnd: 0.55,
  sizeStart: 0.6,
};

function starGeometry() {
  const shape = new Shape();
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5;
    const radius = i % 2 ? 0.13 : 0.29;
    const x = Math.sin(angle) * radius;
    const y = Math.cos(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return new ExtrudeGeometry(shape, {
    depth: 0.06,
    bevelSegments: 1,
    bevelSize: 0.028,
    bevelThickness: 0.025,
  }).center();
}

/** Dust, smoke, sparks, flames, splats, confetti and skid marks, driven by what the kart watch sees. */
export function createEffects(scene: Scene, watch: KartWatch): Effects {
  const soft = createParticlePool(softCapacity, "normal");
  const glow = createParticlePool(glowCapacity, "additive");
  const skidMarks = createSkidMarks(skidSegmentCapacity);
  const root = new Group();
  root.add(skidMarks.mesh, soft.points, glow.points);
  scene.add(root);

  const emitters = new Map<Kart, KartEmitters>();
  const starShape = starGeometry();
  const starMaterials = [
    new MeshBasicMaterial({ color: new Color("#ffdf49").multiplyScalar(2.5) }),
    new MeshBasicMaterial({ color: "#ff941f" }),
  ];

  for (const kart of watch.karts) {
    const stars = Array.from({ length: 3 }, () => new Mesh(starShape, starMaterials));
    root.add(...stars);
    const rearWheels = kart.model.wheels
      .filter((wheel) => wheel.position.z < 0)
      .map((wheel) => ({ x: wheel.position.x, z: wheel.position.z }));
    emitters.set(kart, {
      stars,
      dustDebt: 0,
      driftSparkDebt: 0,
      flameDebt: 0,
      rearWheels,
      smokeDebt: 0,
      skidTrails: rearWheels.map(() => createSkidTrail()),
    });
  }

  const position = new Vector3();
  const velocity = new Vector3();
  const carry = new Vector3();
  const across = new Vector3();
  const exhaustDirection = new Vector3();
  let nowSeconds = 0;
  let finishingKart: Kart | null = null;
  let finishFountainLeft = 0;
  let finishConfettiDebt = 0;

  const placeOnKart = (kart: Kart, spot: WheelSpot, height: number) => kart.model.frame.localToWorld(position.set(spot.x, height, spot.z));

  const randomDirection = (target: Vector3) => {
    const y = Math.random() * 2 - 1;
    const ring = Math.sqrt(1 - y * y);
    const angle = Math.random() * Math.PI * 2;
    return target.set(Math.cos(angle) * ring, y, Math.sin(angle) * ring);
  };

  const burst = (
    style: ParticleStyle,
    count: number,
    origin: Vector3,
    inheritedVelocity: Vector3,
    minSpeed: number,
    maxSpeed: number,
    lift: number,
  ) => {
    const pool = style.shape === "glow" ? glow : soft;

    for (let index = 0; index < count; index++) {
      randomDirection(velocity)
        .multiplyScalar(minSpeed + Math.random() * (maxSpeed - minSpeed))
        .add(inheritedVelocity);
      velocity.y += lift;
      pool.spawn(style, origin, velocity);
    }
  };

  const dustRing = (kart: Kart, count: number, speed: number, scale: number) => {
    for (let index = 0; index < count; index++) {
      const angle = (index / count) * Math.PI * 2 + Math.random() * 0.4;
      position.set(kart.position.x + Math.cos(angle) * 1.2, kart.position.y + 0.25, kart.position.z + Math.sin(angle) * 1.2);
      velocity.set(Math.cos(angle) * speed + kart.velocity.x * 0.3, 0.6 + Math.random(), Math.sin(angle) * speed + kart.velocity.z * 0.3);
      soft.spawn(landingDust, position, velocity, scale);
    }
  };

  const exhaustFlames = (kart: Kart, count: number, speed: number) => {
    const { exhausts } = kart.model;
    kart.model.frame.updateWorldMatrix(true, false);
    const back = exhaustDirection.set(0, 0, -1).transformDirection(kart.model.frame.matrixWorld);

    for (let index = 0; index < count; index++) {
      const nozzle = exhausts[index % exhausts.length];

      if (!nozzle) continue;

      nozzle.getWorldPosition(position);
      velocity.set(
        kart.velocity.x * 0.85 + back.x * speed + (Math.random() - 0.5) * 2,
        kart.verticalSpeed * 0.85 + back.y * speed + Math.random() * 1.5,
        kart.velocity.z * 0.85 + back.z * speed + (Math.random() - 0.5) * 2,
      );
      glow.spawn(flames, position, velocity);
    }
  };

  const emitFromWheels = (kart: Kart, spots: readonly WheelSpot[], style: ParticleStyle, count: number) => {
    for (let index = 0; index < count; index++) {
      const spot = spots[Math.floor(Math.random() * spots.length)];

      if (!spot) return;

      placeOnKart(kart, spot, 0.3);
      velocity.set(
        kart.velocity.x * 0.15 + (Math.random() - 0.5) * 2.5,
        0.8 + Math.random() * 1.4,
        kart.velocity.z * 0.15 + (Math.random() - 0.5) * 2.5,
      );
      soft.spawn(style, position, velocity);
    }
  };

  const updateKart = (state: KartState, deltaSeconds: number) => {
    const { kart } = state;
    const emitter = emitters.get(kart);

    if (!emitter) return;

    emitter.stars.forEach((star, index) => {
      star.visible = kart.starSeconds > 0;
      if (!star.visible) return;

      const angle = nowSeconds * 3.6 + (index * 2 * Math.PI) / emitter.stars.length;
      star.position.copy(kart.position);
      star.position.x += Math.cos(angle) * 1.95;
      star.position.y += 1.05 + Math.sin(angle * 2) * 0.4;
      star.position.z += Math.sin(angle) * 1.95;
      star.rotation.set(0, kart.heading, Math.sin(angle) * 0.4);
      star.scale.setScalar(Math.min(1, kart.starSeconds * 2));
    });

    const markStrength = 0.35 + 0.65 * state.skidStrength;
    const yaw = kart.heading + kart.model.frame.rotation.y;
    across.set(-Math.cos(yaw), 0, Math.sin(yaw));

    emitter.rearWheels.forEach((spot, index) => {
      const trail = emitter.skidTrails[index];

      if (!trail) return;

      if (state.skidStrength > 0 || (state.onGround && state.offRoad && state.groundSpeed > 4))
        skidMarks.press(trail, placeOnKart(kart, spot, 0), across, markStrength, nowSeconds);
      else skidMarks.lift(trail);
    });

    if (state.onGround && state.offRoad && state.groundSpeed > dustMinSpeed) {
      emitter.dustDebt += dustPerSecondAtTopSpeed * Math.min(1, state.groundSpeed / baseTopSpeed) * deltaSeconds;
      const count = Math.floor(emitter.dustDebt);
      emitter.dustDebt -= count;
      emitFromWheels(kart, emitter.rearWheels, dirtDust, count);
    }

    if (state.skidStrength > 0) {
      emitter.smokeDebt += smokePerSecond * state.skidStrength * deltaSeconds;
      const count = Math.floor(emitter.smokeDebt);
      emitter.smokeDebt -= count;
      emitFromWheels(kart, emitter.rearWheels, tyreSmoke, count);
    }

    const driftSparkStyle = driftSparksByTier[driftTier(kart) - 1];

    if (driftSparkStyle && state.onGround) {
      emitter.driftSparkDebt += sparksPerWheelPerSecond * deltaSeconds;
      const count = Math.floor(emitter.driftSparkDebt);
      emitter.driftSparkDebt -= count;

      for (let index = 0; index < count * emitter.rearWheels.length; index++) {
        const spot = emitter.rearWheels[index % emitter.rearWheels.length];

        if (!spot) break;

        placeOnKart(kart, spot, 0.15);
        velocity.set(
          kart.velocity.x * 0.2 + (Math.random() - 0.5) * 4,
          1.5 + Math.random() * 2.5,
          kart.velocity.z * 0.2 + (Math.random() - 0.5) * 4,
        );
        glow.spawn(driftSparkStyle, position, velocity);
      }
    }

    if (kart.boostSeconds > 0) {
      emitter.flameDebt += flamesPerPipePerSecond * deltaSeconds;
      const count = Math.floor(emitter.flameDebt);
      emitter.flameDebt -= count;
      exhaustFlames(kart, count * kart.model.exhausts.length, 8);
    }
  };

  const updateFinishFountain = (deltaSeconds: number) => {
    if (!finishingKart || finishFountainLeft <= 0) return;

    finishFountainLeft -= deltaSeconds;
    finishConfettiDebt += finishConfettiPerSecond * deltaSeconds;
    const count = Math.floor(finishConfettiDebt);
    finishConfettiDebt -= count;

    for (let index = 0; index < count; index++) {
      const cannon = finishCannons[index % finishCannons.length];

      if (!cannon) continue;

      placeOnKart(finishingKart, cannon, 1);
      randomDirection(velocity).multiplyScalar(3);
      velocity.x += finishingKart.velocity.x * 0.8;
      velocity.y += 11 + Math.random() * 4;
      velocity.z += finishingKart.velocity.z * 0.8;
      soft.spawn(finishConfetti, position, velocity);
    }
  };

  watch.subscribe({
    bumped(a, b, closingSpeed, contact) {
      carry.copy(a.velocity).add(b.velocity).multiplyScalar(0.3).setY(0);
      burst(sparks, Math.min(24, Math.round(4 + closingSpeed * 1.5)), contact, carry, 3, 9, 3);
    },

    finished(kart) {
      if (!kart.isPlayer) return;

      finishingKart = kart;
      finishFountainLeft = finishFountainSeconds;
      position.copy(kart.position).setY(kart.position.y + 1.5);
      carry.copy(kart.velocity).multiplyScalar(0.8);
      burst(finishConfetti, 140, position, carry, 6, 14, 6);
    },

    hitWall(kart, speedIntoWall, contact) {
      carry
        .subVectors(kart.position, contact)
        .setY(0)
        .normalize()
        .multiplyScalar(2 + speedIntoWall * 0.2)
        .addScaledVector(kart.velocity, 0.5)
        .setY(0);
      burst(sparks, Math.min(30, Math.round(6 + speedIntoWall * 1.2)), contact, carry, 2, 8, 4);
    },

    landed(kart, fallSpeed) {
      dustRing(kart, Math.min(28, Math.round(8 + fallSpeed * 0.8)), 3 + fallSpeed * 0.25, Math.min(1.6, 0.6 + fallSpeed / 20));
    },
  });

  return {
    item(event, kart) {
      switch (event) {
        case "rocket":
        case "blast":
          position.copy(kart.position).setY(kart.position.y + 1);
          carry.copy(kart.velocity).multiplyScalar(0.35);
          burst(sparks, 28, position, carry, 4, 12, 4);
          break;
        case "tornado":
          dustRing(kart, 25, 7, 1.4);
          break;
        case "shield":
        case "shield-break":
        case "emp":
        case "magnet":
          position.copy(kart.position).setY(kart.position.y + 1.2);
          carry.copy(kart.velocity).multiplyScalar(0.78);
          burst(driftSparksByTier[event === "magnet" ? 2 : 0]!, 36, position, carry, 6, 12, 1);
          break;
        case "star":
          position.copy(kart.position).setY(kart.position.y + 1);
          carry.copy(kart.velocity).multiplyScalar(0.85);
          burst(sparks, 56, position, carry, 3, 10, 5);
          break;
        case "pickup":
          position.copy(kart.position).setY(kart.position.y + 1.4);
          carry.copy(kart.velocity).multiplyScalar(0.8);
          burst(confetti, 36, position, carry, 3, 8, 3);
          break;
        case "turbo":
          exhaustFlames(kart, 20, 14);
          break;
        case "oil":
        case "jelly-drop":
          position.set(kart.position.x - Math.sin(kart.heading) * 3.5, 0.8, kart.position.z - Math.cos(kart.heading) * 3.5);
          carry.set(0, 0, 0);
          burst(event === "oil" ? oilDrops : jellyBlobs, 10, position, carry, 1, 3, 2);
          break;
        case "boing":
          dustRing(kart, 16, 5, 1.2);
          break;
        case "slip":
        case "splat":
          position.copy(kart.position).setY(kart.position.y + 0.7);
          carry.copy(kart.velocity).multiplyScalar(0.3);
          burst(event === "slip" ? oilDrops : jellyBlobs, 34, position, carry, 3, 8, 5);
          break;
      }
    },

    update(deltaSeconds) {
      nowSeconds += deltaSeconds;

      for (const state of watch.states) updateKart(state, deltaSeconds);

      updateFinishFountain(deltaSeconds);
      soft.update(deltaSeconds);
      glow.update(deltaSeconds);
      skidMarks.update(nowSeconds);
    },
  };
}
